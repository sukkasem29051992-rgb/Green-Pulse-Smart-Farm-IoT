import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Cpu,
  Download,
  FileSpreadsheet,
  Link2,
  Radio,
  RefreshCw,
  Send,
  Unlink,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { GPIO_MAP } from '../constants';
import type { Device, Role } from '../types';
import { buildEsp32Sketch } from '../lib/esp32Sketch';
import { buildGasCode } from '../lib/gasScript';
import {
  gasGetDeviceState,
  gasHealth,
  gasPushTest,
  gasSeedDevices,
  isValidGasUrl,
  type GasConfig,
} from '../lib/gasService';
import {
  downloadTextFile,
  formatAgo,
  formatThaiDateTime,
  getSignalInfo,
} from '../lib/helpers';

interface ConnectionPageProps {
  devices: Device[];
  selectedDevice: Device | undefined;
  role: Role;
  gasConfig: GasConfig;
  isGasConnected: boolean;
  syncingGas: boolean;
  onSaveGasConfig: (next: GasConfig) => void;
  onSyncFromGas: () => Promise<void>;
  onToggleOnline: (deviceId: string) => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

export function ConnectionPage({
  devices,
  selectedDevice,
  role,
  gasConfig,
  isGasConnected,
  syncingGas,
  onSaveGasConfig,
  onSyncFromGas,
  onToggleOnline,
  onToast,
}: ConnectionPageProps) {
  const isAdmin = role === 'admin';
  const [urlInput, setUrlInput] = useState(gasConfig.url);
  const [apiKeyInput, setApiKeyInput] = useState(gasConfig.apiKey);
  const [testingGas, setTestingGas] = useState(false);
  const [seedingGas, setSeedingGas] = useState(false);
  const [gasStatusText, setGasStatusText] = useState('');
  const [gasStatusOk, setGasStatusOk] = useState<boolean | null>(null);

  const [pinging, setPinging] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [pingResult, setPingResult] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'gas' | 'esp32'>('gas');

  const onlineCount = devices.filter((d) => d.online).length;
  const offlineCount = devices.length - onlineCount;
  const weakCount = devices.filter((d) => d.online && d.rssi < -75).length;

  const target = selectedDevice ?? devices[0];

  const gasCode = useMemo(
    () => buildGasCode(apiKeyInput.trim()),
    [apiKeyInput]
  );

  const esp32Code = useMemo(
    () =>
      buildEsp32Sketch({
        gasUrl: gasConfig.url || urlInput.trim(),
        token: target?.token ?? 'GP-YOUR-DEVICE-TOKEN',
        deviceName: target?.name ?? 'Greenhouse 1',
      }),
    [gasConfig.url, urlInput, target?.token, target?.name]
  );

  const handleCopy = (id: string, text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    onToast(`คัดลอก${label}แล้ว`, 'info');
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleConnectAndTest = async () => {
    const cleanUrl = urlInput.trim();
    if (!isValidGasUrl(cleanUrl)) {
      setGasStatusOk(false);
      setGasStatusText(
        'URL ไม่ถูกต้อง — ต้องขึ้นต้นด้วย https://script.google.com/macros/s/ และลงท้ายด้วย /exec'
      );
      return;
    }
    setTestingGas(true);
    setGasStatusText('');
    setGasStatusOk(null);
    try {
      const nextCfg: GasConfig = {
        url: cleanUrl,
        apiKey: apiKeyInput.trim(),
        autoSync: gasConfig.autoSync,
      };
      const health = await gasHealth(nextCfg);
      if (!health.ok) {
        setGasStatusOk(false);
        setGasStatusText(`เชื่อมต่อไม่สำเร็จ: ${health.error ?? 'Unknown error'}`);
        return;
      }
      const saved: GasConfig = {
        ...nextCfg,
        connectedSheetName: health.sheetName || 'Google Sheets',
        disconnected: false,
      };
      onSaveGasConfig(saved);
      setGasStatusOk(true);
      setGasStatusText(
        `เชื่อมต่อสำเร็จ · ไฟล์ "${saved.connectedSheetName}" (${health.deviceCount ?? 0} โรงเรือน, ${health.readingCount ?? 0} แถวข้อมูล)`
      );
      onToast('เชื่อมต่อ Google Sheets สำเร็จ', 'ok');
      if ((health.deviceCount ?? 0) > 0) {
        await onSyncFromGas();
      }
    } catch (err) {
      setGasStatusOk(false);
      setGasStatusText(err instanceof Error ? err.message : 'เชื่อมต่อไม่สำเร็จ');
      onToast('เชื่อมต่อ Google Apps Script ไม่สำเร็จ', 'err');
    } finally {
      setTestingGas(false);
    }
  };

  const handleDisconnect = () => {
    onSaveGasConfig({
      url: '',
      apiKey: '',
      autoSync: true,
      connectedSheetName: undefined,
      disconnected: true,
    });
    setUrlInput('');
    setGasStatusOk(null);
    setGasStatusText('ตัดการเชื่อมต่อแล้ว — กลับสู่โหมดจำลองในเครื่อง');
    onToast('ตัดการเชื่อมต่อ Google Sheets แล้ว', 'info');
  };

  const handleSeedToSheet = async () => {
    if (!isGasConnected) return;
    setSeedingGas(true);
    try {
      const res = await gasSeedDevices(gasConfig, devices);
      if (!res.ok) {
        onToast(res.error ?? 'ส่งรายการโรงเรือนเข้า Sheets ไม่สำเร็จ', 'err');
        return;
      }
      onToast(`ส่งโรงเรือนเข้า Google Sheets เพิ่ม ${res.added ?? 0} แห่งแล้ว`, 'ok');
      await onSyncFromGas();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด', 'err');
    } finally {
      setSeedingGas(false);
    }
  };

  const handlePing = async () => {
    setPinging(true);
    setPingResult('');
    if (!target) {
      setPingResult('ไม่พบอุปกรณ์สำหรับทดสอบ');
      setPinging(false);
      return;
    }

    if (isGasConnected) {
      const start = performance.now();
      try {
        const res = await gasGetDeviceState(gasConfig, target.token);
        const ms = Math.round(performance.now() - start);
        if (!res.ok) {
          setPingResult(
            `ไม่พบ token ใน Google Sheets (${res.error ?? 'not found'}) — กด "ส่งโรงเรือนปัจจุบันขึ้น Sheets" ก่อนทดสอบ`
          );
        } else {
          setPingResult(
            `ตอบกลับสำเร็จใน ${ms} ms · ${res.name ?? target.name} (${
              res.online ? `ออนไลน์ · RSSI ${res.rssi} dBm` : 'ออฟไลน์ — รอบอร์ด ESP32 ส่งค่า'
            })`
          );
        }
      } catch (err) {
        setPingResult(err instanceof Error ? err.message : 'Network error');
      } finally {
        setPinging(false);
      }
      return;
    }

    setTimeout(() => {
      setPingResult(
        `โหมดทดลองในเครื่อง · กรุณาวาง Google Apps Script URL ด้านบนเพื่อทดสอบกับ Google Sheets จริง`
      );
      setPinging(false);
    }, 350);
  };

  const handleSendTestPush = async () => {
    if (!target || !isGasConnected) return;
    setSendingTest(true);
    setPingResult('');
    try {
      const testPayload = {
        token: target.token,
        temp: Number((26 + Math.random() * 6).toFixed(1)),
        hum: Number((55 + Math.random() * 18).toFixed(1)),
        lux: Math.round(6000 + Math.random() * 8000),
        rssi: -58 - Math.floor(Math.random() * 12),
        relay: target.history[target.history.length - 1]?.relay ?? '00000000',
      };
      const res = await gasPushTest(gasConfig, testPayload);
      if (!res.ok) {
        setPingResult(`ส่งข้อมูลเข้า Sheets ไม่สำเร็จ: ${res.error ?? 'error'}`);
        onToast('ส่งข้อมูลทดสอบไม่สำเร็จ', 'err');
      } else {
        setPingResult(
          `บันทึกลงแท็บ Readings สำเร็จ (T=${testPayload.temp}°C, H=${testPayload.hum}%, L=${testPayload.lux} lux)`
        );
        onToast('บันทึกข้อมูลทดสอบลง Google Sheets แล้ว', 'ok');
        await onSyncFromGas();
      }
    } catch (err) {
      setPingResult(err instanceof Error ? err.message : 'Network error');
      onToast('เกิดข้อผิดพลาดในการส่งข้อมูล', 'err');
    } finally {
      setSendingTest(false);
    }
  };

  const samplePayload = target
    ? JSON.stringify(
        {
          action: 'push',
          token: target.token,
          temp: target.history[target.history.length - 1]?.temp ?? 29.5,
          hum: target.history[target.history.length - 1]?.hum ?? 62.0,
          lux: target.history[target.history.length - 1]?.lux ?? 11200,
          rssi: target.rssi,
          relay: target.history[target.history.length - 1]?.relay ?? '01000000',
        },
        null,
        2
      )
    : '{}';

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs font-medium text-[var(--muted)]">อุปกรณ์ออนไลน์</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {onlineCount} / {devices.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs font-medium text-[var(--muted)]">ออฟไลน์</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-[var(--muted)]">
            {offlineCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs font-medium text-[var(--muted)]">สัญญาณอ่อน (&lt; -75 dBm)</p>
          <p className="mt-1 font-mono-num text-2xl font-semibold text-amber-600 dark:text-amber-400">
            {weakCount}
          </p>
        </div>
      </div>

      {/* Google Apps Script / Google Sheets Connector (Admin only) */}
      {isAdmin && (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              เชื่อมต่อ Google Apps Script / Google Sheets
            </h3>
            <p className="mt-1 text-xs text-[var(--muted)]">
              ใช้ Google Sheets ของคุณเป็นฐานข้อมูลจริง — ฟรี ไม่มีค่าใช้จ่าย และให้บอร์ด ESP32 ส่งค่าเข้าตารางได้แม้ปิดหน้าเว็บ
            </p>
          </div>
          <span
            className={`text-xs font-semibold ${
              isGasConnected
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-[var(--muted)]'
            }`}
          >
            {isGasConnected
              ? `เชื่อมต่อแล้ว (${gasConfig.connectedSheetName || 'Google Sheets'})`
              : 'ยังไม่ได้เชื่อมต่อ (โหมดทดลองในเครื่อง)'}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_240px]">
          <div>
            <label
              htmlFor="gas-url"
              className="mb-1 block text-[11px] font-medium text-[var(--muted)]"
            >
              Apps Script Web App URL (ลงท้ายด้วย /exec)
            </label>
            <input
              id="gas-url"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono-num text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
            />
          </div>
          <div>
            <label
              htmlFor="gas-key"
              className="mb-1 block text-[11px] font-medium text-[var(--muted)]"
            >
              Admin API Key (ไม่บังคับ)
            </label>
            <input
              id="gas-key"
              type="text"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="เว้นว่างได้ถ้าไม่ได้ตั้ง ADMIN_KEY"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono-num text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={testingGas}
            onClick={() => void handleConnectAndTest()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--pri2)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            <Link2 className="h-3.5 w-3.5" />
            {testingGas ? 'กำลังตรวจสอบ...' : 'บันทึก & ทดสอบการเชื่อมต่อ'}
          </button>

          {isGasConnected && (
            <>
              <button
                type="button"
                disabled={syncingGas}
                onClick={() => void onSyncFromGas()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--track)] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingGas ? 'animate-spin' : ''}`} />
                ดึงข้อมูลจาก Sheets
              </button>
              <button
                type="button"
                disabled={seedingGas}
                onClick={() => void handleSeedToSheet()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--track)] disabled:opacity-60 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {seedingGas ? 'กำลังส่ง...' : 'ส่งโรงเรือนปัจจุบันขึ้น Sheets'}
              </button>
              <label className="ml-1 inline-flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={gasConfig.autoSync}
                  onChange={(e) =>
                    onSaveGasConfig({ ...gasConfig, autoSync: e.target.checked })
                  }
                  className="accent-[var(--pri2)]"
                />
                ซิงค์อัตโนมัติทุก 15 วินาที
              </label>
              <button
                type="button"
                onClick={handleDisconnect}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <Unlink className="h-3.5 w-3.5" />
                ตัดการเชื่อมต่อ
              </button>
            </>
          )}
        </div>

        {gasStatusText && (
          <p
            className={`mt-3 rounded-lg px-3.5 py-2 text-xs font-medium ${
              gasStatusOk === true
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                : gasStatusOk === false
                  ? 'border border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300'
                  : 'bg-[var(--track)] text-[var(--text)]'
            }`}
          >
            {gasStatusText}
          </p>
        )}

        <ol className="mt-4 grid grid-cols-1 gap-2 rounded-lg border border-[var(--border)] bg-[var(--track)]/50 p-3.5 text-[11px] text-[var(--muted)] sm:grid-cols-2 lg:grid-cols-4">
          <li>
            <strong className="text-[var(--text)]">1. สร้าง Sheet</strong>
            <br />เปิด Google Sheets ใหม่ ไปที่ ส่วนขยาย &gt; Apps Script
          </li>
          <li>
            <strong className="text-[var(--text)]">2. วางโค้ด Code.gs</strong>
            <br />คัดลอกโค้ดจากแท็บ &ldquo;Code.gs&rdquo; ด้านล่างไปวางแล้วบันทึก
          </li>
          <li>
            <strong className="text-[var(--text)]">3. Deploy เป็น Web App</strong>
            <br />Execute as: Me · Who has access: Anyone แล้วคัดลอก /exec
          </li>
          <li>
            <strong className="text-[var(--text)]">4. วาง URL &amp; ซิงค์</strong>
            <br />วาง URL ด้านบน กดทดสอบ แล้วส่งโรงเรือนขึ้น Sheets
          </li>
        </ol>
      </div>
      )}

      {/* Device Table */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h3 className="mb-4 text-sm font-semibold text-[var(--text)]">
          สถานะการเชื่อมต่ออุปกรณ์ (ESP32)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                <th className="pb-2.5 font-medium">โรงเรือน</th>
                <th className="pb-2.5 font-medium">สถานะ</th>
                <th className="pb-2.5 font-medium">ติดต่อล่าสุด</th>
                <th className="pb-2.5 font-medium">สัญญาณ WiFi</th>
                <th className="pb-2.5 text-right font-medium">รับคำสั่ง / บันทึก</th>
                <th className="pb-2.5 text-right font-medium">ข้อมูลในระบบ</th>
                <th className="pb-2.5 text-right font-medium">สลับสถานะ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {devices.map((d) => {
                const sig = getSignalInfo(d.rssi, d.online);
                return (
                  <tr key={d.id} className="hover:bg-[var(--track)]/60">
                    <td className="py-3 pr-3 font-medium text-[var(--text)]">
                      {d.name}
                      <span className="block text-[11px] font-normal text-[var(--muted)]">
                        {d.location.province}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          d.online
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {d.online ? (
                          <Wifi className="h-3.5 w-3.5" />
                        ) : (
                          <WifiOff className="h-3.5 w-3.5" />
                        )}
                        {d.online ? 'ออนไลน์' : 'ออฟไลน์'}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-[var(--muted)]">
                      <span className="block text-[var(--text)]">{formatAgo(d.lastSeen)}</span>
                      <span className="font-mono-num text-[11px]">
                        {formatThaiDateTime(d.lastSeen)}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      <span className="font-mono-num" style={{ color: sig.color }}>
                        {d.online ? `${d.rssi} dBm` : '--'}
                      </span>
                      <span className="ml-1.5 text-[var(--muted)]">({sig.label})</span>
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num text-[var(--text)]">
                      {d.cmdSyncCount}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num text-[var(--text)]">
                      {d.history.length} แถว
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onToggleOnline(d.id)}
                        className="rounded-md border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] transition-colors hover:bg-[var(--card)] cursor-pointer"
                      >
                        {d.online ? 'ตั้งเป็นออฟไลน์' : 'ตั้งเป็นออนไลน์'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Diagnostic + Sample JSON (Admin only) */}
      {isAdmin && (
      <>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
            <Radio className="h-4 w-4 text-[var(--pri2)]" />
            ทดสอบอ่าน/ส่งข้อมูลกับ Google Sheets
          </h3>
          <p className="mt-1 text-xs text-[var(--muted)]">
            อุปกรณ์ที่เลือก:{' '}
            <strong className="text-[var(--text)]">
              {target?.name ?? 'ยังไม่ได้เลือก'}
            </strong>
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handlePing()}
              disabled={pinging}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--pri2)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${pinging ? 'animate-spin' : ''}`} />
              {pinging ? 'กำลังทดสอบ...' : 'ทดสอบ GET state'}
            </button>
            {isGasConnected && target && (
              <button
                type="button"
                onClick={() => void handleSendTestPush()}
                disabled={sendingTest}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--track)] disabled:opacity-60 cursor-pointer"
              >
                <Send className={`h-3.5 w-3.5 ${sendingTest ? 'animate-pulse' : ''}`} />
                {sendingTest ? 'กำลังส่ง...' : 'ส่งข้อมูลทดสอบเข้า Sheets'}
              </button>
            )}
          </div>
          {pingResult && (
            <p className="mt-3 rounded-lg bg-[var(--track)] px-3.5 py-2.5 font-mono-num text-xs text-[var(--text)]">
              {pingResult}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              ตัวอย่าง JSON ที่ ESP32 ส่งเข้า Apps Script
            </h3>
            <button
              type="button"
              onClick={() => handleCopy('payload', samplePayload, 'ตัวอย่าง JSON ')}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:bg-[var(--track)] cursor-pointer"
            >
              {copiedId === 'payload' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              คัดลอก
            </button>
          </div>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-[var(--track)] p-3 font-mono-num text-[11px] leading-relaxed text-[var(--text)]">
            {samplePayload}
          </pre>
          <div className="mt-4 rounded-lg border border-[var(--border)] p-3 text-[11px] text-[var(--muted)]">
            <p className="mb-1 flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <Cpu className="h-3.5 w-3.5 text-[var(--pri2)]" />
              ผังขา ESP32 (Default GPIO)
            </p>
            <p className="font-mono-num leading-relaxed">
              DHT22: GPIO 4 · BH1750 I2C: SDA 21 / SCL 22 · Relay:{' '}
              {GPIO_MAP.map((g, i) => `CH${i}=G${g}`).join(' ')}
            </p>
          </div>
        </div>
      </div>

      {/* Code Tabs: Code.gs & ESP32 .ino */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('gas')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'gas'
                  ? 'bg-[var(--pri2)] text-white'
                  : 'border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--track)] hover:text-[var(--text)]'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Code.gs (Google Apps Script)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('esp32')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'esp32'
                  ? 'bg-[var(--pri2)] text-white'
                  : 'border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--track)] hover:text-[var(--text)]'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              ESP32 Firmware (.ino)
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                activeTab === 'gas'
                  ? handleCopy('gasCode', gasCode, 'โค้ด Code.gs ')
                  : handleCopy('esp32Code', esp32Code, 'โค้ด ESP32 ')
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--track)] cursor-pointer"
            >
              {(activeTab === 'gas' ? copiedId === 'gasCode' : copiedId === 'esp32Code') ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              คัดลอกโค้ด
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'gas') {
                  downloadTextFile('Code.gs', gasCode, 'text/plain;charset=utf-8');
                  onToast('ดาวน์โหลดไฟล์ Code.gs แล้ว', 'ok');
                } else {
                  const safeName = (target?.name ?? 'greenpulse_esp32')
                    .replace(/[^a-zA-Z0-9_-]/g, '_')
                    .slice(0, 40);
                  downloadTextFile(
                    `${safeName || 'greenpulse'}_esp32.ino`,
                    esp32Code,
                    'text/plain;charset=utf-8'
                  );
                  onToast('ดาวน์โหลดไฟล์โค้ด .ino แล้ว', 'ok');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--pri2)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              ดาวน์โหลด {activeTab === 'gas' ? 'Code.gs' : '.ino'}
            </button>
          </div>
        </div>

        <pre className="mt-4 max-h-[480px] overflow-auto rounded-xl border border-[var(--border)] bg-[var(--track)] p-4 font-mono-num text-[11px] leading-relaxed text-[var(--text)]">
          {activeTab === 'gas' ? gasCode : esp32Code}
        </pre>
      </div>
      </>
      )}
    </div>
  );
}
