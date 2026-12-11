'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck, LocateFixed, MapPin, Navigation, ShieldCheck } from 'lucide-react';
import {
  formatPaiseToInr,
  t,
  type EquipmentListingItem,
  type GujaratLocationPreset,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';

interface VillageRadarMapProps {
  lang: PreferredLanguage;
  center: GujaratLocationPreset;
  radiusKm: number;
  items: EquipmentListingItem[];
  dateStr: string;
  startTime: string;
  endTime: string;
  gpsActive?: boolean;
  gpsBusy?: boolean;
  onUseGps?: () => void;
}

const VILLAGE_COORDS: Readonly<Record<string, { lat: number; lng: number }>> = {
  ribda: { lat: 22.118, lng: 70.795 },
  shapar: { lat: 22.1489, lng: 70.7931 },
  gondal: { lat: 21.9619, lng: 70.7923 },
  rajkot: { lat: 22.3039, lng: 70.8022 },
  jasdan: { lat: 22.0367, lng: 71.204 },
  atkot: { lat: 22.0225, lng: 71.1536 },
  kalol: { lat: 23.2257, lng: 72.4959 },
};

function resolveCoords(
  item: EquipmentListingItem,
  center: GujaratLocationPreset,
  index: number
): { lat: number; lng: number } {
  if (typeof item.lat === 'number' && typeof item.lng === 'number' && Number.isFinite(item.lat) && Number.isFinite(item.lng)) {
    return { lat: item.lat, lng: item.lng };
  }
  const preset = VILLAGE_COORDS[item.village.trim().toLowerCase()];
  if (preset) {
    const angle = (index * 137.5 * Math.PI) / 180;
    const jitter = index === 0 ? 0 : 0.0045;
    return {
      lat: preset.lat + Math.sin(angle) * jitter,
      lng: preset.lng + Math.cos(angle) * jitter,
    };
  }
  const angle = ((index * 67 + 25) * Math.PI) / 180;
  const distDeg = Math.min(0.25, Math.max(0.015, item.distance_km / 111));
  return {
    lat: center.lat + Math.sin(angle) * distDeg,
    lng: center.lng + Math.cos(angle) * distDeg,
  };
}

function buildWebLeafletSrcDoc(
  center: { lat: number; lng: number; label: string },
  radiusKm: number,
  pins: Array<{
    id: string;
    lat: number;
    lng: number;
    price: string;
    title: string;
    available: boolean;
  }>,
  selectedId: string | null,
  satellite: boolean
): string {
  const payload = JSON.stringify({ center, radiusKm, pins, selectedId, satellite });
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #e8efe9; font-family: system-ui, -apple-system, sans-serif; }
    .k-pin {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 5px 10px; border-radius: 10px; font-size: 12px; font-weight: 800;
      white-space: nowrap; border: 2px solid #143326;
      background: #FAF8F2; color: #143326;
      box-shadow: 0 3px 10px rgba(16,42,31,0.28);
      transform: translate(-50%, -100%);
      transition: transform 0.15s ease;
    }
    .k-pin.selected {
      background: #D99B2E; color: #14221B; border-color: #143326;
      transform: translate(-50%, -108%) scale(1.08);
      z-index: 999 !important;
    }
    .k-pin.busy { background: #B83A2D; color: #FAF8F2; border-color: #FAF8F2; }
    .k-dot { width: 7px; height: 7px; border-radius: 50%; background: #1E7A46; display: inline-block; }
    .k-pin.selected .k-dot { background: #143326; }
    .k-pin.busy .k-dot { background: #FAF8F2; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const cfg = ${payload};
    const map = L.map('map', { zoomControl: true, attributionControl: true }).setView([cfg.center.lat, cfg.center.lng], 11);
    if (cfg.satellite) {
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18,
        attribution: 'Esri World Imagery'
      }).addTo(map);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; CARTO'
      }).addTo(map);
    } else {
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap &copy; CARTO'
      }).addTo(map);
    }

    L.circle([cfg.center.lat, cfg.center.lng], {
      radius: cfg.radiusKm * 1000,
      color: '#1F4D3A',
      weight: 1.5,
      dashArray: '6 6',
      fillColor: '#1F4D3A',
      fillOpacity: 0.08
    }).addTo(map);

    L.circleMarker([cfg.center.lat, cfg.center.lng], {
      radius: 7,
      color: '#FAF8F2',
      weight: 2.5,
      fillColor: '#1E7A46',
      fillOpacity: 1
    }).bindTooltip(cfg.center.label, { direction: 'top' }).addTo(map);

    const bounds = [[cfg.center.lat, cfg.center.lng]];
    cfg.pins.forEach((p) => {
      bounds.push([p.lat, p.lng]);
      const cls = 'k-pin' + (p.id === cfg.selectedId ? ' selected' : '') + (!p.available ? ' busy' : '');
      const icon = L.divIcon({
        className: '',
        html: '<div class="' + cls + '"><span class="k-dot"></span><span>' + p.price + '</span></div>',
        iconSize: [0, 0]
      });
      const marker = L.marker([p.lat, p.lng], { icon }).addTo(map);
      marker.on('click', () => {
        window.parent.postMessage({ type: 'KHETRIO_SELECT_PIN', id: p.id }, '*');
      });
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 13 });
    }
  </script>
