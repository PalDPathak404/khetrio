'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Film,
  IndianRupee,
  Link2,
  PauseCircle,
  Play,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Tractor,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  GUJARAT_LOCATION_PRESETS,
  buildEquipmentMediaList,
  computeOwnerAnalytics,
  equipmentCreateSchema,
  formatPaiseToInr,
  inferEquipmentMediaType,
  isSafeMediaUrl,
  rangeBounds,
  t,
  type BlockReason,
  type BookingStatus,
  type Equipment,
  type EquipmentCategory,
  type EquipmentCondition,
  type EquipmentMediaRow,
  type PreferredLanguage,
  type UserRole,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import {
  addEquipmentMediaUrls,
  deleteEquipmentMediaItem,
  fetchEquipmentMediaMap,
  getPublicSupabaseUrl,
  uploadEquipmentMediaBatch,
  validateMediaFile,
} from '@/lib/equipment-media';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

interface QueuedMediaFile {
  id: string;
  file: File;
  previewUrl: string;
  mediaType: 'image' | 'video';
}

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'en';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export default function OwnerEquipmentPage() {
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('en');
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [items, setItems] = useState<Equipment[]>([]);
  const [ownerBookings, setOwnerBookings] = useState<
    Array<{
      id: string;
      status: BookingStatus;
      all_in_price_paise: number;
      time_range: string;
      completed_at: string | null;
      equipment_id: string;
    }>
  >([]);
  const [availabilityBlocks, setAvailabilityBlocks] = useState<
    Array<{ id: string; equipment_id: string; time_range: string; reason: BlockReason }>
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [mediaMap, setMediaMap] = useState<Record<string, EquipmentMediaRow[]>>({});
  const [existingUrlInputs, setExistingUrlInputs] = useState<Record<string, string>>({});

  // Add equipment form state
  const [category, setCategory] = useState<EquipmentCategory>('rotavator');
  const [title, setTitle] = useState('');
  const [brandModel, setBrandModel] = useState('');
  const [horsepower, setHorsepower] = useState('45');
  const [condition, setCondition] = useState<EquipmentCondition>('good');
  const [hourlyRateInr, setHourlyRateInr] = useState('900');
  const [deliveryFeeInr, setDeliveryFeeInr] = useState('200');
  const [presetId, setPresetId] = useState('pune');
  const [operatorIncluded, setOperatorIncluded] = useState(true);
  const [fuelIncluded, setFuelIncluded] = useState(true);
  const [queuedFiles, setQueuedFiles] = useState<QueuedMediaFile[]>([]);
  const [queuedUrls, setQueuedUrls] = useState<string[]>([]);
  const [newMediaUrlInput, setNewMediaUrlInput] = useState('');

  // Quick availability block state
  const [blockEquipId, setBlockEquipId] = useState<string>('');
  const [blockReason, setBlockReason] = useState<BlockReason>('maintenance');
  const [blockStart, setBlockStart] = useState('2026-12-20T06:00:00+05:30');
  const [blockEnd, setBlockEnd] = useState('2026-12-20T12:00:00+05:30');

  const loadOwnerEquipment = useCallback(
    async (uid: string) => {
      const supabase = createClient();
      if (!supabase) return;
      setError(null);
      const [equipmentResult, bookingResult] = await Promise.all([
        supabase
          .from('equipment')
          .select('*')
          .eq('owner_id', uid)
          .order('created_at', { ascending: false }),
        supabase
          .from('bookings')
          .select('id,status,all_in_price_paise,time_range,completed_at,equipment_id')
          .eq('owner_id', uid),
      ]);

      if (equipmentResult.error) {
        setError(equipmentResult.error.message);
        return;
      }

      const list = (equipmentResult.data as Equipment[]) ?? [];
      setItems(list);
      if (list.length > 0 && !blockEquipId) setBlockEquipId(list[0]!.id);

      if (bookingResult.error) setError(bookingResult.error.message);
      else setOwnerBookings((bookingResult.data ?? []) as typeof ownerBookings);

      if (list.length > 0) {
        const [blocksResult, fetchedMedia] = await Promise.all([
          supabase
            .from('availability_blocks')
            .select('id,equipment_id,time_range,reason')
            .in(
              'equipment_id',
              list.map((item) => item.id)
            ),
          fetchEquipmentMediaMap(
            supabase,
            list.map((item) => item.id)
          ),
        ]);
        if (blocksResult.error) setError(blocksResult.error.message);
        else setAvailabilityBlocks((blocksResult.data ?? []) as typeof availabilityBlocks);
        setMediaMap(fetchedMedia);
      } else {
        setAvailabilityBlocks([]);
        setMediaMap({});
      }
    },
    [blockEquipId]
  );

  useEffect(() => {
    setLang(readCookieLang());
    const onLangChange = (ev: Event) => {
      const detail = (ev as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);

    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);
    }

    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setUserId(user.id);
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();
        const userRole = (profile?.role as UserRole | undefined) ?? null;
        setRole(userRole);
        if (userRole === 'owner' || userRole === 'admin') {
          await loadOwnerEquipment(user.id);
        }
      }
      setLoading(false);
    })();

    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);
  }, [loadOwnerEquipment]);

  const handleCreateEquipment = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase || !userId) return;

    setError(null);
    setNotice(null);

    const preset =
      GUJARAT_LOCATION_PRESETS.find((p) => p.id === presetId) ?? GUJARAT_LOCATION_PRESETS[0]!;

    const parsed = equipmentCreateSchema.safeParse({
      category,
      title,
      brand_model: brandModel,
      horsepower: horsepower ? Number(horsepower) : null,
      condition,
      hourly_rate_paise: Math.round(Number(hourlyRateInr) * 100),
      delivery_fee_paise: Math.round(Number(deliveryFeeInr || '0') * 100),
      operator_included: operatorIncluded,
      fuel_included: fuelIncluded,
      service_radius_km: 20,
      village: preset.village,
      taluka: preset.taluka,
      district: preset.district,
      lat: preset.lat,
      lng: preset.lng,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid equipment details');
      return;
    }

    setBusy(true);
    const { data: insertedRow, error: insertError } = await supabase
      .from('equipment')
      .insert({
        owner_id: userId,
        category: parsed.data.category,
        title: parsed.data.title,
        brand_model: parsed.data.brand_model,
        horsepower: parsed.data.horsepower ?? null,
        condition: parsed.data.condition,
        hourly_rate_paise: parsed.data.hourly_rate_paise ?? null,
        delivery_fee_paise: parsed.data.delivery_fee_paise,
        operator_included: parsed.data.operator_included,
        fuel_included: parsed.data.fuel_included,
        service_radius_km: parsed.data.service_radius_km,
        village: parsed.data.village,
        taluka: parsed.data.taluka,
        district: parsed.data.district,
        location: `SRID=4326;POINT(${parsed.data.lng} ${parsed.data.lat})`,
        availability_confirmed_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (insertError || !insertedRow?.id) {
      setBusy(false);
      setError(insertError?.message ?? 'Unable to save equipment listing.');
      return;
    }

    const mediaErrors: string[] = [];
    let attachedMediaCount = 0;

    if (queuedFiles.length > 0) {
      const batchRes = await uploadEquipmentMediaBatch(
        supabase,
        userId,
        insertedRow.id as string,
        queuedFiles.map((q) => q.file),
        0
      );
      attachedMediaCount += batchRes.uploadedCount;
      mediaErrors.push(...batchRes.errors);
    }

    if (queuedUrls.length > 0) {
      const urlRes = await addEquipmentMediaUrls(
        supabase,
        insertedRow.id as string,
        queuedUrls,
        attachedMediaCount
      );
      attachedMediaCount += urlRes.addedCount;
      mediaErrors.push(...urlRes.errors);
    }

    setBusy(false);
    queuedFiles.forEach((q) => URL.revokeObjectURL(q.previewUrl));
    setQueuedFiles([]);
    setQueuedUrls([]);
    setNewMediaUrlInput('');
    setTitle('');
    setBrandModel('');

    if (mediaErrors.length > 0) {
      setError(`Equipment saved, but some media failed: ${mediaErrors[0]}`);
    } else {
      setNotice(
        attachedMediaCount > 0
          ? `Equipment listing saved with ${attachedMediaCount} photo/video item${attachedMediaCount === 1 ? '' : 's'}.`
          : 'Equipment listing saved.'
      );
    }
    await loadOwnerEquipment(userId);
  };

  const handleQueueNewMediaFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (fileList.length === 0) return;

    setError(null);
    const validQueued: QueuedMediaFile[] = [];
    const validationErrors: string[] = [];

    for (const file of fileList) {
      const check = validateMediaFile(file);
      if (!check.ok || !check.mediaType) {
        validationErrors.push(check.error ?? `${file.name}: Invalid file.`);
        continue;
      }
      validQueued.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        mediaType: check.mediaType,
      });
    }

    if (validationErrors.length > 0) {
      setError(validationErrors[0]!);
    }
    if (validQueued.length > 0) {
      setQueuedFiles((prev) => [...prev, ...validQueued]);
    }
  };

  const handleRemoveQueuedFile = (id: string) => {
    setQueuedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleAddQueuedMediaUrl = () => {
    const cleaned = newMediaUrlInput.trim();
    if (!cleaned) return;
    if (!isSafeMediaUrl(cleaned)) {
      setError('Enter a valid https:// image, MP4 video, or YouTube URL.');
      return;
    }
    setError(null);
    setQueuedUrls((prev) => [...prev, cleaned]);
    setNewMediaUrlInput('');
  };

  const handleConfirmPulse = async (equipmentId: string) => {
    const supabase = createClient();
    if (!supabase || !userId) return;
    setError(null);
    setNotice(null);

    const { error: updateError } = await supabase
      .from('equipment')
      .update({ availability_confirmed_at: new Date().toISOString() })
      .eq('id', equipmentId);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice(t(lang, 'confirmedJustNow'));
    await loadOwnerEquipment(userId);
  };

  const handleToggleActive = async (item: Equipment) => {
    const supabase = createClient();
    if (!supabase || !userId) return;
    const { error: updateError } = await supabase
      .from('equipment')
      .update({ is_active: !item.is_active })
      .eq('id', item.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    await loadOwnerEquipment(userId);
  };

  const handleMediaFilesUpload = async (
    equipmentId: string,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    setError(null);
    setNotice(null);

    const supabase = createClient();
    if (!supabase || !userId) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }

    setUploadingId(equipmentId);
    const existingCount = mediaMap[equipmentId]?.length ?? 0;
    const { uploadedCount, errors } = await uploadEquipmentMediaBatch(
      supabase,
      userId,
      equipmentId,
      files,
      existingCount
    );
    setUploadingId(null);

    if (errors.length > 0) {
      setError(errors[0]!);
    }
    if (uploadedCount > 0) {
      setNotice(
        `Added ${uploadedCount} photo/video item${uploadedCount === 1 ? '' : 's'} to listing.`
      );
      await loadOwnerEquipment(userId);
    }
  };

  const handleAddExistingMediaUrl = async (equipmentId: string) => {
    const url = (existingUrlInputs[equipmentId] ?? '').trim();
    if (!url) return;
    const supabase = createClient();
    if (!supabase || !userId) return;

    setError(null);
    setNotice(null);
    setUploadingId(equipmentId);
    const existingCount = mediaMap[equipmentId]?.length ?? 0;
    const { addedCount, errors } = await addEquipmentMediaUrls(
      supabase,
      equipmentId,
      [url],
      existingCount
    );
    setUploadingId(null);

    if (errors.length > 0) {
      setError(errors[0]!);
      return;
    }
    if (addedCount > 0) {
      setExistingUrlInputs((prev) => ({ ...prev, [equipmentId]: '' }));
      setNotice('Photo/video link added to listing.');
      await loadOwnerEquipment(userId);
    }
  };

  const handleDeleteMediaRow = async (row: EquipmentMediaRow) => {
    const supabase = createClient();
    if (!supabase || !userId) return;
    setError(null);
    const res = await deleteEquipmentMediaItem(supabase, row);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice('Media item removed.');
    await loadOwnerEquipment(userId);
  };

  const handleAddBlock = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase || !blockEquipId) return;
    setError(null);
    setNotice(null);

    const { error: blockError } = await supabase.from('availability_blocks').insert({
      equipment_id: blockEquipId,
      time_range: `[${blockStart},${blockEnd})`,
      reason: blockReason,
    });

    if (blockError) {
      setError(blockError.message);
      return;
    }
    setNotice('Unavailable window added.');
    if (userId) await loadOwnerEquipment(userId);
  };

  return (
    <div
      className="min-h-screen px-4 py-6 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-4xl space-y-6">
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
              <h1 className="text-2xl font-bold sm:text-3xl">
                {t(lang, 'ownerEquipmentTitle')}
              </h1>
              <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                {t(lang, 'ownerEquipmentSubtitle')}
              </p>
            </div>
            <Link
              href="/owner/bookings"
              className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-base font-semibold"
              style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
            >
              {t(lang, 'ownerBookingsTitle')}
            </Link>
          </div>
        </header>

        {!configured ? (
          <section
            className="rounded-xl border p-6"
            style={{
              backgroundColor: colors.statusWarningBg,
              borderColor: colors.gold500,
              color: colors.statusWarning,
            }}
          >
            <h2 className="text-lg font-semibold">{t(lang, 'supabaseNotConfiguredTitle')}</h2>
            <p className="mt-2 text-base">{t(lang, 'supabaseNotConfiguredBody')}</p>
          </section>
        ) : loading ? (
          <div
            className="h-48 animate-pulse rounded-xl border"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          />
        ) : !userId ? (
          <section
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <p className="text-base">{t(lang, 'authRequiredNotice')}</p>
            <Link
              href="/login?next=/owner/equipment"
              className="min-h-[48px] inline-flex items-center rounded-lg px-5 py-3 text-base font-semibold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'signIn')}
            </Link>
          </section>
        ) : role !== 'owner' && role !== 'admin' ? (
          <section
            className="rounded-xl border p-8 text-center space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.gold500 }}
          >
            <ShieldAlert className="w-8 h-8 mx-auto" style={{ color: colors.statusWarning }} aria-hidden="true" />
            <h2 className="text-xl font-bold">Owner Account Required</h2>
            <p className="text-base" style={{ color: colors.sage600 }}>
              Switch your profile role to Equipment Owner to list machinery, manage availability, and track earnings.
            </p>
            <Link
              href="/onboarding"
              className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              Open Profile &amp; Switch Role
            </Link>
          </section>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-base font-medium"
                style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => userId && void loadOwnerEquipment(userId)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border px-4 py-2"
                  style={{ borderColor: colors.statusDanger }}
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>{t(lang, 'retry')}</span>
                </button>
              </div>
            )}
            {notice && (
              <p
                role="status"
                className="rounded-xl p-4 text-base font-medium"
                style={{ backgroundColor: colors.statusSuccessBg, color: colors.statusSuccess }}
              >
                {notice}
              </p>
            )}

            {/* Earnings & Equipment Utilization Analytics */}
            <section aria-labelledby="owner-earnings-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="owner-earnings-heading"
                  className="inline-flex items-center gap-2 text-xl font-bold"
                  style={{ color: colors.forest900 }}
                >
                  <BarChart3 className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
                  <span>{t(lang, 'utilizationTitle')}</span>
                </h2>
                <span className="text-xs font-mono uppercase tracking-wider" style={{ color: colors.sage600 }}>
                  Live Fleet Telemetry
                </span>
              </div>

              {(() => {
                const analytics = computeOwnerAnalytics(items, ownerBookings);
                const maxMonthlyPaise = Math.max(
                  1,
                  ...analytics.monthlyTrend.map((m) => m.earnedPaise + m.upcomingPaise)
                );

                return (
                  <div className="space-y-4">
                    {/* 4 Executive KPI Cards */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
                      <article
                        className="rounded-xl border p-4"
                        style={{ backgroundColor: colors.forest900, borderColor: colors.forest700, color: colors.ivory50 }}
                      >
                        <p className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: colors.sage200 }}>
                          <IndianRupee className="w-3.5 h-3.5" style={{ color: colors.gold500 }} aria-hidden="true" />
                          <span>{t(lang, 'completedEarnings')}</span>
                        </p>
                        <p className="mt-1.5 text-2xl font-bold" style={{ color: colors.gold100 }}>
                          {formatPaiseToInr(analytics.summary.completedEarningsPaise)}
                        </p>
                        <p className="mt-1 text-xs" style={{ color: colors.sage200 }}>
                          {analytics.summary.completedJobs} {t(lang, 'completedJobs').toLowerCase()}
                        </p>
                      </article>

                      <article
                        className="rounded-xl border p-4"
                        style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                      >
                        <p className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: colors.sage600 }}>
                          <TrendingUp className="w-3.5 h-3.5" style={{ color: colors.forest700 }} aria-hidden="true" />
                          <span>{t(lang, 'confirmedUpcomingValue')}</span>
                        </p>
                        <p className="mt-1.5 text-2xl font-bold" style={{ color: colors.forest900 }}>
                          {formatPaiseToInr(analytics.summary.confirmedUpcomingValuePaise)}
                        </p>
                        <p className="mt-1 text-xs" style={{ color: colors.sage600 }}>
                          {t(lang, 'avgBookingValueLabel')}: {formatPaiseToInr(analytics.averageBookingValuePaise)}
                        </p>
                      </article>

                      <article
                        className="rounded-xl border p-4"
                        style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                      >
                        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.sage600 }}>
                          {t(lang, 'fleetUtilizationLabel')}
                        </p>
                        <p className="mt-1.5 text-2xl font-bold" style={{ color: colors.forest900 }}>
                          {analytics.fleetUtilizationPercent}%
                        </p>
                        <div className="mt-2 h-2 w-full rounded-full overflow-hidden" style={{ backgroundColor: colors.sage200 }}>
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(100, analytics.fleetUtilizationPercent)}%`,
                              backgroundColor:
                                analytics.fleetUtilizationPercent >= 40 ? colors.statusSuccess : colors.gold500,
                            }}
                          />
                        </div>
                      </article>

                      <article
                        className="rounded-xl border p-4"
                        style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                      >
                        <p className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5" style={{ color: colors.sage600 }}>
                          <Clock className="w-3.5 h-3.5" style={{ color: colors.forest700 }} aria-hidden="true" />
                          <span>{t(lang, 'bookedHoursLabel')}</span>
                        </p>
                        <p className="mt-1.5 text-2xl font-bold" style={{ color: colors.forest900 }}>
                          {analytics.totalBookedHours} hrs
                        </p>
                        <p className="mt-1 text-xs" style={{ color: colors.sage600 }}>
                          {analytics.summary.activeFleetCount} {t(lang, 'activeFleet').toLowerCase()} · {analytics.acceptanceRatePercent}% acceptance
                        </p>
                      </article>
                    </div>

                    {/* 6-Month Revenue Trend + Per-Machine Utilization Grid */}
                    <div className="grid gap-4 lg:grid-cols-2">
                      {/* 6-Month Earnings Trend Chart */}
                      <div
                        className="rounded-xl border p-5 space-y-4"
                        style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-base font-bold" style={{ color: colors.forest900 }}>
                            {t(lang, 'monthlyEarningsTrend')}
                          </h3>
                          <span className="text-xs font-semibold" style={{ color: colors.sage600 }}>
                            Earned + Confirmed
                          </span>
                        </div>

                        <div className="grid grid-cols-6 gap-2 items-end h-40 pt-4 tabular-nums">
                          {analytics.monthlyTrend.map((bucket) => {
                            const total = bucket.earnedPaise + bucket.upcomingPaise;
                            const heightPct = total > 0 ? Math.max(12, Math.round((total / maxMonthlyPaise) * 100)) : 6;
                            return (
                              <div key={bucket.monthKey} className="flex flex-col items-center justify-end h-full gap-1.5">
                                <span className="text-[11px] font-bold" style={{ color: colors.forest900 }}>
                                  {total > 0 ? formatPaiseToInr(total) : '₹0'}
                                </span>
                                <div className="w-full max-w-[40px] flex-1 flex items-end">
                                  <div
                                    className="w-full rounded-t-md transition-all"
                                    style={{
                                      height: `${heightPct}%`,
                                      backgroundColor:
                                        bucket.earnedPaise > 0
                                          ? colors.forest700
                                          : bucket.upcomingPaise > 0
                                            ? colors.gold500
                                            : colors.sage200,
                                    }}
                                    title={`${bucket.monthLabel}: ${formatPaiseToInr(total)} (${bucket.bookingsCount} jobs)`}
                                  />
                                </div>
                                <span className="text-xs font-semibold" style={{ color: colors.sage600 }}>
                                  {bucket.monthLabel}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Per-Machine Utilization Breakdown */}
                      <div
                        className="rounded-xl border p-5 space-y-3"
                        style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                      >
                        <h3 className="text-base font-bold" style={{ color: colors.forest900 }}>
                          {t(lang, 'machineBreakdownTitle')}
                        </h3>

                        {analytics.machineBreakdown.length === 0 ? (
                          <p className="text-sm py-4" style={{ color: colors.sage600 }}>
                            {t(lang, 'noOwnerEquipment')}
                          </p>
                        ) : (
                          <div className="space-y-3 tabular-nums">
                            {analytics.machineBreakdown.map((m) => (
                              <div key={m.equipmentId} className="space-y-1.5">
                                <div className="flex items-baseline justify-between gap-2 text-sm">
                                  <span className="font-bold truncate" style={{ color: colors.forest900 }}>
                                    {m.title}
                                  </span>
                                  <span className="font-bold shrink-0" style={{ color: colors.forest700 }}>
                                    {formatPaiseToInr(m.completedEarningsPaise + m.upcomingEarningsPaise)}
                                  </span>
                                </div>
                                <div className="h-2 w-full rounded-full overflow-hidden" style={{ backgroundColor: colors.sage200 }}>
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.max(m.utilizationPercent > 0 ? 6 : 0, m.utilizationPercent)}%`,
                                      backgroundColor:
                                        m.utilizationPercent >= 35 ? colors.forest700 : colors.gold500,
                                    }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-xs font-medium" style={{ color: colors.sage600 }}>
                                  <span>
                                    {m.utilizationPercent}% utilized · {m.bookedHours} hrs · {m.completedJobs} completed
                                  </span>
                                  <span>{m.isActive ? 'Active' : 'Paused'}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </section>

            {/* 7-Day Availability Timeline */}
            <section className="space-y-4" aria-labelledby="availability-timeline-heading">
              <h2
                id="availability-timeline-heading"
                className="inline-flex items-center gap-2 text-xl font-bold"
              >
                <Calendar className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
                <span>
                  {t(lang, 'availabilityTimeline')} · {t(lang, 'nextSevenDays')}
                </span>
              </h2>
              {items.length === 0 ? (
                <p
                  className="rounded-xl border p-5"
                  style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                >
                  {t(lang, 'noOwnerEquipment')}
                </p>
              ) : null}
              {items.map((item) => {
                const days = Array.from({ length: 7 }, (_, offset) => {
                  const start = new Date();
                  start.setHours(0, 0, 0, 0);
                  start.setDate(start.getDate() + offset);
                  const end = new Date(start);
                  end.setDate(end.getDate() + 1);
                  const slots: Array<{ key: string; label: string; kind: 'booked' | 'blocked' }> =
                    [];
                  for (const booking of ownerBookings) {
                    if (
                      booking.equipment_id !== item.id ||
                      !['accepted', 'in_progress'].includes(booking.status)
                    )
                      continue;
                    const bounds = rangeBounds(booking.time_range);
                    if (bounds && bounds.start < end && bounds.end > start) {
                      slots.push({
                        key: booking.id,
                        label: `${t(lang, 'bookedSlot')} · ${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(bounds.start)}–${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(bounds.end)}`,
                        kind: 'booked',
                      });
                    }
                  }
                  for (const block of availabilityBlocks) {
                    if (block.equipment_id !== item.id) continue;
                    const bounds = rangeBounds(block.time_range);
                    if (bounds && bounds.start < end && bounds.end > start) {
                      slots.push({
                        key: block.id,
                        label: `${block.reason === 'maintenance' ? t(lang, 'blockedMaintenance') : t(lang, 'blockedPersonalUse')} · ${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(bounds.start)}–${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(bounds.end)}`,
                        kind: 'blocked',
                      });
                    }
                  }
                  return { start, slots };
                });
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border p-5"
                    style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                  >
                    <h3 className="font-bold text-lg">{item.title}</h3>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
                      {days.map(({ start, slots }) => (
                        <div
                          key={start.toISOString()}
                          className="min-h-24 rounded-lg border p-3"
                          style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
                        >
                          <p className="font-semibold">
                            {new Intl.DateTimeFormat(
                              lang === 'mr'
                                ? 'mr-IN'
                                : lang === 'hi'
                                  ? 'hi-IN'
                                  : lang === 'gu'
                                    ? 'gu-IN'
                                    : 'en-IN',
                              {
                                timeZone: 'Asia/Kolkata',
                                weekday: 'short',
                                day: 'numeric',
                                month: 'short',
                              }
                            ).format(start)}
                          </p>
                          {slots.length ? (
                            slots.map((slot) => (
                              <p
                                key={slot.key}
                                className="mt-2 rounded border-l-4 px-2 py-1 text-sm"
                                style={{
                                  borderColor:
                                    slot.kind === 'booked' ? colors.forest700 : colors.gold500,
                                  backgroundColor:
                                    slot.kind === 'booked' ? colors.sage200 : colors.gold100,
                                }}
                              >
                                {slot.label}
                              </p>
                            ))
                          ) : (
                            <p className="mt-2 text-sm" style={{ color: colors.statusSuccess }}>
                              {t(lang, 'openWindow')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </article>
                );
              })}
            </section>

            {/* Fleet Management & Unlimited Equipment Photo/Video Gallery */}
            <section className="space-y-4">
              {items.map((item) => {
                const rawRows = mediaMap[item.id] ?? [];
                const resolvedMedia = buildEquipmentMediaList(
                  item.category,
                  item.id,
                  rawRows,
                  getPublicSupabaseUrl()
                );

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border p-5 space-y-4"
                    style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="inline-flex items-center gap-2 text-lg font-bold">
                          <Tractor className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
                          <span>{item.title}</span>
                        </h2>
                        <p className="text-base tabular-nums" style={{ color: colors.sage600 }}>
                          {item.brand_model} · {formatPaiseToInr(item.hourly_rate_paise)}
                          {t(lang, 'perHour')} · {item.is_active ? 'Active' : 'Paused'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleConfirmPulse(item.id)}
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold"
                          style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>{t(lang, 'confirmAvailableNow')}</span>
                        </button>
                        <label
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold cursor-pointer"
                          style={{
                            backgroundColor: colors.ivory50,
                            borderColor: colors.gold500,
                            color: colors.ink900,
                          }}
                        >
                          <Camera className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {uploadingId === item.id ? 'Uploading…' : 'Add Photos & Videos'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                            multiple
                            disabled={uploadingId === item.id}
                            onChange={(ev) => void handleMediaFilesUpload(item.id, ev)}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(item)}
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium"
                          style={{
                            backgroundColor: colors.ivory50,
                            borderColor: colors.sage600,
                            color: colors.ink900,
                          }}
                        >
                          {item.is_active ? (
                            <PauseCircle className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <PlayCircle className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>{item.is_active ? 'Pause Listing' : 'Activate'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Current Photos & Videos Strip */}
                    <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: colors.sage200 }}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold" style={{ color: colors.sage600 }}>
                        <span>
                          Gallery ({rawRows.length > 0 ? `${rawRows.length} uploaded` : 'Default category photo'})
                        </span>
                        <Link
                          href={`/equipment/${item.id}`}
                          className="underline"
                          style={{ color: colors.forest700 }}
                        >
                          Preview Product Page
                        </Link>
                      </div>

                      <div className="flex gap-2.5 overflow-x-auto pb-1">
                        {resolvedMedia.map((m) => {
                          const matchingRow = rawRows.find((r) => r.id === m.id);
                          return (
                            <div
                              key={m.id}
                              className="relative shrink-0 w-28 h-20 rounded-lg overflow-hidden border bg-black/10"
                              style={{ borderColor: colors.sage200 }}
                            >
                              {m.mediaType === 'video' ? (
                                m.youtubeId ? (
                                  <img
                                    src={`https://img.youtube.com/vi/${m.youtubeId}/hqdefault.jpg`}
                                    alt={`${item.title} video`}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <video
                                    src={m.url}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="w-full h-full object-cover bg-black"
                                  />
                                )
                              ) : (
                                <img
                                  src={m.url}
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              )}
                              {m.mediaType === 'video' && (
                                <span className="pointer-events-none absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                                  <Play className="w-5 h-5 fill-current" aria-hidden="true" />
                                </span>
                              )}
                              {matchingRow && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMediaRow(matchingRow)}
                                  aria-label="Remove media item"
                                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white inline-flex items-center justify-center hover:bg-red-700"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Paste direct image or video/YouTube link */}
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="url"
                          value={existingUrlInputs[item.id] ?? ''}
                          onChange={(e) =>
                            setExistingUrlInputs((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          placeholder="Paste image, MP4 video, or YouTube URL…"
                          className="min-h-[40px] flex-1 min-w-[220px] rounded-lg border px-3 py-1.5 text-sm"
                          style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
                        />
                        <button
                          type="button"
                          disabled={uploadingId === item.id || !(existingUrlInputs[item.id] ?? '').trim()}
                          onClick={() => void handleAddExistingMediaUrl(item.id)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3.5 text-sm font-semibold disabled:opacity-50"
                          style={{
                            backgroundColor: colors.ivory50,
                            borderColor: colors.forest700,
                            color: colors.forest900,
                          }}
                        >
                          <Link2 className="w-4 h-4" aria-hidden="true" />
                          <span>Add Media Link</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>

            {/* Add Equipment Form */}
            <form
              onSubmit={handleCreateEquipment}
              className="rounded-xl border p-6 space-y-4"
              style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
            >
              <h2 className="inline-flex items-center gap-2 text-xl font-bold">
                <PlusCircle className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
                <span>{t(lang, 'addEquipment')}</span>
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="eq-cat" className="block text-sm font-semibold">
                    Category
                  </label>
                  <select
                    id="eq-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as EquipmentCategory)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  >
                    <option value="rotavator">rotavator</option>
                    <option value="tractor">tractor</option>
                    <option value="seed_drill">seed_drill</option>
                    <option value="sprayer">sprayer</option>
                    <option value="harvester">harvester</option>
                    <option value="thresher">thresher</option>
                    <option value="plough">plough</option>
                    <option value="cultivator">cultivator</option>
                    <option value="laser_leveler">laser_leveler</option>
                    <option value="trailer">trailer</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="eq-loc" className="block text-sm font-semibold">
                    Village / Taluka
                  </label>
                  <select
                    id="eq-loc"
                    value={presetId}
                    onChange={(e) => setPresetId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  >
                    {GUJARAT_LOCATION_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.village}, {p.taluka}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="eq-title" className="block text-sm font-semibold">
                    Listing Title
                  </label>
                  <input
                    id="eq-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Mahindra 575 DI + 6ft Rotavator"
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <div>
                  <label htmlFor="eq-brand" className="block text-sm font-semibold">
                    Brand &amp; Model
                  </label>
                  <input
                    id="eq-brand"
                    required
                    value={brandModel}
                    onChange={(e) => setBrandModel(e.target.value)}
                    placeholder="Mahindra 575 DI XP Plus"
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <div>
                  <label htmlFor="eq-hp" className="block text-sm font-semibold">
                    Horsepower (HP)
                  </label>
                  <input
                    id="eq-hp"
                    type="number"
                    value={horsepower}
                    onChange={(e) => setHorsepower(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <div>
                  <label htmlFor="eq-cond" className="block text-sm font-semibold">
                    Condition
                  </label>
                  <select
                    id="eq-cond"
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as EquipmentCondition)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  >
                    <option value="excellent">excellent</option>
                    <option value="good">good</option>
                    <option value="fair">fair</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="eq-rate" className="block text-sm font-semibold">
                    Hourly Rate (₹)
                  </label>
                  <input
                    id="eq-rate"
                    type="number"
                    required
                    value={hourlyRateInr}
                    onChange={(e) => setHourlyRateInr(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <div>
                  <label htmlFor="eq-del" className="block text-sm font-semibold">
                    Delivery Fee (₹)
                  </label>
                  <input
                    id="eq-del"
                    type="number"
                    value={deliveryFeeInr}
                    onChange={(e) => setDeliveryFeeInr(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-base">
                  <input
                    type="checkbox"
                    checked={operatorIncluded}
                    onChange={(e) => setOperatorIncluded(e.target.checked)}
                  />
                  {t(lang, 'operatorIncluded')}
                </label>
                <label className="inline-flex items-center gap-2 text-base">
                  <input
                    type="checkbox"
                    checked={fuelIncluded}
                    onChange={(e) => setFuelIncluded(e.target.checked)}
                  />
                  {t(lang, 'fuelIncluded')}
                </label>
              </div>

              {/* Unlimited Photos & Videos Section inside Add Equipment Form */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold" style={{ color: colors.forest900 }}>
                      Equipment Photos &amp; Demo Videos (Unlimited)
                    </h3>
                    <p className="text-xs" style={{ color: colors.sage600 }}>
                      Upload as many photos (JPG/PNG/WebP) and field videos (MP4/WebM/MOV) as you want, or paste YouTube/video links.
                    </p>
                  </div>
                  <label
                    className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-bold cursor-pointer"
                    style={{
                      backgroundColor: colors.ivory100,
                      borderColor: colors.forest700,
                      color: colors.forest900,
                    }}
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    <span>Select Photos / Videos</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                      multiple
                      onChange={handleQueueNewMediaFiles}
                      className="sr-only"
                    />
                  </label>
                </div>

                {/* Paste URL input for new equipment */}
                <div className="flex flex-wrap gap-2">
                  <input
                    type="url"
                    value={newMediaUrlInput}
                    onChange={(e) => setNewMediaUrlInput(e.target.value)}
                    placeholder="Optional: Paste photo URL, MP4 link, or YouTube video URL"
                    className="min-h-[42px] flex-1 min-w-[220px] rounded-lg border px-3 py-2 text-sm"
                    style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                  />
                  <button
                    type="button"
                    onClick={handleAddQueuedMediaUrl}
                    disabled={!newMediaUrlInput.trim()}
                    className="min-h-[42px] inline-flex items-center gap-1.5 rounded-lg border px-4 text-sm font-semibold disabled:opacity-50"
                    style={{
                      backgroundColor: colors.ivory100,
                      borderColor: colors.sage600,
                      color: colors.ink900,
                    }}
                  >
                    <Link2 className="w-4 h-4" aria-hidden="true" />
                    <span>Add Link</span>
                  </button>
                </div>

                {/* Live Previews of Queued Files & URLs */}
                {(queuedFiles.length > 0 || queuedUrls.length > 0) && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold tabular-nums" style={{ color: colors.forest700 }}>
                      Ready to attach: {queuedFiles.length + queuedUrls.length} item
                      {queuedFiles.length + queuedUrls.length === 1 ? '' : 's'}
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      {queuedFiles.map((q) => (
                        <div
                          key={q.id}
                          className="relative w-28 h-20 rounded-lg overflow-hidden border bg-black/10"
                          style={{ borderColor: colors.sage200 }}
                        >
                          {q.mediaType === 'video' ? (
                            <video
                              src={q.previewUrl}
                              muted
                              playsInline
                              className="w-full h-full object-cover bg-black"
                            />
                          ) : (
                            <img
                              src={q.previewUrl}
                              alt={q.file.name}
                              className="w-full h-full object-cover"
                            />
                          )}
                          {q.mediaType === 'video' && (
                            <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white inline-flex items-center gap-1">
                              <Film className="w-3 h-3" /> Video
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveQueuedFile(q.id)}
                            aria-label={`Remove ${q.file.name}`}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white inline-flex items-center justify-center hover:bg-red-700"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      {queuedUrls.map((url, idx) => {
                        const kind = inferEquipmentMediaType(url);
                        return (
                          <div
                            key={`${url}-${idx}`}
                            className="relative flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium max-w-[260px]"
                            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                          >
                            {kind === 'video' ? (
                              <Film className="w-4 h-4 shrink-0" style={{ color: colors.forest700 }} />
                            ) : (
                              <Camera className="w-4 h-4 shrink-0" style={{ color: colors.forest700 }} />
                            )}
                            <span className="truncate">{url}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setQueuedUrls((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove link"
                              className="p-0.5 rounded hover:bg-black/10"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] rounded-lg px-5 py-3 text-base font-semibold disabled:opacity-60"
                style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
              >
                {busy ? 'Saving & Uploading…' : t(lang, 'addEquipment')}
              </button>
            </form>

            {/* Availability Block Form */}
            {items.length > 0 && (
              <form
                onSubmit={handleAddBlock}
                className="rounded-xl border p-6 space-y-4"
                style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
              >
                <h2 className="text-xl font-bold">{t(lang, 'addBlock')}</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="blk-eq" className="block text-sm font-semibold">
                      Equipment
                    </label>
                    <select
                      id="blk-eq"
                      value={blockEquipId}
                      onChange={(e) => setBlockEquipId(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                    >
                      {items.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="blk-reason" className="block text-sm font-semibold">
                      Reason
                    </label>
                    <select
                      id="blk-reason"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value as BlockReason)}
                      className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                    >
                      <option value="maintenance">maintenance</option>
                      <option value="owner_personal_use">owner_personal_use</option>
                      <option value="seasonal_off">seasonal_off</option>
                      <option value="other">other</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="blk-start" className="block text-sm font-semibold">
                      Start (ISO)
                    </label>
                    <input
                      id="blk-start"
                      value={blockStart}
                      onChange={(e) => setBlockStart(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                    />
                  </div>
                  <div>
                    <label htmlFor="blk-end" className="block text-sm font-semibold">
                      End (ISO)
                    </label>
                    <input
                      id="blk-end"
                      value={blockEnd}
                      onChange={(e) => setBlockEnd(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[48px] rounded-lg px-5 py-3 text-base font-semibold"
                  style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
                >
                  {t(lang, 'addBlock')}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
