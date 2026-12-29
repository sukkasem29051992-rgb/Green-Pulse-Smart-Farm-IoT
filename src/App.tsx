/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Database,
  FileSpreadsheet,
  Gauge,
  Globe2,
  KeyRound,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Palette,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sun,
  ToggleRight,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { SESSION_KEY, STORAGE_KEY } from './constants';
import type {
  AppState,
  BackupLog,
  Device,
  DeviceLocation,
  PageId,
  RelayConfig,
  Session,
  ThemeSettings,
  ToastItem,
  UserAccount,
} from './types';
import {
  applyThemeToDocument,
  evaluateRelayState,
  formatThaiTime,
} from './lib/helpers';
import {
  gasClearReadings,
  gasDeleteDevice,
  gasFetchAll,
  gasLogBackup,
  gasSaveDevice,
  gasSaveLocation,
  gasSaveRelays,
  gasSetOnline,
  isValidGasUrl,
  loadGasConfig,
  saveGasConfig,
  type GasConfig,
} from './lib/gasService';
import { createDefaultRelays, createInitialState } from './lib/seed';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BackupPage } from './components/BackupPage';
import { ConnectionPage } from './components/ConnectionPage';
import { ControlPage } from './components/ControlPage';
import { DashboardPage } from './components/DashboardPage';
import { DevicesPage } from './components/DevicesPage';
import { LoginView } from './components/LoginView';
import { MapPage } from './components/MapPage';
import { OverviewPage } from './components/OverviewPage';
import { MyPasswordPage, ResetPasswordPage } from './components/PasswordPages';
import { ThemeModal } from './components/ThemeModal';
import { ToastContainer } from './components/ToastContainer';
import { UsersPage } from './components/UsersPage';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  userOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'ภาพรวมโรงเรือน', icon: Globe2, adminOnly: true },
  { id: 'dash', label: 'แดชบอร์ด', icon: Gauge },
  { id: 'control', label: 'ควบคุมรีเลย์', icon: ToggleRight },
  { id: 'map', label: 'พิกัด / แผนที่', icon: MapPin },
  { id: 'conn', label: 'สถานะการเชื่อมต่อ', icon: Radio },
  { id: 'devices', label: 'จัดการโรงเรือน', icon: Warehouse },
  { id: 'ubackup', label: 'สำรองข้อมูล', icon: Database, userOnly: true },
  { id: 'users', label: 'ผู้ใช้งาน', icon: Users, adminOnly: true },
  { id: 'backup', label: 'สำรองข้อมูล', icon: Database, adminOnly: true },
  { id: 'password', label: 'รีเซ็ตรหัสผู้ใช้', icon: KeyRound, adminOnly: true },
  { id: 'mypw', label: 'รหัสผ่านของฉัน', icon: ShieldCheck },
];

function isLegacySeedRelay(r: Device['relays'][number]): boolean {
  const sched = Array.isArray(r.sched) ? r.sched : [];
  if (r.ch === 0 && (r.timer || sched.some((s) => s.id === 's1' || s.id === 's2'))) {
    return true;
  }
  if (
    r.ch === 1 &&
    r.mode === 'AUTO' &&
    r.auto?.sensor === 'temp' &&
    r.auto?.op === '>' &&
    Number(r.auto?.onVal) === 32 &&
    Number(r.auto?.offVal) === 29
  ) {
    return true;
  }
  if (r.ch === 2 && (r.manual || sched.some((s) => s.id === 's3'))) {
    return true;
  }
  if (
    r.ch === 3 &&
    r.mode === 'AUTO' &&
    r.auto?.sensor === 'temp' &&
    r.auto?.op === '>' &&
    Number(r.auto?.onVal) === 34 &&
    Number(r.auto?.offVal) === 30
  ) {
    return true;
  }
  return false;
}

