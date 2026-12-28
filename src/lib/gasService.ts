import type { BackupLog, Device, DeviceLocation, RelayConfig } from '../types';

export const GAS_CONFIG_KEY = 'greenpulse_gas_config_v1';

export const DEFAULT_GAS_URL =
  ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_GAS_URL ?? '').trim() ||
  'https://script.google.com/macros/s/AKfycbyg3OgXmwpEycF_xa7Uji2A2DhiIWMeU0CLF8dBStQMUBp1EtvW7bFKl__V8f3IBINUQw/exec';

export interface GasConfig {
  url: string;
  apiKey: string;
  autoSync: boolean;
  connectedSheetName?: string;
  disconnected?: boolean;
}

export function loadGasConfig(): GasConfig {
  try {
    const raw = localStorage.getItem(GAS_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GasConfig>;
      const savedUrl = String(parsed.url ?? '').trim();
      if (parsed.disconnected) {
        return {
          url: '',
          apiKey: String(parsed.apiKey ?? ''),
          autoSync: parsed.autoSync !== false,
          connectedSheetName: undefined,
          disconnected: true,
        };
      }
      return {
        url: savedUrl || DEFAULT_GAS_URL,
        apiKey: String(parsed.apiKey ?? ''),
        autoSync: parsed.autoSync !== false,
        connectedSheetName: parsed.connectedSheetName,
        disconnected: false,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { url: DEFAULT_GAS_URL, apiKey: '', autoSync: true, disconnected: false };
}

export function saveGasConfig(config: GasConfig): void {
  try {
    localStorage.setItem(GAS_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function isValidGasUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/')
    );
  } catch {
    return false;
  }
}

let proxyMode: 'unknown' | 'available' | 'unavailable' = 'unknown';

async function parseJsonSafe<T>(
  res: Response
): Promise<{ parsed: true; data: T & { ok?: boolean; error?: string } } | { parsed: false; text: string }> {
  const text = await res.text();
  try {
    return {
      parsed: true,
      data: JSON.parse(text) as T & { ok?: boolean; error?: string },
    };
  } catch {
    return { parsed: false, text };
  }
}

async function callGasDirect<T>(
  gasUrl: string,
  method: 'GET' | 'POST',
  payload: Record<string, unknown>
): Promise<T> {
  let res: Response;
  if (method === 'GET') {
    const url = new URL(gasUrl.trim());
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined && v !== null) {
        url.searchParams.set(k, String(v));
      }
    }
    res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
    });
  } else {
    // Use text/plain so browsers send a CORS simple request (no OPTIONS preflight)
    res = await fetch(gasUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });
  }

  const body = await parseJsonSafe<T>(res);
  if (!body.parsed) {
    throw new Error(
      'Google Apps Script ไม่ได้ตอบกลับเป็น JSON — กรุณาตรวจสอบว่า Deploy เป็น "ทุกคน (Anyone)" และใช้ URL ที่ลงท้ายด้วย /exec'
    );
  }
  if (!res.ok) {
    throw new Error(body.data.error || `Google Apps Script HTTP ${res.status}`);
  }
  return body.data;
}

async function callGasProxy<T>(
  gasUrl: string,
  method: 'GET' | 'POST',
  payload: Record<string, unknown>
): Promise<T> {
  const trimmedUrl = gasUrl.trim();
  if (!isValidGasUrl(trimmedUrl)) {
    throw new Error('URL ต้องขึ้นต้นด้วย https://script.google.com/macros/s/ เท่านั้น');
  }

  if (proxyMode !== 'unavailable') {
    try {
      const res = await fetch('/api/gas/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gasUrl: trimmedUrl,
          method,
          payload,
        }),
      });

      if (res.status === 404 || res.status === 405) {
        proxyMode = 'unavailable';
        return callGasDirect<T>(trimmedUrl, method, payload);
      }

      const body = await parseJsonSafe<T>(res);
      if (!body.parsed) {
        // Static hosts (e.g. Vercel / GitHub Pages) return HTML or plain-text 404 instead of JSON
        proxyMode = 'unavailable';
        return callGasDirect<T>(trimmedUrl, method, payload);
      }

      proxyMode = 'available';
      if (!res.ok) {
        throw new Error(body.data.error || `Proxy HTTP ${res.status}`);
      }
      return body.data;
    } catch (err) {
      // Only fall back when proxy endpoint itself failed to respond with valid JSON
      if (proxyMode === 'available') {
        throw err;
      }
      proxyMode = 'unavailable';
      return callGasDirect<T>(trimmedUrl, method, payload);
    }
  }

  return callGasDirect<T>(trimmedUrl, method, payload);
}

