import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import {
  DEMO_EQUIPMENT_CATALOG,
  buildIndiaTimeRange,
  formatPaiseToInr,
  getIndiaDateInputValue,
  getAvailabilityPulseStatus,
  t,
  type AvailabilityBlock,
  type Equipment,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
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
  const query: { date?: string; start?: string; end?: string } = searchParams ? await searchParams : {};
  const queryDate = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : getIndiaDateInputValue(1);
  const queryStart = query.start && /^\d{2}:\d{2}$/.test(query.start) ? query.start : '08:00';
  const queryEnd = query.end && /^\d{2}:\d{2}$/.test(query.end) ? query.end : '11:00';
  const hasValidRequestedWindow = Boolean(buildIndiaTimeRange(queryDate, queryStart, queryEnd));
  const cookieStore = await cookies();
  const lang: PreferredLanguage = normalizeLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);

  const configured = isSupabaseConfigured();
  let equipment: Equipment | null = null;
  let blocks: AvailabilityBlock[] = [];
  let isDemo = false;

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const [{ data: eqData }, { data: blockData }] = await Promise.all([
        supabase.from('equipment').select('*').eq('id', id).maybeSingle(),
        supabase
          .from('availability_blocks')
          .select('*')
          .eq('equipment_id', id)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      if (eqData) {
        equipment = eqData as Equipment;
        blocks = (blockData as AvailabilityBlock[]) ?? [];
      }
    }
  }

  if (!equipment) {
    const demoItem = DEMO_EQUIPMENT_CATALOG.find((item) => item.id === id);
    if (demoItem) {
      isDemo = true;
      equipment = {
        ...demoItem,
        is_active: true,
        created_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-10T05:00:00Z',
      };
    }
  }

  if (!equipment) {
    notFound();
  }

  const pulse = getAvailabilityPulseStatus(equipment.availability_confirmed_at);

  return (
    <main
      className="min-h-screen px-4 py-8 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-3xl space-y-6">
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
              <p className="text-sm font-semibold uppercase" style={{ color: colors.gold500 }}>
                {equipment.category.replace('_', ' ')}
              </p>
              <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">{equipment.title}</h1>
              <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                {equipment.village}, {equipment.taluka}, {equipment.district}
              </p>
            </div>
            <Link
              href="/explore"
              className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-medium"
              style={{ borderColor: colors.sage600, color: colors.ivory50 }}
            >
              {t(lang, 'exploreTitle')}
            </Link>
          </div>
        </header>

        {isDemo && (
          <div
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

        <section
          className="rounded-xl border p-6 space-y-5"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <div
            className="h-44 rounded-lg border flex items-center justify-center text-base font-medium"
            style={{
              backgroundColor: colors.sage200,
              borderColor: colors.sage600,
              color: colors.forest900,
            }}
          >
            {equipment.brand_model}
            {equipment.horsepower ? ` (${equipment.horsepower} HP)` : ''}
          </div>

          <div className="flex flex-wrap gap-2">
            <span
              className="rounded-full px-3 py-1 text-sm font-semibold"
              style={{
                backgroundColor: equipment.equipment_verified_at
                  ? colors.statusSuccessBg
                  : colors.ivory50,
                color: equipment.equipment_verified_at
                  ? colors.statusSuccess
                  : colors.sage600,
              }}
            >
              {equipment.equipment_verified_at
                ? t(lang, 'verifiedBadge')
                : t(lang, 'pendingVerificationBadge')}
            </span>
            <span
              className="rounded-full px-3 py-1 text-sm font-semibold"
              style={{
                backgroundColor:
                  pulse.status === 'fresh' ? colors.statusSuccessBg : colors.statusWarningBg,
                color: pulse.status === 'fresh' ? colors.statusSuccess : colors.statusWarning,
              }}
            >
              {pulse.status === 'fresh' ? t(lang, 'pulseFresh') : t(lang, 'pulseRecent')}
            </span>
          </div>

          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 tabular-nums">
            <div
              className="rounded-lg border p-3"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
            >
              <dt className="text-sm" style={{ color: colors.sage600 }}>
                Hourly Rate
              </dt>
              <dd className="mt-1 text-xl font-bold">
                {formatPaiseToInr(equipment.hourly_rate_paise)}
              </dd>
            </div>
            <div
              className="rounded-lg border p-3"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
            >
              <dt className="text-sm" style={{ color: colors.sage600 }}>
                Per-Acre Rate
              </dt>
              <dd className="mt-1 text-xl font-bold">
                {formatPaiseToInr(equipment.per_acre_rate_paise)}
              </dd>
            </div>
            <div
              className="rounded-lg border p-3"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
            >
              <dt className="text-sm" style={{ color: colors.sage600 }}>
                {t(lang, 'deliveryFeeLabel')}
              </dt>
              <dd className="mt-1 text-xl font-bold">
                {formatPaiseToInr(equipment.delivery_fee_paise)}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-3 text-base">
            <span>Condition: {equipment.condition}</span>
            <span>·</span>
            <span>{equipment.operator_included ? t(lang, 'operatorIncluded') : 'No Operator'}</span>
            <span>·</span>
            <span>{equipment.fuel_included ? t(lang, 'fuelIncluded') : t(lang, 'fuelExtra')}</span>
          </div>

          <div
            className="rounded-lg border p-4 space-y-2"
            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
          >
            <h2 className="text-base font-semibold">{t(lang, 'upcomingBlocksTitle')}</h2>
            {blocks.length === 0 ? (
              <p className="text-sm" style={{ color: colors.sage600 }}>
                {t(lang, 'noUpcomingBlocks')}
              </p>
            ) : (
              <ul className="space-y-1 text-sm">
                {blocks.map((block) => (
                  <li key={block.id}>
                    {block.reason}: {block.time_range}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div
            className="rounded-lg border p-4 text-sm font-medium"
            style={{
              backgroundColor: colors.gold100,
              borderColor: colors.gold500,
              color: colors.ink900,
            }}
          >
            {hasValidRequestedWindow ? `${t(lang, 'searchWindowLabel')}: ${queryDate}, ${queryStart}–${queryEnd}. ` : ''}{t(lang, 'contactLockedNotice')}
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
    </main>
  );
}