function migrateDevices(rawDevices: Device[]): Device[] {
  const defaults = createDefaultRelays();
  const oldAuxNames: Record<number, string> = {
    4: 'ปั๊มปุ๋ย / สารอาหาร',
    5: 'วาล์วน้ำโซน B',
    6: 'ม่านพรางแสง / สแลน',
    7: 'อุปกรณ์เสริม (Aux)',
  };
  return rawDevices.map((d) => {
    const existing = Array.isArray(d.relays) ? d.relays : [];
    const normalized = existing.map((r) => {
      if (r.ch >= 4 && r.ch <= 7 && oldAuxNames[r.ch] === r.name) {
        const def = defaults.find((x) => x.ch === r.ch);
        return def
          ? { ...r, name: def.name, kind: def.kind, mode: def.mode, timer: def.timer }
          : r;
      }
      return r;
    });
    const byCh = new Set(normalized.map((r) => r.ch));
    const mergedRelays = [
      ...normalized,
      ...defaults.filter((def) => !byCh.has(def.ch)),
    ].sort((a, b) => a.ch - b.ch);
    const mergedHistory = Array.isArray(d.history)
      ? d.history.map((h) => ({
          ...h,
          relay: (h.relay ?? '').padEnd(defaults.length, '0').slice(0, defaults.length),
        }))
      : [];
    const BOARD_OFFLINE_AFTER_MS = 120_000;
    const latestReadingTs =
      mergedHistory.length > 0 ? Number(mergedHistory[mergedHistory.length - 1].ts) : 0;
    const isFresh =
      Boolean(d.online) &&
      latestReadingTs > 0 &&
      Date.now() - latestReadingTs <= BOARD_OFFLINE_AFTER_MS;
    const finalRelays = !isFresh
      ? mergedRelays.map((r) =>
          isLegacySeedRelay(r)
            ? {
                ...r,
                mode: 'MANUAL' as const,
                manual: false,
                timer: false,
                sched: [],
              }
            : r
        )
      : mergedRelays;
    return {
      ...d,
      online: isFresh,
      rssi: isFresh ? d.rssi : 0,
      relays: finalRelays,
      history: mergedHistory,
    };
  });
}

function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (Array.isArray(parsed.devices) && Array.isArray(parsed.users) && parsed.theme) {
        return { ...parsed, devices: migrateDevices(parsed.devices) };
      }
    }
  } catch {
    // ignore storage errors
  }
  return createInitialState();
}

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw) as Session;
  } catch {
    // ignore storage errors
  }
  return null;
}

function stepSensorDevice(d: Device, now: number): Device {
  if (!d.online) return d;
  const last = d.history[d.history.length - 1];
  const baseTemp = last?.temp ?? 29.0;
  const baseHum = last?.hum ?? 62.0;
  const baseLux = last?.lux ?? 10000;

  const fanOn = evaluateRelayState(d.relays[1], last, last?.relay?.[1] === '1');
  const mistOn = evaluateRelayState(d.relays[3], last, last?.relay?.[3] === '1');
  const lightOn = evaluateRelayState(d.relays[2], last, last?.relay?.[2] === '1');

  const tempDrift =
    (fanOn ? -0.22 : 0.08) + (mistOn ? -0.18 : 0.04) + (Math.random() - 0.48) * 0.45;
  const humDrift =
    (mistOn ? 0.9 : -0.15) + (fanOn ? -0.35 : 0.08) + (Math.random() - 0.5) * 1.1;
  const luxDrift = (lightOn ? 180 : -60) + (Math.random() - 0.5) * 420;

  const nextTemp = Number(Math.max(15, Math.min(43, baseTemp + tempDrift)).toFixed(1));
  const nextHum = Number(Math.max(25, Math.min(95, baseHum + humDrift)).toFixed(1));
  const nextLux = Math.max(40, Math.min(55000, Math.round(baseLux + luxDrift)));
  const nextRssi = Math.max(-92, Math.min(-42, Math.round(d.rssi + (Math.random() - 0.5) * 4)));

  const candidateReading = {
    ts: now,
    temp: nextTemp,
    hum: nextHum,
    lux: nextLux,
    rssi: nextRssi,
    relay: (last?.relay ?? '').padEnd(d.relays.length, '0'),
  };

  const mask = d.relays
    .map((r, idx) =>
      evaluateRelayState(r, candidateReading, last?.relay?.[idx] === '1') ? '1' : '0'
    )
    .join('');

  const nextReading = { ...candidateReading, relay: mask };
  const nextHistory = [...d.history.slice(-119), nextReading];

  return {
    ...d,
    rssi: nextRssi,
    lastSeen: now,
    cmdSyncCount: d.cmdSyncCount + 1,
    history: nextHistory,
  };
}

