import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { DEVICE_COLORS, PROVINCES_BY_REGION, REGIONS } from '../constants';
import type { Device, PageId, RegionName, Role, UserAccount } from '../types';
import { formatLux, generateToken } from '../lib/helpers';
import { createNewDevice } from '../lib/seed';
import { Modal } from './Modal';

interface DevicesPageProps {
  devices: Device[];
  users: UserAccount[];
  role: Role;
  currentUsername: string;
  onAddDevice: (device: Device) => void;
  onUpdateDevice: (deviceId: string, patch: Partial<Device>) => void;
  onDeleteDevice: (deviceId: string) => void;
  onOpenDevice: (deviceId: string, page: PageId) => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

interface FormState {
  id?: string;
  name: string;
  crop: string;
  color: string;
  owner: string;
  place: string;
  region: RegionName;
  province: string;
  lat: string;
  lng: string;
}

export function DevicesPage({
  devices,
  users,
  role,
  currentUsername,
  onAddDevice,
  onUpdateDevice,
  onDeleteDevice,
  onOpenDevice,
  onToast,
}: DevicesPageProps) {
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Device | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({
    name: '',
    crop: '',
    color: DEVICE_COLORS[0],
    owner: currentUsername,
    place: '',
    region: 'ภาคกลาง',
    province: 'กรุงเทพมหานคร',
    lat: '13.7563',
    lng: '100.5018',
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.crop.toLowerCase().includes(q) ||
        d.location.province.toLowerCase().includes(q) ||
        d.location.place.toLowerCase().includes(q)
    );
  }, [devices, query]);

  const openCreate = () => {
    setForm({
      name: '',
      crop: '',
      color: DEVICE_COLORS[devices.length % DEVICE_COLORS.length],
      owner: currentUsername,
      place: '',
      region: 'ภาคตะวันออกเฉียงเหนือ',
      province: 'บุรีรัมย์',
      lat: '14.9930',
      lng: '103.1029',
    });
    setModalOpen(true);
  };

  const openEdit = (d: Device) => {
    setForm({
      id: d.id,
      name: d.name,
      crop: d.crop,
      color: d.color,
      owner: d.owner,
      place: d.location.place,
      region: d.location.region,
      province: d.location.province,
      lat: String(d.location.lat),
      lng: String(d.location.lng),
    });
    setModalOpen(true);
  };

  const handleSave = () => {
    if (!form.name.trim()) {
      onToast('กรุณากรอกชื่อโรงเรือน', 'err');
      return;
    }
    const lat = Number(form.lat);
    const lng = Number(form.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      onToast('พิกัดละติจูด/ลองจิจูดไม่ถูกต้อง', 'err');
      return;
    }

    const location = {
      place: form.place.trim() || form.name.trim(),
      region: form.region,
      province: form.province,
      lat,
      lng,
    };

    if (form.id) {
      onUpdateDevice(form.id, {
        name: form.name.trim(),
        crop: form.crop.trim() || 'พืชผักทั่วไป',
        color: form.color,
        owner: form.owner,
        location,
      });
      onToast('อัปเดตข้อมูลโรงเรือนเรียบร้อย');
    } else {
      const created = createNewDevice({
        name: form.name.trim(),
        crop: form.crop.trim() || 'พืชผักทั่วไป',
        color: form.color,
        owner: form.owner,
        location,
      });
      onAddDevice(created);
      onToast(`เพิ่ม "${created.name}" เรียบร้อย`);
    }
    setModalOpen(false);
  };

