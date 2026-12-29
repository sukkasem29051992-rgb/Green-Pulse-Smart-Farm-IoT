import type { RegionName, ThemePreset, ThemeSettings } from './types';

export const THEME_PRESETS: ThemePreset[] = [
  { k: 'eco', n: 'Eco-Tech เอิร์ธโทน', c: '#5b8a4e', a: '#8fb154' },
  { k: 'sage', n: 'เขียวเซจ', c: '#5f8469', a: '#b0a171' },
  { k: 'moss', n: 'เขียวมอส', c: '#4f6c36', a: '#b99c62' },
  { k: 'forest', n: 'เขียวป่า', c: '#15803d', a: '#0d9488' },
  { k: 'ocean', n: 'ฟ้าทะเล', c: '#1d6fc2', a: '#0891b2' },
  { k: 'teal', n: 'เขียวมรกต', c: '#0f766e', a: '#06b6d4' },
  { k: 'lavender', n: 'ม่วงลาเวนเดอร์', c: '#6d4db8', a: '#c026d3' },
  { k: 'sunset', n: 'ส้มพระอาทิตย์', c: '#c2410c', a: '#d97706' },
  { k: 'sakura', n: 'ชมพูซากุระ', c: '#be185d', a: '#f43f5e' },
  { k: 'earth', n: 'น้ำตาลดิน', c: '#785a4f', a: '#a88958' },
  { k: 'slate', n: 'เทาสเลท', c: '#475569', a: '#0ea5e9' },
  { k: 'indigo', n: 'น้ำเงินคราม', c: '#3730a3', a: '#2563eb' },
  { k: 'olive', n: 'เขียวมะกอก', c: '#658328', a: '#a1a91f' },
];

export const DEFAULT_THEME: ThemeSettings = {
  k: 'eco',
  c: '#5b8a4e',
  a: '#8fb154',
  dark: false,
  fs: 15,
};

export const DEVICE_COLORS = [
  '#5b8a4e',
  '#15803d',
  '#0f766e',
  '#1d6fc2',
  '#6d4db8',
  '#c2410c',
  '#b45309',
  '#be185d',
  '#475569',
  '#785a4f',
];

export const GPIO_MAP = [25, 26, 27, 14, 12, 13, 32, 33];

export const DAY_LABELS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

export const REGIONS: RegionName[] = [
  'ภาคเหนือ',
  'ภาคตะวันออกเฉียงเหนือ',
  'ภาคกลาง',
  'ภาคตะวันออก',
  'ภาคตะวันตก',
  'ภาคใต้',
];

export const PROVINCES_BY_REGION: Record<RegionName, string[]> = {
  ภาคเหนือ: ['เชียงใหม่', 'เชียงราย', 'ลำพูน', 'ลำปาง', 'น่าน', 'แพร่', 'พะเยา', 'แม่ฮ่องสอน', 'อุตรดิตถ์'],
  ภาคตะวันออกเฉียงเหนือ: ['บุรีรัมย์', 'ขอนแก่น', 'นครราชสีมา', 'อุบลราชธานี', 'อุดรธานี', 'สุรินทร์', 'ศรีสะเกษ', 'ร้อยเอ็ด', 'มหาสารคาม'],
  ภาคกลาง: ['กรุงเทพมหานคร', 'นนทบุรี', 'ปทุมธานี', 'พระนครศรีอยุธยา', 'นครปฐม', 'ลพบุรี', 'สระบุรี', 'สุพรรณบุรี', 'พิษณุโลก'],
  ภาคตะวันออก: ['ชลบุรี', 'ระยอง', 'จันทบุรี', 'ตราด', 'ฉะเชิงเทรา', 'ปราจีนบุรี', 'สระแก้ว'],
  ภาคตะวันตก: ['กาญจนบุรี', 'ราชบุรี', 'เพชรบุรี', 'ประจวบคีรีขันธ์', 'ตาก'],
  ภาคใต้: ['สุราษฎร์ธานี', 'นครศรีธรรมราช', 'สงขลา', 'ภูเก็ต', 'กระบี่', 'เชียงราย', 'ชุมพร', 'ตรัง', 'พัทลุง'].filter((v, i, a) => v !== 'เชียงราย' && a.indexOf(v) === i),
};

export const ALL_PROVINCES = Array.from(
  new Set(Object.values(PROVINCES_BY_REGION).flat())
).sort((a, b) => a.localeCompare(b, 'th'));

export const STORAGE_KEY = 'smartfarm_workspace_v2';
export const SESSION_KEY = 'smartfarm_session_v1';
