'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  DEMO_EQUIPMENT_CATALOG,
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  calculateHaversineKm,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  getLowestRatePaise,
  t,
  type EquipmentCategory,
  type EquipmentListingItem,
  type FarmWorkOperation,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { VoiceDiscoveryBar } from '@/components/VoiceDiscoveryBar';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

type SortMode = 'nearest' | 'lowest_rate';

const RADIUS_OPTIONS = [10, 15, 25, 50] as const;
const CATEGORY_OPTIONS: readonly EquipmentCategory[] = [
  'tractor',
  'rotavator',
  'cultivator',
  'plough',
  'seed_drill',
  'sprayer',
  'harvester',
  'thresher',
  'laser_leveler',
  'trailer',
];

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

function getOperationLabel(lang: PreferredLanguage, op: FarmWorkOperation): string {
  switch (op) {
    case 'ploughing':
      return t(lang, 'opPloughing');
    case 'rotavation':
      return t(lang, 'opRotavation');
    case 'sowing':
      return t(lang, 'opSowing');
    case 'spraying':
      return t(lang, 'opSpraying');
    case 'harvesting':
      return t(lang, 'opHarvesting');
    case 'haulage':
      return t(lang, 'opHaulage');
    case 'leveling':
      return t(lang, 'opLeveling');
  }
}

