import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Expand,
  Globe2,
  Layers,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ALL_PROVINCES, REGIONS } from '../constants';
import type { Device, PageId, RegionName } from '../types';
import { formatLux, getSensorStatus } from '../lib/helpers';

interface OverviewPageProps {
  devices: Device[];
  onOpenDevice: (deviceId: string, page: PageId) => void;
}

const THAILAND_BOUNDS: L.LatLngBoundsExpression = [
  [5.6, 97.3],
  [20.5, 105.7],
];

const OSM_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const SAT_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export function OverviewPage({ devices, onOpenDevice }: OverviewPageProps) {
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<RegionName | 'ALL'>('ALL');
  const [provinceFilter, setProvinceFilter] = useState<string>('ALL');
  const [satellite, setSatellite] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  const filteredDevices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return devices.filter((d) => {
      if (regionFilter !== 'ALL' && d.location.region !== regionFilter) return false;
      if (provinceFilter !== 'ALL' && d.location.province !== provinceFilter) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.crop.toLowerCase().includes(q) ||
        d.location.place.toLowerCase().includes(q) ||
        d.location.province.toLowerCase().includes(q) ||
        d.owner.toLowerCase().includes(q)
      );
    });
  }, [devices, query, regionFilter, provinceFilter]);

  const stats = useMemo(() => {
    const total = devices.length;
    const online = devices.filter((d) => d.online).length;
    const offline = total - online;
    const alerts = devices.filter((d) => {
      const latest = d.history[d.history.length - 1];
      if (!latest || !d.online) return false;
      return (
        latest.temp > 35 ||
        latest.temp < 18 ||
        latest.hum < 38 ||
        latest.hum > 88
      );
    }).length;
    return { total, online, offline, alerts };
  }, [devices]);

  const regionSummary = useMemo(() => {
    return REGIONS.map((region) => {
      const list = devices.filter((d) => d.location.region === region);
      const online = list.filter((d) => d.online).length;
      return {
        region,
        total: list.length,
        online,
        offline: list.length - online,
      };
    });
  }, [devices]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [13.75, 100.5],
      zoom: 6,
      zoomControl: true,
    });

    const layer = L.tileLayer(OSM_URL, {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileRef.current = layer;
    markersRef.current = group;

    map.fitBounds(THAILAND_BOUNDS, { padding: [16, 16] });

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markersRef.current = null;
    };
  }, []);

  // Switch tile layer when satellite toggled
  useEffect(() => {
    if (!mapRef.current || !tileRef.current) return;
    tileRef.current.setUrl(satellite ? SAT_URL : OSM_URL);
  }, [satellite]);

  // Update markers whenever filtered devices change
  useEffect(() => {
    const group = markersRef.current;
    if (!group) return;
    group.clearLayers();

    filteredDevices.forEach((d) => {
      const latest = d.history[d.history.length - 1];
      const bg = d.online ? d.color : '#64748b';
      const icon = L.divIcon({
        className: '',
        html: `<div class="sf-pin" style="width:28px;height:28px;background:${bg};">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path>
            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path>
          </svg>
        </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      });

      const marker = L.marker([d.location.lat, d.location.lng], { icon });

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '210px';
      popupEl.innerHTML = `
        <div style="font-weight:600;font-size:13px;margin-bottom:4px;">${d.name}</div>
        <div style="font-size:11px;opacity:0.75;margin-bottom:8px;">
          ${d.location.province} · ${d.online ? 'ออนไลน์' : 'ออฟไลน์'}
        </div>
        ${
          latest
            ? `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;font-size:11px;margin-bottom:10px;font-variant-numeric:tabular-nums;">
                <div><div style="opacity:0.65;">อุณหภูมิ</div><b>${latest.temp.toFixed(1)}°C</b></div>
                <div><div style="opacity:0.65;">ความชื้น</div><b>${latest.hum.toFixed(1)}%</b></div>
                <div><div style="opacity:0.65;">แสง</div><b>${formatLux(latest.lux)}</b></div>
              </div>`
            : ''
        }
        <button data-open-dash style="width:100%;padding:6px 10px;border-radius:8px;border:0;background:var(--pri2);color:#fff;font-size:12px;font-weight:600;cursor:pointer;">
          เปิดแดชบอร์ด
        </button>
      `;

      const btn = popupEl.querySelector('[data-open-dash]');
      if (btn) {
        btn.addEventListener('click', () => onOpenDevice(d.id, 'dash'));
      }

      marker.bindPopup(popupEl);
      marker.addTo(group);
    });
  }, [filteredDevices, onOpenDevice]);

  const handleFitThailand = () => {
    mapRef.current?.fitBounds(THAILAND_BOUNDS, { padding: [16, 16] });
  };

  const handleFitDevices = () => {
    if (!mapRef.current || filteredDevices.length === 0) return;
    const bounds = L.latLngBounds(
      filteredDevices.map((d) => [d.location.lat, d.location.lng] as [number, number])
    );
    mapRef.current.fitBounds(bounds, { padding: [48, 48], maxZoom: 12 });
  };

  const handleFocusDevice = (d: Device) => {
    mapRef.current?.flyTo([d.location.lat, d.location.lng], 12, { duration: 0.7 });
  };

  const hasFilters = query !== '' || regionFilter !== 'ALL' || provinceFilter !== 'ALL';

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs font-medium text-[var(--muted)]">โรงเรือนทั้งหมด</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-[var(--text)]">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">ครอบคลุม {regionSummary.filter((r) => r.total > 0).length} ภูมิภาค</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs font-medium text-[var(--muted)]">ออนไลน์</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {stats.online}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">รับส่งข้อมูลปกติ</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs font-medium text-[var(--muted)]">ออฟไลน์</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-[var(--muted)]">
            {stats.offline}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">รอการเชื่อมต่อกลับ</p>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
          <p className="text-xs font-medium text-[var(--muted)]">ค่าเกินเกณฑ์เฝ้าระวัง</p>
          <p className="mt-1.5 font-mono-num text-2xl font-semibold text-amber-600 dark:text-amber-400">
            {stats.alerts}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">อุณหภูมิหรือความชื้นสูง/ต่ำ</p>
        </div>
      </div>

      {/* Map + Filter panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-[var(--pri2)]" />
              <span>แผนที่โรงเรือนทั่วประเทศไทย</span>
              <span className="text-xs font-normal text-[var(--muted)]">
                ({filteredDevices.length} แห่ง)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleFitThailand}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--track)] cursor-pointer whitespace-nowrap"
              >
                <Globe2 className="h-3.5 w-3.5" />
                ทั่วประเทศ
              </button>
              <button
                type="button"
                onClick={handleFitDevices}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--track)] cursor-pointer whitespace-nowrap"
              >
                <Expand className="h-3.5 w-3.5" />
                พอดีหมุด
              </button>
              <button
                type="button"
                onClick={() => setSatellite((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  satellite
                    ? 'border-[var(--pri2)] bg-[var(--pri2)] text-white'
                    : 'border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--track)]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                {satellite ? 'ภาพดาวเทียม' : 'แผนที่ถนน'}
              </button>
            </div>
          </div>
          <div ref={mapContainerRef} className="h-[420px] w-full" />
        </div>

        {/* Filters + regional summary */}
        <div className="flex flex-col gap-5 xl:col-span-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <SlidersHorizontal className="h-4 w-4 text-[var(--pri2)]" />
                <span>ค้นหาและกรองพื้นที่</span>
              </div>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setRegionFilter('ALL');
                    setProvinceFilter('ALL');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--pri2)] hover:underline cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  ล้างตัวกรอง
                </button>
              )}
            </div>

            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ค้นหาชื่อโรงเรือน, พืช, จังหวัด..."
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2 pl-9 pr-3 text-sm text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
                <div>
                  <label className="mb-1 block text-xs text-[var(--muted)]">ภูมิภาค</label>
                  <select
                    value={regionFilter}
                    onChange={(e) => {
                      setRegionFilter(e.target.value as RegionName | 'ALL');
                      setProvinceFilter('ALL');
                    }}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                  >
                    <option value="ALL">ทุกภูมิภาค</option>
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[var(--muted)]">จังหวัด</label>
                  <select
                    value={provinceFilter}
                    onChange={(e) => setProvinceFilter(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                  >
                    <option value="ALL">ทุกจังหวัด</option>
                    {ALL_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4">
            <h4 className="mb-3 text-sm font-semibold">สรุปรายภาค</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    <th className="pb-2 font-medium">ภาค</th>
                    <th className="pb-2 text-right font-medium">ออนไลน์</th>
                    <th className="pb-2 text-right font-medium">ออฟไลน์</th>
                    <th className="pb-2 text-right font-medium">รวม</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {regionSummary.map((row) => (
                    <tr
                      key={row.region}
                      onClick={() =>
                        setRegionFilter((prev) =>
                          prev === row.region ? 'ALL' : row.region
                        )
                      }
                      className={`cursor-pointer transition-colors hover:bg-[var(--track)] ${
                        regionFilter === row.region ? 'bg-[var(--track)] font-medium' : ''
                      }`}
                    >
                      <td className="py-2 text-[var(--text)]">{row.region}</td>
                      <td className="py-2 text-right font-mono-num text-emerald-600 dark:text-emerald-400">
                        {row.online}
                      </td>
                      <td className="py-2 text-right font-mono-num text-[var(--muted)]">
                        {row.offline}
                      </td>
                      <td className="py-2 text-right font-mono-num font-medium text-[var(--text)]">
                        {row.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Greenhouse directory cards */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            รายการโรงเรือน ({filteredDevices.length})
          </h3>
        </div>

        {filteredDevices.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-10 text-center">
            <p className="text-sm font-medium text-[var(--text)]">
              ไม่พบโรงเรือนที่ตรงกับเงื่อนไขการค้นหา
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">
              ลองล้างตัวกรองภูมิภาคหรือค้นหาด้วยคำอื่น
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredDevices.map((d) => {
              const latest = d.history[d.history.length - 1];
              const tempSt = getSensorStatus('temp', latest?.temp);
              return (
                <div
                  key={d.id}
                  className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 transition-colors hover:border-[var(--pri2)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => handleFocusDevice(d)}
                        className="truncate text-left text-sm font-semibold text-[var(--text)] hover:text-[var(--pri2)] cursor-pointer"
                      >
                        {d.name}
                      </button>
                      <p className="mt-0.5 text-xs text-[var(--muted)]">
                        {d.location.province} · {d.crop} · {d.online ? 'ออนไลน์' : 'ออฟไลน์'}
                      </p>
                    </div>
                    <span
                      className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: d.online ? d.color : '#94a3b8' }}
                      title={d.online ? 'ออนไลน์' : 'ออฟไลน์'}
                    />
                  </div>

                  {latest && (
                    <div className="mt-4 grid grid-cols-3 gap-2 border-y border-[var(--border)] py-3 text-xs">
                      <div>
                        <span className="block text-[var(--muted)]">อุณหภูมิ</span>
                        <span
                          className="mt-0.5 block font-mono-num text-sm font-semibold"
                          style={{ color: tempSt.color }}
                        >
                          {latest.temp.toFixed(1)}°C
                        </span>
                      </div>
                      <div>
                        <span className="block text-[var(--muted)]">ความชื้น</span>
                        <span className="mt-0.5 block font-mono-num text-sm font-semibold text-[var(--text)]">
                          {latest.hum.toFixed(1)}%
                        </span>
                      </div>
                      <div>
                        <span className="block text-[var(--muted)]">ความเข้มแสง</span>
                        <span className="mt-0.5 block font-mono-num text-sm font-semibold text-[var(--text)]">
                          {formatLux(latest.lux)}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDevice(d.id, 'dash')}
                      className="flex-1 rounded-lg bg-[var(--pri2)] px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 cursor-pointer"
                    >
                      แดชบอร์ด
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDevice(d.id, 'control')}
                      className="flex-1 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--track)] cursor-pointer"
                    >
                      ควบคุมรีเลย์
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDevice(d.id, 'map')}
                      className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-[var(--text)] cursor-pointer"
                    >
                      แผนที่
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
