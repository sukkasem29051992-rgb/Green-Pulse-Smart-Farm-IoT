import type { Device, RelayConfig, ScheduleRule, SensorKey, SensorReading, ThemeSettings } from '../types';
import { DAY_LABELS } from '../constants';

export interface SensorStatus {
  label: string;
  color: string;
  level: 'cold' | 'ok' | 'warm' | 'hot' | 'dry' | 'wet' | 'dark' | 'bright';
}

export function getSensorStatus(key: SensorKey, value: number | null | undefined): SensorStatus {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return { label: 'ไม่มีข้อมูล', color: '#64748b', level: 'ok' };
  }
  if (key === 'temp') {
    if (value < 18) return { label: 'หนาว', color: '#1e88e5', level: 'cold' };
    if (value < 25) return { label: 'เย็นสบาย', color: '#0891b2', level: 'cold' };
    if (value <= 32) return { label: 'เหมาะสม', color: '#16a34a', level: 'ok' };
    if (value <= 38) return { label: 'ร้อน', color: '#d97706', level: 'warm' };
    return { label: 'ร้อนจัด', color: '#dc2626', level: 'hot' };
  }
  if (key === 'hum') {
    if (value < 40) return { label: 'อากาศแห้ง', color: '#d97706', level: 'dry' };
    if (value <= 70) return { label: 'เหมาะสม', color: '#16a34a', level: 'ok' };
    if (value <= 85) return { label: 'ชื้น', color: '#1e88e5', level: 'wet' };
    return { label: 'ชื้นมาก', color: '#3730a3', level: 'wet' };
  }
  if (value < 50) return { label: 'มืด', color: '#4f46e5', level: 'dark' };
  if (value < 1000) return { label: 'แสงน้อย', color: '#64748b', level: 'dark' };
  if (value < 10000) return { label: 'แสงปานกลาง', color: '#16a34a', level: 'ok' };
  if (value < 40000) return { label: 'แสงจ้า', color: '#d97706', level: 'bright' };
  return { label: 'แดดจัดมาก', color: '#dc2626', level: 'hot' };
}

export function getSensorPercent(key: SensorKey, value: number): number {
  if (key === 'temp') return Math.max(0, Math.min(100, (value / 50) * 100));
  if (key === 'hum') return Math.max(0, Math.min(100, value));
  // logarithmic-ish scaling for lux so indoor & outdoor both read well
  if (value <= 0) return 0;
  return Math.max(0, Math.min(100, (Math.log10(value + 1) / Math.log10(60000)) * 100));
}

export function getSignalInfo(rssi: number, online: boolean): { bars: number; label: string; color: string } {
  if (!online) return { bars: 0, label: 'ขาดการเชื่อมต่อ', color: '#dc2626' };
  if (rssi >= -55) return { bars: 4, label: 'ดีมาก', color: '#16a34a' };
  if (rssi >= -67) return { bars: 3, label: 'ดี', color: '#16a34a' };
  if (rssi >= -78) return { bars: 2, label: 'ปานกลาง', color: '#d97706' };
  return { bars: 1, label: 'อ่อน', color: '#dc2626' };
}

