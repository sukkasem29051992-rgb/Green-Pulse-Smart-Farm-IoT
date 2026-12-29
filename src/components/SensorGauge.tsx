import { Droplets, Sun, Thermometer } from 'lucide-react';
import type { SensorKey } from '../types';
import { formatLux, getSensorPercent, getSensorStatus } from '../lib/helpers';

interface SensorGaugeProps {
  sensorKey: SensorKey;
  title: string;
  unit: string;
  value: number | null | undefined;
  rangeNote: string;
}

export function SensorGauge({ sensorKey, title, unit, value, rangeNote }: SensorGaugeProps) {
  const hasValue = value !== null && value !== undefined && !Number.isNaN(value);
  const status = getSensorStatus(sensorKey, hasValue ? value : null);
  const percent = hasValue ? getSensorPercent(sensorKey, value) : 0;

  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - percent / 100);

  const Icon =
    sensorKey === 'temp' ? Thermometer : sensorKey === 'hum' ? Droplets : Sun;

  const displayVal = !hasValue
    ? '--'
    : sensorKey === 'lux'
    ? formatLux(value)
    : value.toFixed(1);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5">
      <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
        <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90">
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke="var(--track)"
            strokeWidth="5"
          />
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke={status.color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transition:
                'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1), stroke 300ms ease',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <Icon className="h-4 w-4" style={{ color: status.color }} />
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-medium text-[var(--muted)]">{title}</span>
          <span
            className="shrink-0 text-[11px] font-medium"
            style={{ color: status.color }}
          >
            {status.label}
          </span>
        </div>
        <div className="mt-0.5 flex items-baseline gap-1">
          <span className="font-mono-num text-xl font-semibold leading-tight tracking-tight text-[var(--text)]">
            {displayVal}
          </span>
          <span className="text-[11px] text-[var(--muted)]">{unit}</span>
        </div>
        <p className="truncate text-[10px] text-[var(--muted)]">{rangeNote}</p>
      </div>
    </div>
  );
}
