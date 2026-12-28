import React, { useState } from 'react';
import { KeyRound, Plus, Trash2, UserPlus } from 'lucide-react';
import type { Device, Role, UserAccount } from '../types';
import { formatThaiDateTime } from '../lib/helpers';
import { Modal } from './Modal';

interface UsersPageProps {
  users: UserAccount[];
  devices: Device[];
  currentUsername: string;
  onAddUser: (user: UserAccount) => void;
  onDeleteUser: (username: string) => void;
  onToggleUserDevice: (username: string, deviceId: string) => void;
  onPickResetUser: (username: string) => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

export function UsersPage({
  users,
  devices,
  currentUsername,
  onAddUser,
  onDeleteUser,
  onToggleUserDevice,
  onPickResetUser,
  onToast,
}: UsersPageProps) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('user');
  const [confirmDelete, setConfirmDelete] = useState<UserAccount | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const u = username.trim();
    if (u.length < 3) {
      onToast('ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร', 'err');
      return;
    }
    if (users.some((x) => x.username.toLowerCase() === u.toLowerCase())) {
      onToast('ชื่อผู้ใช้นี้มีอยู่แล้วในระบบ', 'err');
      return;
    }
    if (password.length < 6) {
      onToast('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร', 'err');
      return;
    }

    onAddUser({
      username: u,
      displayName: displayName.trim() || u,
      password,
      role,
      maxDevices: role === 'admin' ? 50 : 3,
      mustChange: false,
      deviceIds: role === 'admin' ? devices.map((d) => d.id) : [],
      createdAt: Date.now(),
    });
    setUsername('');
    setDisplayName('');
    setPassword('');
    setRole('user');
    onToast(`เพิ่มผู้ใช้ "${u}" เรียบร้อย`);
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5"
      >
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <UserPlus className="h-4 w-4 text-[var(--pri2)]" />
          เพิ่มผู้ใช้งานใหม่
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--muted)]">ชื่อผู้ใช้</span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="เช่น farmer01"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--muted)]">ชื่อแสดงผล</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="เช่น คุณสมชาย"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--muted)]">รหัสผ่าน (≥ 6 ตัว)</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="กำหนดรหัสผ่าน"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--muted)]">สิทธิ์การใช้งาน</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--pri2)]"
            >
              <option value="user">User (ผู้ใช้งานทั่วไป)</option>
              <option value="admin">Admin (ผู้ดูแลระบบ)</option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--pri2)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          เพิ่มผู้ใช้งาน
        </button>
      </form>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h3 className="mb-4 text-sm font-semibold text-[var(--text)]">
          รายชื่อผู้ใช้งานทั้งหมด ({users.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                <th className="pb-2.5 font-medium">ชื่อผู้ใช้</th>
                <th className="pb-2.5 font-medium">สิทธิ์</th>
                <th className="pb-2.5 font-medium">โรงเรือนที่เข้าถึงได้</th>
                <th className="pb-2.5 font-medium">วันที่สร้าง</th>
                <th className="pb-2.5 text-right font-medium">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {users.map((u) => {
                const isSelf = u.username === currentUsername;
                return (
                  <tr key={u.username} className="align-top">
                    <td className="py-3 pr-3">
                      <span className="font-semibold text-[var(--text)]">{u.username}</span>
                      <span className="block text-[11px] text-[var(--muted)]">
                        {u.displayName}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-medium text-[var(--text)]">
                      {u.role === 'admin' ? 'Admin' : 'User'}
                    </td>
                    <td className="py-3 pr-3">
                      {u.role === 'admin' ? (
                        <span className="text-[var(--muted)]">ทุกโรงเรือน ({devices.length})</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {devices.map((d) => {
                            const checked = u.deviceIds.includes(d.id);
                            return (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => onToggleUserDevice(u.username, d.id)}
                                className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                                  checked
                                    ? 'border-[var(--pri2)] bg-[var(--track)] font-medium text-[var(--pri2)]'
                                    : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]'
                                }`}
                              >
                                {d.name.split('—')[0].trim()}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-3 font-mono-num text-[var(--muted)]">
                      {formatThaiDateTime(u.createdAt)}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onPickResetUser(u.username)}
                        className="mr-1.5 inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--track)] cursor-pointer"
                      >
                        <KeyRound className="h-3 w-3" />
                        รีเซ็ตรหัส
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(u)}
                          className="inline-flex items-center rounded-md border border-[var(--border)] p-1 text-[var(--muted)] hover:border-red-300 hover:text-red-600 cursor-pointer"
                          aria-label={`ลบผู้ใช้ ${u.username}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(confirmDelete)}
        title="ยืนยันการลบผู้ใช้"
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
                  onDeleteUser(confirmDelete.username);
                  onToast(`ลบบัญชี "${confirmDelete.username}" เรียบร้อย`, 'info');
                }
                setConfirmDelete(null);
              }}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
            >
              ลบผู้ใช้
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--text)]">
          ต้องการลบบัญชีผู้ใช้ <strong>{confirmDelete?.username}</strong> ใช่หรือไม่?
        </p>
      </Modal>
    </div>
  );
}
