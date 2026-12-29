import { useState } from 'react';
import {
  Clock,
  CloudFog,
  Droplets,
  Fan,
  FlaskConical,
  Hand,
  Lightbulb,
  Plus,
  Power,
  Save,
  Sliders,
  Trash2,
  Umbrella,
  Waves,
} from 'lucide-react';
import { DAY_LABELS } from '../constants';
import type { AutoRule, Device, RelayConfig, ScheduleRule, SensorKey } from '../types';
import { computeEndTime, evaluateRelayState, scheduleDaysText } from '../lib/helpers';

interface ControlPageProps {
  device: Device;
  onUpdateRelay: (deviceId: string, ch: number, updater: (r: RelayConfig) => RelayConfig) => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

function RelayTypeIcon({ kind, active }: { kind: RelayConfig['kind']; active: boolean }) {
  if (kind === 'pump') return <Droplets className="h-3.5 w-3.5" />;
  if (kind === 'fan')
    return (
      <Fan
        className={`h-3.5 w-3.5 ${active ? 'animate-spin' : ''}`}
        style={{ animationDuration: '1.6s' }}
      />
    );
  if (kind === 'light') return <Lightbulb className="h-3.5 w-3.5" />;
  if (kind === 'mist') return <CloudFog className="h-3.5 w-3.5" />;
  if (kind === 'nutrient') return <FlaskConical className="h-3.5 w-3.5" />;
  if (kind === 'valve') return <Waves className="h-3.5 w-3.5" />;
  if (kind === 'shade') return <Umbrella className="h-3.5 w-3.5" />;
  return <Power className="h-3.5 w-3.5" />;
}

const SENSOR_LABELS: Record<SensorKey, { name: string; unit: string }> = {
  temp: { name: 'อุณหภูมิ', unit: '°C' },
  hum: { name: 'ความชื้นสัมพัทธ์', unit: '%RH' },
  lux: { name: 'ความเข้มแสง', unit: 'lux' },
};

export function ControlPage({ device, onUpdateRelay, onToast }: ControlPageProps) {
  const latest = device.history[device.history.length - 1];
  const [autoDrafts, setAutoDrafts] = useState<Record<string, AutoRule>>({});
  const visibleRelays = device.relays;

  const getAutoDraft = (relay: RelayConfig): AutoRule => {
    return autoDrafts[`${device.id}-${relay.ch}`] ?? relay.auto;
  };

  const setAutoField = (relay: RelayConfig, patch: Partial<AutoRule>) => {
    const key = `${device.id}-${relay.ch}`;
    setAutoDrafts((prev) => ({
      ...prev,
      [key]: { ...getAutoDraft(relay), ...patch },
    }));
  };

  const handleAddSchedule = (relay: RelayConfig) => {
    const rule: ScheduleRule = {
      id: `sch-${Date.now().toString(36)}`,
      start: '08:00',
      dur: 10,
      unit: 'min',
      days: [1, 2, 3, 4, 5, 6, 0],
      enabled: true,
    };
    onUpdateRelay(device.id, relay.ch, (r) => ({
      ...r,
      sched: [...r.sched, rule],
    }));
    onToast(`เพิ่มตารางเวลาให้ "${relay.name}" แล้ว`, 'info');
  };

  const handleUpdateSchedule = (
    relay: RelayConfig,
    ruleId: string,
    patch: Partial<ScheduleRule>
  ) => {
    onUpdateRelay(device.id, relay.ch, (r) => ({
      ...r,
      sched: r.sched.map((s) => (s.id === ruleId ? { ...s, ...patch } : s)),
    }));
  };

  const handleToggleDay = (relay: RelayConfig, rule: ScheduleRule, day: number) => {
    const has = rule.days.includes(day);
    const nextDays = has
      ? rule.days.filter((d) => d !== day)
      : [...rule.days, day].sort((a, b) => a - b);
    handleUpdateSchedule(relay, rule.id, { days: nextDays });
  };

  const handleDeleteSchedule = (relay: RelayConfig, ruleId: string) => {
    onUpdateRelay(device.id, relay.ch, (r) => ({
      ...r,
      sched: r.sched.filter((s) => s.id !== ruleId),
    }));
    onToast('ลบช่วงเวลาแล้ว', 'info');
  };

  const handleSaveAuto = (relay: RelayConfig) => {
    const draft = getAutoDraft(relay);
    if (Number.isNaN(draft.onVal) || Number.isNaN(draft.offVal)) {
      onToast('กรุณาระบุค่าตัวเลขเงื่อนไขให้ครบถ้วน', 'err');
      return;
    }
    onUpdateRelay(device.id, relay.ch, (r) => ({ ...r, auto: draft }));
    onToast(`บันทึกเงื่อนไขอัตโนมัติของ "${relay.name}" เรียบร้อย`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--muted)]">
          แสดง <strong className="font-mono-num text-[var(--text)]">{visibleRelays.length}</strong> จาก {device.relays.length} ช่องรีเลย์
          {!device.online && (
            <span className="ml-2 text-[11px] text-[var(--muted)]">· ยังไม่เชื่อมต่อบอร์ด IoT (ค่าเริ่มต้น)</span>
          )}
        </p>
        <div className="flex items-center gap-1 rounded-lg bg-[var(--track)] p-1 text-xs">
          <button
            type="button"
            className="rounded-md bg-[var(--card)] px-3 py-1 font-medium text-[var(--text)] shadow-sm whitespace-nowrap cursor-default"
          >
            ทั้งหมด ({device.relays.length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {visibleRelays.map((relay) => {
          const isOn = device.online && evaluateRelayState(relay, latest, false);
          const autoDraft = getAutoDraft(relay);
          const unit = SENSOR_LABELS[autoDraft.sensor].unit;

          return (
            <div
              key={relay.ch}
              className={`rounded-xl border bg-[var(--card)] p-3 transition-colors ${
                isOn ? 'border-[var(--pri2)]' : 'border-[var(--border)]'
              }`}
            >
              {/* Header */}
              <div className="flex items-center gap-2">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    isOn
                      ? 'bg-[var(--pri2)] text-white'
                      : 'bg-[var(--track)] text-[var(--muted)]'
                  }`}
                >
                  <RelayTypeIcon kind={relay.kind} active={isOn} />
                </div>
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    value={relay.name}
                    onChange={(e) =>
                      onUpdateRelay(device.id, relay.ch, (r) => ({
                        ...r,
                        name: e.target.value,
                      }))
                    }
                    className="w-full rounded border border-transparent bg-transparent px-0.5 py-0 text-xs font-semibold text-[var(--text)] outline-none hover:border-[var(--border)] focus:border-[var(--pri2)]"
                    aria-label={`ชื่อรีเลย์ช่อง ${relay.ch}`}
                  />
                  <p className="px-0.5 font-mono-num text-[10px] leading-tight text-[var(--muted)]">
                    CH{relay.ch} · GPIO{relay.gpio}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-mono-num text-[10px] font-semibold ${
                    isOn
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--muted)]'
                  }`}
                >
                  {isOn ? 'ON' : 'OFF'}
                </span>
              </div>

              {/* Manual / Auto segmented */}
              <div className="mt-2 grid grid-cols-2 gap-0.5 rounded-lg bg-[var(--track)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateRelay(device.id, relay.ch, (r) => ({
                      ...r,
                      mode: 'MANUAL',
                    }));
                    onToast(`สลับ "${relay.name}" เป็นโหมด Manual`, 'info');
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                    relay.mode === 'MANUAL'
                      ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Hand className="h-3 w-3" />
                  Manual
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateRelay(device.id, relay.ch, (r) => ({
                      ...r,
                      mode: 'AUTO',
                    }));
                    onToast(`สลับ "${relay.name}" เป็นโหมด Auto`, 'info');
                  }}
                  className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                    relay.mode === 'AUTO'
                      ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  <Sliders className="h-3 w-3" />
                  Auto
                </button>
              </div>

