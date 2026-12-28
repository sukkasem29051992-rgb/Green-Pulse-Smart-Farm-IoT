import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import type { UserAccount } from '../types';
import { getPasswordStrength } from '../lib/helpers';

function StrengthMeter({ password }: { password: string }) {
  const info = getPasswordStrength(password);
  return (
    <div className="mt-1.5">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--track)]">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${info.score}%`, backgroundColor: info.color }}
        />
      </div>
      <p className="mt-1 text-[11px]" style={{ color: info.color }}>
        ความปลอดภัยรหัสผ่าน: {info.label}
      </p>
    </div>
  );
}

interface ResetPasswordPageProps {
  users: UserAccount[];
  adminUsername: string;
  initialTarget?: string;
  onUpdatePassword: (username: string, nextPassword: string) => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

export function ResetPasswordPage({
  users,
  adminUsername,
  initialTarget,
  onUpdatePassword,
  onToast,
}: ResetPasswordPageProps) {
  const [target, setTarget] = useState(initialTarget || users[0]?.username || '');
  const [adminPw, setAdminPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  useEffect(() => {
    if (initialTarget) setTarget(initialTarget);
  }, [initialTarget]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const admin = users.find((u) => u.username === adminUsername);
    if (!admin || admin.password !== adminPw) {
      onToast('รหัสผ่านปัจจุบันของ Admin ไม่ถูกต้อง', 'err');
      return;
    }
    if (nextPw.length < 6) {
      onToast('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร', 'err');
      return;
    }
    if (nextPw !== confirmPw) {
      onToast('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน', 'err');
      return;
    }
    onUpdatePassword(target, nextPw);
    setAdminPw('');
    setNextPw('');
    setConfirmPw('');
    onToast(`รีเซ็ตรหัสผ่านของ "${target}" เรียบร้อย`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto max-w-lg rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"
    >
      <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
        <KeyRound className="h-4 w-4 text-[var(--pri2)]" />
        ตั้งค่า / รีเซ็ตรหัสผ่านผู้ใช้งาน
      </h3>
      <p className="mt-1 text-xs text-[var(--muted)]">
        ยืนยันด้วยรหัสผ่านปัจจุบันของ Admin ก่อนเปลี่ยนรหัสให้บัญชีอื่น
      </p>

      <div className="mt-5 space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs text-[var(--muted)]">บัญชีที่ต้องการตั้งรหัส</span>
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
          >
            {users.map((u) => (
              <option key={u.username} value={u.username}>
                {u.username} — {u.displayName} ({u.role})
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs text-[var(--muted)]">
            รหัสผ่านปัจจุบันของ Admin
          </span>
          <input
            type="password"
            value={adminPw}
            onChange={(e) => setAdminPw(e.target.value)}
            placeholder="กรอกรหัสผ่านของ Admin เพื่อยืนยัน"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
          />
        </label>

        <div>
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--muted)]">รหัสผ่านใหม่ (≥ 6 ตัว)</span>
            <input
              type="password"
              value={nextPw}
              onChange={(e) => setNextPw(e.target.value)}
              placeholder="กรอกรหัสผ่านใหม่"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            />
          </label>
          <StrengthMeter password={nextPw} />
        </div>

        <label className="block">
          <span className="mb-1 block text-xs text-[var(--muted)]">ยืนยันรหัสผ่านใหม่</span>
          <input
            type="password"
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
          />
        </label>

        <button
          type="submit"
          className="w-full rounded-lg bg-[var(--pri2)] py-2.5 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
        >
          บันทึกรหัสผ่านใหม่
        </button>
      </div>
    </form>
  );
}

interface MyPasswordPageProps {
  currentUser: UserAccount;
  onUpdatePassword: (username: string, nextPassword: string) => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

export function MyPasswordPage({
  currentUser,
  onUpdatePassword,
  onToast,
}: MyPasswordPageProps) {
  const [oldPw, setOldPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (oldPw !== currentUser.password) {
      onToast('รหัสผ่านปัจจุบันไม่ถูกต้อง', 'err');
      return;
    }
    if (nextPw.length < 6) {
      onToast('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร', 'err');
      return;
    }
    if (nextPw !== confirmPw) {
      onToast('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน', 'err');
      return;
    }
    onUpdatePassword(currentUser.username, nextPw);
    setOldPw('');
    setNextPw('');
    setConfirmPw('');
    onToast('เปลี่ยนรหัสผ่านของคุณเรียบร้อย');
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto max-w-lg rounded-xl border border-[var(--border)] bg-[var(--card)] p-6"
    >
      <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text)]">
        <ShieldCheck className="h-4 w-4 text-[var(--pri2)]" />
        เปลี่ยนรหัสผ่านของฉัน
      </h3>
      <p className="mt-1 text-xs text-[var(--muted)]">
        บัญชี: <strong className="text-[var(--text)]">{currentUser.username}</strong> ({currentUser.displayName})
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">รหัสผ่านปัจจุบัน</label>
          <div className="flex gap-2">
            <input
              type={showOld ? 'text' : 'password'}
              value={oldPw}
              onChange={(e) => setOldPw(e.target.value)}
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            />
            <button
              type="button"
              onClick={() => setShowOld((v) => !v)}
              className="flex w-10 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--track)] cursor-pointer"
              aria-label="แสดงหรือซ่อนรหัสผ่านปัจจุบัน"
            >
              {showOld ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">
            รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)
          </label>
          <div className="flex gap-2">
            <input
              type={showNew ? 'text' : 'password'}
              value={nextPw}
              onChange={(e) => setNextPw(e.target.value)}
              className="flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            />
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              className="flex w-10 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--track)] cursor-pointer"
              aria-label="แสดงหรือซ่อนรหัสผ่านใหม่"
            >
              {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <StrengthMeter password={nextPw} />
        </div>

        <label className="block">
          <span className="mb-1 block text-xs text-[var(--muted)]">ยืนยันรหัสผ่านใหม่</span>
          <input
            type={showNew ? 'text' : 'password'}
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
          />
        </label>

        <button
          type="submit"
          className="w-full rounded-lg bg-[var(--pri2)] py-2.5 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
        >
          บันทึกรหัสผ่านใหม่
        </button>
      </div>
    </form>
  );
}
