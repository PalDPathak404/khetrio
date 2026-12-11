'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bookmark,
  BookmarkCheck,
  List,
  MapPin,
  Radar,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  buildIndiaTimeRange,
  computeFairRateComparison,
  computeOwnerReliability,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  getIndiaDateInputValue,
  getLowestRatePaise,
  t,
  type BookingStatus,
  type EquipmentCategory,
  type EquipmentListingItem,
  type FarmWorkOperation,
  type PreferredLanguage,
  type TranslationKey,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { VillageRadarMap } from '@/components/VillageRadarMap';
import { VoiceDiscoveryBar } from '@/components/VoiceDiscoveryBar';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { fetchSavedEquipmentIds, toggleSavedEquipmentId } from '@/lib/saved-equipment';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

type SortMode = 'nearest' | 'lowest_rate' | 'reliability';
type ViewMode = 'list' | 'radar';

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

const CATEGORY_TRANSLATION_KEYS: Record<EquipmentCategory, TranslationKey> = {
  tractor: 'categoryTractor',
  rotavator: 'categoryRotavator',
  cultivator: 'categoryCultivator',
  plough: 'categoryPlough',
  seed_drill: 'categorySeedDrill',
  sprayer: 'categorySprayer',
  harvester: 'categoryHarvester',
  thresher: 'categoryThresher',
  laser_leveler: 'categoryLaserLeveler',
  trailer: 'categoryTrailer',
};

function getCategoryLabel(lang: PreferredLanguage, category: EquipmentCategory): string {
  return t(lang, CATEGORY_TRANSLATION_KEYS[category]);
}