</body>
</html>`;
}

export function VillageRadarMap({
  lang,
  center,
  radiusKm,
  items,
  dateStr,
  startTime,
  endTime,
  gpsActive = false,
  gpsBusy = false,
  onUseGps,
}: VillageRadarMapProps) {
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);
  const [satellite, setSatellite] = useState(false);

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; id?: string } | null;
      if (data?.type === 'KHETRIO_SELECT_PIN' && typeof data.id === 'string') {
        setSelectedId(data.id);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const pins = useMemo(
    () =>
      items.map((item, idx) => {
        const pt = resolveCoords(item, center, idx);
        const rate = item.hourly_rate_paise ?? item.per_acre_rate_paise ?? item.daily_rate_paise;
        return {
          id: item.id,
          lat: pt.lat,
          lng: pt.lng,
          price: formatPaiseToInr(rate),
          title: item.title,
          available: item.is_available_for_window !== false,
        };
      }),
    [items, center]
  );

  const srcDoc = useMemo(
    () =>
      buildWebLeafletSrcDoc(
        { lat: center.lat, lng: center.lng, label: gpsActive ? 'Your GPS' : center.village },
        radiusKm,
        pins,
        selected?.id ?? null,
        satellite
      ),
    [center, gpsActive, radiusKm, pins, selected?.id, satellite]
  );

  return (
    <section
      className="rounded-2xl border p-4 sm:p-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start"
      style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
      aria-label={t(lang, 'viewRadarMap')}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Navigation className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
            <h2 className="text-lg font-bold" style={{ color: colors.forest900 }}>
              {t(lang, 'viewRadarMap')} · {gpsActive ? 'My GPS Location' : `${center.village}, ${center.taluka}`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onUseGps && (
              <button
                type="button"
                onClick={onUseGps}
                disabled={gpsBusy}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold"
                style={{
                  backgroundColor: gpsActive ? colors.forest700 : colors.ivory50,
                  borderColor: gpsActive ? colors.forest700 : colors.sage600,
                  color: gpsActive ? colors.ivory50 : colors.forest900,
                }}
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
                <span>{gpsBusy ? 'Locating…' : 'Use My GPS'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSatellite((s) => !s)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold"
              style={{
                backgroundColor: satellite ? colors.forest900 : colors.ivory50,
                borderColor: satellite ? colors.forest900 : colors.sage600,
                color: satellite ? colors.ivory50 : colors.forest900,
              }}
            >
              <span>{satellite ? 'Street Map' : 'Satellite'}</span>
            </button>

            <span className="text-sm font-semibold tabular-nums" style={{ color: colors.sage600 }}>
              {items.length} {t(lang, 'machinesFound')} · {radiusKm} km
            </span>
          </div>
        </div>

        <div
          className="rounded-xl border overflow-hidden shadow-inner"
          style={{ borderColor: colors.sage200, backgroundColor: '#E8EFE9' }}
        >
          <iframe
            title="Live Machinery Map"
            srcDoc={srcDoc}
            className="w-full h-[430px] sm:h-[480px] block border-0"
            sandbox="allow-scripts"
          />
        </div>
      </div>

      <aside className="space-y-3">
        {selected ? (
          <div
            className="rounded-xl border p-4 space-y-3 shadow-sm"
            style={{ backgroundColor: colors.ivory50, borderColor: colors.gold500 }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide" style={{ color: colors.sage600 }}>
                  {selected.category.replace(/_/g, ' ')}
                </p>
                <h3 className="text-lg font-bold mt-0.5" style={{ color: colors.forest900 }}>
                  {selected.title}
                </h3>
              </div>
              {selected.equipment_verified_at && (
                <ShieldCheck className="w-5 h-5 shrink-0" style={{ color: colors.statusSuccess }} aria-hidden="true" />
              )}
            </div>

            <p className="text-sm flex items-center gap-1.5 tabular-nums" style={{ color: colors.sage600 }}>
              <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {selected.village}, {selected.taluka} · {selected.distance_km.toFixed(1)} km
              </span>
            </p>

            <p className="text-base font-bold tabular-nums" style={{ color: colors.forest900 }}>
              {formatPaiseToInr(selected.hourly_rate_paise ?? selected.per_acre_rate_paise ?? selected.daily_rate_paise)}
              {selected.hourly_rate_paise
                ? t(lang, 'perHour')
                : selected.per_acre_rate_paise
                  ? t(lang, 'perAcre')
                  : t(lang, 'perDay')}{' '}
              · {t(lang, 'deliveryFeeLabel')}: {formatPaiseToInr(selected.delivery_fee_paise)}
            </p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link
                href={`/equipment/${selected.id}?date=${dateStr}&start=${startTime}&end=${endTime}`}
                className="min-h-[44px] inline-flex items-center justify-center rounded-lg border px-3 py-2 text-sm font-semibold"
                style={{
                  backgroundColor: colors.ivory100,
                  borderColor: colors.sage600,
                  color: colors.forest900,
                }}
              >
                {t(lang, 'viewDetails')}
              </Link>
              <Link
                href={`/equipment/${selected.id}/book?date=${dateStr}&start=${startTime}&end=${endTime}`}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold"
                style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
              >
                <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                <span>{t(lang, 'requestBooking')}</span>
              </Link>
            </div>
          </div>
        ) : (
          <p className="text-base" style={{ color: colors.sage600 }}>
            {t(lang, 'noEquipmentFound')}
          </p>
        )}

        <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className="w-full min-h-[44px] text-left rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-sm font-medium transition-colors"
              style={{
                backgroundColor: selected?.id === item.id ? colors.gold100 : colors.ivory50,
                borderColor: selected?.id === item.id ? colors.gold500 : colors.sage200,
              }}
            >
              <span className="truncate font-semibold" style={{ color: colors.forest900 }}>
                {idx + 1}. {item.title}
              </span>
              <span className="tabular-nums shrink-0 font-bold" style={{ color: colors.sage600 }}>
                {item.distance_km.toFixed(1)} km
              </span>
            </button>
          ))}
        </div>
      </aside>
    </section>
  );
}