export default function ExplorePage() {
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [presetId, setPresetId] = useState<string>('ribda');
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [operation, setOperation] = useState<FarmWorkOperation | 'all'>('all');
  const [category, setCategory] = useState<EquipmentCategory | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('nearest');
  const [items, setItems] = useState<EquipmentListingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [usingDemoData, setUsingDemoData] = useState(!configured);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLang(readCookieLang());
  }, []);

  const selectedPreset = useMemo(
    () =>
      GUJARAT_LOCATION_PRESETS.find((p) => p.id === presetId) ?? GUJARAT_LOCATION_PRESETS[0]!,
    [presetId]
  );

  useEffect(() => {
    let active = true;

    const loadFallback = () => {
      const computed = DEMO_EQUIPMENT_CATALOG.map((item) => ({
        ...item,
        distance_km:
          item.lat !== undefined && item.lng !== undefined
            ? Number(
                calculateHaversineKm(
                  selectedPreset.lat,
                  selectedPreset.lng,
                  item.lat,
                  item.lng
                ).toFixed(1)
              )
            : item.distance_km,
      })).filter((item) => item.distance_km <= radiusKm);

      if (active) {
        setItems(computed);
        setUsingDemoData(true);
        setLoading(false);
      }
    };

    const supabase = createClient();
    if (!supabase) {
      loadFallback();
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError(null);

    (async () => {
      const { data, error: rpcError } = await supabase.rpc('search_nearby_equipment', {
        p_lat: selectedPreset.lat,
        p_lng: selectedPreset.lng,
        p_radius_km: radiusKm,
        p_category: category === 'all' ? null : category,
      });

      if (!active) return;

      if (rpcError) {
        setError(rpcError.message);
        loadFallback();
        return;
      }

      setItems((data as EquipmentListingItem[]) ?? []);
      setUsingDemoData(false);
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [selectedPreset, radiusKm, category]);

  const filteredItems = useMemo(() => {
    const opDef =
      operation === 'all' ? null : FARMWORK_OPERATIONS.find((o) => o.id === operation) ?? null;

    const list = items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (opDef && !opDef.categories.includes(item.category)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'lowest_rate') {
        return getLowestRatePaise(a) - getLowestRatePaise(b);
      }
      return a.distance_km - b.distance_km;
    });
  }, [items, operation, category, sortMode]);

  return (
    <main
      className="min-h-screen px-4 py-8 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <header
          className="rounded-xl border p-6"
          style={{
            backgroundColor: colors.forest900,
            borderColor: colors.forest700,
            color: colors.ivory50,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold sm:text-3xl">{t(lang, 'exploreTitle')}</h1>
              <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                {t(lang, 'exploreSubtitle')}
              </p>
            </div>
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-medium"
              style={{ borderColor: colors.sage600, color: colors.ivory50 }}
            >
              {t(lang, 'backHome')}
            </Link>
          </div>
          <div className="mt-4">
            <LanguageSwitcher currentLang={lang} onChange={setLang} />
          </div>
        </header>

        {usingDemoData && (
          <div
            role="status"
            className="rounded-xl border p-4 text-base font-medium"
            style={{
              backgroundColor: colors.statusWarningBg,
              borderColor: colors.gold500,
              color: colors.statusWarning,
            }}
          >
            {t(lang, 'demoDataBanner')}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border p-4 text-base font-medium"
            style={{
              backgroundColor: colors.statusDangerBg,
              borderColor: colors.statusDanger,
              color: colors.statusDanger,
            }}
          >
            {error}
          </div>
        )}

        <VoiceDiscoveryBar
          lang={lang}
          onApply={(parsed) => {
            if (parsed.operation) setOperation(parsed.operation);
            if (parsed.category) setCategory(parsed.category);
            if (parsed.locationPresetId) setPresetId(parsed.locationPresetId);
          }}
        />

        <section
          className="rounded-xl border p-5 space-y-5"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="preset-select" className="block text-sm font-semibold">
                {t(lang, 'locationPresetLabel')}
              </label>
              <select
                id="preset-select"
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              >
                {GUJARAT_LOCATION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.village} ({p.taluka}, {p.district})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="radius-select" className="block text-sm font-semibold">
                {t(lang, 'radiusLabel')}
              </label>
              <select
                id="radius-select"
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              >
                {RADIUS_OPTIONS.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="category-select" className="block text-sm font-semibold">
                Category
              </label>
              <select
                id="category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as EquipmentCategory | 'all')}
                className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              >
                <option value="all">{t(lang, 'allOperations')}</option>
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sort-select" className="block text-sm font-semibold">
                {t(lang, 'sortLabel')}
              </label>
              <select
                id="sort-select"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              >
                <option value="nearest">{t(lang, 'sortNearest')}</option>
                <option value="lowest_rate">{t(lang, 'sortLowestRate')}</option>
              </select>
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold" style={{ color: colors.sage600 }}>
              {t(lang, 'farmWorkTitle')}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOperation('all')}
                className="min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold"
                style={{
                  backgroundColor: operation === 'all' ? colors.forest700 : colors.ivory50,
                  borderColor: colors.forest700,
                  color: operation === 'all' ? colors.ivory50 : colors.ink900,
                }}
              >
                {t(lang, 'allOperations')}
              </button>
              {FARMWORK_OPERATIONS.map((op) => {
                const active = operation === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setOperation(op.id)}
                    className="min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold"
                    style={{
                      backgroundColor: active ? colors.forest700 : colors.ivory50,
                      borderColor: active ? colors.forest700 : colors.sage600,
                      color: active ? colors.ivory50 : colors.ink900,
                    }}
                  >
                    {getOperationLabel(lang, op.id)}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-56 animate-pulse rounded-xl border"
                style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
              />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <section
            className="rounded-xl border p-8 text-center space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <p className="text-lg font-medium">{t(lang, 'noEquipmentFound')}</p>
            <button
              type="button"
              onClick={() => setRadiusKm(50)}
              className="min-h-[48px] rounded-lg px-5 py-3 text-base font-semibold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'expandRadius')}
            </button>
          </section>
        ) : (
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredItems.map((item) => {
              const pulse = getAvailabilityPulseStatus(item.availability_confirmed_at);
              const pulseLabel =
                pulse.status === 'fresh'
                  ? t(lang, 'pulseFresh')
                  : pulse.status === 'recent'
                    ? t(lang, 'pulseRecent')
                    : t(lang, 'pulseStale');

              return (
                <article
                  key={item.id}
                  className="rounded-xl border p-5 flex flex-col justify-between gap-4"
                  style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="rounded-full px-3 py-1 text-xs font-semibold uppercase"
                        style={{
                          backgroundColor:
                            pulse.status === 'fresh'
                              ? colors.statusSuccessBg
                              : colors.statusWarningBg,
                          color:
                            pulse.status === 'fresh'
                              ? colors.statusSuccess
                              : colors.statusWarning,
                        }}
                      >
                        {pulseLabel}
                      </span>
                      <span className="text-sm font-semibold" style={{ color: colors.sage600 }}>
                        {item.distance_km.toFixed(1)} km · {item.village}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-xl font-semibold">{item.title}</h2>
                      <p className="text-base" style={{ color: colors.sage600 }}>
                        {item.brand_model}
                        {item.horsepower ? ` · ${item.horsepower} HP` : ''} · {item.condition}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span
                        className="rounded-md px-2.5 py-1 text-xs font-semibold"
                        style={{
                          backgroundColor: item.equipment_verified_at
                            ? colors.statusSuccessBg
                            : colors.ivory50,
                          color: item.equipment_verified_at
                            ? colors.statusSuccess
                            : colors.sage600,
                        }}
                      >
                        {item.equipment_verified_at
                          ? t(lang, 'verifiedBadge')
                          : t(lang, 'pendingVerificationBadge')}
                      </span>
                      {item.operator_included && (
                        <span
                          className="rounded-md px-2.5 py-1 text-xs font-semibold"
                          style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
                        >
                          {t(lang, 'operatorIncluded')}
                        </span>
                      )}
                      <span
                        className="rounded-md px-2.5 py-1 text-xs font-semibold"
                        style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
                      >
                        {item.fuel_included ? t(lang, 'fuelIncluded') : t(lang, 'fuelExtra')}
                      </span>
                    </div>

                    <div
                      className="rounded-lg border p-3 flex flex-wrap gap-4 tabular-nums"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
                    >
                      {item.hourly_rate_paise !== null && (
                        <div>
                          <span className="text-lg font-bold">
                            {formatPaiseToInr(item.hourly_rate_paise)}
                          </span>
                          <span className="text-sm" style={{ color: colors.sage600 }}>
                            {t(lang, 'perHour')}
                          </span>
                        </div>
                      )}
                      {item.per_acre_rate_paise !== null && (
                        <div>
                          <span className="text-lg font-bold">
                            {formatPaiseToInr(item.per_acre_rate_paise)}
                          </span>
                          <span className="text-sm" style={{ color: colors.sage600 }}>
                            {t(lang, 'perAcre')}
                          </span>
                        </div>
                      )}
                      {item.daily_rate_paise !== null && (
                        <div>
                          <span className="text-lg font-bold">
                            {formatPaiseToInr(item.daily_rate_paise)}
                          </span>
                          <span className="text-sm" style={{ color: colors.sage600 }}>
                            {t(lang, 'perDay')}
                          </span>
                        </div>
                      )}
                      <div className="text-sm self-center" style={{ color: colors.sage600 }}>
                        {t(lang, 'deliveryFeeLabel')}: {formatPaiseToInr(item.delivery_fee_paise)}
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/equipment/${item.id}`}
                    className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-4 py-3 text-base font-semibold"
                    style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                  >
                    {t(lang, 'viewDetails')}
                  </Link>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}

