import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, ExternalLink, Layers, MapPin, Save, Search, X } from 'lucide-react';
import { PROVINCES_BY_REGION, REGIONS } from '../constants';
import type { Device, DeviceLocation, RegionName } from '../types';

interface MapPageProps {
  device: Device;
  onSaveLocation: (deviceId: string, location: DeviceLocation) => void;
  onToast: (message: string, type?: 'ok' | 'err' | 'info') => void;
}

interface SearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const OSM_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const SAT_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export function MapPage({ device, onSaveLocation, onToast }: MapPageProps) {
  const [place, setPlace] = useState(device.location.place);
  const [lat, setLat] = useState(String(device.location.lat));
  const [lng, setLng] = useState(String(device.location.lng));
  const [region, setRegion] = useState<RegionName>(device.location.region);
  const [province, setProvince] = useState(device.location.province);
  const [locating, setLocating] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [satellite, setSatellite] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const bestPosRef = useRef<GeolocationPosition | null>(null);

  const stopGpsWatch = (showFinalToast = false) => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    setLocating(false);

    if (showFinalToast && bestPosRef.current) {
      const acc = Math.round(bestPosRef.current.coords.accuracy);
      if (acc <= 30) {
        onToast(`ระบุตำแหน่งแม่นยำแล้ว (±${acc} ม.)`);
      } else if (acc <= 200) {
        onToast(`อัปเดตตำแหน่งแล้ว ความคลาดเคลื่อนประมาณ ±${acc} ม.`, 'info');
      } else {
        onToast(
          `สัญญาณตำแหน่งมีความคลาดเคลื่อนสูง (±${acc.toLocaleString('en-US')} ม.) แนะนำให้เปิดภาพดาวเทียมแล้วลากหมุดวางให้ตรงจุด`,
          'info'
        );
      }
    }
  };

  useEffect(() => {
    setPlace(device.location.place);
    setLat(String(device.location.lat));
    setLng(String(device.location.lng));
    setRegion(device.location.region);
    setProvince(device.location.province);
    setAccuracy(null);
  }, [device.id, device.location]);

  // Clear active GPS watcher on unmount
  useEffect(() => {
    return () => stopGpsWatch(false);
  }, []);

  // Initialize interactive picker map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const initLat = Number(lat) || 13.75;
    const initLng = Number(lng) || 100.5;
    const map = L.map(mapContainerRef.current).setView([initLat, initLng], 15);

    const tileLayer = L.tileLayer(OSM_URL, {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const icon = L.divIcon({
      className: '',
      html: `<div class="sf-pin" style="width:32px;height:32px;background:${device.color};">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path>
          <circle cx="12" cy="10" r="3"></circle>
        </svg>
      </div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });

    const marker = L.marker([initLat, initLng], { icon, draggable: true }).addTo(map);

    const onManualMove = (newLat: number, newLng: number) => {
      stopGpsWatch(false);
      setLat(newLat.toFixed(6));
      setLng(newLng.toFixed(6));
      setAccuracy(null);
      if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
    };

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onManualMove(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onManualMove(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    tileRef.current = tileLayer;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between street and satellite tiles
  useEffect(() => {
    if (!tileRef.current) return;
    tileRef.current.setUrl(satellite ? SAT_URL : OSM_URL);
  }, [satellite]);

  // Move marker when lat/lng changes
  useEffect(() => {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!mapRef.current || !markerRef.current || Number.isNaN(nLat) || Number.isNaN(nLng)) {
      return;
    }
    markerRef.current.setLatLng([nLat, nLng]);
    mapRef.current.panTo([nLat, nLng]);
  }, [lat, lng]);

  const updateAccuracyCircle = (latitude: number, longitude: number, acc: number) => {
    const map = mapRef.current;
    if (!map) return;
    if (circleRef.current) {
      circleRef.current.setLatLng([latitude, longitude]).setRadius(acc);
    } else {
      circleRef.current = L.circle([latitude, longitude], {
        radius: acc,
        color: '#2563eb',
        weight: 1.5,
        fillColor: '#3b82f6',
        fillOpacity: 0.14,
      }).addTo(map);
    }
  };

  const handleUseGPS = () => {
    if (locating) {
      stopGpsWatch(true);
      return;
    }
    if (!navigator.geolocation) {
      onToast('เบราว์เซอร์นี้ไม่รองรับการดึงพิกัด GPS กรุณาค้นหาสถานที่หรือคลิกบนแผนที่แทน', 'err');
      return;
    }

    bestPosRef.current = null;
    setLocating(true);
    setAccuracy(null);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy: acc } = pos.coords;
        const prevBest = bestPosRef.current;

        // Keep only the sharpest (smallest accuracy radius) reading
        if (!prevBest || acc < prevBest.coords.accuracy) {
          bestPosRef.current = pos;
          setLat(latitude.toFixed(6));
          setLng(longitude.toFixed(6));
          setAccuracy(Math.round(acc));
          updateAccuracyCircle(latitude, longitude, acc);

          const zoom = acc <= 30 ? 18 : acc <= 100 ? 16 : acc <= 500 ? 14 : 12;
          mapRef.current?.flyTo([latitude, longitude], zoom, { duration: 0.6 });

          if (acc <= 25) {
            stopGpsWatch(true);
          }
        }
      },
      (err) => {
        stopGpsWatch(false);
        if (err.code === err.PERMISSION_DENIED) {
          onToast(
            'ไม่ได้รับอนุญาตเข้าถึงตำแหน่ง กรุณากดอนุญาต (Allow) หรือค้นหา/ลากหมุดบนแผนที่แทน',
            'err'
          );
        } else if (err.code === err.TIMEOUT) {
          onToast('ค้นหาสัญญาณ GPS นานเกินไป กรุณาลองอีกครั้งในที่โล่งหรือค้นหาชื่อสถานที่', 'err');
        } else {
          onToast('ไม่สามารถระบุตำแหน่งปัจจุบันได้ กรุณาค้นหาชื่อสถานที่หรือคลิกเลือกบนแผนที่', 'err');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    // Stop sampling after 12 seconds and keep the most accurate reading collected
    stopTimerRef.current = window.setTimeout(() => {
      if (bestPosRef.current) {
        stopGpsWatch(true);
      } else {
        stopGpsWatch(false);
        onToast('ยังจับสัญญาณ GPS ที่แม่นยำไม่ได้ กรุณาลองใหม่หรือลากหมุดบนแผนที่', 'err');
      }
    }, 12000);
  };

  const handleSearchPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setSearchResults([]);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&countrycodes=th&limit=5&accept-language=th`
      );
      const data = (await res.json()) as SearchResult[];
      setSearchResults(data);
      if (data.length === 0) {
        onToast('ไม่พบสถานที่ที่ค้นหา ลองพิมพ์ชื่อตำบล อำเภอ หรือจังหวัดเพิ่มเติม', 'info');
      }
    } catch {
      onToast('ไม่สามารถค้นหาสถานที่ได้ในขณะนี้', 'err');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectResult = (item: SearchResult) => {
    stopGpsWatch(false);
    const nLat = Number(item.lat);
    const nLng = Number(item.lon);
    setLat(nLat.toFixed(6));
    setLng(nLng.toFixed(6));
    setPlace(item.display_name.split(',')[0].trim());
    setAccuracy(null);
    if (circleRef.current) {
      circleRef.current.remove();
      circleRef.current = null;
    }
    setSearchResults([]);
    mapRef.current?.flyTo([nLat, nLng], 16, { duration: 0.7 });
    onToast('ย้ายหมุดไปยังสถานที่ที่เลือกแล้ว สามารถลากปรับละเอียดได้');
  };

  const handleSave = () => {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (Number.isNaN(nLat) || Number.isNaN(nLng) || nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
      onToast('ค่าละติจูดหรือลองจิจูดไม่ถูกต้อง', 'err');
      return;
    }
    onSaveLocation(device.id, {
      place: place.trim() || device.name,
      lat: nLat,
      lng: nLng,
      region,
      province,
    });
    onToast('บันทึกพิกัดโรงเรือนเรียบร้อย');
  };

  const gmapHref = `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
  const provinceOptions = PROVINCES_BY_REGION[region] || [];

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 xl:col-span-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <MapPin className="h-4 w-4 text-[var(--pri2)]" />
          ตั้งค่าพิกัดโรงเรือน
        </h3>
        <p className="mt-1 text-xs text-[var(--muted)]">
          ค้นหาชื่อสถานที่ กดใช้ GPS หรือลากหมุดบนภาพดาวเทียมให้ตรงหลังคาโรงเรือน
        </p>

        <div className="mt-5 space-y-3.5">
          <label className="block">
            <span className="mb-1 block text-xs text-[var(--muted)]">ชื่อสถานที่</span>
            <input
              type="text"
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              placeholder="เช่น ศูนย์เกษตรอัจฉริยะ บุรีรัมย์"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--pri2)]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">ละติจูด (Lat)</span>
              <input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono-num text-sm text-[var(--text)] outline-none focus:border-[var(--pri2)]"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">ลองจิจูด (Lng)</span>
              <input
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono-num text-sm text-[var(--text)] outline-none focus:border-[var(--pri2)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">ภูมิภาค</span>
              <select
                value={region}
                onChange={(e) => {
                  const nextRegion = e.target.value as RegionName;
                  setRegion(nextRegion);
                  setProvince(PROVINCES_BY_REGION[nextRegion]?.[0] ?? province);
                }}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-[var(--muted)]">จังหวัด</span>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
              >
                {provinceOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
                {!provinceOptions.includes(province) && (
                  <option value={province}>{province}</option>
                )}
              </select>
            </label>
          </div>

          <div className="space-y-2 pt-2">
            <button
              type="button"
              onClick={handleUseGPS}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                locating
                  ? 'border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--track)]'
              }`}
            >
              <Crosshair className={`h-3.5 w-3.5 ${locating ? 'animate-spin' : ''}`} />
              {locating
                ? accuracy !== null
                  ? `กำลังปรับสัญญาณ (±${accuracy} ม.) · กดหยุด`
                  : 'กำลังจับสัญญาณ GPS... · กดหยุด'
                : 'ใช้ตำแหน่งปัจจุบัน (GPS แม่นยำ)'}
            </button>
            {accuracy !== null && !locating && (
              <p
                className={`text-[11px] font-mono-num ${
                  accuracy <= 30
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : accuracy <= 200
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                ความคลาดเคลื่อนล่าสุด: ±{accuracy.toLocaleString('en-US')} เมตร
                {accuracy > 200 && ' (แนะนำลากหมุดบนภาพดาวเทียม)'}
              </p>
            )}
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--pri2)] px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              บันทึกพิกัดโรงเรือน
            </button>
            <a
              href={gmapHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--track)] hover:text-[var(--text)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              เปิดใน Google Maps
            </a>
          </div>
        </div>
      </div>

      <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] xl:col-span-8">
        <div className="relative border-b border-[var(--border)] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleSearchPlace} className="relative flex min-w-[200px] flex-1 gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อสถานที่ ตำบล อำเภอ จังหวัด..."
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] py-1.5 pl-8 pr-8 text-xs text-[var(--text)] outline-none focus:border-[var(--pri2)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults([]);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                    aria-label="ล้างคำค้นหา"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={searching}
                className="rounded-lg bg-[var(--pri2)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {searching ? 'กำลังค้นหา...' : 'ค้นหา'}
              </button>
            </form>
            <button
              type="button"
              onClick={() => setSatellite((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                satellite
                  ? 'border-[var(--pri2)] bg-[var(--pri2)] text-white'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--track)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {satellite ? 'ภาพดาวเทียม' : 'แผนที่ถนน'}
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--card)] shadow-md">
              {searchResults.map((item) => (
                <button
                  key={item.place_id}
                  type="button"
                  onClick={() => handleSelectResult(item)}
                  className="flex w-full items-start gap-2 border-b border-[var(--border)] px-3 py-2 text-left text-xs text-[var(--text)] last:border-b-0 hover:bg-[var(--track)] cursor-pointer"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--pri2)]" />
                  <span className="leading-snug">{item.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div ref={mapContainerRef} className="h-[440px] w-full" />
      </div>
    </div>
  );
}
