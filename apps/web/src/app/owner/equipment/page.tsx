'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  IndianRupee,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Tractor,
  TrendingUp,
} from 'lucide-react';
import {
  GUJARAT_LOCATION_PRESETS,
  computeOwnerAnalytics,
  equipmentCreateSchema,
  formatPaiseToInr,
  rangeBounds,
  t,
  type BlockReason,
  type BookingStatus,
  type Equipment,
  type EquipmentCategory,
  type EquipmentCondition,
  type PreferredLanguage,
  type UserRole,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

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

  // Add equipment form state
  const [category, setCategory] = useState<EquipmentCategory>('rotavator');
  const [title, setTitle] = useState('');
  const [brandModel, setBrandModel] = useState('');
  const [horsepower, setHorsepower] = useState('45');
  const [condition, setCondition] = useState<EquipmentCondition>('good');
  const [hourlyRateInr, setHourlyRateInr] = useState('900');
  const [deliveryFeeInr, setDeliveryFeeInr] = useState('200');
  const [presetId, setPresetId] = useState('shapar');
  const [operatorIncluded, setOperatorIncluded] = useState(true);
  const [fuelIncluded, setFuelIncluded] = useState(true);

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
        const result = await supabase
          .from('availability_blocks')
          .select('id,equipment_id,time_range,reason')
          .in(
            'equipment_id',
            list.map((item) => item.id)
          );
        if (result.error) setError(result.error.message);
        else setAvailabilityBlocks((result.data ?? []) as typeof availabilityBlocks);
      } else {
        setAvailabilityBlocks([]);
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
    const { error: insertError } = await supabase.from('equipment').insert({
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
    });
    setBusy(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setTitle('');
    setBrandModel('');
    setNotice('Equipment listing saved.');
    await loadOwnerEquipment(userId);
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

  const handlePhotoUpload = async (equipmentId: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setNotice(null);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Please upload a JPG, PNG, or WebP equipment photo.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Photo must be 5 MB or smaller.');
      return;
    }

    const supabase = createClient();
    if (!supabase || !userId) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }

    setUploadingId(equipmentId);
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const storagePath = `${userId}/${equipmentId}/${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('equipment-photos')
      .upload(storagePath, file, { contentType: file.type, upsert: false });

    if (uploadError) {
      setUploadingId(null);
      setError(uploadError.message);
      return;
    }

    const { error: metaError } = await supabase.from('equipment_images').insert({
      equipment_id: equipmentId,
      storage_path: storagePath,
      is_primary: true,
    });

    setUploadingId(null);
    if (metaError) {
      setError(metaError.message);
      return;
    }

    setNotice(t(lang, 'photoUploadedNotice'));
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

            {/* Fleet Management & Equipment Photo Upload */}
            <section className="space-y-4">
              {items.map((item) => (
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
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-base font-semibold"
                        style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>{t(lang, 'confirmAvailableNow')}</span>
                      </button>
                      <label
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-base font-medium cursor-pointer"
                        style={{
                          backgroundColor: colors.ivory50,
                          borderColor: colors.gold500,
                          color: colors.ink900,
                        }}
                      >
                        <Camera className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {uploadingId === item.id ? 'Uploading…' : t(lang, 'uploadPhotoBtn')}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingId === item.id}
                          onChange={(ev) => void handlePhotoUpload(item.id, ev)}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(item)}
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-base font-medium"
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
                </article>
              ))}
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

              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] rounded-lg px-5 py-3 text-base font-semibold disabled:opacity-60"
                style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
              >
                {t(lang, 'addEquipment')}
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
