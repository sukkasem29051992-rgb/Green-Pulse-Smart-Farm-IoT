import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Clock,
  CloudFog,
  Droplets,
  Fan,
  FlaskConical,
  Lightbulb,
  Power,
  Umbrella,
  Waves,
  Wifi,
} from 'lucide-react';
import type { Device, PageId, RelayConfig } from '../types';
import {
  evaluateRelayState,
  formatAgo,
  formatLux,
  formatShortTime,
  formatThaiDateTime,
  getSignalInfo,
} from '../lib/helpers';
import { RelaySettingsModal } from './RelaySettingsModal';
import { SensorGauge } from './SensorGauge';

interface DashboardPageProps {
  device: Device;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onNavigate: (page: PageId) => void;
  onUpdateRelay: (deviceId: string, ch: number, updater: (r: RelayConfig) => RelayConfig) => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

function RelayIcon({ kind, active }: { kind: Device['relays'][number]['kind']; active: boolean }) {
  if (kind === 'pump') return <Droplets className="h-4 w-4" />;
  if (kind === 'fan') return <Fan className={`h-4 w-4 ${active ? 'animate-spin' : ''}`} style={{ animationDuration: '2s' }} />;
  if (kind === 'light') return <Lightbulb className="h-4 w-4" />;
  if (kind === 'mist') return <CloudFog className="h-4 w-4" />;
  if (kind === 'nutrient') return <FlaskConical className="h-4 w-4" />;
  if (kind === 'valve') return <Waves className="h-4 w-4" />;
  if (kind === 'shade') return <Umbrella className="h-4 w-4" />;
  return <Power className="h-4 w-4" />;
}

export function DashboardPage({
  device,
  autoRefresh,
  onToggleAutoRefresh,
  onNavigate,
  onUpdateRelay,
  onToast,
}: DashboardPageProps) {
  const [showTemp, setShowTemp] = useState(true);
  const [showHum, setShowHum] = useState(true);
  const [showLux, setShowLux] = useState(true);
  const [editingRelayCh, setEditingRelayCh] = useState<number | null>(null);
  const [chartViewportWidth, setChartViewportWidth] = useState(600);
  const [isDraggingChart, setIsDraggingChart] = useState(false);

  const chartScrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; startScrollLeft: number }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
  });
  const lastDeviceIdRef = useRef<string | null>(null);

  const editingRelay =
    editingRelayCh !== null
      ? device.relays.find((r) => r.ch === editingRelayCh) ?? null
      : null;

  const latest = device.history[device.history.length - 1];
  const signal = getSignalInfo(device.rssi, device.online);

  const chartData = useMemo(() => {
    return device.history.slice(-120).map((item) => ({
      time: formatShortTime(item.ts),
      fullTime: formatThaiDateTime(item.ts),
      temp: item.temp,
      hum: item.hum,
      luxScaled: Number((item.lux / 500).toFixed(1)),
      luxRaw: item.lux,
    }));
  }, [device.history]);

  const { yMax, yTicks } = useMemo(() => {
    let maxVal = 0;
    for (const d of chartData) {
      if (showTemp && d.temp > maxVal) maxVal = d.temp;
      if (showHum && d.hum > maxVal) maxVal = d.hum;
      if (showLux && d.luxScaled > maxVal) maxVal = d.luxScaled;
    }
    if (maxVal <= 0) maxVal = 100;
    const step = maxVal <= 40 ? 10 : maxVal <= 100 ? 20 : maxVal <= 200 ? 50 : 100;
    const computedMax = Math.max(step * 4, Math.ceil(maxVal / step) * step);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(computedMax * r));
    return { yMax: computedMax, yTicks: ticks };
  }, [chartData, showTemp, showHum, showLux]);

  const chartWidth = useMemo(() => {
    const pointSpacing = 24;
    return Math.max(chartViewportWidth, chartData.length * pointSpacing);
  }, [chartViewportWidth, chartData.length]);

  const yAxisDummyData = useMemo(() => [{ time: '', v: 0 }], []);

  useEffect(() => {
    const el = chartScrollRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setChartViewportWidth(el.clientWidth);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = chartScrollRef.current;
    if (!el) return;
    const isNewDevice = lastDeviceIdRef.current !== device.id;
    lastDeviceIdRef.current = device.id;
    const distFromRight = el.scrollWidth - el.clientWidth - el.scrollLeft;
    if (isNewDevice || distFromRight < 80) {
      requestAnimationFrame(() => {
        el.scrollLeft = el.scrollWidth;
      });
    }
  }, [device.id, chartWidth, chartData.length, latest?.ts]);

  const handleChartPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const el = chartScrollRef.current;
    if (!el) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
    setIsDraggingChart(true);
  };

  const handleChartPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    const el = chartScrollRef.current;
    if (!state.active || !el) return;
    const dx = e.clientX - state.startX;
    el.scrollLeft = state.startScrollLeft - dx;
  };

  const handleChartPointerUp = () => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDraggingChart(false);
  };

  return (
    <div className="space-y-5">
      {/* Meta strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            อัปเดตล่าสุด:{' '}
            <strong className="font-mono-num font-medium text-[var(--text)]">
              {latest ? formatThaiDateTime(latest.ts) : '-'}
            </strong>
            <span className="hidden sm:inline">({latest ? formatAgo(latest.ts) : '-'})</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Wifi className="h-3.5 w-3.5" style={{ color: signal.color }} />
            สัญญาณ:{' '}
            <strong className="font-mono-num font-medium text-[var(--text)]">
              {device.online ? `${device.rssi} dBm` : 'ออฟไลน์'}
            </strong>
            <span>({signal.label})</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>{device.location.place}</span>
        </div>

        <button
          type="button"
          onClick={onToggleAutoRefresh}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            autoRefresh
              ? 'border-[var(--pri2)] bg-[var(--track)] text-[var(--pri2)]'
              : 'border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--text)]'
          }`}
        >
          <span>{autoRefresh ? 'อัปเดตอัตโนมัติ: เปิด (ทุก 10 วิ)' : 'อัปเดตอัตโนมัติ: หยุดชั่วคราว'}</span>
        </button>
      </div>

      {/* 3 Compact Sensor Gauges */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <SensorGauge
          sensorKey="temp"
          title="อุณหภูมิ"
          unit="°C"
          value={device.online && latest ? latest.temp : null}
          rangeNote="เกณฑ์เหมาะสม 25–32 °C"
        />
        <SensorGauge
          sensorKey="hum"
          title="ความชื้นสัมพัทธ์"
          unit="%RH"
          value={device.online && latest ? latest.hum : null}
          rangeNote="เกณฑ์เหมาะสม 40–70 %RH"
        />
        <SensorGauge
          sensorKey="lux"
          title="ความเข้มแสง"
          unit="lux"
          value={device.online && latest ? latest.lux : null}
          rangeNote="เกณฑ์ปานกลาง 1,000–10,000 lux"
        />
      </div>

      {/* Main Chart + Relay Status */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 xl:col-span-8">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)]">
                กราฟข้อมูลตามเวลา ({chartData.length} รายการ)
              </h3>
              <p className="text-[11px] text-[var(--muted)]">
                ลากหรือเลื่อนซ้าย-ขวาบนกราฟเพื่อดูค่าตามเวลา
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-[var(--track)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setShowTemp((v) => !v)}
                className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                  showTemp
                    ? 'bg-[var(--card)] text-[var(--temp)] shadow-sm'
                    : 'text-[var(--muted)]'
                }`}
              >
                อุณหภูมิ
              </button>
              <button
                type="button"
                onClick={() => setShowHum((v) => !v)}
                className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                  showHum
                    ? 'bg-[var(--card)] text-[var(--hum)] shadow-sm'
                    : 'text-[var(--muted)]'
                }`}
              >
                ความชื้น
              </button>
              <button
                type="button"
                onClick={() => setShowLux((v) => !v)}
                className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                  showLux
                    ? 'bg-[var(--card)] text-[var(--lux)] shadow-sm'
                    : 'text-[var(--muted)]'
                }`}
              >
                แสง (÷500)
              </button>
            </div>
          </div>

          <div className="flex w-full items-start">
            <div className="w-[34px] shrink-0 select-none">
              <LineChart
                width={34}
                height={220}
                data={yAxisDummyData}
                margin={{ top: 6, right: 0, left: 0, bottom: 8 }}
              >
                <XAxis dataKey="time" height={24} axisLine={false} tickLine={false} tick={false} />
                <YAxis
                  width={34}
                  domain={[0, yMax]}
                  ticks={yTicks}
                  tick={{ fill: 'var(--muted)', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Line dataKey="v" stroke="transparent" dot={false} isAnimationActive={false} />
              </LineChart>
            </div>

            <div
              ref={chartScrollRef}
              onPointerDown={handleChartPointerDown}
              onPointerMove={handleChartPointerMove}
              onPointerUp={handleChartPointerUp}
              onPointerLeave={handleChartPointerUp}
              onPointerCancel={handleChartPointerUp}
              className={`min-w-0 flex-1 overflow-x-auto overflow-y-hidden pb-3.5 select-none [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[var(--border)] ${
                isDraggingChart ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <div style={{ width: chartWidth, height: 220 }}>
                <LineChart
                  width={chartWidth}
                  height={220}
                  data={chartData}
                  margin={{ top: 6, right: 14, left: 6, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="time"
                    height={24}
                    tick={{ fill: 'var(--muted)', fontSize: 10 }}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                    minTickGap={26}
                  />
                  <YAxis hide domain={[0, yMax]} ticks={yTicks} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: 10,
                      fontSize: 11,
                      color: 'var(--text)',
                    }}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullTime ?? ''
                    }
                    formatter={(value: unknown, name: unknown, item: { payload?: { luxRaw?: number } }) => {
                      const key = String(name);
                      if (key === 'temp') return [`${Number(value).toFixed(1)} °C`, 'อุณหภูมิ'];
                      if (key === 'hum') return [`${Number(value).toFixed(1)} %RH`, 'ความชื้น'];
                      return [`${formatLux(item?.payload?.luxRaw ?? 0)} lux`, 'ความเข้มแสง'];
                    }}
                  />
                  {showTemp && (
                    <Line
                      type="monotone"
                      dataKey="temp"
                      stroke="var(--temp)"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 3.5 }}
                      isAnimationActive={false}
                    />
                  )}
                  {showHum && (
                    <Line
                      type="monotone"
                      dataKey="hum"
                      stroke="var(--hum)"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 3.5 }}
                      isAnimationActive={false}
                    />
                  )}
                  {showLux && (
                    <Line
                      type="monotone"
                      dataKey="luxScaled"
                      stroke="var(--lux)"
                      strokeWidth={1.8}
                      strokeDasharray="4 3"
                      dot={false}
                      activeDot={{ r: 3.5 }}
                      isAnimationActive={false}
                    />
                  )}
                </LineChart>
              </div>
            </div>
          </div>
        </div>

        {/* Relay mini status + Threshold guide */}
        <div className="flex flex-col gap-5 xl:col-span-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">
                สถานะรีเลย์ {device.relays.length} ช่อง
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('control')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--pri2)] hover:underline cursor-pointer"
              >
                ควบคุม
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {device.relays.map((r) => {
                const isOn = device.online && evaluateRelayState(r, latest, false);
                const modeText =
                  r.mode === 'AUTO'
                    ? 'อัตโนมัติ'
                    : r.timer
                    ? 'ตั้งเวลา'
                    : 'สั่งเอง';
                return (
                  <div
                    key={r.ch}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 transition-colors ${
                      isOn
                        ? 'border-[var(--pri2)] bg-[var(--track)]'
                        : 'border-[var(--border)] bg-[var(--bg)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setEditingRelayCh(r.ch)}
                        title={`ตั้งค่า ${r.name}`}
                        aria-label={`ตั้งค่า ${r.name}`}
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                          isOn
                            ? 'bg-[var(--card)] text-[var(--pri2)] hover:bg-[var(--pri2)] hover:text-white'
                            : 'bg-[var(--track)] text-[var(--muted)] hover:bg-[var(--pri2)]/15 hover:text-[var(--pri2)]'
                        }`}
                      >
                        <RelayIcon kind={r.kind} active={isOn} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRelayCh(r.ch)}
                        className="min-w-0 text-left cursor-pointer"
                      >
                        <p className="truncate text-xs font-semibold text-[var(--text)] hover:text-[var(--pri2)]">
                          {r.name}
                        </p>
                        <p className="font-mono-num text-[11px] text-[var(--muted)]">
                          CH{r.ch} · GPIO{r.gpio} · {modeText}
                        </p>
                      </button>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        className={`font-mono-num text-[11px] font-semibold ${
                          isOn ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--muted)]'
                        }`}
                      >
                        {isOn ? 'ON' : 'OFF'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isOn}
                        aria-label={`${isOn ? 'ปิด' : 'เปิด'} ${r.name}`}
                        onClick={() => {
                          const next = !isOn;
                          onUpdateRelay(device.id, r.ch, (prev) => ({
                            ...prev,
                            mode: 'MANUAL',
                            timer: false,
                            manual: next,
                          }));
                          onToast(
                            `${next ? 'สั่งเปิด' : 'สั่งปิด'} "${r.name}" แล้ว`,
                            device.online ? 'ok' : 'info'
                          );
                        }}
                        className={`relative h-6 w-11 rounded-full transition-colors cursor-pointer ${
                          isOn ? 'bg-[var(--pri2)]' : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                            isOn ? 'left-5.5' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5">
            <h3 className="mb-2.5 text-sm font-semibold text-[var(--text)]">
              เกณฑ์แปลผลเซ็นเซอร์
            </h3>
            <div className="space-y-2 text-xs leading-relaxed text-[var(--muted)]">
              <p>
                <span className="font-medium text-[var(--text)]">อุณหภูมิ:</span>{' '}
                &lt;18 หนาว · 18–25 เย็นสบาย · 25–32 เหมาะสม · 32–38 ร้อน · &gt;38 ร้อนจัด
              </p>
              <p>
                <span className="font-medium text-[var(--text)]">ความชื้น:</span>{' '}
                &lt;40 แห้ง · 40–70 เหมาะสม · 70–85 ชื้น · &gt;85 ชื้นมาก
              </p>
              <p>
                <span className="font-medium text-[var(--text)]">ความเข้มแสง:</span>{' '}
                &lt;50 มืด · &lt;1k แสงน้อย · &lt;10k ปานกลาง · &lt;40k แสงจ้า · ≥40k แดดจัด
              </p>
            </div>
          </div>
        </div>
      </div>

      <RelaySettingsModal
        open={editingRelay !== null}
        device={device}
        relay={editingRelay}
        onClose={() => setEditingRelayCh(null)}
        onUpdateRelay={onUpdateRelay}
        onOpenFullControl={() => onNavigate('control')}
        onToast={onToast}
      />
    </div>
  );
}