export function formatThaiDateTime(ts: number): string {
  if (!ts || Number.isNaN(ts)) return '-';
  return new Date(ts).toLocaleString('th-TH', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatThaiTime(ts: number): string {
  if (!ts || Number.isNaN(ts)) return '-';
  return new Date(ts).toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatShortTime(ts: number): string {
  if (!ts || Number.isNaN(ts)) return '-';
  return new Date(ts).toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatAgo(ts: number): string {
  if (!ts || Number.isNaN(ts)) return '-';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'เมื่อสักครู่';
  if (diffSec < 60) return `${diffSec} วินาทีที่แล้ว`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} นาทีที่แล้ว`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ชั่วโมงที่แล้ว`;
  return `${Math.floor(diffHr / 24)} วันที่แล้ว`;
}

export function formatLux(lux: number): string {
  return Math.round(lux).toLocaleString('en-US');
}

export function generateToken(prefix = 'GP'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < 16; i++) {
    out += chars[bytes[i] % chars.length];
    if (i === 3 || i === 7 || i === 11) out += '-';
  }
  return `${prefix}-${out}`;
}

export function darkenHex(hex: string, amount = 0.2): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export function applyThemeToDocument(theme: ThemeSettings): void {
  const root = document.documentElement;
  root.style.setProperty('--pri2', theme.c);
  root.style.setProperty('--pri', darkenHex(theme.c, 0.22));
  root.style.setProperty('--acc', theme.a);
  root.style.fontSize = `${theme.fs}px`;
  if (theme.dark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function scheduleDaysText(days: number[]): string {
  if (!days || days.length === 0) return 'ไม่ได้เลือกวัน';
  if (days.length === 7) return 'ทุกวัน';
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.join(',') === '1,2,3,4,5') return 'จันทร์-ศุกร์';
  if (sorted.join(',') === '0,6') return 'เสาร์-อาทิตย์';
  return sorted.map((d) => DAY_LABELS[d]).join(', ');
}

export function computeEndTime(rule: ScheduleRule): string {
  const [h, m] = rule.start.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '--:--';
  const durSec = rule.unit === 'min' ? rule.dur * 60 : rule.dur;
  const totalSec = (h * 3600 + m * 60 + durSec) % 86400;
  const eh = Math.floor(totalSec / 3600);
  const em = Math.floor((totalSec % 3600) / 60);
  const es = totalSec % 60;
  return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}${es > 0 ? `:${String(es).padStart(2, '0')}` : ''}`;
}

export function isScheduleActiveNow(rule: ScheduleRule, now = new Date()): boolean {
  if (!rule.enabled || !rule.days.includes(now.getDay())) return false;
  const [h, m] = rule.start.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return false;
  const startSec = h * 3600 + m * 60;
  const durSec = rule.unit === 'min' ? rule.dur * 60 : rule.dur;
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  return nowSec >= startSec && nowSec < startSec + durSec;
}

export function evaluateRelayState(relay: RelayConfig, latest?: SensorReading, prevOn = false): boolean {
  if (relay.mode === 'MANUAL') {
    if (!relay.timer) return relay.manual;
    const now = new Date();
    return relay.sched.some((r) => isScheduleActiveNow(r, now));
  }
  if (!latest) return prevOn;
  const val = latest[relay.auto.sensor];
  if (relay.auto.op === '>') {
    if (val >= relay.auto.onVal) return true;
    if (val <= relay.auto.offVal) return false;
    return prevOn;
  } else {
    if (val <= relay.auto.onVal) return true;
    if (val >= relay.auto.offVal) return false;
    return prevOn;
  }
}

export function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: 'ยังไม่ระบุ', color: '#94a3b8' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score: 20, label: 'อ่อนมาก', color: '#dc2626' };
  if (score === 2) return { score: 45, label: 'พอใช้', color: '#d97706' };
  if (score === 3) return { score: 70, label: 'ดี', color: '#16a34a' };
  return { score: 100, label: 'ปลอดภัยสูง', color: '#0f766e' };
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildDeviceCsv(device: Device): string {
  const header = 'วันที่-เวลา,โรงเรือน,อุณหภูมิ (°C),ความชื้น (%RH),ความเข้มแสง (lux),สัญญาณ WiFi (dBm),สถานะรีเลย์ (CH0-CH7)';
  const rows = device.history.map((h) =>
    [
      `"${formatThaiDateTime(h.ts)}"`,
      `"${device.name.replace(/"/g, '""')}"`,
      h.temp.toFixed(1),
      h.hum.toFixed(1),
      Math.round(h.lux),
      h.rssi,
      `'${h.relay}`,
    ].join(',')
  );
  // Prepend UTF-8 BOM for clean Thai rendering in Excel
  return '\uFEFF' + [header, ...rows].join('\n');
}

export function buildAllDevicesCsv(devices: Device[]): string {
  const header = 'วันที่-เวลา,โรงเรือน,จังหวัด,อุณหภูมิ (°C),ความชื้น (%RH),ความเข้มแสง (lux),สัญญาณ WiFi (dBm),สถานะรีเลย์ (CH0-CH7)';
  const rows: string[] = [];
  devices.forEach((d) => {
    d.history.forEach((h) => {
      rows.push(
        [
          `"${formatThaiDateTime(h.ts)}"`,
          `"${d.name.replace(/"/g, '""')}"`,
          `"${d.location.province}"`,
          h.temp.toFixed(1),
          h.hum.toFixed(1),
          Math.round(h.lux),
          h.rssi,
          `'${h.relay}`,
        ].join(',')
      );
    });
  });
  return '\uFEFF' + [header, ...rows].join('\n');
}