export async function gasHealth(config: GasConfig): Promise<{
  ok: boolean;
  sheetName?: string;
  deviceCount?: number;
  readingCount?: number;
  requiresKey?: boolean;
  error?: string;
}> {
  return callGasProxy(config.url, 'GET', { action: 'health' });
}

export async function gasFetchAll(config: GasConfig): Promise<{
  ok: boolean;
  sheetName?: string;
  devices?: Device[];
  logs?: BackupLog[];
  error?: string;
}> {
  return callGasProxy(config.url, 'GET', {
    action: 'devices',
    apiKey: config.apiKey,
  });
}

export async function gasGetDeviceState(
  config: GasConfig,
  token: string
): Promise<{
  ok: boolean;
  deviceId?: string;
  name?: string;
  online?: boolean;
  rssi?: number;
  lastSeen?: number;
  error?: string;
}> {
  return callGasProxy(config.url, 'GET', {
    action: 'state',
    token,
  });
}

export async function gasPushTest(
  config: GasConfig,
  data: {
    token: string;
    temp: number;
    hum: number;
    lux: number;
    rssi: number;
    relay: string;
  }
): Promise<{ ok: boolean; ts?: number; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'push',
    ...data,
  });
}

export async function gasSaveDevice(config: GasConfig, device: Device): Promise<{ ok: boolean; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'saveDevice',
    apiKey: config.apiKey,
    device: { ...device, history: device.history.slice(-1) },
  });
}

export async function gasDeleteDevice(config: GasConfig, deviceId: string): Promise<{ ok: boolean; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'deleteDevice',
    apiKey: config.apiKey,
    deviceId,
  });
}

export async function gasSaveRelays(
  config: GasConfig,
  deviceId: string,
  relays: RelayConfig[]
): Promise<{ ok: boolean; cmdSyncCount?: number; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'saveRelays',
    apiKey: config.apiKey,
    deviceId,
    relays,
  });
}

export async function gasSaveLocation(
  config: GasConfig,
  deviceId: string,
  location: DeviceLocation
): Promise<{ ok: boolean; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'saveLocation',
    apiKey: config.apiKey,
    deviceId,
    location,
  });
}

export async function gasSetOnline(
  config: GasConfig,
  deviceId: string,
  online: boolean
): Promise<{ ok: boolean; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'setOnline',
    apiKey: config.apiKey,
    deviceId,
    online,
  });
}

export async function gasClearReadings(
  config: GasConfig,
  deviceId: string
): Promise<{ ok: boolean; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'clearReadings',
    apiKey: config.apiKey,
    deviceId,
  });
}

export async function gasLogBackup(
  config: GasConfig,
  entry: Omit<BackupLog, 'id' | 'ts'>
): Promise<{ ok: boolean; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'logBackup',
    apiKey: config.apiKey,
    entry,
  });
}

export async function gasSeedDevices(
  config: GasConfig,
  devices: Device[]
): Promise<{ ok: boolean; added?: number; error?: string }> {
  return callGasProxy(config.url, 'POST', {
    action: 'seed',
    apiKey: config.apiKey,
    devices: devices.map((d) => ({ ...d, history: d.history.slice(-1) })),
  });
}
