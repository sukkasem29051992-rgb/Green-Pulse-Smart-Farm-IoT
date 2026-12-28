import React, { useState } from 'react';
import { Eye, EyeOff, LogIn, Palette } from 'lucide-react';
import type { UserAccount } from '../types';

interface LoginViewProps {
  users: UserAccount[];
  onLogin: (user: UserAccount) => void;
  onOpenTheme: () => void;
}

export function LoginView({ users, onLogin, onOpenTheme }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const found = users.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase()
    );
    if (!found || found.password !== password) {
      setError('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      return;
    }
    onLogin(found);
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[var(--bg)] px-6 py-12">
      {/* Blurred faded greenhouse background */}
      <img
        src="/src/assets/images/smart_greenhouse_hero_1797666958268.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full scale-[1.02] object-cover opacity-75 blur-[2px] dark:opacity-55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[var(--bg)]/25"
      />
      {/* Login form */}
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)]/95 p-8 shadow-lg backdrop-blur-sm">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/t_354af064.png"
              alt="GreenPulse Logo"
              className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-sm"
            />
            <div className="leading-tight">
              <span className="block text-xl font-bold tracking-tight text-[var(--text)]">
                GreenPulse
              </span>
              <span className="block text-[11px] font-medium text-[var(--muted)]">
                Smart Farm IoT
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenTheme}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
          >
            <Palette className="h-3.5 w-3.5" />
            สีธีม
          </button>
        </div>

        <h2 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
          เข้าสู่ระบบ
        </h2>
        <p className="mt-1.5 text-sm text-[var(--muted)]">
          กรอกบัญชีผู้ใช้ของคุณเพื่อเข้าสู่ระบบจัดการโรงเรือนอัจฉริยะ
        </p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div>
            <label
              htmlFor="login-user"
              className="mb-1.5 block text-xs font-medium text-[var(--muted)]"
            >
              ชื่อผู้ใช้
            </label>
            <input
              id="login-user"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="กรอกชื่อผู้ใช้"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--pri2)]"
            />
          </div>

          <div>
            <label
              htmlFor="login-pass"
              className="mb-1.5 block text-xs font-medium text-[var(--muted)]"
            >
              รหัสผ่าน
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id="login-pass"
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm text-[var(--text)] outline-none transition-colors focus:border-[var(--pri2)]"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="flex w-12 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--card)] text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
                aria-label={showPw ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
              >
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--pri2)] px-4 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            เข้าสู่ระบบ
          </button>
        </form>
      </div>
    </div>
  );
}
