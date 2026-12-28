import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../types';

interface ToastContainerProps {
  items: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ items, onDismiss }: ToastContainerProps) {
  if (items.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      aria-live="polite"
    >
      {items.map((item) => {
        const Icon =
          item.type === 'err' ? AlertCircle : item.type === 'info' ? Info : CheckCircle2;
        const accent =
          item.type === 'err'
            ? 'text-red-600 dark:text-red-400'
            : item.type === 'info'
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-emerald-600 dark:text-emerald-400';

        return (
          <div
            key={item.id}
            className="flex items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm text-[var(--text)] shadow-lg"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${accent}`} />
            <span className="flex-1 leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              className="rounded p-0.5 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              aria-label="ปิดการแจ้งเตือน"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
