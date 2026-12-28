import { DEFAULT_THEME } from '../constants';
import type { AppState, Device, RelayConfig, SensorReading } from '../types';
import { generateToken } from './helpers';

export function createDefaultRelays(): RelayConfig[] {
  return [
    {
      ch: 0,
      gpio: 25,
      name: 'ปั๊มน้ำหยด',
      kind: 'pump',
      mode: 'MANUAL',
      manual: false,
      timer: true,
      sched: [
        { id: 's1', start: '07:00', dur: 15, unit: 'min', days: [1, 2, 3, 4, 5, 6, 0], enabled: true },
        { id: 's2', start: '16:30', dur: 10, unit: 'min', days: [1, 2, 3, 4, 5, 6, 0], enabled: true },
      ],
      auto: { sensor: 'hum', op: '<', onVal: 45, offVal: 65 },
    },
    {
      ch: 1,
      gpio: 26,
      name: 'พัดลมระบายอากาศ',
      kind: 'fan',
      mode: 'AUTO',
      manual: false,
      timer: false,
      sched: [],
      auto: { sensor: 'temp', op: '>', onVal: 32, offVal: 29 },
    },
    {
      ch: 2,
      gpio: 27,
      name: 'ไฟเสริมแสงพืช',
      kind: 'light',
      mode: 'MANUAL',
      manual: true,
      timer: false,
      sched: [
        { id: 's3', start: '17:30', dur: 120, unit: 'min', days: [1, 2, 3, 4, 5], enabled: true },
      ],
      auto: { sensor: 'lux', op: '<', onVal: 3500, offVal: 12000 },
    },
    {
      ch: 3,
      gpio: 14,
      name: 'ระบบพ่นหมอก',
      kind: 'mist',
      mode: 'AUTO',
      manual: false,
      timer: false,
      sched: [],
      auto: { sensor: 'temp', op: '>', onVal: 34, offVal: 30 },
    },
    {
      ch: 4,
      gpio: 12,
      name: 'อุปกรณ์เสริม 1',
      kind: 'aux',
      mode: 'MANUAL',
      manual: false,
      timer: false,
      sched: [],
      auto: { sensor: 'temp', op: '>', onVal: 32, offVal: 29 },
    },
    {
      ch: 5,
      gpio: 13,
      name: 'อุปกรณ์เสริม 2',
      kind: 'aux',
      mode: 'MANUAL',
      manual: false,
      timer: false,
      sched: [],
      auto: { sensor: 'hum', op: '<', onVal: 45, offVal: 65 },
    },
    {
      ch: 6,
      gpio: 32,
      name: 'อุปกรณ์เสริม 3',
      kind: 'aux',
      mode: 'MANUAL',
      manual: false,
      timer: false,
      sched: [],
      auto: { sensor: 'lux', op: '<', onVal: 3500, offVal: 12000 },
    },
    {
      ch: 7,
      gpio: 33,
      name: 'อุปกรณ์เสริม 4',
      kind: 'aux',
      mode: 'MANUAL',
      manual: false,
      timer: false,
      sched: [],
      auto: { sensor: 'temp', op: '<', onVal: 19, offVal: 23 },
    },
  ];
}

function generateHistory(
  baseTemp: number,
  baseHum: number,
  baseLux: number,
  baseRssi: number,
  endTs: number,
  relayMask: string
): SensorReading[] {
  const list: SensorReading[] = [];
  for (let i = 59; i >= 0; i--) {
    const wave = Math.sin(i * 0.24) * 1.4;
    const wave2 = Math.cos(i * 0.18) * 3.5;
    const jitter = ((i * 37) % 10 - 5) * 0.14;
    const temp = Number((baseTemp + wave + jitter).toFixed(1));
    const hum = Number(Math.max(25, Math.min(96, baseHum - wave * 1.8 + wave2 + jitter * 2)).toFixed(1));
    const lux = Math.max(80, Math.round(baseLux + Math.sin(i * 0.15) * baseLux * 0.18 + ((i * 53) % 700 - 350)));
    const rssi = Math.round(baseRssi + ((i * 19) % 7 - 3));
    list.push({
      ts: endTs - i * 60_000,
      temp,
      hum,
      lux,
      rssi,
      relay: relayMask,
    });
  }
  return list;
}

