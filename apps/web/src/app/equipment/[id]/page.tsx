import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  BadgeCheck,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  MapPin,
  ShieldCheck,
  Star,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildIndiaTimeRange,
  computeFairRateComparison,
  computeOwnerReliability,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  getIndiaDateInputValue,
  rangeBounds,
  t,
  type AvailabilityBlock,
  type BookingStatus,
  type Equipment,
  type EquipmentListingItem,
  type EquipmentMediaRow,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { EquipmentMediaGallery } from '@/components/EquipmentMediaGallery';
import { SaveEquipmentButton } from '@/components/SaveEquipmentButton';
import { fetchSingleEquipmentMedia, getPublicSupabaseUrl } from '@/lib/equipment-media';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';

export default async function EquipmentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ date?: string; start?: string; end?: string }>;
}) {
  const { id } = await params;
  const query: { date?: string; start?: string; end?: string } = searchParams
    ? await searchParams
    : {};
  const queryDate =
    query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date)
      ? query.date
      : getIndiaDateInputValue(1);
  const queryStart = query.start && /^\d{2}:\d{2}$/.test(query.start) ? query.start : '08:00';
  const queryEnd = query.end && /^\d{2}:\d{2}$/.test(query.end) ? query.end : '11:00';
  const hasValidRequestedWindow = Boolean(buildIndiaTimeRange(queryDate, queryStart, queryEnd));
  const cookieStore = await cookies();
  const lang: PreferredLanguage = normalizeLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);

  const configured = isSupabaseConfigured();
  let equipment: Equipment | null = null;
  let blocks: AvailabilityBlock[] = [];
  let mediaRows: EquipmentMediaRow[] = [];
  let peerCatalog: Equipment[] = [];
  let ownerBookings: Array<{ owner_id: string; status: BookingStatus; time_range: string; equipment_id: string }> = [];
  let ownerReviews: Array<{ reviewee_id: string; rating: number }> = [];

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const [{ data: eqData }, { data: blockData }, fetchedMedia] = await Promise.all([
        supabase.from('equipment').select('*').eq('id', id).maybeSingle(),
        supabase
          .from('availability_blocks')
          .select('*')
          .eq('equipment_id', id)
          .order('created_at', { ascending: false })
          .limit(10),
        fetchSingleEquipmentMedia(supabase, id),
      ]);

      mediaRows = fetchedMedia;

      if (eqData) {
        equipment = eqData as Equipment;
        blocks = (blockData as AvailabilityBlock[]) ?? [];
      } else {
        // Safe public fallback for unauthenticated guests (never touches private_contacts)
        const { data: rpcRows } = await supabase.rpc('search_nearby_equipment', {
          p_lat: 22.1194,
          p_lng: 70.7939,
          p_radius_km: 500,
          p_category: null,
          p_requested_range: null,
        });
        if (Array.isArray(rpcRows)) {
          const typedRows = rpcRows as EquipmentListingItem[];
          const matched = typedRows.find((row) => row.id === id);
          if (matched) {
            const nowIso = new Date().toISOString();
            equipment = {
              id: matched.id,
              owner_id: matched.owner_id,
              category: matched.category,
              title: matched.title,
              brand_model: matched.brand_model,
              horsepower: matched.horsepower,
              condition: matched.condition,
              hourly_rate_paise: matched.hourly_rate_paise,
              daily_rate_paise: matched.daily_rate_paise,
              per_acre_rate_paise: matched.per_acre_rate_paise,
              delivery_fee_paise: matched.delivery_fee_paise,
              operator_included: matched.operator_included,
              fuel_included: matched.fuel_included,
              service_radius_km: matched.service_radius_km,
              village: matched.village,
              taluka: matched.taluka,
              district: matched.district,
              is_active: true,
              equipment_verified_at: matched.equipment_verified_at,
              availability_confirmed_at: matched.availability_confirmed_at,
              created_at: matched.availability_confirmed_at ?? nowIso,
              updated_at: matched.availability_confirmed_at ?? nowIso,
            };
            peerCatalog = typedRows
              .filter((row) => row.category === matched.category)
              .map((row) => ({
                ...equipment!,
                id: row.id,
                district: row.district,
                hourly_rate_paise: row.hourly_rate_paise,
                daily_rate_paise: row.daily_rate_paise,
                per_acre_rate_paise: row.per_acre_rate_paise,
              }));
          }
        }
      }

      if (equipment) {
        const [{ data: peerData }, { data: revData }, { data: bkData }] = await Promise.all([
          supabase
            .from('equipment')
            .select('id,category,district,hourly_rate_paise,daily_rate_paise,per_acre_rate_paise')
            .eq('category', equipment.category)
            .eq('is_active', true)
            .limit(30),
          supabase
            .from('reviews')
            .select('reviewee_id,rating')
            .eq('reviewee_id', equipment.owner_id)
            .limit(100),
          supabase
            .from('bookings')
            .select('owner_id,status,time_range,equipment_id')
            .eq('owner_id', equipment.owner_id)
            .limit(100),
        ]);

        if (Array.isArray(peerData) && peerData.length > 0) {
          peerCatalog = peerData as Equipment[];
        }
        ownerReviews = (revData as Array<{ reviewee_id: string; rating: number }>) ?? [];
        ownerBookings =
          (bkData as Array<{
            owner_id: string;
            status: BookingStatus;
            time_range: string;
            equipment_id: string;
          }>) ?? [];
      }
    }
  }

  if (!configured) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 space-y-4">
        <div
          className="rounded-xl border p-6"
          style={{
            backgroundColor: colors.statusWarningBg,
            borderColor: colors.gold500,
            color: colors.statusWarning,
          }}
        >
          <h1 className="text-xl font-bold">{t(lang, 'supabaseNotConfiguredTitle')}</h1>
          <p className="mt-2 text-base">{t(lang, 'supabaseNotConfiguredBody')}</p>
        </div>
      </main>
    );
  }

  if (!equipment) {
    notFound();
  }

  const pulse = getAvailabilityPulseStatus(equipment.availability_confirmed_at);
  const fairRate = computeFairRateComparison(equipment, peerCatalog);
  const reliability = computeOwnerReliability(equipment.owner_id, ownerBookings, ownerReviews);

  const sevenDayStrip = Array.from({ length: 7 }, (_, offset) => {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    dayStart.setDate(dayStart.getDate() + offset);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);

    let state: 'open' | 'booked' | 'blocked' = 'open';

    for (const bk of ownerBookings) {
      if (
        bk.equipment_id !== equipment.id ||
        (bk.status !== 'accepted' && bk.status !== 'in_progress')
      ) {
        continue;
      }
      const bounds = rangeBounds(bk.time_range);
      if (bounds && bounds.start < dayEnd && bounds.end > dayStart) {
        state = 'booked';
        break;
      }
    }

    if (state === 'open') {
      for (const blk of blocks) {
        const bounds = rangeBounds(blk.time_range);
        if (bounds && bounds.start < dayEnd && bounds.end > dayStart) {
          state = 'blocked';
          break;
        }
      }
    }

    return {
      iso: dayStart.toISOString(),
      weekday: new Intl.DateTimeFormat(
        lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN',
        { timeZone: 'Asia/Kolkata', weekday: 'short' }
      ).format(dayStart),
      dayNum: new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
      }).format(dayStart),
      state,
    };
  });

  const fairRateLabel =
    fairRate?.badge === 'below_avg'
      ? t(lang, 'fairRateBelow')
      : fairRate?.badge === 'above_avg'
        ? t(lang, 'fairRateAbove')
        : t(lang, 'fairRateAtMarket');

  return (
    <div
      className="min-h-screen px-4 py-6 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/explore"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-base font-medium"
            style={{
              backgroundColor: colors.ivory100,
              borderColor: colors.sage200,
              color: colors.ink900,
            }}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{t(lang, 'exploreTitle')}</span>
          </Link>
          <SaveEquipmentButton equipmentId={equipment.id} lang={lang} />
        </div>

        <header
          className="rounded-xl border p-6"
          style={{
            backgroundColor: colors.forest900,
            borderColor: colors.forest700,
            color: colors.ivory50,
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <p
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: colors.gold500 }}
              >
                {equipment.category.replace('_', ' ')}
              </p>
              <h1 className="text-2xl font-bold sm:text-3xl">{equipment.title}</h1>
              <p
                className="inline-flex items-center gap-1.5 text-base"
                style={{ color: colors.sage200 }}
              >
                <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {equipment.village}, {equipment.taluka}, {equipment.district}
                </span>
              </p>
            </div>
            <div
              className="rounded-lg border px-4 py-3 text-right tabular-nums"
              style={{
                backgroundColor: colors.forest700,
                borderColor: colors.sage600,
              }}
            >
              <p className="text-xs uppercase" style={{ color: colors.sage200 }}>
                {lang === 'mr'
                  ? 'प्रति तास दर'
                  : lang === 'hi'
                    ? 'प्रति घंटा दर'
                    : lang === 'gu'
                      ? 'કલાકનો દર'
                      : 'Hourly Rate'}
              </p>
              <p className="text-2xl font-bold">
                {formatPaiseToInr(equipment.hourly_rate_paise)}
                <span className="text-sm font-normal">{t(lang, 'perHour')}</span>
              </p>
            </div>
          </div>
        </header>

        <section
          className="rounded-xl border p-6 space-y-6"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <EquipmentMediaGallery
            equipmentId={equipment.id}
            category={equipment.category}
            title={equipment.title}
            brandModel={equipment.brand_model}
            horsepower={equipment.horsepower}
            condition={equipment.condition}
            serviceRadiusKm={equipment.service_radius_km}
            mediaRows={mediaRows}
            supabaseUrl={getPublicSupabaseUrl()}
          />

          <div className="flex flex-wrap gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold"
              style={{
                backgroundColor: equipment.equipment_verified_at
                  ? colors.statusSuccessBg
                  : colors.ivory50,
                borderColor: equipment.equipment_verified_at
                  ? colors.statusSuccess
                  : colors.sage200,
                color: equipment.equipment_verified_at
                  ? colors.statusSuccess
                  : colors.sage600,
              }}
            >
              <BadgeCheck className="w-4 h-4" aria-hidden="true" />
              <span>
                {equipment.equipment_verified_at
                  ? t(lang, 'verifiedBadge')
                  : t(lang, 'pendingVerificationBadge')}
              </span>
            </span>
            <span
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold"
              style={{
                backgroundColor:
                  pulse.status === 'fresh' ? colors.statusSuccessBg : colors.statusWarningBg,
                borderColor:
                  pulse.status === 'fresh' ? colors.statusSuccess : colors.gold500,
                color: pulse.status === 'fresh' ? colors.statusSuccess : colors.statusWarning,
              }}
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>
                {pulse.status === 'fresh' ? t(lang, 'pulseFresh') : t(lang, 'pulseRecent')}
              </span>
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 tabular-nums">
            <div
              className="rounded-lg border p-4"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
            >
              <dt className="text-sm font-medium" style={{ color: colors.sage600 }}>
                Hourly Rate
              </dt>
              <dd className="mt-1 text-xl font-bold">
                {formatPaiseToInr(equipment.hourly_rate_paise)}
              </dd>
            </div>
            <div
              className="rounded-lg border p-4"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
            >
              <dt className="text-sm font-medium" style={{ color: colors.sage600 }}>
                Per-Acre Rate
              </dt>
              <dd className="mt-1 text-xl font-bold">
                {formatPaiseToInr(equipment.per_acre_rate_paise)}
              </dd>
            </div>
            <div
              className="rounded-lg border p-4"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
            >
              <dt className="text-sm font-medium" style={{ color: colors.sage600 }}>
                {t(lang, 'deliveryFeeLabel')}
              </dt>
              <dd className="mt-1 text-xl font-bold">
                {formatPaiseToInr(equipment.delivery_fee_paise)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-3 text-base font-medium">
            <span>{equipment.operator_included ? t(lang, 'operatorIncluded') : 'No Operator'}</span>
            <span aria-hidden="true">·</span>
            <span>{equipment.fuel_included ? t(lang, 'fuelIncluded') : t(lang, 'fuelExtra')}</span>
          </div>

          {/* FairRate Benchmark + Owner Reliability Ledger */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {fairRate && (
              <div
                className="rounded-xl border p-4 space-y-2"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-1.5 text-base font-semibold">
                    <IndianRupee className="w-4 h-4" style={{ color: colors.forest700 }} aria-hidden="true" />
                    <span>{t(lang, 'fairRateTitle')}</span>
                  </h2>
                  <span
                    className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold tabular-nums"
                    style={{
                      backgroundColor:
                        fairRate.badge === 'below_avg'
                          ? colors.statusSuccessBg
                          : fairRate.badge === 'above_avg'
                            ? colors.statusWarningBg
                            : colors.sage200,
                      color:
                        fairRate.badge === 'below_avg'
                          ? colors.statusSuccess
                          : fairRate.badge === 'above_avg'
                            ? colors.statusWarning
                            : colors.forest900,
                    }}
                  >
                    {fairRate.badge === 'below_avg' ? (
                      <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : fairRate.badge === 'above_avg' ? (
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {fairRateLabel} ({fairRate.deltaPercent > 0 ? '+' : ''}
                      {fairRate.deltaPercent}%)
                    </span>
                  </span>
                </div>
                <p className="text-base tabular-nums">
                  {t(lang, 'fairRatePeerMedian')}:{' '}
                  <strong>{formatPaiseToInr(fairRate.peerMedianPaise)}</strong>
                </p>
                <p className="text-sm" style={{ color: colors.sage600 }}>
                  {fairRate.disclaimer}
                </p>
              </div>
            )}

            <div
              className="rounded-xl border p-4 space-y-2"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
            >
              <h2 className="inline-flex items-center gap-1.5 text-base font-semibold">
                <ShieldCheck className="w-4 h-4" style={{ color: colors.forest700 }} aria-hidden="true" />
                <span>{t(lang, 'reliabilityTitle')}</span>
              </h2>
              {reliability.isNewListing ? (
                <p
                  className="rounded-lg border px-3 py-2 text-sm font-semibold"
                  style={{
                    backgroundColor: colors.ivory100,
                    borderColor: colors.sage200,
                    color: colors.sage600,
                  }}
                >
                  {t(lang, 'reliabilityNewListing')}
                </p>
              ) : (
                <dl className="grid grid-cols-2 gap-2 text-sm tabular-nums">
                  <div>
                    <dt style={{ color: colors.sage600 }}>{t(lang, 'completedJobs')}</dt>
                    <dd className="text-base font-bold">{reliability.completedJobs}</dd>
                  </div>
                  <div>
                    <dt style={{ color: colors.sage600 }}>{t(lang, 'reliabilityAcceptance')}</dt>
                    <dd className="text-base font-bold">
                      {reliability.acceptanceRatePercent !== null
                        ? `${reliability.acceptanceRatePercent}%`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: colors.sage600 }}>{t(lang, 'reliabilityOnTime')}</dt>
                    <dd className="text-base font-bold">
                      {reliability.onTimeCompletionRate !== null
                        ? `${reliability.onTimeCompletionRate}%`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt style={{ color: colors.sage600 }}>{t(lang, 'reliabilityRating')}</dt>
                    <dd className="inline-flex items-center gap-1 text-base font-bold">
                      {reliability.averageRating !== null ? (
                        <>
                          <Star className="w-4 h-4 fill-current" style={{ color: colors.gold500 }} aria-hidden="true" />
                          <span>
                            {reliability.averageRating.toFixed(1)} ({reliability.reviewCount})
                          </span>
                        </>
                      ) : (
                        <span>—</span>
                      )}
                    </dd>
                  </div>
                </dl>
              )}
              <p className="text-xs tabular-nums" style={{ color: colors.sage600 }}>
                {t(lang, 'reliabilityCancellations')}: {reliability.cancellationCount}
              </p>
            </div>
          </div>

          {/* 7-Day Availability Strip */}
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
          >
            <h2 className="inline-flex items-center gap-1.5 text-base font-semibold">
              <Calendar className="w-4 h-4" style={{ color: colors.forest700 }} aria-hidden="true" />
              <span>{t(lang, 'sevenDayStripTitle')}</span>
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-7 tabular-nums">
              {sevenDayStrip.map((day) => {
                const bg =
                  day.state === 'open'
                    ? colors.statusSuccessBg
                    : day.state === 'booked'
                      ? colors.sage200
                      : colors.statusWarningBg;
                const fg =
                  day.state === 'open'
                    ? colors.statusSuccess
                    : day.state === 'booked'
                      ? colors.forest900
                      : colors.statusWarning;
                const label =
                  day.state === 'open'
                    ? t(lang, 'openWindow')
                    : day.state === 'booked'
                      ? t(lang, 'bookedSlot')
                      : t(lang, 'blockedMaintenance');
                return (
                  <div
                    key={day.iso}
                    className="rounded-lg border p-2.5 text-center space-y-1"
                    style={{ backgroundColor: bg, borderColor: colors.sage200, color: fg }}
                  >
                    <p className="text-xs font-bold uppercase">{day.weekday}</p>
                    <p className="text-sm font-semibold">{day.dayNum}</p>
                    <p className="text-xs font-medium">{label}</p>
                  </div>
                );
              })}
            </div>

            {blocks.length > 0 && (
              <div className="pt-2 border-t space-y-1" style={{ borderColor: colors.sage200 }}>
                <p className="text-sm font-semibold">{t(lang, 'upcomingBlocksTitle')}</p>
                <ul className="space-y-1 text-sm tabular-nums" style={{ color: colors.sage600 }}>
                  {blocks.map((block) => (
                    <li key={block.id}>
                      {block.reason}: {block.time_range}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div
            className="rounded-xl border p-4 flex items-start gap-3 text-sm font-medium"
            style={{
              backgroundColor: colors.gold100,
              borderColor: colors.gold500,
              color: colors.ink900,
            }}
          >
            <Lock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: colors.forest900 }} aria-hidden="true" />
            <p>
              {hasValidRequestedWindow
                ? `${t(lang, 'searchWindowLabel')}: ${queryDate}, ${queryStart}–${queryEnd}. `
                : ''}
              {t(lang, 'contactLockedNotice')}
            </p>
          </div>

          <Link
            href={`/equipment/${equipment.id}/book?date=${queryDate}&start=${queryStart}&end=${queryEnd}`}
            className="min-h-[48px] w-full inline-flex items-center justify-center rounded-lg px-5 py-3 text-base font-semibold"
            style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
          >
            {t(lang, 'requestBooking')}
          </Link>
        </section>
      </div>
    </div>
  );
}