export default function App() {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [session, setSession] = useState<Session | null>(loadSession);
  const [gasConfig, setGasConfig] = useState<GasConfig>(loadGasConfig);
  const [syncingGas, setSyncingGas] = useState(false);

  const isGasConnected = isValidGasUrl(gasConfig.url);

  const [page, setPage] = useState<PageId>(() =>
    session?.role === 'admin' ? 'overview' : 'dash'
  );
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    () => state.devices[0]?.id ?? ''
  );
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [themeOpen, setThemeOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [pwResetTarget, setPwResetTarget] = useState<string | undefined>();
  const [clockText, setClockText] = useState(() => formatThaiTime(Date.now()));
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    applyThemeToDocument(state.theme);
  }, [state.theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    const id = window.setInterval(() => setClockText(formatThaiTime(Date.now())), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pushToast = useCallback((message: string, type: 'ok' | 'err' | 'info' = 'ok') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleSaveGasConfig = useCallback((next: GasConfig) => {
    setGasConfig(next);
    saveGasConfig(next);
  }, []);

  const handleSyncFromGas = useCallback(async () => {
    if (!isValidGasUrl(gasConfig.url)) return;
    setSyncingGas(true);
    try {
      const res = await gasFetchAll(gasConfig);
      if (!res.ok) {
        pushToast(res.error ?? 'ดึงข้อมูลจาก Google Sheets ไม่สำเร็จ', 'err');
        return;
      }
      if (Array.isArray(res.devices) && res.devices.length > 0) {
        const cleanedDevices = migrateDevices(res.devices);
        for (let i = 0; i < res.devices.length; i++) {
          const rawDev = res.devices[i];
          const cleanDev = cleanedDevices[i];
          if (
            !cleanDev.online &&
            Array.isArray(rawDev.relays) &&
            rawDev.relays.some(isLegacySeedRelay)
          ) {
            void gasSaveRelays(gasConfig, cleanDev.id, cleanDev.relays).catch(() => {});
          }
        }
        setState((prev) => ({
          ...prev,
          devices: cleanedDevices,
          backupLogs: Array.isArray(res.logs) && res.logs.length > 0 ? res.logs : prev.backupLogs,
        }));
      } else if (Array.isArray(res.logs) && res.logs.length > 0) {
        setState((prev) => ({
          ...prev,
          backupLogs: res.logs ?? prev.backupLogs,
        }));
      }
      if (res.sheetName && res.sheetName !== gasConfig.connectedSheetName) {
        handleSaveGasConfig({ ...gasConfig, connectedSheetName: res.sheetName });
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'เชื่อมต่อ Google Sheets ไม่สำเร็จ',
        'err'
      );
    } finally {
      setSyncingGas(false);
    }
  }, [gasConfig, handleSaveGasConfig, pushToast]);

  // Initial sync from Google Sheets when session starts with connected URL
  useEffect(() => {
    if (!session || !isGasConnected) return;
    void handleSyncFromGas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.username, gasConfig.url]);

  // Auto-sync real data from Google Sheets every 15s (stops fake simulation!)
  useEffect(() => {
    if (!session || !isGasConnected || !gasConfig.autoSync) return;
    const id = window.setInterval(() => {
      void handleSyncFromGas();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [session, isGasConnected, gasConfig.autoSync, handleSyncFromGas]);

  // Local telemetry simulator (runs ONLY when NOT connected to Google Sheets)
  useEffect(() => {
    if (isGasConnected || !session || !autoRefresh) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setState((prev) => ({
        ...prev,
        devices: prev.devices.map((d) => stepSensorDevice(d, now)),
      }));
    }, 10_000);
    return () => window.clearInterval(id);
  }, [isGasConnected, session, autoRefresh]);

  const currentUser = useMemo<UserAccount | undefined>(
    () => state.users.find((u) => u.username === session?.username),
    [state.users, session]
  );

  const accessibleDevices = useMemo(() => {
    if (!session) return [];
    if (session.role === 'admin' || isGasConnected) return state.devices;
    const allowed = new Set(currentUser?.deviceIds ?? []);
    return state.devices.filter((d) => allowed.has(d.id) || d.owner === session.username);
  }, [state.devices, session, currentUser, isGasConnected]);

  useEffect(() => {
    if (accessibleDevices.length === 0) return;
    if (!accessibleDevices.some((d) => d.id === selectedDeviceId)) {
      setSelectedDeviceId(accessibleDevices[0].id);
    }
  }, [accessibleDevices, selectedDeviceId]);

  const selectedDevice = useMemo(
    () => accessibleDevices.find((d) => d.id === selectedDeviceId) ?? accessibleDevices[0],
    [accessibleDevices, selectedDeviceId]
  );

  const visibleNav = useMemo(() => {
    if (!session) return [];
    return NAV_ITEMS.filter((item) => {
      if (item.adminOnly && session.role !== 'admin') return false;
      if (item.userOnly && session.role !== 'user') return false;
      return true;
    });
  }, [session]);

  const activeNavLabel = useMemo(
    () => NAV_ITEMS.find((i) => i.id === page)?.label ?? 'GreenPulse',
    [page]
  );

  const handleLogin = (user: UserAccount) => {
    const nextSession: Session = {
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      mustChange: user.mustChange,
    };
    setSession(nextSession);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // ignore
    }
    setPage(user.role === 'admin' ? 'overview' : 'dash');
    pushToast(`ยินดีต้อนรับ ${user.displayName}`, 'ok');
  };

  const handleLogout = () => {
    setSession(null);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    setMobileNavOpen(false);
  };

  const handleOpenDevice = useCallback((deviceId: string, targetPage: PageId) => {
    setSelectedDeviceId(deviceId);
    setPage(targetPage);
    setMobileNavOpen(false);
  }, []);

  const handleManualRefresh = () => {
    if (isGasConnected) {
      void handleSyncFromGas().then(() =>
        pushToast('ดึงข้อมูลล่าสุดจาก Google Sheets แล้ว', 'info')
      );
      return;
    }
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((d) => stepSensorDevice(d, now)),
    }));
    pushToast('อัปเดตข้อมูลเซ็นเซอร์ล่าสุดแล้ว', 'info');
  };

  const handleUpdateTheme = (next: ThemeSettings) => {
    setState((prev) => ({ ...prev, theme: next }));
  };

  const handleUpdateRelay = (
    deviceId: string,
    ch: number,
    updater: (r: RelayConfig) => RelayConfig
  ) => {
    let nextRelays: RelayConfig[] | null = null;
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((d) => {
        if (d.id !== deviceId) return d;
        const relays = d.relays.map((r) => (r.ch === ch ? updater(r) : r));
        nextRelays = relays;
        return { ...d, relays, cmdSyncCount: d.cmdSyncCount + 1 };
      }),
    }));
    if (isGasConnected && nextRelays) {
      void gasSaveRelays(gasConfig, deviceId, nextRelays).catch((err) => {
        pushToast(
          `บันทึกรีเลย์ลง Google Sheets ไม่สำเร็จ: ${err instanceof Error ? err.message : ''}`,
          'err'
        );
      });
    }
  };

  const handleSaveLocation = (deviceId: string, location: DeviceLocation) => {
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((d) => (d.id === deviceId ? { ...d, location } : d)),
    }));
    if (isGasConnected) {
      void gasSaveLocation(gasConfig, deviceId, location).catch(() => {
        pushToast('บันทึกพิกัดลง Google Sheets ไม่สำเร็จ', 'err');
      });
    }
  };

  const handleToggleOnline = (deviceId: string) => {
    let nextOnline = false;
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((d) => {
        if (d.id !== deviceId) return d;
        nextOnline = !d.online;
        return {
          ...d,
          online: nextOnline,
          lastSeen: nextOnline ? Date.now() : d.lastSeen,
          rssi: nextOnline ? -60 : d.rssi,
        };
      }),
    }));
    if (isGasConnected) {
      void gasSetOnline(gasConfig, deviceId, nextOnline).catch(() => {
        pushToast('อัปเดตสถานะใน Google Sheets ไม่สำเร็จ', 'err');
      });
    }
    pushToast(`สลับสถานะเป็น${nextOnline ? 'ออนไลน์' : 'ออฟไลน์'}แล้ว`, 'info');
  };

  const handleAddDevice = (device: Device) => {
    setState((prev) => ({
      ...prev,
      devices: [...prev.devices, device],
      users: prev.users.map((u) =>
        u.username === device.owner || u.role === 'admin'
          ? { ...u, deviceIds: Array.from(new Set([...u.deviceIds, device.id])) }
          : u
      ),
    }));
    setSelectedDeviceId(device.id);
    if (isGasConnected) {
      void gasSaveDevice(gasConfig, device).catch(() => {
        pushToast('เพิ่มโรงเรือนลง Google Sheets ไม่สำเร็จ', 'err');
      });
    }
  };

  const handleUpdateDevice = (deviceId: string, patch: Partial<Device>) => {
    let updatedDevice: Device | null = null;
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((d) => {
        if (d.id !== deviceId) return d;
        updatedDevice = { ...d, ...patch };
        return updatedDevice;
      }),
    }));
    if (isGasConnected && updatedDevice) {
      void gasSaveDevice(gasConfig, updatedDevice).catch(() => {
        pushToast('แก้ไขโรงเรือนใน Google Sheets ไม่สำเร็จ', 'err');
      });
    }
  };

  const handleDeleteDevice = (deviceId: string) => {
    setState((prev) => ({
      ...prev,
      devices: prev.devices.filter((d) => d.id !== deviceId),
      users: prev.users.map((u) => ({
        ...u,
        deviceIds: u.deviceIds.filter((id) => id !== deviceId),
      })),
    }));
    if (isGasConnected) {
      void gasDeleteDevice(gasConfig, deviceId).catch(() => {
        pushToast('ลบโรงเรือนใน Google Sheets ไม่สำเร็จ', 'err');
      });
    }
  };

  const handleAddUser = (user: UserAccount) => {
    setState((prev) => ({ ...prev, users: [...prev.users, user] }));
  };

  const handleDeleteUser = (username: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.username !== username),
    }));
  };

  const handleToggleUserDevice = (username: string, deviceId: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => {
        if (u.username !== username) return u;
        const exists = u.deviceIds.includes(deviceId);
        return {
          ...u,
          deviceIds: exists
            ? u.deviceIds.filter((id) => id !== deviceId)
            : [...u.deviceIds, deviceId],
        };
      }),
    }));
  };

  const handleUpdatePassword = (username: string, nextPassword: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.username === username ? { ...u, password: nextPassword, mustChange: false } : u
      ),
    }));
  };

  const handleLogBackup = (entry: Omit<BackupLog, 'id' | 'ts'>) => {
    setState((prev) => ({
      ...prev,
      backupLogs: [
        { ...entry, id: `bk-${Date.now()}`, ts: Date.now() },
        ...prev.backupLogs,
      ].slice(0, 30),
    }));
    if (isGasConnected) {
      void gasLogBackup(gasConfig, entry).catch(() => {});
    }
  };

  const handleClearHistory = (deviceId: string) => {
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((d) => (d.id === deviceId ? { ...d, history: [] } : d)),
    }));
    if (isGasConnected) {
      void gasClearReadings(gasConfig, deviceId).catch(() => {
        pushToast('ล้างประวัติใน Google Sheets ไม่สำเร็จ', 'err');
      });
    }
  };

  const showDeviceBar = ['dash', 'control', 'map'].includes(page);

  if (!session || !currentUser) {
    return (
      <ErrorBoundary>
        <LoginView
          users={state.users}
          onLogin={handleLogin}
          onOpenTheme={() => setThemeOpen(true)}
        />
        <ThemeModal
          open={themeOpen}
          theme={state.theme}
          onChange={handleUpdateTheme}
          onClose={() => setThemeOpen(false)}
        />
        <ToastContainer items={toasts} onDismiss={dismissToast} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        {/* Top Bar */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--card)] px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--track)] hover:text-[var(--text)] lg:hidden cursor-pointer"
              aria-label="เปิดเมนูนำทาง"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => setPage(session.role === 'admin' ? 'overview' : 'dash')}
              className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src="/assets/aistudio/t_354af064.png"
                alt="GreenPulse Logo"
                className="h-9 w-9 shrink-0 rounded-lg object-cover shadow-sm"
              />
              <span className="flex flex-col items-start leading-tight">
                <span className="text-base font-bold tracking-tight text-[var(--text)]">
                  GreenPulse
                </span>
                <span className="text-[10px] font-medium text-[var(--muted)]">
                  Smart Farm IoT
                </span>
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden font-mono-num text-xs text-[var(--muted)] sm:inline whitespace-nowrap">
              {clockText}
            </span>
            <span className="hidden text-[var(--border)] sm:inline" aria-hidden="true">
              |
            </span>
            <span className="hidden text-xs font-medium text-[var(--text)] md:inline whitespace-nowrap">
              {isGasConnected && (
                <FileSpreadsheet
                  className="mr-1 inline h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-label="เชื่อมต่อ Google Sheets แล้ว"
                />
              )}
              {session.displayName} ({session.role === 'admin' ? 'Admin' : 'User'})
            </span>
            <button
              type="button"
              onClick={() => setThemeOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
              title="ปรับแต่งสีและธีม"
              aria-label="ปรับแต่งสีและธีม"
            >
              <Palette className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                handleUpdateTheme({ ...state.theme, dark: !state.theme.dark })
              }
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
              title={state.theme.dark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}
              aria-label="สลับโหมดมืดหรือสว่าง"
            >
              {state.theme.dark ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-red-600 cursor-pointer"
              title="ออกจากระบบ"
              aria-label="ออกจากระบบ"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="flex">
          {/* Desktop Sidebar */}
          <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-60 shrink-0 overflow-y-auto border-r border-[var(--border)] bg-[var(--card)] p-3 lg:block">
            <nav className="space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPage(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--pri2)] text-white'
                        : 'text-[var(--muted)] hover:bg-[var(--track)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Mobile Drawer */}
          {mobileNavOpen && (
            <div
              className="fixed inset-0 z-30 bg-black/40 lg:hidden"
              onClick={() => setMobileNavOpen(false)}
            >
              <aside
                className="h-full w-64 border-r border-[var(--border)] bg-[var(--card)] p-3 pt-16"
                onClick={(e) => e.stopPropagation()}
              >
                <nav className="space-y-1">
                  {visibleNav.map((item) => {
                    const Icon = item.icon;
                    const active = page === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPage(item.id);
                          setMobileNavOpen(false);
                        }}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--pri2)] text-white'
                            : 'text-[var(--muted)] hover:bg-[var(--track)] hover:text-[var(--text)]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </aside>
            </div>
          )}

          {/* Main Content */}
          <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
            <div className="mx-auto max-w-7xl space-y-5">
              {/* Page Heading & Contextual Device Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-xl font-semibold tracking-tight text-[var(--text)]">
                  {activeNavLabel}
                </h1>

                {showDeviceBar && accessibleDevices.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedDevice?.id ?? ''}
                      onChange={(e) => setSelectedDeviceId(e.target.value)}
                      className="min-w-[210px] max-w-[300px] rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-medium text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                      aria-label="เลือกโรงเรือน"
                    >
                      {accessibleDevices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    <span
                      className={`text-xs font-medium whitespace-nowrap ${
                        selectedDevice?.online
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[var(--muted)]'
                      }`}
                    >
                      {selectedDevice?.online ? 'ออนไลน์' : 'ออฟไลน์'}
                    </span>
                    <button
                      type="button"
                      onClick={handleManualRefresh}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
                      title={isGasConnected ? 'ดึงข้อมูลล่าสุดจาก Google Sheets' : 'รีเฟรชข้อมูล'}
                      aria-label="รีเฟรชข้อมูล"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncingGas ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                )}
              </div>

              {/* Active Page */}
              {page === 'overview' && session.role === 'admin' && (
                <OverviewPage
                  devices={accessibleDevices}
                  onOpenDevice={handleOpenDevice}
                />
              )}

              {page === 'dash' &&
                (selectedDevice ? (
                  <DashboardPage
                    device={selectedDevice}
                    autoRefresh={isGasConnected ? gasConfig.autoSync : autoRefresh}
                    onToggleAutoRefresh={() =>
                      isGasConnected
                        ? handleSaveGasConfig({ ...gasConfig, autoSync: !gasConfig.autoSync })
                        : setAutoRefresh((v) => !v)
                    }
                    onNavigate={setPage}
                    onUpdateRelay={handleUpdateRelay}
                    onToast={pushToast}
                  />
                ) : (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-10 text-center text-sm text-[var(--muted)]">
                    ยังไม่มีโรงเรือนในบัญชีของคุณ กรุณาเพิ่มโรงเรือนที่เมนู &ldquo;จัดการโรงเรือน&rdquo;
                  </div>
                ))}

              {page === 'control' &&
                (selectedDevice ? (
                  <ControlPage
                    device={selectedDevice}
                    onUpdateRelay={handleUpdateRelay}
                    onToast={pushToast}
                  />
                ) : (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-10 text-center text-sm text-[var(--muted)]">
                    ยังไม่มีโรงเรือนสำหรับควบคุมรีเลย์
                  </div>
                ))}

              {page === 'map' &&
                (selectedDevice ? (
                  <MapPage
                    device={selectedDevice}
                    onSaveLocation={handleSaveLocation}
                    onToast={pushToast}
                  />
                ) : (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-10 text-center text-sm text-[var(--muted)]">
                    ยังไม่มีโรงเรือนสำหรับตั้งค่าพิกัด
                  </div>
                ))}

              {page === 'conn' && (
                <ConnectionPage
                  devices={accessibleDevices}
                  selectedDevice={selectedDevice}
                  role={session.role}
                  gasConfig={gasConfig}
                  isGasConnected={isGasConnected}
                  syncingGas={syncingGas}
                  onSaveGasConfig={handleSaveGasConfig}
                  onSyncFromGas={handleSyncFromGas}
                  onToggleOnline={handleToggleOnline}
                  onToast={pushToast}
                />
              )}

              {page === 'devices' && (
                <DevicesPage
                  devices={accessibleDevices}
                  users={state.users}
                  role={session.role}
                  currentUsername={session.username}
                  onAddDevice={handleAddDevice}
                  onUpdateDevice={handleUpdateDevice}
                  onDeleteDevice={handleDeleteDevice}
                  onOpenDevice={handleOpenDevice}
                  onToast={pushToast}
                />
              )}

              {page === 'users' && session.role === 'admin' && (
                <UsersPage
                  users={state.users}
                  devices={state.devices}
                  currentUsername={session.username}
                  onAddUser={handleAddUser}
                  onDeleteUser={handleDeleteUser}
                  onToggleUserDevice={handleToggleUserDevice}
                  onPickResetUser={(username) => {
                    setPwResetTarget(username);
                    setPage('password');
                  }}
                  onToast={pushToast}
                />
              )}

              {(page === 'backup' || page === 'ubackup') && (
                <BackupPage
                  devices={accessibleDevices}
                  logs={state.backupLogs}
                  role={session.role}
                  onLogBackup={handleLogBackup}
                  onClearHistory={handleClearHistory}
                  currentUsername={session.username}
                  onToast={pushToast}
                />
              )}

              {page === 'password' && session.role === 'admin' && (
                <ResetPasswordPage
                  users={state.users}
                  adminUsername={session.username}
                  initialTarget={pwResetTarget}
                  onUpdatePassword={handleUpdatePassword}
                  onToast={pushToast}
                />
              )}

              {page === 'mypw' && (
                <MyPasswordPage
                  currentUser={currentUser}
                  onUpdatePassword={handleUpdatePassword}
                  onToast={pushToast}
                />
              )}
            </div>
          </main>
        </div>

        <ThemeModal
          open={themeOpen}
          theme={state.theme}
          onChange={handleUpdateTheme}
          onClose={() => setThemeOpen(false)}
        />
        <ToastContainer items={toasts} onDismiss={dismissToast} />
      </div>
    </ErrorBoundary>
  );
}
