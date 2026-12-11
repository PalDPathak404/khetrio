'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  List,
  MapPin,
  Radar,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  DEMO_EQUIPMENT_CATALOG,
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  INDIA_HUB_COORDINATES,
  buildIndiaTimeRange,
  calculateHaversineKm,
  computeFairRateComparison,
  computeOwnerReliability,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  getIndiaDateInputValue,
  getLowestRatePaise,
  recommendEquipment,
  t,
  type BookingStatus,
  type EquipmentCategory,
  type EquipmentListingItem,
  type EquipmentMediaRow,
  type FarmWorkOperation,
  type PreferredLanguage,
  type TranslationKey,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { EquipmentCardMedia } from '@/components/EquipmentMediaGallery';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { VillageRadarMap } from '@/components/VillageRadarMap';
import { VoiceDiscoveryBar } from '@/components/VoiceDiscoveryBar';
import { fetchEquipmentMediaMap, getPublicSupabaseUrl } from '@/lib/equipment-media';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { fetchSavedEquipmentIds, toggleSavedEquipmentId } from '@/lib/saved-equipment';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

type SortMode = 'nearest' | 'lowest_rate' | 'reliability';
type ViewMode = 'list' | 'radar';

const RADIUS_OPTIONS = [10, 15, 25, 50] as const;
const BUDGET_PRESETS_INR = [null, 700, 900, 1200, 1800] as const;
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
  if (typeof document === 'undefined') return 'en';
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
  const [lang, setLang] = useState<PreferredLanguage>('en');
  const [userId, setUserId] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<string>('pune');
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [dateStr, setDateStr] = useState(() => getIndiaDateInputValue(1));
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:00');
  const [operation, setOperation] = useState<FarmWorkOperation | 'all'>('all');
  const [category, setCategory] = useState<EquipmentCategory | 'all'>('all');
  const [maxBudgetInr, setMaxBudgetInr] = useState<number | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('nearest');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [items, setItems] = useState<EquipmentListingItem[]>([]);
  const [allCatalogItems, setAllCatalogItems] = useState<EquipmentListingItem[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, EquipmentMediaRow[]>>({});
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
      const demoMapped = DEMO_EQUIPMENT_CATALOG.map((eq) => {
        const pt =
          typeof eq.lat === 'number' && typeof eq.lng === 'number'
            ? { lat: eq.lat, lng: eq.lng }
            : INDIA_HUB_COORDINATES[eq.village.toLowerCase()] ?? selectedPreset;
        return {
          ...eq,
          distance_km: calculateHaversineKm(selectedPreset.lat, selectedPreset.lng, pt.lat, pt.lng),
        };
      }).sort((a, b) => a.distance_km - b.distance_km);
      setAllCatalogItems(demoMapped);
      setItems(demoMapped.filter((eq) => eq.distance_km <= radiusKm));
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
      let catalogQuery = supabase.from('equipment').select('*').eq('is_active', true).limit(100);
      if (category !== 'all') {
        catalogQuery = catalogQuery.eq('category', category);
      }

      const [{ data, error: rpcError }, { data: allRows }] = await Promise.all([
        supabase.rpc('search_nearby_equipment', {
          p_lat: selectedPreset.lat,
          p_lng: selectedPreset.lng,
          p_radius_km: radiusKm,
          p_category: category === 'all' ? null : category,
          p_requested_range: requestedTimeRange,
        }),
        catalogQuery,
      ]);

      if (!active) return;

      const mappedCatalog = ((allRows as EquipmentListingItem[] | null) ?? [])
        .map((eq) => {
          const candidates = [
            eq.village?.trim().toLowerCase(),
            eq.taluka?.trim().toLowerCase(),
            eq.district?.trim().toLowerCase(),
          ].filter(Boolean) as string[];
          const matchedHub = candidates
            .map((key) => INDIA_HUB_COORDINATES[key])
            .find((pt) => Boolean(pt));
          const pt =
            typeof eq.lat === 'number' && typeof eq.lng === 'number'
              ? { lat: eq.lat, lng: eq.lng }
              : matchedHub ?? selectedPreset;
          return {
            ...eq,
            lat: pt.lat,
            lng: pt.lng,
            distance_km: calculateHaversineKm(
              selectedPreset.lat,
              selectedPreset.lng,
              pt.lat,
              pt.lng
            ),
            is_available_for_window: eq.is_available_for_window ?? true,
          };
        })
        .sort((a, b) => a.distance_km - b.distance_km);
      setAllCatalogItems(mappedCatalog);

      if (rpcError) {
        setError(rpcError.message);
        setItems([]);
        setLoading(false);
        return;
      }

      const fetched = (data as EquipmentListingItem[]) ?? [];
      setItems(fetched);

      const allIds = Array.from(
        new Set([...fetched.map((item) => item.id), ...mappedCatalog.map((item) => item.id)])
      );
      const ownerIds = Array.from(new Set(fetched.map((item) => item.owner_id)));

      const [fetchedMediaMap, revRes, bkRes] = await Promise.all([
        allIds.length > 0 ? fetchEquipmentMediaMap(supabase, allIds) : Promise.resolve({}),
        ownerIds.length > 0
          ? supabase.from('reviews').select('reviewee_id, rating').in('reviewee_id', ownerIds)
          : Promise.resolve({ data: [] }),
        ownerIds.length > 0
          ? supabase.from('bookings').select('owner_id, status').in('owner_id', ownerIds)
          : Promise.resolve({ data: [] }),
      ]);
      if (active) {
        setMediaMap(fetchedMediaMap);
        setLiveReviews((revRes.data as Array<{ reviewee_id: string; rating: number }> | null) ?? []);
        setLiveBookings((bkRes.data as Array<{ owner_id: string; status: BookingStatus }> | null) ?? []);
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
    const maxBudgetPaise = maxBudgetInr ? maxBudgetInr * 100 : null;
    const list = items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (opDef && !opDef.categories.includes(item.category)) return false;
      if (maxBudgetPaise !== null) {
        const effectiveRate = item.hourly_rate_paise ?? getLowestRatePaise(item);
        if (effectiveRate > maxBudgetPaise) return false;
      }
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
  }, [items, operation, category, maxBudgetInr, sortMode, ownerReliabilityMap]);

  const recommendations = useMemo(
    () =>
      recommendEquipment(items, {
        operation,
        maxHourlyBudgetInr: maxBudgetInr,
        preferVerified: true,
      }).slice(0, 3),
    [items, operation, maxBudgetInr]
  );

  const comparedItems = useMemo(
    () => compareIds.map((id) => items.find((item) => item.id === id)).filter((x): x is EquipmentListingItem => Boolean(x)),
    [compareIds, items]
  );

  const handleToggleCompare = (equipmentId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(equipmentId)) return prev.filter((id) => id !== equipmentId);
      if (prev.length >= 3) return [...prev.slice(1), equipmentId];
      return [...prev, equipmentId];
    });
  };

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
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: colors.forest900 }}>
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
        onApply={({ operation: op, category: cat, locationPresetId, maxBudgetInr: budget }) => {
          if (op) setOperation(op);
          if (cat) setCategory(cat);
          if (locationPresetId) {
            setGpsCoords(null);
            setPresetId(locationPresetId);
          }
          if (typeof budget === 'number' && budget > 0) {
            setMaxBudgetInr(budget);
          }
        }}
      />

      {/* Filter Bar + Smart Budget Ceiling */}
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
                  {preset.village}, {preset.district} ({preset.state})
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

        {/* Farm Task Buttons + Time Window */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setOperation('all')}
            aria-pressed={operation === 'all'}
            className="min-h-[42px] rounded-lg border px-3.5 text-sm font-semibold"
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
                className="min-h-[42px] rounded-lg border px-3.5 text-sm font-semibold"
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
              className="min-h-[42px] rounded-lg border px-2.5 text-sm tabular-nums"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            />
            <span className="text-sm" style={{ color: colors.sage600 }}>–</span>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              aria-label={t(lang, 'searchEndTime')}
              className="min-h-[42px] rounded-lg border px-2.5 text-sm tabular-nums"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            />
          </div>
        </div>

        {/* Budget Ceiling Selector */}
        <div
          className="flex flex-wrap items-center gap-2 pt-3 border-t"
          style={{ borderColor: colors.sage200 }}
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-bold mr-1" style={{ color: colors.forest900 }}>
            <SlidersHorizontal className="w-4 h-4" style={{ color: colors.gold500 }} aria-hidden="true" />
            <span>{t(lang, 'budgetCeilingLabel')}:</span>
          </span>
          {BUDGET_PRESETS_INR.map((limit) => {
            const active = maxBudgetInr === limit;
            return (
              <button
                key={limit ?? 'any'}
                type="button"
                onClick={() => setMaxBudgetInr(limit)}
                aria-pressed={active}
                className="min-h-[38px] rounded-lg border px-3 text-sm font-semibold tabular-nums transition-colors"
                style={{
                  backgroundColor: active ? colors.gold500 : colors.ivory50,
                  borderColor: active ? colors.gold500 : colors.sage200,
                  color: active ? colors.ink900 : colors.forest900,
                }}
              >
                {limit === null ? t(lang, 'anyBudget') : `≤ ₹${limit}/hr`}
              </button>
            );
          })}
          {maxBudgetInr !== null && !BUDGET_PRESETS_INR.includes(maxBudgetInr as 700 | 900 | 1200 | 1800) && (
            <button
              type="button"
              onClick={() => setMaxBudgetInr(null)}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border px-3 text-sm font-bold tabular-nums"
              style={{ backgroundColor: colors.gold500, borderColor: colors.gold500, color: colors.ink900 }}
            >
              <span>≤ ₹{maxBudgetInr}/hr</span>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {!requestedTimeRange && (
          <p role="alert" className="text-sm font-semibold" style={{ color: colors.statusDanger }}>
            {t(lang, 'invalidSearchWindow')}
          </p>
        )}
      </section>

      {/* Intelligent Task & Budget Recommendations Strip */}
      {!loading && recommendations.length > 0 && (
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: colors.forest900, borderColor: colors.forest700, color: colors.ivory50 }}
          aria-labelledby="smart-advisor-heading"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 id="smart-advisor-heading" className="text-lg sm:text-xl font-bold" style={{ color: colors.gold100 }}>
                {t(lang, 'smartAdvisorTitle')}
              </h2>
              <p className="text-sm mt-0.5" style={{ color: colors.sage200 }}>
                {t(lang, 'smartAdvisorSubtitle')}
                {operation !== 'all' ? ` · ${getOperationLabel(lang, operation)}` : ''}
                {maxBudgetInr ? ` · ≤ ₹${maxBudgetInr}/hr` : ''}
              </p>
            </div>
            <span className="text-xs font-mono uppercase tracking-wider" style={{ color: colors.gold500 }}>
              Top {recommendations.length} matches
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {recommendations.map((rec, idx) => {
              const inCompare = compareIds.includes(rec.item.id);
              return (
                <div
                  key={rec.item.id}
                  className="rounded-xl border p-4 flex flex-col justify-between gap-3"
                  style={{
                    backgroundColor: 'rgba(251, 249, 244, 0.06)',
                    borderColor: idx === 0 ? colors.gold500 : 'rgba(220, 229, 221, 0.22)',
                  }}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span style={{ color: colors.gold500 }}>#{idx + 1} · {rec.matchScore}% match</span>
                      <span style={{ color: colors.sage200 }}>{rec.item.distance_km.toFixed(1)} km</span>
                    </div>
                    <h3 className="text-base font-bold leading-snug" style={{ color: colors.ivory50 }}>
                      {rec.item.title}
                    </h3>
                    <p className="text-xs leading-relaxed" style={{ color: colors.sage200 }}>
                      {rec.reasons.join(' · ')}
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'rgba(220, 229, 221, 0.16)' }}>
                    <div className="flex items-baseline justify-between gap-2 tabular-nums">
                      <span className="text-lg font-bold" style={{ color: colors.gold100 }}>
                        {formatPaiseToInr(rec.item.hourly_rate_paise ?? getLowestRatePaise(rec.item))}
                        <span className="text-xs font-normal opacity-80">{t(lang, 'perHour')}</span>
                      </span>
                      <span className="text-xs" style={{ color: colors.sage200 }}>
                        3h est: {formatPaiseToInr(rec.estimatedThreeHourAllInPaise)}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCompare(rec.item.id)}
                        className="min-h-[38px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1"
                        style={{
                          backgroundColor: inCompare ? colors.gold500 : 'transparent',
                          borderColor: inCompare ? colors.gold500 : 'rgba(220,229,221,0.35)',
                          color: inCompare ? colors.ink900 : colors.ivory50,
                        }}
                      >
                        <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{inCompare ? t(lang, 'compareAdded') : t(lang, 'compareAdd')}</span>
                      </button>
                      <Link
                        href={`/equipment/${rec.item.id}/book?date=${dateStr}&start=${startTime}&end=${endTime}`}
                        className="min-h-[38px] flex-1 inline-flex items-center justify-center rounded-lg px-3 text-xs font-bold"
                        style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
                      >
                        {t(lang, 'requestBooking')}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Side-by-Side Equipment Comparison Matrix */}
      {comparedItems.length > 0 && (
        <section
          className="rounded-2xl border p-5 space-y-4 shadow-sm"
          style={{ backgroundColor: colors.ivory50, borderColor: colors.gold500 }}
          aria-labelledby="compare-matrix-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Scale className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
              <h2 id="compare-matrix-heading" className="text-lg font-bold" style={{ color: colors.forest900 }}>
                {t(lang, 'compareTitle')} ({comparedItems.length}/3)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border px-3 text-xs font-bold"
              style={{ borderColor: colors.sage600, color: colors.forest900 }}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t(lang, 'compareClear')}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm tabular-nums">
              <thead>
                <tr className="border-b" style={{ borderColor: colors.sage200 }}>
                  <th className="py-2.5 pr-4 font-bold text-xs uppercase tracking-wide" style={{ color: colors.sage600 }}>
                    Specification
                  </th>
                  {comparedItems.map((item) => (
                    <th key={item.id} className="py-2.5 px-3 min-w-[190px] align-top">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-base leading-snug" style={{ color: colors.forest900 }}>
                            {item.title}
                          </p>
                          <p className="text-xs font-medium mt-0.5" style={{ color: colors.sage600 }}>
                            {item.village}, {item.taluka}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleCompare(item.id)}
                          aria-label={`Remove ${item.title}`}
                          className="p-1 rounded hover:bg-black/5"
                          style={{ color: colors.sage600 }}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: colors.sage200 }}>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold" style={{ color: colors.sage600 }}>Hourly Rate</td>
                  {comparedItems.map((item) => (
                    <td key={item.id} className="py-2.5 px-3 font-bold text-base" style={{ color: colors.forest900 }}>
                      {item.hourly_rate_paise ? `${formatPaiseToInr(item.hourly_rate_paise)}${t(lang, 'perHour')}` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold" style={{ color: colors.sage600 }}>Per-Acre Rate</td>
                  {comparedItems.map((item) => (
                    <td key={item.id} className="py-2.5 px-3 font-semibold">
                      {item.per_acre_rate_paise ? `${formatPaiseToInr(item.per_acre_rate_paise)}${t(lang, 'perAcre')}` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold" style={{ color: colors.sage600 }}>{t(lang, 'deliveryFeeLabel')}</td>
                  {comparedItems.map((item) => (
                    <td key={item.id} className="py-2.5 px-3 font-semibold">
                      {formatPaiseToInr(item.delivery_fee_paise)}
                    </td>
                  ))}
                </tr>
                <tr style={{ backgroundColor: colors.ivory100 }}>
                  <td className="py-2.5 pr-4 font-bold" style={{ color: colors.forest900 }}>Est. 3-Hr All-In</td>
                  {comparedItems.map((item) => {
                    const base = item.hourly_rate_paise ?? getLowestRatePaise(item);
                    const total = base * 3 + item.delivery_fee_paise;
                    return (
                      <td key={item.id} className="py-2.5 px-3 font-bold text-base" style={{ color: colors.forest900 }}>
                        {formatPaiseToInr(total)}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold" style={{ color: colors.sage600 }}>Distance &amp; HP</td>
                  {comparedItems.map((item) => (
                    <td key={item.id} className="py-2.5 px-3">
                      {item.distance_km.toFixed(1)} km · {item.horsepower ? `${item.horsepower} HP` : 'Standard'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-semibold" style={{ color: colors.sage600 }}>Terms &amp; Trust</td>
                  {comparedItems.map((item) => (
                    <td key={item.id} className="py-2.5 px-3 text-xs font-semibold">
                      {item.operator_included ? t(lang, 'operatorIncluded') : t(lang, 'fuelExtra')} ·{' '}
                      {item.equipment_verified_at ? t(lang, 'verifiedBadge') : t(lang, 'pendingVerificationBadge')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4" />
                  {comparedItems.map((item) => (
                    <td key={item.id} className="py-3 px-3">
                      <Link
                        href={`/equipment/${item.id}/book?date=${dateStr}&start=${startTime}&end=${endTime}`}
                        className="min-h-[40px] w-full inline-flex items-center justify-center rounded-lg px-3 py-2 text-sm font-bold"
                        style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                      >
                        {t(lang, 'requestBooking')}
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Results Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-bold tabular-nums" style={{ color: colors.forest900 }}>
          {loading ? t(lang, 'searchLoading') : `${filteredItems.length} ${t(lang, 'machinesFound')}`}
        </p>
        <p className="text-sm tabular-nums" style={{ color: colors.sage600 }}>
          {selectedPreset.village}, {selectedPreset.taluka} · {radiusKm} km
          {maxBudgetInr ? ` · ≤ ₹${maxBudgetInr}/hr` : ''}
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
      ) : viewMode === 'radar' ? (
        <VillageRadarMap
          lang={lang}
          center={selectedPreset}
          radiusKm={radiusKm}
          items={filteredItems}
          allItems={allCatalogItems}
          dateStr={dateStr}
          startTime={startTime}
          endTime={endTime}
          gpsActive={Boolean(gpsCoords)}
          gpsBusy={gpsBusy}
          onUseGps={handleUseGps}
        />
      ) : filteredItems.length === 0 ? (
        <div className="space-y-4">
          <section
            className="rounded-xl border p-6 text-center space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <p className="text-lg font-medium">{t(lang, 'noEquipmentFound')}</p>
            <p className="text-sm" style={{ color: colors.sage600 }}>
              Zoom out on the live map below or tap All India to view machinery across other regions.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {maxBudgetInr !== null && (
                <button
                  type="button"
                  onClick={() => setMaxBudgetInr(null)}
                  className="min-h-[44px] rounded-lg border px-4 py-2 text-sm font-bold"
                  style={{ borderColor: colors.forest700, color: colors.forest900 }}
                >
                  {t(lang, 'anyBudget')}
                </button>
              )}
              {radiusKm < 50 && (
                <button
                  type="button"
                  onClick={() => setRadiusKm(50)}
                  className="min-h-[44px] rounded-lg px-5 py-2 text-sm font-bold"
                  style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                >
                  {t(lang, 'expandRadius')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewMode('radar')}
                className="min-h-[44px] rounded-lg border px-4 py-2 text-sm font-bold"
                style={{ borderColor: colors.forest700, color: colors.forest900 }}
              >
                {t(lang, 'viewRadarMap')}
              </button>
            </div>
          </section>

          <VillageRadarMap
            lang={lang}
            center={selectedPreset}
            radiusKm={radiusKm}
            items={filteredItems}
            allItems={allCatalogItems}
            dateStr={dateStr}
            startTime={startTime}
            endTime={endTime}
            gpsActive={Boolean(gpsCoords)}
            gpsBusy={gpsBusy}
            onUseGps={handleUseGps}
          />
        </div>
      ) : (
        <section className="grid gap-5 md:grid-cols-2">
          {filteredItems.map((item) => {
            const pulse = getAvailabilityPulseStatus(item.availability_confirmed_at);
            const fairRate = computeFairRateComparison(item, items);
            const reliability = ownerReliabilityMap.get(item.owner_id);
            const isSaved = savedIds.includes(item.id);
            const isCompared = compareIds.includes(item.id);
            const fairRateLabel =
              fairRate?.badge === 'below_avg'
                ? t(lang, 'fairRateBelow')
                : fairRate?.badge === 'above_avg'
                  ? t(lang, 'fairRateAbove')
                  : t(lang, 'fairRateAtMarket');

            return (
              <article
                key={item.id}
                className="rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-shadow hover:shadow-sm"
                style={{
                  backgroundColor: colors.ivory100,
                  borderColor: isCompared ? colors.gold500 : colors.sage200,
                }}
              >
                <div className="space-y-3">
                  <EquipmentCardMedia
                    equipmentId={item.id}
                    category={item.category}
                    title={item.title}
                    mediaRows={mediaMap[item.id]}
                    supabaseUrl={getPublicSupabaseUrl()}
                    href={`/equipment/${item.id}?date=${dateStr}&start=${startTime}&end=${endTime}`}
                  />

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium flex flex-wrap items-center gap-x-2 gap-y-0.5" style={{ color: colors.sage600 }}>
                        <span>{getCategoryLabel(lang, item.category)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getConditionLabel(lang, item.condition)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.distance_km.toFixed(1)} km</span>
                      </p>
                      <h2 className="mt-1 text-xl font-bold" style={{ color: colors.forest900 }}>
                        {item.title}
                      </h2>
                      <p className="text-sm flex items-center gap-1.5 mt-0.5" style={{ color: colors.sage600 }}>
                        <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {item.village}, {item.taluka} · {item.brand_model}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleCompare(item.id)}
                        aria-pressed={isCompared}
                        title={isCompared ? t(lang, 'compareAdded') : t(lang, 'compareAdd')}
                        className="min-h-[44px] px-2.5 inline-flex items-center justify-center gap-1 rounded-lg border text-xs font-bold"
                        style={{
                          backgroundColor: isCompared ? colors.forest900 : colors.ivory50,
                          borderColor: isCompared ? colors.forest900 : colors.sage200,
                          color: isCompared ? colors.gold100 : colors.forest900,
                        }}
                      >
                        {isCompared ? <Check className="w-4 h-4" /> : <Scale className="w-4 h-4" />}
                        <span className="hidden sm:inline">
                          {isCompared ? t(lang, 'compareAdded') : t(lang, 'compareAdd')}
                        </span>
                      </button>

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
