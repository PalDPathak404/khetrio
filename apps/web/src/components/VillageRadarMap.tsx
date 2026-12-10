'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MapPin, Navigation, ShieldCheck } from 'lucide-react';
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

function projectToRadar(
  center: GujaratLocationPreset,
  item: EquipmentListingItem,
  radiusKm: number,
  index: number
): { x: number; y: number } {
  const fallback = VILLAGE_COORDS[item.village.toLowerCase()];
  const lat = item.lat ?? fallback?.lat;
  const lng = item.lng ?? fallback?.lng;

  if (lat !== undefined && lng !== undefined) {
    const dyKm = (lat - center.lat) * 111.0;
    const dxKm = (lng - center.lng) * 111.0 * Math.cos((center.lat * Math.PI) / 180);
    const maxScale = Math.max(radiusKm, 10);
    const normX = Math.max(-0.88, Math.min(0.88, dxKm / maxScale));
    const normY = Math.max(-0.88, Math.min(0.88, -dyKm / maxScale));
    const jitterAngle = ((index * 137.5) * Math.PI) / 180;
    const jitter = index === 0 ? 0 : 10;
    return {
      x: 220 + normX * 165 + Math.cos(jitterAngle) * jitter,
      y: 220 + normY * 165 + Math.sin(jitterAngle) * jitter,
    };
  }

  const angle = ((index * 67 + 25) * Math.PI) / 180;
  const ratio = Math.min(0.86, Math.max(0.16, item.distance_km / Math.max(radiusKm, 10)));
  return {
    x: 220 + Math.cos(angle) * ratio * 165,
    y: 220 + Math.sin(angle) * ratio * 165,
  };
}

export function VillageRadarMap({
  lang,
  center,
  radiusKm,
  items,
  dateStr,
  startTime,
  endTime,
}: VillageRadarMapProps) {
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);
  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;
  const rings = [
    { km: Math.round(radiusKm * 0.35), r: 58 },
    { km: Math.round(radiusKm * 0.7), r: 114 },
    { km: radiusKm, r: 170 },
  ];

  return (
    <section
      className="rounded-xl border p-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] items-start"
      style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
      aria-label={t(lang, 'viewRadarMap')}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Navigation className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
            <h2 className="text-lg font-semibold">
              {t(lang, 'viewRadarMap')} · {center.village}, {center.taluka}
            </h2>
          </div>
          <span className="text-sm font-medium tabular-nums" style={{ color: colors.sage600 }}>
            {items.length} {t(lang, 'machinesFound')} · {radiusKm} km
          </span>
        </div>

        <div
          className="rounded-xl border overflow-hidden p-3"
          style={{ backgroundColor: colors.forest900, borderColor: colors.forest700 }}
        >
          <svg
            viewBox="0 0 440 440"
            className="w-full max-w-[440px] mx-auto block"
            role="img"
            aria-label={`${center.village} ${radiusKm} km equipment radar`}
          >
            {/* Coordinate crosshairs */}
            <line x1="220" y1="24" x2="220" y2="416" stroke="#315946" strokeWidth="1" strokeDasharray="4 4" />
            <line x1="24" y1="220" x2="416" y2="220" stroke="#315946" strokeWidth="1" strokeDasharray="4 4" />

            {/* Distance rings */}
            {rings.map((ring) => (
              <g key={ring.km}>
                <circle
                  cx="220"
                  cy="220"
                  r={ring.r}
                  fill="none"
                  stroke="#4C735F"
                  strokeWidth="1.2"
                  strokeOpacity="0.65"
                />
                <text
                  x="226"
                  y={220 - ring.r + 14}
                  fill="#DCE5DD"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  {ring.km} km
                </text>
              </g>
            ))}

            {/* Cardinal labels */}
            <text x="215" y="18" fill="#DCE5DD" fontSize="11" fontWeight="700">N</text>
            <text x="216" y="434" fill="#DCE5DD" fontSize="11" fontWeight="700">S</text>
            <text x="422" y="224" fill="#DCE5DD" fontSize="11" fontWeight="700">E</text>
            <text x="8" y="224" fill="#DCE5DD" fontSize="11" fontWeight="700">W</text>

            {/* Center village marker */}
            <circle cx="220" cy="220" r="10" fill={colors.gold500} fillOpacity="0.25" />
            <circle cx="220" cy="220" r="5" fill={colors.gold500} stroke={colors.ivory50} strokeWidth="2" />
            <text x="220" y="242" textAnchor="middle" fill={colors.ivory50} fontSize="12" fontWeight="700">
              {center.village}
            </text>

            {/* Equipment markers */}
            {items.map((item, idx) => {
              const pt = projectToRadar(center, item, radiusKm, idx);
              const active = selected?.id === item.id;
              return (
                <g
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  style={{ cursor: 'pointer' }}
                  role="button"
                  tabIndex={0}
                  aria-label={`${item.title} (${item.distance_km.toFixed(1)} km)`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(item.id);
                    }
                  }}
                >
                  {active && (
                    <circle cx={pt.x} cy={pt.y} r="18" fill={colors.gold500} fillOpacity="0.3" />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={active ? 11 : 8}
                    fill={item.is_available_for_window === false ? colors.statusDanger : colors.ivory50}
                    stroke={active ? colors.gold500 : colors.forest700}
                    strokeWidth={active ? 3 : 2}
                  />
                  <text
                    x={pt.x}
                    y={pt.y + 4}
                    textAnchor="middle"
                    fill={item.is_available_for_window === false ? colors.ivory50 : colors.forest900}
                    fontSize="10"
                    fontWeight="700"
                  >
                    {idx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <aside className="space-y-3">
        {selected ? (
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase" style={{ color: colors.sage600 }}>
                  {selected.category.replace('_', ' ')}
                </p>
                <h3 className="text-lg font-semibold mt-0.5">{selected.title}</h3>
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

            <p className="text-base font-bold tabular-nums">
              {formatPaiseToInr(selected.hourly_rate_paise)}
              {t(lang, 'perHour')} · {t(lang, 'deliveryFeeLabel')}:{' '}
              {formatPaiseToInr(selected.delivery_fee_paise)}
            </p>

            <Link
              href={`/equipment/${selected.id}?date=${dateStr}&start=${startTime}&end=${endTime}`}
              className="min-h-[44px] w-full inline-flex items-center justify-center rounded-lg px-4 py-2 text-base font-semibold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'viewDetails')}
            </Link>
          </div>
        ) : (
          <p className="text-base" style={{ color: colors.sage600 }}>
            {t(lang, 'noEquipmentFound')}
          </p>
        )}

        <div className="space-y-1.5">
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
              <span className="truncate">
                {idx + 1}. {item.title}
              </span>
              <span className="tabular-nums shrink-0 font-semibold" style={{ color: colors.sage600 }}>
                {item.distance_km.toFixed(1)} km
              </span>
            </button>
          ))}
        </div>
      </aside>
    </section>
  );
}
