import { useEffect, useState } from 'react';
import {
  Clock,
  Hand,
  Plus,
  Save,
  Sliders,
  Trash2,
} from 'lucide-react';
import { DAY_LABELS } from '../constants';
import type {
  AutoRule,
  Device,
  RelayConfig,
  ScheduleRule,
  SensorKey,
} from '../types';
import {
  computeEndTime,
  evaluateRelayState,
  scheduleDaysText,
} from '../lib/helpers';
import { Modal } from './Modal';

interface RelaySettingsModalProps {
  open: boolean;
  device: Device;
  relay: RelayConfig | null;
  onClose: () => void;
  onUpdateRelay: (
    deviceId: string,
    ch: number,
    updater: (r: RelayConfig) => RelayConfig
  ) => void;
  onOpenFullControl: () => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

const SENSOR_LABELS: Record<SensorKey, { name: string; unit: string }> = {
  temp: { name: 'อุณหภูมิ', unit: '°C' },
  hum: { name: 'ความชื้นสัมพัทธ์', unit: '%RH' },
  lux: { name: 'ความเข้มแสง', unit: 'lux' },
};

export function RelaySettingsModal({
  open,
  device,
  relay,
  onClose,
  onUpdateRelay,
  onOpenFullControl,
  onToast,
}: RelaySettingsModalProps) {
  const [autoDraft, setAutoDraft] = useState<AutoRule | null>(null);

  useEffect(() => {
    if (relay) {
      setAutoDraft({ ...relay.auto });
    }
  }, [relay?.ch, device.id, open]);

  if (!relay || !autoDraft) return null;

  const latest = device.history[device.history.length - 1];
  const isOn = device.online && evaluateRelayState(relay, latest, false);
  const unit = SENSOR_LABELS[autoDraft.sensor].unit;

  const handleAddSchedule = () => {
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
    ruleId: string,
    patch: Partial<ScheduleRule>
  ) => {
    onUpdateRelay(device.id, relay.ch, (r) => ({
      ...r,
      sched: r.sched.map((s) => (s.id === ruleId ? { ...s, ...patch } : s)),
    }));
  };

  const handleToggleDay = (rule: ScheduleRule, day: number) => {
    const has = rule.days.includes(day);
    const nextDays = has
      ? rule.days.filter((d) => d !== day)
      : [...rule.days, day].sort((a, b) => a - b);
    handleUpdateSchedule(rule.id, { days: nextDays });
  };

  const handleDeleteSchedule = (ruleId: string) => {
    onUpdateRelay(device.id, relay.ch, (r) => ({
      ...r,
      sched: r.sched.filter((s) => s.id !== ruleId),
    }));
    onToast('ลบช่วงเวลาแล้ว', 'info');
  };

  const handleSaveAuto = () => {
    if (Number.isNaN(autoDraft.onVal) || Number.isNaN(autoDraft.offVal)) {
      onToast('กรุณาระบุค่าตัวเลขเงื่อนไขให้ครบถ้วน', 'err');
      return;
    }
    onUpdateRelay(device.id, relay.ch, (r) => ({ ...r, auto: autoDraft }));
    onToast(`บันทึกเงื่อนไขอัตโนมัติของ "${relay.name}" เรียบร้อย`);
  };

  return (
    <Modal
      open={open}
      title={`ตั้งค่ารีเลย์ CH${relay.ch} · GPIO${relay.gpio}`}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullControl();
            }}
            className="mr-auto text-xs font-medium text-[var(--pri2)] hover:underline cursor-pointer"
          >
            เปิดหน้าควบคุมทั้งหมด
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--pri2)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
          >
            เสร็จสิ้น
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Editable name + live status */}
        <div className="flex items-end gap-3">
          <label className="block flex-1">
            <span className="mb-1 block text-xs text-[var(--muted)]">
              ชื่ออุปกรณ์
            </span>
            <input
              type="text"
              value={relay.name}
              onChange={(e) =>
                onUpdateRelay(device.id, relay.ch, (r) => ({
                  ...r,
                  name: e.target.value,
                }))
              }
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm font-medium text-[var(--text)] outline-none focus:border-[var(--pri2)]"
            />
          </label>
          <span
            className={`pb-2.5 font-mono-num text-xs font-semibold ${
              isOn
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-[var(--muted)]'
            }`}
          >
            {isOn ? 'เปิด (ON)' : 'ปิด (OFF)'}
          </span>
        </div>

        {/* Manual / Auto switch */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--track)] p-1">
          <button
            type="button"
            onClick={() => {
              onUpdateRelay(device.id, relay.ch, (r) => ({
                ...r,
                mode: 'MANUAL',
              }));
              onToast(`สลับ "${relay.name}" เป็นโหมด Manual`, 'info');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              relay.mode === 'MANUAL'
                ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Hand className="h-3.5 w-3.5" />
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
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              relay.mode === 'AUTO'
                ? 'bg-[var(--card)] text-[var(--text)] shadow-sm'
                : 'text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Auto
          </button>
        </div>

        {/* MANUAL */}
        {relay.mode === 'MANUAL' && (
          <div className="space-y-3">
            <div className="flex items-center gap-4 border-b border-[var(--border)] pb-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  onUpdateRelay(device.id, relay.ch, (r) => ({
                    ...r,
                    timer: false,
                  }))
                }
                className={`border-b-2 pb-1.5 font-medium transition-colors cursor-pointer ${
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
                className={`inline-flex items-center gap-1 border-b-2 pb-1.5 font-medium transition-colors cursor-pointer ${
                  relay.timer
                    ? 'border-[var(--pri2)] text-[var(--text)]'
                    : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                ตั้งเวลา ({relay.sched.length})
              </button>
            </div>

            {!relay.timer ? (
              <div className="flex items-center justify-between rounded-lg bg-[var(--track)] px-4 py-3.5">
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">
                    สวิตช์เปิด-ปิดทันที
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    สถานะคำสั่งล่าสุด: {relay.manual ? 'เปิด' : 'ปิด'}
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
                    onToast(`${next ? 'สั่งเปิด' : 'สั่งปิด'} "${relay.name}" แล้ว`);
                  }}
                  className={`relative h-7 w-13 rounded-full transition-colors cursor-pointer ${
                    relay.manual
                      ? 'bg-[var(--pri2)]'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      relay.manual ? 'left-7' : 'left-1'
                    }`}
                  />
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {relay.sched.length === 0 ? (
                  <p className="rounded-lg bg-[var(--track)] px-4 py-4 text-center text-xs text-[var(--muted)]">
                    ยังไม่มีช่วงเวลาที่ตั้งไว้ กดปุ่มด้านล่างเพื่อเพิ่มตารางเวลา
                  </p>
                ) : (
                  relay.sched.map((rule) => (
                    <div
                      key={rule.id}
                      className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="time"
                            value={rule.start}
                            onChange={(e) =>
                              handleUpdateSchedule(rule.id, {
                                start: e.target.value,
                              })
                            }
                            className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-1 font-mono-num text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                          />
                          <span className="text-xs text-[var(--muted)]">นาน</span>
                          <input
                            type="number"
                            min={1}
                            max={1440}
                            value={rule.dur}
                            onChange={(e) =>
                              handleUpdateSchedule(rule.id, {
                                dur: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-16 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-1 font-mono-num text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                          />
                          <select
                            value={rule.unit}
                            onChange={(e) =>
                              handleUpdateSchedule(rule.id, {
                                unit: e.target.value as 'sec' | 'min',
                              })
                            }
                            className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                          >
                            <option value="min">นาที</option>
                            <option value="sec">วินาที</option>
                          </select>
                          <span className="font-mono-num text-[11px] text-[var(--muted)]">
                            ปิด {computeEndTime(rule)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSchedule(rule.id)}
                          className="rounded p-1 text-[var(--muted)] hover:text-red-600 cursor-pointer"
                          aria-label="ลบช่วงเวลา"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1">
                          {DAY_LABELS.map((lbl, idx) => {
                            const active = rule.days.includes(idx);
                            return (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => handleToggleDay(rule, idx)}
                                className={`h-6 min-w-6 rounded px-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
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
                        <span className="text-[11px] text-[var(--muted)]">
                          {scheduleDaysText(rule.days)}
                        </span>
                      </div>
                    </div>
                  ))
                )}

                <button
                  type="button"
                  onClick={handleAddSchedule}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] py-2 text-xs font-medium text-[var(--muted)] transition-colors hover:border-[var(--pri2)] hover:text-[var(--pri2)] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  เพิ่มช่วงเวลาทำงาน
                </button>
              </div>
            )}
          </div>
        )}

        {/* AUTO */}
        {relay.mode === 'AUTO' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs text-[var(--muted)]">
                  เลือกเซ็นเซอร์
                </span>
                <select
                  value={autoDraft.sensor}
                  onChange={(e) =>
                    setAutoDraft({
                      ...autoDraft,
                      sensor: e.target.value as SensorKey,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                >
                  <option value="temp">อุณหภูมิ (°C)</option>
                  <option value="hum">ความชื้นสัมพัทธ์ (%RH)</option>
                  <option value="lux">ความเข้มแสง (lux)</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-[var(--muted)]">
                  เงื่อนไขเปิด
                </span>
                <select
                  value={autoDraft.op}
                  onChange={(e) =>
                    setAutoDraft({
                      ...autoDraft,
                      op: e.target.value as '>' | '<',
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                >
                  <option value=">">เปิดเมื่อค่าสูงกว่า (&gt;)</option>
                  <option value="<">เปิดเมื่อค่าต่ำกว่า (&lt;)</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-xs text-[var(--muted)]">
                  จุดสั่งเปิด ({unit})
                </span>
                <input
                  type="number"
                  step="any"
                  value={autoDraft.onVal}
                  onChange={(e) =>
                    setAutoDraft({
                      ...autoDraft,
                      onVal: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono-num text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs text-[var(--muted)]">
                  จุดสั่งปิด ({unit})
                </span>
                <input
                  type="number"
                  step="any"
                  value={autoDraft.offVal}
                  onChange={(e) =>
                    setAutoDraft({
                      ...autoDraft,
                      offVal: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono-num text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                />
              </label>
            </div>

            <p className="rounded-lg bg-[var(--track)] px-3 py-2 text-[11px] text-[var(--muted)]">
              จะ <strong className="text-[var(--text)]">เปิด</strong> เมื่อ{' '}
              {SENSOR_LABELS[autoDraft.sensor].name}{' '}
              {autoDraft.op === '>' ? '≥' : '≤'}{' '}
              <span className="font-mono-num">{autoDraft.onVal}</span> {unit} และ{' '}
              <strong className="text-[var(--text)]">ปิด</strong> เมื่อ{' '}
              {autoDraft.op === '>' ? '≤' : '≥'}{' '}
              <span className="font-mono-num">{autoDraft.offVal}</span> {unit}
            </p>

            <button
              type="button"
              onClick={handleSaveAuto}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--pri2)] py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              บันทึกเงื่อนไขอัตโนมัติ
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
