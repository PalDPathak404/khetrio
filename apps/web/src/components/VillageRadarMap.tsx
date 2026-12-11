'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarCheck,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  ShieldCheck,
} from 'lucide-react';
import {
  formatPaiseToInr,
  t,
  type EquipmentListingItem,
  type GujaratLocationPreset,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';

type BasemapMode = 'street' | 'topo' | 'satellite';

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
  if (
    typeof item.lat === 'number' &&
    typeof item.lng === 'number' &&
    Number.isFinite(item.lat) &&
    Number.isFinite(item.lng)
  ) {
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
    village: string;
    distanceKm: string;
    available: boolean;
    verified: boolean;
  }>,
  selectedId: string | null,
  basemap: BasemapMode
): string {
  const payload = JSON.stringify({ center, radiusKm, pins, selectedId, basemap });
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map {
      margin: 0; padding: 0; width: 100%; height: 100%;
      background: #e3ece5;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    }
    .leaflet-control-zoom {
      border: 1px solid rgba(20,51,38,0.18) !important;
      border-radius: 10px !important;
      overflow: hidden;
      box-shadow: 0 4px 14px rgba(16,42,31,0.14) !important;
    }
    .leaflet-control-zoom a {
      background: #FAF8F2 !important;
      color: #143326 !important;
      font-weight: 700 !important;
    }
    .leaflet-control-attribution {
      font-size: 10px !important;
      background: rgba(251, 249, 244, 0.85) !important;
      color: #365042 !important;
      border-top-left-radius: 6px;
    }
    .k-pin {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 11px;
      border-radius: 10px;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: -0.01em;
      white-space: nowrap;
      border: 2px solid #143326;
      background: #FAF8F2;
      color: #143326;
      box-shadow: 0 4px 14px rgba(16,42,31,0.28);
      transform: translate(-50%, -100%);
      transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
      cursor: pointer;
    }
    .k-pin:hover {
      transform: translate(-50%, -108%) scale(1.05);
      box-shadow: 0 6px 18px rgba(16,42,31,0.36);
    }
    .k-pin.selected {
      background: #D99B2E;
      color: #132119;
      border-color: #143326;
      transform: translate(-50%, -112%) scale(1.1);
      box-shadow: 0 8px 22px rgba(16,42,31,0.42);
      z-index: 999 !important;
    }
    .k-pin.busy {
      background: #B83A2D;
      color: #FAF8F2;
      border-color: #FAF8F2;
    }
    .k-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #1E7A46;
      display: inline-block;
      flex-shrink: 0;
    }
    .k-pin.verified .k-dot { background: #C58B2A; }
    .k-pin.selected .k-dot { background: #143326; }
    .k-pin.busy .k-dot { background: #FAF8F2; }
    .k-center-pulse {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #1E7A46;
      border: 3px solid #FAF8F2;
      box-shadow: 0 0 0 6px rgba(30, 122, 70, 0.28), 0 2px 8px rgba(0,0,0,0.25);
    }
    .leaflet-tooltip {
      background: #143326;
      color: #FAF8F2;
      border: 1px solid #C58B2A;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 600;
      padding: 4px 8px;
      box-shadow: 0 4px 12px rgba(16,42,31,0.3);
    }
    .leaflet-tooltip-top:before { border-top-color: #143326; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const cfg = ${payload};
    const map = L.map('map', { zoomControl: true, attributionControl: true }).setView([cfg.center.lat, cfg.center.lng], 11);

    if (cfg.basemap === 'satellite') {
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18,
        attribution: 'Esri World Imagery'
      }).addTo(map);
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18,
        attribution: 'Esri Places'
      }).addTo(map);
    } else if (cfg.basemap === 'topo') {
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18,
        attribution: 'Esri World Topo'
      }).addTo(map);
    } else {
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18,
        attribution: 'Esri World Street Map'
      }).addTo(map);
    }

    const radiusCircle = L.circle([cfg.center.lat, cfg.center.lng], {
      radius: cfg.radiusKm * 1000,
      color: cfg.basemap === 'satellite' ? '#EDBD5D' : '#143326',
      weight: 1.75,
      dashArray: '6 6',
      fillColor: cfg.basemap === 'satellite' ? '#EDBD5D' : '#1F4D3A',
      fillOpacity: 0.09
    }).addTo(map);

    const centerIcon = L.divIcon({
      className: '',
      html: '<div class="k-center-pulse"></div>',
      iconSize: [16, 16],
      iconAnchor: [8, 8]
    });
    L.marker([cfg.center.lat, cfg.center.lng], { icon: centerIcon, zIndexOffset: 500 })
      .bindTooltip(cfg.center.label, { direction: 'top', offset: [0, -10] })
      .addTo(map);

    const bounds = [[cfg.center.lat, cfg.center.lng]];
    cfg.pins.forEach((p) => {
      bounds.push([p.lat, p.lng]);
      const cls =
        'k-pin' +
        (p.verified ? ' verified' : '') +
        (p.id === cfg.selectedId ? ' selected' : '') +
        (!p.available ? ' busy' : '');
      const icon = L.divIcon({
        className: '',
        html: '<div class="' + cls + '"><span class="k-dot"></span><span>' + p.price + '</span></div>',
        iconSize: [0, 0]
      });
      const marker = L.marker([p.lat, p.lng], {
        icon,
        zIndexOffset: p.id === cfg.selectedId ? 900 : 200
      })
        .bindTooltip(p.title + ' · ' + p.distanceKm + ' km', { direction: 'top', offset: [0, -28] })
        .addTo(map);
      marker.on('click', () => {
        window.parent.postMessage({ type: 'KHETRIO_SELECT_PIN', id: p.id }, '*');
      });
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 13 });
    } else {
      map.fitBounds(radiusCircle.getBounds(), { padding: [24, 24] });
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
  const [basemap, setBasemap] = useState<BasemapMode>('street');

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
          village: item.village,
          distanceKm: item.distance_km.toFixed(1),
          available: item.is_available_for_window !== false,
          verified: Boolean(item.equipment_verified_at),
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
        basemap
      ),
    [center, gpsActive, radiusKm, pins, selected?.id, basemap]
  );

  return (
    <section
      className="rounded-2xl border p-4 sm:p-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_350px] items-start shadow-sm"
      style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
      aria-label={t(lang, 'viewRadarMap')}
    >
      <div className="space-y-3">
        {/* Clean Map Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-9 h-9 rounded-lg grid place-items-center shrink-0"
              style={{ backgroundColor: colors.forest900, color: colors.gold500 }}
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold truncate" style={{ color: colors.forest900 }}>
                {t(lang, 'viewRadarMap')} ·{' '}
                {gpsActive ? 'My GPS Location' : `${center.village}, ${center.taluka}`}
              </h2>
              <p className="text-xs font-semibold tabular-nums" style={{ color: colors.sage600 }}>
                {items.length} {t(lang, 'machinesFound')} · {radiusKm} km radius
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onUseGps && (
              <button
                type="button"
                onClick={onUseGps}
                disabled={gpsBusy}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors"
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

            {/* 3-Mode Basemap Segmented Control (100% Free Esri Public Tiles) */}
            <div
              className="inline-flex items-center rounded-lg border p-0.5"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              role="group"
              aria-label="Map style"
            >
              <Layers className="w-3.5 h-3.5 mx-2 shrink-0" style={{ color: colors.sage600 }} aria-hidden="true" />
              {(['street', 'topo', 'satellite'] as const).map((mode) => {
                const active = basemap === mode;
                const label =
                  mode === 'street' ? 'Street' : mode === 'topo' ? 'Terrain' : 'Satellite';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setBasemap(mode)}
                    aria-pressed={active}
                    className="min-h-[32px] px-2.5 rounded-md text-xs font-bold transition-colors"
                    style={{
                      backgroundColor: active ? colors.forest900 : 'transparent',
                      color: active ? colors.ivory50 : colors.forest900,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Interactive Esri Leaflet Viewport */}
        <div
          className="rounded-xl border overflow-hidden shadow-inner"
          style={{ borderColor: colors.sage200, backgroundColor: '#E3ECE5' }}
        >
          <iframe
            title="Live Machinery Map"
            srcDoc={srcDoc}
            className="w-full h-[440px] sm:h-[500px] block border-0"
            sandbox="allow-scripts"
          />
        </div>

        {/* Minimal Unboxed Legend Row */}
        <div
          className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-semibold"
          style={{ color: colors.sage600 }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: colors.statusSuccess }} />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: colors.gold500 }} />
            Selected / Verified
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: colors.statusDanger }} />
            Busy for slot
          </span>
          <span className="ml-auto tabular-nums">Esri Free Public Basemap</span>
        </div>
      </div>

      {/* Right-hand Machine Inspector & Ranked List */}
      <aside className="space-y-3">
        {selected ? (
          <div
            className="rounded-xl border p-4 space-y-3 shadow-sm"
            style={{ backgroundColor: colors.ivory50, borderColor: colors.gold500 }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wide" style={{ color: colors.sage600 }}>
                  {selected.category.replace(/_/g, ' ')} · {selected.brand_model}
                </p>
                <h3 className="text-lg font-bold mt-0.5 leading-snug" style={{ color: colors.forest900 }}>
                  {selected.title}
                </h3>
              </div>
              {selected.equipment_verified_at && (
                <ShieldCheck
                  className="w-5 h-5 shrink-0"
                  style={{ color: colors.statusSuccess }}
                  aria-hidden="true"
                />
              )}
            </div>

            <p className="text-sm flex items-center gap-1.5 tabular-nums" style={{ color: colors.sage600 }}>
              <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {selected.village}, {selected.taluka} · {selected.distance_km.toFixed(1)} km away
              </span>
            </p>

            <div
              className="rounded-lg border px-3 py-2.5 flex items-baseline justify-between gap-2 tabular-nums"
              style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
            >
              <span className="text-xl font-bold" style={{ color: colors.forest900 }}>
                {formatPaiseToInr(
                  selected.hourly_rate_paise ?? selected.per_acre_rate_paise ?? selected.daily_rate_paise
                )}
                <span className="text-xs font-semibold ml-0.5" style={{ color: colors.sage600 }}>
                  {selected.hourly_rate_paise
                    ? t(lang, 'perHour')
                    : selected.per_acre_rate_paise
                      ? t(lang, 'perAcre')
                      : t(lang, 'perDay')}
                </span>
              </span>
              <span className="text-xs font-semibold" style={{ color: colors.sage600 }}>
                {t(lang, 'deliveryFeeLabel')}: {formatPaiseToInr(selected.delivery_fee_paise)}
              </span>
            </div>

            <p className="text-xs font-semibold" style={{ color: colors.sage600 }}>
              {selected.horsepower ? `${selected.horsepower} HP · ` : ''}
              {selected.operator_included ? t(lang, 'operatorIncluded') : t(lang, 'fuelExtra')}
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
          <div
            className="rounded-xl border p-4 text-sm font-medium"
            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200, color: colors.sage600 }}
          >
            {t(lang, 'noEquipmentFound')}
          </div>
        )}

        <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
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