              {/* MANUAL PANEL */}
              {relay.mode === 'MANUAL' && (
                <div className="mt-2 space-y-2">
                  <div className="flex items-center gap-2.5 border-b border-[var(--border)] pb-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRelay(device.id, relay.ch, (r) => ({
                          ...r,
                          timer: false,
                        }))
                      }
                      className={`border-b-2 pb-0.5 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        !relay.timer
                          ? 'border-[var(--pri2)] text-[var(--text)]'
                          : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      สั่งงานเอง
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRelay(device.id, relay.ch, (r) => ({
                          ...r,
                          timer: true,
                        }))
                      }
                      className={`inline-flex items-center gap-1 border-b-2 pb-0.5 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        relay.timer
                          ? 'border-[var(--pri2)] text-[var(--text)]'
                          : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      <Clock className="h-2.5 w-2.5" />
                      ตั้งเวลา ({relay.sched.length})
                    </button>
                  </div>

                  {!relay.timer ? (
                    <div className="flex items-center justify-between rounded-lg bg-[var(--track)] px-2.5 py-1.5">
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-medium text-[var(--text)]">
                          สวิตช์ทันที
                        </p>
                        <p className="text-[10px] text-[var(--muted)]">
                          คำสั่ง: {relay.manual ? 'เปิด' : 'ปิด'}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={relay.manual}
                        onClick={() => {
                          const next = !relay.manual;
                          onUpdateRelay(device.id, relay.ch, (r) => ({
                            ...r,
                            manual: next,
                          }));
                          onToast(
                            `${next ? 'สั่งเปิด' : 'สั่งปิด'} "${relay.name}" แล้ว`
                          );
                        }}
                        className={`relative h-5.5 w-10 rounded-full transition-colors cursor-pointer ${
                          relay.manual ? 'bg-[var(--pri2)]' : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                      >
                        <span
                          className={`absolute top-0.75 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                            relay.manual ? 'left-5' : 'left-0.75'
                          }`}
                        />
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {relay.sched.length === 0 ? (
                        <p className="rounded-lg bg-[var(--track)] px-3 py-3 text-center text-[11px] text-[var(--muted)]">
                          ยังไม่มีช่วงเวลาที่ตั้งไว้ กดปุ่มด้านล่างเพื่อเพิ่มตารางเวลา
                        </p>
                      ) : (
                        relay.sched.map((rule) => (
                          <div
                            key={rule.id}
                            className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="time"
                                  value={rule.start}
                                  onChange={(e) =>
                                    handleUpdateSchedule(relay, rule.id, {
                                      start: e.target.value,
                                    })
                                  }
                                  className="rounded-md border border-[var(--border)] bg-[var(--card)] px-1.5 py-0.5 font-mono-num text-[11px] text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                                />
                                <span className="text-[11px] text-[var(--muted)]">นาน</span>
                                <input
                                  type="number"
                                  min={1}
                                  max={1440}
                                  value={rule.dur}
                                  onChange={(e) =>
                                    handleUpdateSchedule(relay, rule.id, {
                                      dur: Math.max(1, Number(e.target.value) || 1),
                                    })
                                  }
                                  className="w-14 rounded-md border border-[var(--border)] bg-[var(--card)] px-1.5 py-0.5 font-mono-num text-[11px] text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                                />
                                <select
                                  value={rule.unit}
                                  onChange={(e) =>
                                    handleUpdateSchedule(relay, rule.id, {
                                      unit: e.target.value as 'sec' | 'min',
                                    })
                                  }
                                  className="rounded-md border border-[var(--border)] bg-[var(--card)] px-1.5 py-0.5 text-[11px] text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                                >
                                  <option value="min">นาที</option>
                                  <option value="sec">วินาที</option>
                                </select>
                                <span className="font-mono-num text-[10px] text-[var(--muted)]">
                                  ปิด {computeEndTime(rule)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteSchedule(relay, rule.id)}
                                className="rounded p-1 text-[var(--muted)] hover:text-red-600 cursor-pointer"
                                aria-label="ลบช่วงเวลา"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap gap-1">
                                {DAY_LABELS.map((lbl, idx) => {
                                  const active = rule.days.includes(idx);
                                  return (
                                    <button
                                      key={lbl}
                                      type="button"
                                      onClick={() => handleToggleDay(relay, rule, idx)}
                                      className={`h-5 min-w-5 rounded px-1 text-[10px] font-medium transition-colors cursor-pointer ${
                                        active
                                          ? 'bg-[var(--pri2)] text-white'
                                          : 'bg-[var(--track)] text-[var(--muted)] hover:text-[var(--text)]'
                                      }`}
                                    >
                                      {lbl}
                                    </button>
                                  );
                                })}
                              </div>
                              <span className="text-[10px] text-[var(--muted)]">
                                {scheduleDaysText(rule.days)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}

                      <button
                        type="button"
                        onClick={() => handleAddSchedule(relay)}
                        className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-[var(--border)] py-1.5 text-[11px] font-medium text-[var(--muted)] transition-colors hover:border-[var(--pri2)] hover:text-[var(--pri2)] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        เพิ่มช่วงเวลาทำงาน
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* AUTO PANEL */}
              {relay.mode === 'AUTO' && (
                <div className="mt-2 space-y-1.5">
                  <div className="grid grid-cols-1 gap-1.5">
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-[var(--muted)]">
                        เซ็นเซอร์
                      </span>
                      <select
                        value={autoDraft.sensor}
                        onChange={(e) =>
                          setAutoField(relay, {
                            sensor: e.target.value as SensorKey,
                          })
                        }
                        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                      >
                        <option value="temp">อุณหภูมิ (°C)</option>
                        <option value="hum">ความชื้น (%RH)</option>
                        <option value="lux">ความเข้มแสง (lux)</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-[var(--muted)]">
                        เงื่อนไขเปิด
                      </span>
                      <select
                        value={autoDraft.op}
                        onChange={(e) =>
                          setAutoField(relay, { op: e.target.value as '>' | '<' })
                        }
                        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                      >
                        <option value=">">สูงกว่า (&gt;)</option>
                        <option value="<">ต่ำกว่า (&lt;)</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-[var(--muted)]">
                        เปิด ({unit})
                      </span>
                      <input
                        type="number"
                        step="any"
                        value={autoDraft.onVal}
                        onChange={(e) =>
                          setAutoField(relay, { onVal: Number(e.target.value) })
                        }
                        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 font-mono-num text-[11px] text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block text-[10px] text-[var(--muted)]">
                        ปิด ({unit})
                      </span>
                      <input
                        type="number"
                        step="any"
                        value={autoDraft.offVal}
                        onChange={(e) =>
                          setAutoField(relay, { offVal: Number(e.target.value) })
                        }
                        className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 font-mono-num text-[11px] text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSaveAuto(relay)}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-[var(--pri2)] py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                  >
                    <Save className="h-3 w-3" />
                    บันทึก
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