function getConditionLabel(lang: PreferredLanguage, condition: EquipmentListingItem['condition']): string {
  switch (condition) {
    case 'excellent':
      return t(lang, 'conditionExcellent');
    case 'good':
      return t(lang, 'conditionGood');
    case 'fair':
      return t(lang, 'conditionFair');
  }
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
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [userId, setUserId] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<string>('ribda');
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [dateStr, setDateStr] = useState(() => getIndiaDateInputValue(1));
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:00');
  const [operation, setOperation] = useState<FarmWorkOperation | 'all'>('all');
  const [category, setCategory] = useState<EquipmentCategory | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('nearest');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [items, setItems] = useState<EquipmentListingItem[]>([]);
  const [liveReviews, setLiveReviews] = useState<Array<{ reviewee_id: string; rating: number }>>([]);
  const [liveBookings, setLiveBookings] = useState<Array<{ owner_id: string; status: BookingStatus }>>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLang(readCookieLang());
    const onLang = (e: Event) => {
      const detail = (e as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLang);

    const supabase = createClient();
    let unsubscribe: (() => void) | undefined;
    if (supabase) {
      void supabase.auth.getUser().then(({ data }) => {
        setUserId(data.user?.id ?? null);
        if (data.user) {
          void fetchSavedEquipmentIds().then(({ ids }) => setSavedIds(ids));
        }
      });
      const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        setUserId(nextSession?.user?.id ?? null);
        if (nextSession?.user) {
          void fetchSavedEquipmentIds().then(({ ids }) => setSavedIds(ids));
        } else {
          setSavedIds([]);
        }
      });
      unsubscribe = () => sub.subscription.unsubscribe();
    }

    return () => {
      window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedPreset = params.get('preset');
    const requestedWork = params.get('work') ?? params.get('operation');
    const requestedView = params.get('view');
    if (requestedPreset && GUJARAT_LOCATION_PRESETS.some((preset) => preset.id === requestedPreset)) {
      setPresetId(requestedPreset);
    }
    if (requestedWork && FARMWORK_OPERATIONS.some((item) => item.id === requestedWork)) {
      setOperation(requestedWork as FarmWorkOperation);
    }
    if (requestedView === 'map' || requestedView === 'radar') {
      setViewMode('radar');
    }
  }, []);

  const selectedPreset = useMemo(() => {
    const base = GUJARAT_LOCATION_PRESETS.find((p) => p.id === presetId) ?? GUJARAT_LOCATION_PRESETS[0]!;
    if (!gpsCoords) return base;
    return {
      ...base,
      id: 'gps',
      village: 'My GPS',
      taluka: `${gpsCoords.lat.toFixed(3)}, ${gpsCoords.lng.toFixed(3)}`,
      lat: gpsCoords.lat,
      lng: gpsCoords.lng,
    };
  }, [presetId, gpsCoords]);

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('GPS location is not supported in this browser.');
      return;
    }
    setGpsBusy(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsBusy(false);
      },
      () => {
        setError('Unable to read GPS location. Allow location access or choose a village preset.');
        setGpsBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const requestedTimeRange = useMemo(
    () => buildIndiaTimeRange(dateStr, startTime, endTime),
    [dateStr, startTime, endTime]
  );

  useEffect(() => {
    let active = true;

    if (!requestedTimeRange) {
      setItems([]);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    const supabase = createClient();
    if (!supabase) {
      setItems([]);
      setLiveReviews([]);
      setLiveBookings([]);
      setLoading(false);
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
        p_requested_range: requestedTimeRange,
      });

      if (!active) return;

      if (rpcError) {
        setError(rpcError.message);
        setItems([]);
        setLoading(false);
        return;
      }

      const fetched = (data as EquipmentListingItem[]) ?? [];
      setItems(fetched);

      const ownerIds = Array.from(new Set(fetched.map((item) => item.owner_id)));
      if (ownerIds.length > 0) {
        const [{ data: revData }, { data: bkData }] = await Promise.all([
          supabase.from('reviews').select('reviewee_id, rating').in('reviewee_id', ownerIds),
          supabase.from('bookings').select('owner_id, status').in('owner_id', ownerIds),
        ]);
        if (active) {
          setLiveReviews((revData as Array<{ reviewee_id: string; rating: number }> | null) ?? []);
          setLiveBookings((bkData as Array<{ owner_id: string; status: BookingStatus }> | null) ?? []);
        }
      } else {
        setLiveReviews([]);
        setLiveBookings([]);
      }

      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, [selectedPreset, radiusKm, category, requestedTimeRange]);

  const ownerReliabilityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeOwnerReliability>>();
    for (const item of items) {
      if (!map.has(item.owner_id)) {
        map.set(item.owner_id, computeOwnerReliability(item.owner_id, liveBookings, liveReviews));
      }
    }
    return map;
  }, [items, liveBookings, liveReviews]);

  const filteredItems = useMemo(() => {
    const opDef =
      operation === 'all' ? null : FARMWORK_OPERATIONS.find((o) => o.id === operation) ?? null;
    const list = items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (opDef && !opDef.categories.includes(item.category)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.is_available_for_window !== b.is_available_for_window) {
        if (a.is_available_for_window === true) return -1;
        if (b.is_available_for_window === true) return 1;
      }
      if (sortMode === 'lowest_rate') {
        return getLowestRatePaise(a) - getLowestRatePaise(b);
      }
      if (sortMode === 'reliability') {
        const relA = ownerReliabilityMap.get(a.owner_id)?.completedJobs ?? 0;
        const relB = ownerReliabilityMap.get(b.owner_id)?.completedJobs ?? 0;
        if (relB !== relA) return relB - relA;
      }
      return a.distance_km - b.distance_km;
    });
  }, [items, operation, category, sortMode, ownerReliabilityMap]);

  const handleToggleSave = async (equipmentId: string) => {
    if (!userId) {
      router.push(`/login?next=${encodeURIComponent('/explore')}`);
      return;
    }
    const currentlySaved = savedIds.includes(equipmentId);
    const { saved } = await toggleSavedEquipmentId(equipmentId, currentlySaved);
    setSavedIds((prev) =>
      saved ? Array.from(new Set([equipmentId, ...prev])) : prev.filter((id) => id !== equipmentId)
    );
  };

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4" style={{ borderColor: colors.sage200 }}>
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold" style={{ color: colors.forest900 }}>
            {t(lang, 'exploreTitle')}
          </h1>
          <p className="mt-1 text-base" style={{ color: colors.sage600 }}>
            {t(lang, 'exploreSubtitle')}
          </p>
        </div>

        <div className="inline-flex rounded-lg border p-1 gap-1" style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-md px-3.5 text-sm font-semibold"
            style={{
              backgroundColor: viewMode === 'list' ? colors.forest700 : 'transparent',
              color: viewMode === 'list' ? colors.ivory50 : colors.ink900,
            }}
          >
            <List className="w-4 h-4" aria-hidden="true" />
            <span>{t(lang, 'viewList')}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('radar')}
            aria-pressed={viewMode === 'radar'}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-md px-3.5 text-sm font-semibold"
            style={{
              backgroundColor: viewMode === 'radar' ? colors.forest700 : 'transparent',
              color: viewMode === 'radar' ? colors.ivory50 : colors.ink900,
            }}
          >
            <Radar className="w-4 h-4" aria-hidden="true" />
            <span>{t(lang, 'viewRadarMap')}</span>
          </button>
        </div>
      </div>

      {!configured && (
        <div
          role="status"
          className="rounded-xl border p-4 text-sm font-semibold"
          style={{
            backgroundColor: colors.statusWarningBg,
            borderColor: colors.gold500,
            color: colors.statusWarning,
          }}
        >
          {t(lang, 'supabaseNotConfiguredBody')}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl p-4 text-base font-medium"
          style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
        >
          {error}
        </p>
      )}

      <VoiceDiscoveryBar
        lang={lang}
        onApply={({ operation: op, category: cat, locationPresetId }) => {
          if (op) setOperation(op);
          if (cat) setCategory(cat);
          if (locationPresetId) {
            setGpsCoords(null);
            setPresetId(locationPresetId);
          }
        }}
      />

      {/* Filter Bar */}
      <section
        className="rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block space-y-1">
            <span className="text-sm font-semibold">{t(lang, 'locationPresetLabel')}</span>
            <select
              value={presetId}
              onChange={(e) => {
                setGpsCoords(null);
                setPresetId(e.target.value);
              }}
              className="min-h-[44px] w-full rounded-lg border px-3 text-base"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            >
              {GUJARAT_LOCATION_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.village} ({preset.taluka})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-semibold">{t(lang, 'radiusLabel')}</span>
            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-lg border px-3 text-base tabular-nums"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            >
              {RADIUS_OPTIONS.map((km) => (
                <option key={km} value={km}>
                  {km} km
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-semibold">{t(lang, 'equipmentCategory')}</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EquipmentCategory | 'all')}
              className="min-h-[44px] w-full rounded-lg border px-3 text-base"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            >
              <option value="all">{t(lang, 'allOperations')}</option>
              {CATEGORY_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {getCategoryLabel(lang, item)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-semibold">{t(lang, 'sortLabel')}</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="min-h-[44px] w-full rounded-lg border px-3 text-base"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            >
              <option value="nearest">{t(lang, 'sortNearest')}</option>
              <option value="lowest_rate">{t(lang, 'sortLowestRate')}</option>
              <option value="reliability">{t(lang, 'sortHighestReliability')}</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-semibold">{t(lang, 'searchWindowLabel')}</span>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border px-3 text-base tabular-nums"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setOperation('all')}
            aria-pressed={operation === 'all'}
            className="min-h-[44px] rounded-lg border px-3.5 text-sm font-semibold"
            style={{
              backgroundColor: operation === 'all' ? colors.forest700 : colors.ivory50,
              borderColor: operation === 'all' ? colors.forest700 : colors.sage600,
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
                aria-pressed={active}
                className="min-h-[44px] rounded-lg border px-3.5 text-sm font-semibold"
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

          <div className="ml-auto flex items-center gap-2">
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              aria-label={t(lang, 'searchStartTime')}
              className="min-h-[44px] rounded-lg border px-2.5 text-sm tabular-nums"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            />
            <span className="text-sm" style={{ color: colors.sage600 }}>–</span>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              aria-label={t(lang, 'searchEndTime')}
              className="min-h-[44px] rounded-lg border px-2.5 text-sm tabular-nums"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            />
          </div>
        </div>

        {!requestedTimeRange && (
          <p role="alert" className="text-sm font-semibold" style={{ color: colors.statusDanger }}>
            {t(lang, 'invalidSearchWindow')}
          </p>
        )}
      </section>

      {/* Results Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-semibold tabular-nums" style={{ color: colors.forest900 }}>
          {loading ? t(lang, 'searchLoading') : `${filteredItems.length} ${t(lang, 'machinesFound')}`}
        </p>
        <p className="text-sm" style={{ color: colors.sage600 }}>
          {selectedPreset.village}, {selectedPreset.taluka} · {radiusKm} km
        </p>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((skeleton) => (
            <div
              key={skeleton}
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
          {radiusKm < 50 && (
            <button
              type="button"
              onClick={() => setRadiusKm(50)}
              className="min-h-[48px] rounded-lg px-5 py-2.5 text-base font-semibold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'expandRadius')}
            </button>
          )}
        </section>
      ) : viewMode === 'radar' ? (
        <VillageRadarMap
          lang={lang}
          center={selectedPreset}
          radiusKm={radiusKm}
          items={filteredItems}
          dateStr={dateStr}
          startTime={startTime}
          endTime={endTime}
          gpsActive={Boolean(gpsCoords)}
          gpsBusy={gpsBusy}
          onUseGps={handleUseGps}
        />
      ) : (
        <section className="grid gap-5 md:grid-cols-2">
          {filteredItems.map((item) => {
            const pulse = getAvailabilityPulseStatus(item.availability_confirmed_at);
            const fairRate = computeFairRateComparison(item, items);
            const reliability = ownerReliabilityMap.get(item.owner_id);
            const isSaved = savedIds.includes(item.id);
            const fairRateLabel =
              fairRate?.badge === 'below_avg'
                ? t(lang, 'fairRateBelow')
                : fairRate?.badge === 'above_avg'
                  ? t(lang, 'fairRateAbove')
                  : t(lang, 'fairRateAtMarket');

            return (
              <article
                key={item.id}
                className="rounded-xl border p-5 flex flex-col justify-between gap-4"
                style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium flex flex-wrap items-center gap-x-2 gap-y-0.5" style={{ color: colors.sage600 }}>
                        <span>{getCategoryLabel(lang, item.category)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getConditionLabel(lang, item.condition)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.distance_km.toFixed(1)} km</span>
                      </p>
                      <h2 className="mt-1 text-xl font-semibold" style={{ color: colors.forest900 }}>
                        {item.title}
                      </h2>
                      <p className="text-sm flex items-center gap-1.5 mt-0.5" style={{ color: colors.sage600 }}>
                        <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {item.village}, {item.taluka} · {item.brand_model}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleToggleSave(item.id)}
                      aria-pressed={isSaved}
                      aria-label={isSaved ? t(lang, 'savedEquipment') : t(lang, 'saveEquipment')}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border shrink-0"
                      style={{
                        backgroundColor: isSaved ? colors.gold100 : colors.ivory50,
                        borderColor: isSaved ? colors.gold500 : colors.sage200,
                        color: colors.forest900,
                      }}
                    >
                      {isSaved ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
                    </button>
                  </div>

                  {/* Key Rates */}
                  <div
                    className="rounded-lg border p-3.5 flex flex-wrap items-baseline justify-between gap-2 tabular-nums"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
                  >
                    <div>
                      <span className="text-2xl font-bold" style={{ color: colors.forest900 }}>
                        {formatPaiseToInr(item.hourly_rate_paise ?? item.per_acre_rate_paise ?? item.daily_rate_paise)}
                      </span>
                      <span className="text-sm font-medium ml-1" style={{ color: colors.sage600 }}>
                        {item.hourly_rate_paise
                          ? t(lang, 'perHour')
                          : item.per_acre_rate_paise
                            ? t(lang, 'perAcre')
                            : t(lang, 'perDay')}
                      </span>
                    </div>
                    <span className="text-sm font-medium" style={{ color: colors.sage600 }}>
                      {t(lang, 'deliveryFeeLabel')}: {formatPaiseToInr(item.delivery_fee_paise)}
                    </span>
                  </div>

                  {/* Trust, FairRate, Pulse & Reliability */}
                  <div className="space-y-1.5 text-sm">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span
                        className="font-semibold inline-flex items-center gap-1"
                        style={{
                          color: item.equipment_verified_at ? colors.statusSuccess : colors.sage600,
                        }}
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {item.equipment_verified_at ? t(lang, 'verifiedBadge') : t(lang, 'pendingVerificationBadge')}
                      </span>
                      <span aria-hidden="true" style={{ color: colors.sage600 }}>·</span>
                      <span
                        className="font-semibold"
                        style={{ color: pulse.status === 'fresh' ? colors.statusSuccess : colors.statusWarning }}
                      >
                        {pulse.status === 'fresh'
                          ? t(lang, 'pulseFresh')
                          : pulse.status === 'recent'
                            ? t(lang, 'pulseRecent')
                            : t(lang, 'pulseStale')}
                      </span>
                    </div>

                    {fairRate && (
                      <p className="flex items-center gap-1.5 tabular-nums font-medium" style={{ color: colors.ink900 }}>
                        {fairRate.badge === 'below_avg' ? (
                          <TrendingDown className="w-4 h-4 shrink-0" style={{ color: colors.statusSuccess }} aria-hidden="true" />
                        ) : (
                          <TrendingUp className="w-4 h-4 shrink-0" style={{ color: colors.gold500 }} aria-hidden="true" />
                        )}
                        <span>
                          {t(lang, 'fairRateTitle')}: <strong>{fairRateLabel}</strong> (
                          {fairRate.deltaPercent > 0 ? `+${fairRate.deltaPercent}%` : `${fairRate.deltaPercent}%`} vs{' '}
                          {formatPaiseToInr(fairRate.peerMedianPaise)})
                        </span>
                      </p>
                    )}

                    {reliability && (
                      <p className="text-sm tabular-nums" style={{ color: colors.sage600 }}>
                        {t(lang, 'reliabilityTitle')}:{' '}
                        <span className="font-semibold" style={{ color: colors.ink900 }}>
                          {reliability.isNewListing ? t(lang, 'reliabilityNewListing') : reliability.label}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: colors.sage200 }}>
                  <Link
                    href={`/equipment/${item.id}?date=${dateStr}&start=${startTime}&end=${endTime}`}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center rounded-lg border px-4 py-2 text-base font-semibold"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600, color: colors.ink900 }}
                  >
                    {t(lang, 'viewDetails')}
                  </Link>
                  <Link
                    href={`/equipment/${item.id}/book?date=${dateStr}&start=${startTime}&end=${endTime}`}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center rounded-lg px-4 py-2 text-base font-bold"
                    style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                  >
                    {t(lang, 'requestBooking')}
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