export function createInitialState(): AppState {
  const now = Date.now();

  const devices: Device[] = [
    {
      id: 'gh-buriram-01',
      name: 'โรงเรือน A — ผักสลัดไฮโดรโปนิกส์',
      crop: 'กรีนโอ๊ค / เรดโอ๊ค',
      token: 'SF-BRM8-4K2P-9X7L',
      color: '#5b8a4e',
      owner: 'user',
      online: true,
      rssi: -58,
      lastSeen: now - 4_000,
      cmdSyncCount: 148,
      location: {
        place: 'ศูนย์เกษตรอัจฉริยะ บุรีรัมย์',
        lat: 14.993,
        lng: 103.1029,
        region: 'ภาคตะวันออกเฉียงเหนือ',
        province: 'บุรีรัมย์',
      },
      relays: createDefaultRelays(),
      history: generateHistory(29.4, 62.5, 11400, -58, now - 4_000, '01100000'),
    },
    {
      id: 'gh-chiangmai-02',
      name: 'โรงเรือน B — เมล่อนญี่ปุ่น',
      crop: 'เมล่อนคราวน์',
      token: 'SF-CNX3-7H9Q-2M5W',
      color: '#0f766e',
      owner: 'admin',
      online: true,
      rssi: -64,
      lastSeen: now - 8_000,
      cmdSyncCount: 112,
      location: {
        place: 'แปลงทดลองแม่ริม เชียงใหม่',
        lat: 18.9135,
        lng: 98.9478,
        region: 'ภาคเหนือ',
        province: 'เชียงใหม่',
      },
      relays: createDefaultRelays().map((r) =>
        r.ch === 1 ? { ...r, name: 'พัดลมดูดความชื้น', mode: 'MANUAL', manual: true } : r
      ),
      history: generateHistory(26.8, 68.2, 8900, -64, now - 8_000, '01000000'),
    },
    {
      id: 'gh-nakhonpathom-03',
      name: 'โรงเรือน C — มะเขือเทศเชอร์รี',
      crop: 'มะเขือเทศโซลาริโน',
      token: 'SF-NPT5-1V6R-8D4J',
      color: '#c2410c',
      owner: 'admin',
      online: true,
      rssi: -79,
      lastSeen: now - 16_000,
      cmdSyncCount: 86,
      location: {
        place: 'ฟาร์มสาธิตกำแพงแสน',
        lat: 14.0185,
        lng: 99.9746,
        region: 'ภาคกลาง',
        province: 'นครปฐม',
      },
      relays: createDefaultRelays().map((r) =>
        r.ch === 3 ? { ...r, mode: 'MANUAL', manual: true } : r
      ),
      history: generateHistory(35.2, 48.0, 28500, -79, now - 16_000, '01110000'),
    },
    {
      id: 'gh-chonburi-04',
      name: 'โรงเรือน D — กล้าไม้เศรษฐกิจ',
      crop: 'ต้นกล้ายางนา / ผักหวาน',
      token: 'SF-CBI9-6T2N-5F8K',
      color: '#1d6fc2',
      owner: 'user',
      online: false,
      rssi: -88,
      lastSeen: now - 25 * 60_000,
      cmdSyncCount: 41,
      location: {
        place: 'สถานีเพาะชำบางละมุง',
        lat: 12.9781,
        lng: 100.9235,
        region: 'ภาคตะวันออก',
        province: 'ชลบุรี',
      },
      relays: createDefaultRelays().map((r) => ({ ...r, manual: false, mode: 'MANUAL', timer: false })),
      history: generateHistory(30.8, 76.4, 5200, -88, now - 25 * 60_000, '00000000'),
    },
    {
      id: 'gh-surat-05',
      name: 'โรงเรือน E — วานิลลาออร์แกนิก',
      crop: 'วานิลลาทาฮิติ',
      token: 'SF-URT2-8C4Z-3P1Y',
      color: '#6d4db8',
      owner: 'admin',
      online: true,
      rssi: -61,
      lastSeen: now - 6_000,
      cmdSyncCount: 94,
      location: {
        place: 'สวนเรียนรู้พุนพิน สุราษฎร์ธานี',
        lat: 9.1082,
        lng: 99.2286,
        region: 'ภาคใต้',
        province: 'สุราษฎร์ธานี',
      },
      relays: createDefaultRelays().map((r) =>
        r.ch === 0 ? { ...r, mode: 'AUTO', timer: false } : r
      ),
      history: generateHistory(28.5, 81.2, 4100, -61, now - 6_000, '10100000'),
    },
  ];

  return {
    devices,
    users: [
      {
        username: 'admin',
        displayName: 'ผู้ดูแลระบบหลัก',
        password: 'admin123',
        role: 'admin',
        maxDevices: 50,
        deviceIds: devices.map((d) => d.id),
        createdAt: now - 86_400_000 * 30,
      },
      {
        username: 'user',
        displayName: 'ผู้ดูแลแปลงประจำวัน',
        password: 'user123',
        role: 'user',
        maxDevices: 2,
        deviceIds: ['gh-buriram-01', 'gh-chonburi-04'],
        createdAt: now - 86_400_000 * 12,
      },
    ],
    backupLogs: [
      {
        id: 'bk-1',
        ts: now - 86_400_000 * 2,
        deviceName: 'โรงเรือน A — ผักสลัดไฮโดรโปนิกส์',
        action: 'CSV',
        rows: 60,
        by: 'admin',
      },
      {
        id: 'bk-2',
        ts: now - 86_400_000 * 5,
        deviceName: 'ทุกโรงเรือน (5 แห่ง)',
        action: 'JSON',
        rows: 300,
        by: 'admin',
      },
    ],
    theme: { ...DEFAULT_THEME },
  };
}

export function createNewDevice(
  partial: Pick<Device, 'name' | 'crop' | 'color' | 'owner' | 'location'>
): Device {
  const now = Date.now();
  return {
    id: `gh-${now.toString(36)}`,
    name: partial.name,
    crop: partial.crop,
    token: generateToken('SF'),
    color: partial.color,
    owner: partial.owner,
    online: true,
    rssi: -62,
    lastSeen: now,
    cmdSyncCount: 1,
    location: partial.location,
    relays: createDefaultRelays(),
    history: generateHistory(29.0, 60.0, 9500, -62, now, '00000000'),
  };
}
