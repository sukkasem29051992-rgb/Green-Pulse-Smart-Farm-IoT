import { Moon, RotateCcw, Sun } from 'lucide-react';
import { DEFAULT_THEME, THEME_PRESETS } from '../constants';
import type { ThemeSettings } from '../types';
import { Modal } from './Modal';

interface ThemeModalProps {
  open: boolean;
  theme: ThemeSettings;
  onChange: (next: ThemeSettings) => void;
  onClose: () => void;
}

export function ThemeModal({ open, theme, onChange, onClose }: ThemeModalProps) {
  return (
    <Modal
      open={open}
      title="ปรับแต่งสีและธีมการแสดงผล"
      onClose={onClose}
      maxWidthClass="max-w-xl"
      footer={
        <>
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_THEME, dark: theme.dark })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3.5 py-2 text-sm font-medium text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            ค่าเริ่มต้น
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--pri2)] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 cursor-pointer"
          >
            เสร็จสิ้น
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Light / Dark */}
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div>
            <p className="text-sm font-medium">โหมดการแสดงผล</p>
            <p className="text-xs text-[var(--muted)]">สลับระหว่างพื้นหลังสว่างและมืด</p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-[var(--track)] p-1">
            <button
              type="button"
              onClick={() => onChange({ ...theme, dark: false })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !theme.dark
                  ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              สว่าง
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...theme, dark: true })}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                theme.dark
                  ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              มืด
            </button>
          </div>
        </div>

        {/* Presets */}
        <div>
          <p className="mb-2.5 text-sm font-medium">ชุดสีสำเร็จรูป (13 โทน)</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {THEME_PRESETS.map((preset) => {
              const active = theme.k === preset.k;
              return (
                <button
                  key={preset.k}
                  type="button"
                  onClick={() =>
                    onChange({ ...theme, k: preset.k, c: preset.c, a: preset.a })
                  }
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--pri2)] bg-[var(--track)] text-[var(--text)]'
                      : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--track)]'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full"
                    style={{
                      background: `linear-gradient(135deg, ${preset.c} 50%, ${preset.a} 50%)`,
                    }}
                  />
                  <span className="truncate">{preset.n}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom color pickers */}
        <div className="grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
              สีหลัก (Primary)
            </span>
            <div className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5">
              <input
                type="color"
                value={theme.c}
                onChange={(e) =>
                  onChange({ ...theme, k: 'custom', c: e.target.value })
                }
                className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="font-mono-num text-xs text-[var(--text)]">
                {theme.c.toUpperCase()}
              </span>
            </div>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
              สีรอง (Accent)
            </span>
            <div className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5">
              <input
                type="color"
                value={theme.a}
                onChange={(e) =>
                  onChange({ ...theme, k: 'custom', a: e.target.value })
                }
                className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="font-mono-num text-xs text-[var(--text)]">
                {theme.a.toUpperCase()}
              </span>
            </div>
          </label>
        </div>

        {/* Font size */}
        <div className="border-t border-[var(--border)] pt-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text)]">ขนาดตัวอักษรพื้นฐาน</span>
            <span className="font-mono-num text-[var(--muted)]">{theme.fs} px</span>
          </div>
          <input
            type="range"
            min={13}
            max={18}
            step={1}
            value={theme.fs}
            onChange={(e) => onChange({ ...theme, fs: Number(e.target.value) })}
            className="w-full accent-[var(--pri2)] cursor-pointer"
          />
          <div className="mt-1 flex justify-between text-[11px] text-[var(--muted)]">
            <span>กะทัดรัด (13px)</span>
            <span>มาตรฐาน (15px)</span>
            <span>ใหญ่ชัดเจน (18px)</span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