  const handleCopyToken = (d: Device) => {
    navigator.clipboard?.writeText(d.token).catch(() => {});
    setCopiedId(d.id);
    onToast(`คัดลอก Token ของ "${d.name}" แล้ว`, 'info');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleRegenToken = (d: Device) => {
    const next = generateToken('SF');
    onUpdateDevice(d.id, { token: next });
    onToast(`สร้าง Token ใหม่ให้ "${d.name}" แล้ว`, 'info');
  };

  const provinceOptions = PROVINCES_BY_REGION[form.region] || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อโรงเรือน, พืช, จังหวัด..."
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] py-2 pl-9 pr-3 text-sm text-[var(--text)] outline-none focus:border-[var(--pri2)]"
          />
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--pri2)] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          เพิ่มโรงเรือนใหม่
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-10 text-center">
          <p className="text-sm font-medium text-[var(--text)]">ไม่พบรายการโรงเรือน</p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            กดปุ่ม "เพิ่มโรงเรือนใหม่" เพื่อเริ่มเพิ่มอุปกรณ์เข้าระบบ
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((d) => {
            const latest = d.history[d.history.length - 1];
            return (
              <div
                key={d.id}
                className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: d.color }}
                      />
                      <h4 className="truncate text-xs font-semibold text-[var(--text)]">
                        {d.name}
                      </h4>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--muted)]">
                      {d.crop} · {d.location.province} · ผู้ดูแล: {d.owner}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(d)}
                      className="rounded-lg p-1 text-[var(--muted)] hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
                      aria-label="แก้ไขโรงเรือน"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    {role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(d)}
                        className="rounded-lg p-1 text-[var(--muted)] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                        aria-label="ลบโรงเรือน"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Token row */}
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-[var(--track)] px-2.5 py-1.5 text-[11px]">
                  <span className="inline-flex min-w-0 items-center gap-1 font-mono-num text-[var(--text)]">
                    <KeyRound className="h-3 w-3 shrink-0 text-[var(--muted)]" />
                    <span className="truncate">{d.token}</span>
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyToken(d)}
                      className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      title="คัดลอก Token"
                    >
                      {copiedId === d.id ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRegenToken(d)}
                      className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      title="สร้าง Token ใหม่"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Quick metrics */}
                <div className="mt-2 flex items-center justify-between border-b border-[var(--border)] pb-2 text-[11px] text-[var(--muted)]">
                  <span className={d.online ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                    {d.online ? 'ออนไลน์' : 'ยังไม่เชื่อมต่อ'}
                  </span>
                  <span className="font-mono-num">
                    {d.online && latest
                      ? `${latest.temp.toFixed(1)}°C · ${latest.hum.toFixed(1)}% · ${formatLux(latest.lux)} lux`
                      : '--°C · --% · -- lux'}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenDevice(d.id, 'dash')}
                    className="flex-1 rounded-lg bg-[var(--pri2)] px-2 py-1 text-[11px] font-medium text-white hover:opacity-90 cursor-pointer"
                  >
                    แดชบอร์ด
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDevice(d.id, 'control')}
                    className="flex-1 rounded-lg border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--track)] cursor-pointer"
                  >
                    รีเลย์
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDevice(d.id, 'map')}
                    className="flex-1 rounded-lg border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--track)] cursor-pointer"
                  >
                    พิกัด
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        title={form.id ? 'แก้ไขข้อมูลโรงเรือน' : 'เพิ่มโรงเรือนใหม่'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--muted)] hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-[var(--pri2)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
            >
              บันทึก
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--muted)]">ชื่อโรงเรือน</span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="เช่น โรงเรือน F — สตรอว์เบอร์รี"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">พืชที่ปลูก</span>
              <input
                type="text"
                value={form.crop}
                onChange={(e) => setForm({ ...form, crop: e.target.value })}
                placeholder="เช่น กรีนโอ๊ค / เมล่อน"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">ผู้ดูแล</span>
              <select
                value={form.owner}
                disabled={role !== 'admin'}
                onChange={(e) => setForm({ ...form, owner: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)] disabled:opacity-70"
              >
                {users.map((u) => (
                  <option key={u.username} value={u.username}>
                    {u.username} ({u.role})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--muted)]">สถานที่ตั้ง</span>
            <input
              type="text"
              value={form.place}
              onChange={(e) => setForm({ ...form, place: e.target.value })}
              placeholder="เช่น แปลงสาธิตเกษตรอัจฉริยะ"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">ภูมิภาค</span>
              <select
                value={form.region}
                onChange={(e) => {
                  const r = e.target.value as RegionName;
                  setForm({
                    ...form,
                    region: r,
                    province: PROVINCES_BY_REGION[r]?.[0] ?? form.province,
                  });
                }}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none focus:border-[var(--pri2)]"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">จังหวัด</span>
              <select
                value={form.province}
                onChange={(e) => setForm({ ...form, province: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none focus:border-[var(--pri2)]"
              >
                {provinceOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">ละติจูด</span>
              <input
                type="number"
                step="any"
                value={form.lat}
                onChange={(e) => setForm({ ...form, lat: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono-num text-sm outline-none focus:border-[var(--pri2)]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">ลองจิจูด</span>
              <input
                type="number"
                step="any"
                value={form.lng}
                onChange={(e) => setForm({ ...form, lng: e.target.value })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono-num text-sm outline-none focus:border-[var(--pri2)]"
              />
            </label>
          </div>
          <div>
            <span className="mb-1.5 block text-xs text-[var(--muted)]">สีสัญลักษณ์หมุด</span>
            <div className="flex flex-wrap gap-2">
              {DEVICE_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setForm({ ...form, color: hex })}
                  className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                    form.color === hex ? 'scale-110 ring-2 ring-[var(--text)] ring-offset-2 ring-offset-[var(--card)]' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`เลือกสี ${hex}`}
                />
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        open={Boolean(confirmDelete)}
        title="ยืนยันการลบโรงเรือน"
        onClose={() => setConfirmDelete(null)}
        maxWidthClass="max-w-sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmDelete(null)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--muted)] hover:bg-[var(--track)] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmDelete) {
                  onDeleteDevice(confirmDelete.id);
                  onToast(`ลบ "${confirmDelete.name}" เรียบร้อย`, 'info');
                }
                setConfirmDelete(null);
              }}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
            >
              ลบโรงเรือน
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--text)]">
          ต้องการลบโรงเรือน <strong>{confirmDelete?.name}</strong> และประวัติข้อมูลทั้งหมดใช่หรือไม่?
        </p>
      </Modal>
    </div>
  );
}
