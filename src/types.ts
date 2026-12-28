export type Role = 'admin' | 'user';

export type PageId =
  | 'overview'
  | 'dash'
  | 'control'
  | 'map'
  | 'conn'
  | 'ubackup'
  | 'devices'
  | 'users'
  | 'backup'
  | 'password'
  | 'mypw';

export type SensorKey = 'temp' | 'hum' | 'lux';

export type RelayMode = 'MANUAL' | 'AUTO';

export type RegionName =
  | 'ภาคเหนือ'
  | 'ภาคตะวันออกเฉียงเหนือ'
  | 'ภาคกลาง'
  | 'ภาคตะวันออก'
  | 'ภาคตะวันตก'
  | 'ภาคใต้';

export interface ThemePreset {
  k: string;
  n: string;
  c: string;
  a: string;
}

export interface ThemeSettings {
  k: string;
  c: string;
  a: string;
  dark: boolean;
  fs: number;
}

export interface ScheduleRule {
  id: string;
  start: string; // HH:MM
  dur: number;
  unit: 'sec' | 'min';
  days: number[]; // 0=Sun..6=Sat
  enabled: boolean;
}

export interface AutoRule {
  sensor: SensorKey;
  op: '>' | '<';
  onVal: number;
  offVal: number;
}

export interface RelayConfig {
  ch: number;
  gpio: number;
  name: string;
  kind: 'pump' | 'fan' | 'light' | 'mist' | 'nutrient' | 'valve' | 'shade' | 'aux';
  mode: RelayMode;
  manual: boolean;
  timer: boolean;
  sched: ScheduleRule[];
  auto: AutoRule;
}

export interface SensorReading {
  ts: number;
  temp: number;
  hum: number;
  lux: number;
  rssi: number;
  relay: string; // 8-char e.g. '01100000'
}

export interface DeviceLocation {
  place: string;
  lat: number;
  lng: number;
  region: RegionName;
  province: string;
}

export interface Device {
  id: string;
  name: string;
  crop: string;
  token: string;
  color: string;
  owner: string;
  online: boolean;
  rssi: number;
  lastSeen: number;
  cmdSyncCount: number;
  location: DeviceLocation;
  relays: RelayConfig[];
  history: SensorReading[];
}

export interface UserAccount {
  username: string;
  displayName: string;
  password: string;
  role: Role;
  maxDevices: number;
  mustChange?: boolean;
  deviceIds: string[];
  createdAt: number;
}

export interface BackupLog {
  id: string;
  ts: number;
  deviceName: string;
  action: 'CSV' | 'JSON' | 'CLEAR';
  rows: number;
  by: string;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'ok' | 'err' | 'info';
}

export interface AppState {
  devices: Device[];
  users: UserAccount[];
  backupLogs: BackupLog[];
  theme: ThemeSettings;
}

export interface Session {
  username: string;
  displayName: string;
  role: Role;
  mustChange?: boolean;
}
