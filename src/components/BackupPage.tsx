import { useState } from 'react';
import { Download, FileJson, FileSpreadsheet, Trash2 } from 'lucide-react';
import type { BackupLog, Device, Role } from '../types';
import {
  buildAllDevicesCsv,
  buildDeviceCsv,
  downloadTextFile,
  formatThaiDateTime,
} from '../lib/helpers';
import { Modal } from './Modal';

interface BackupPageProps {
  devices: Device[];
  logs: BackupLog[];
  role: Role;
  onLogBackup: (log: Omit<BackupLog, 'id' | 'ts'>) => void;
  onClearHistory: (deviceId: string) => void;
  currentUsername: string;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

export function BackupPage({
  devices,
  logs,
  role,
  onLogBackup,
  onClearHistory,
  currentUsername,
  onToast,
}: BackupPageProps) {
  const [confirmClear, setConfirmClear] = useState<Device | null>(null);

  const handleExportDeviceCsv = (device: Device) => {
    const csv = buildDeviceCsv(device);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`greenpulse_${device.id}_${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
    onLogBackup({
      deviceName: device.name,
      action: 'CSV',
      rows: device.history.length,
      by: currentUsername,
    });
    onToast(`ดาวน์โหลด CSV ของ "${device.name}" แล้ว`);
  };

  const handleExportAllCsv = () => {
    const csv = buildAllDevicesCsv(devices);
    const totalRows = devices.reduce((acc, d) => acc + d.history.length, 0);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`greenpulse_all_${stamp}.csv`, csv, 'text/csv;charset=utf-8;');
    onLogBackup({
      deviceName: `ทุกโรงเรือน (${devices.length} แห่ง)`,
      action: 'CSV',
      rows: totalRows,
      by: currentUsername,
    });
    onToast(`ดาวน์โหลดข้อมูลทั้งหมด ${totalRows} รายการแล้ว`);
  };

  const handleExportAllJson = () => {
    const payload = JSON.stringify(
      { exportedAt: new Date().toISOString(), devices },
      null,
      2
    );
    const totalRows = devices.reduce((acc, d) => acc + d.history.length, 0);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`greenpulse_backup_${stamp}.json`, payload, 'application/json');
    onLogBackup({
      deviceName: `ทุกโรงเรือน (${devices.length} แห่ง)`,
      action: 'JSON',
      rows: totalRows,
      by: currentUsername,
    });
    onToast('ส่งออกไฟล์สำรองข้อมูล JSON เรียบร้อย');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text)]">
            สำรองข้อมูลทั้งหมดพร้อมกัน
          </h3>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            ไฟล์ CSV เข้ารหัส UTF-8 พร้อมเปิดใน Microsoft Excel ได้ทันทีโดยภาษาไทยไม่เพี้ยน
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportAllCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--pri2)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            ดาวน์โหลด CSV รวม
          </button>
          <button
            type="button"
            onClick={handleExportAllJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--track)] cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" />
            ส่งออก JSON (พร้อมการตั้งค่า)
          </button>
        </div>
      </div>

      {/* Per-device table */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h3 className="mb-4 text-sm font-semibold text-[var(--text)]">
          สำรองข้อมูลรายโรงเรือน
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                <th className="pb-2.5 font-medium">โรงเรือน</th>
                <th className="pb-2.5 text-right font-medium">จำนวนข้อมูล</th>
                <th className="pb-2.5 font-medium">ช่วงข้อมูลล่าสุด</th>
                <th className="pb-2.5 text-right font-medium">ดาวน์โหลด / จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {devices.map((d) => {
                const first = d.history[0];
                const last = d.history[d.history.length - 1];
                return (
                  <tr key={d.id}>
                    <td className="py-3 pr-3 font-medium text-[var(--text)]">
                      {d.name}
                      <span className="block text-[11px] font-normal text-[var(--muted)]">
                        {d.location.province}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num text-[var(--text)]">
                      {d.history.length} แถว
                    </td>
                    <td className="py-3 pr-3 font-mono-num text-[var(--muted)]">
                      {first && last
                        ? `${formatThaiDateTime(first.ts)} — ${formatThaiDateTime(last.ts)}`
                        : 'ไม่มีข้อมูล'}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleExportDeviceCsv(d)}
                        className="mr-1.5 inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--track)] cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        CSV
                      </button>
                      {role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => setConfirmClear(d)}
                          disabled={d.history.length === 0}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          ล้างข้อมูลเก่า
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

      {/* Backup logs */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
        <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">
          ประวัติการสำรองและล้างข้อมูล
        </h3>
        {logs.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">ยังไม่มีประวัติการทำรายการ</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                  <th className="pb-2 font-medium">วันเวลา</th>
                  <th className="pb-2 font-medium">โรงเรือน</th>
                  <th className="pb-2 font-medium">รายการ</th>
                  <th className="pb-2 text-right font-medium">จำนวนแถว</th>
                  <th className="pb-2 text-right font-medium">ผู้ดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {logs.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 font-mono-num text-[var(--muted)]">
                      {formatThaiDateTime(item.ts)}
                    </td>
                    <td className="py-2.5 pr-3 text-[var(--text)]">{item.deviceName}</td>
                    <td className="py-2.5 pr-3 font-medium text-[var(--text)]">{item.action}</td>
                    <td className="py-2.5 pr-3 text-right font-mono-num text-[var(--text)]">
                      {item.rows}
                    </td>
                    <td className="py-2.5 text-right text-[var(--muted)]">{item.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(confirmClear)}
        title="ยืนยันการล้างประวัติข้อมูล"
        onClose={() => setConfirmClear(null)}
        maxWidthClass="max-w-sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmClear(null)}
              className="rounded-lg border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--muted)] hover:bg-[var(--track)] cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmClear) {
                  onClearHistory(confirmClear.id);
                  onLogBackup({
                    deviceName: confirmClear.name,
                    action: 'CLEAR',
                    rows: confirmClear.history.length,
                    by: currentUsername,
                  });
                  onToast(`ล้างข้อมูลเก่าของ "${confirmClear.name}" แล้ว`, 'info');
                }
                setConfirmClear(null);
              }}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
            >
              ล้างข้อมูล
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--text)]">
          ต้องการล้างข้อมูลเซ็นเซอร์ย้อนหลังของ{' '}
          <strong>{confirmClear?.name}</strong> ทั้งหมดใช่หรือไม่?
          แนะนำให้ดาวน์โหลดไฟล์ CSV เก็บไว้ก่อน
        </p>
      </Modal>
    </div>
  );
}
