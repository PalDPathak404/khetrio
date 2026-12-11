import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  Droplets,
  Layers,
  MapPin,
  Mic,
  Mountain,
  ShieldCheck,
  Sprout,
  Tractor,
  Wheat,
} from 'lucide-react';
import {
  GUJARAT_LOCATION_PRESETS,
  formatPaiseToInr,
  t,
  type EquipmentListingItem,
  type EquipmentMediaRow,
  type FarmWorkOperation,
  type PreferredLanguage,
  type Profile,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { EquipmentCardMedia } from '@/components/EquipmentMediaGallery';
import { RoleControls } from '@/components/RoleControls';
import { fetchEquipmentMediaMap, getPublicSupabaseUrl } from '@/lib/equipment-media';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';

const FARMWORK_CARDS: readonly {
  id: FarmWorkOperation;
  labelKey:
    | 'opPloughing'
    | 'opRotavation'
    | 'opSowing'
    | 'opSpraying'
    | 'opHarvesting'
    | 'opLeveling';
  icon: typeof Tractor;
}[] = [
  { id: 'ploughing', labelKey: 'opPloughing', icon: Tractor },
  { id: 'rotavation', labelKey: 'opRotavation', icon: Layers },
  { id: 'sowing', labelKey: 'opSowing', icon: Sprout },
  { id: 'spraying', labelKey: 'opSpraying', icon: Droplets },
  { id: 'harvesting', labelKey: 'opHarvesting', icon: Wheat },
  { id: 'leveling', labelKey: 'opLeveling', icon: Mountain },
];

export default async function HomePage() {
  const cookieStore = await cookies();
  const lang: PreferredLanguage = normalizeLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);
  const configured = isSupabaseConfigured();
  let userId: string | null = null;
  let userLabel: string | null = null;
  let profile: Profile | null = null;
  let activeEquipmentCount = 0;
  let completedBookingsCount = 0;
  let featuredMachines: EquipmentListingItem[] = [];
  let featuredMediaMap: Record<string, EquipmentMediaRow[]> = {};

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const defaultOrigin = GUJARAT_LOCATION_PRESETS[0]!;
      const [{ data: { user } }, eqCountRes, completedCountRes, nearbyRes] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('equipment').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'completed'),
        supabase.rpc('search_nearby_equipment', {
          p_lat: defaultOrigin.lat,
          p_lng: defaultOrigin.lng,
          p_radius_km: 150,
          p_category: null,
          p_requested_range: null,
        }),
      ]);

      if (Array.isArray(nearbyRes.data) && nearbyRes.data.length > 0) {
        const rpcList = nearbyRes.data as EquipmentListingItem[];
        featuredMachines = rpcList.slice(0, 3);
        activeEquipmentCount = rpcList.length;
      }

      if (!eqCountRes.error && typeof eqCountRes.count === 'number' && eqCountRes.count > activeEquipmentCount) {
        activeEquipmentCount = eqCountRes.count;
      }
      if (!completedCountRes.error && typeof completedCountRes.count === 'number') {
        completedBookingsCount = completedCountRes.count;
      }

      if (featuredMachines.length === 0) {
        const { data: eqFallback } = await supabase
          .from('equipment')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(3);
        if (Array.isArray(eqFallback)) {
          featuredMachines = (eqFallback as EquipmentListingItem[]).map((item) => ({
            ...item,
            distance_km: 0,
            is_available_for_window: true,
          }));
        }
      }

      if (featuredMachines.length > 0) {
        featuredMediaMap = await fetchEquipmentMediaMap(
          supabase,
          featuredMachines.map((m) => m.id)
        );
      }

      if (user) {
        userId = user.id;
        userLabel = user.phone ?? user.email ?? user.id;
        const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
        if (data) {
          profile = data as Profile;
        }
      }
    }
  }

  const canAccessCoordinator =
    profile?.role === 'coordinator' || profile?.role === 'admin';

  const liveMapLabel =
    lang === 'mr'
      ? 'लाइव्ह नकाशा उघडा'
      : lang === 'hi'
        ? 'लाइव मैप खोलें'
        : lang === 'gu'
          ? 'લાઇવ નકશો ખોલો'
          : 'Open Live Map';

  const nearbySectionTitle =
    lang === 'mr'
      ? 'तुमच्या जवळ उपलब्ध यंत्रे'
      : lang === 'hi'
        ? 'नज़दीक उपलब्ध मशीनें'
        : lang === 'gu'
          ? 'નજીકમાં ઉપલબ્ધ યંત્રો'
          : 'Available Near You';

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8 space-y-10">
      {!configured && (
        <div
          role="status"
          className="rounded-xl border px-4 py-3 text-sm font-semibold"
          style={{
            backgroundColor: colors.statusWarningBg,
            borderColor: colors.gold500,
            color: colors.statusWarning,
          }}
        >
          {t(lang, 'supabaseNotConfiguredBody')}
        </div>
      )}

      {/* Flagship Golden-Hour Field Hero */}
      <section
        className="relative overflow-hidden rounded-2xl border shadow-sm"
        style={{ borderColor: colors.forest700, backgroundColor: colors.forest900 }}
      >
        <img
          src="/images/hero-tractor.jpg"
          alt="Tractor working on Indian farmland at golden hour"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-50"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(108deg, rgba(16, 42, 31, 0.95) 0%, rgba(20, 51, 38, 0.88) 54%, rgba(20, 51, 38, 0.68) 100%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)] items-center">
          <div className="space-y-5" style={{ color: colors.ivory50 }}>
            <div className="inline-flex items-center gap-3">
              <img
                src="/khetrio-logo.png"
                alt="Khetrio"
                width={44}
                height={44}
                className="w-11 h-11 rounded-xl object-cover shadow-md ring-1 ring-amber-400/50"
              />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: colors.gold500 }}>
                  {t(lang, 'homeEyebrow')}
                </p>
                <p className="text-xs font-medium" style={{ color: colors.sage200 }}>
                  Pan-India · Pune · Nashik · Indore · Ludhiana · Rajkot · Jaipur
                </p>
              </div>
            </div>

            <h1 className="font-serif text-3xl sm:text-5xl font-semibold leading-tight tracking-tight whitespace-pre-line">
              {t(lang, 'homeHeading')}
            </h1>
            <p className="text-base sm:text-lg max-w-xl leading-relaxed" style={{ color: colors.sage200 }}>
              {t(lang, 'homeIntro')}
            </p>

            {/* Primary Hero Actions */}
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/explore?voice=1"
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl px-5 py-3 text-base font-bold shadow-sm transition-opacity hover:opacity-95"
                style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
              >
                <Mic className="w-5 h-5" aria-hidden="true" />
                <span>{t(lang, 'voiceMicStart')}</span>
              </Link>
              <Link
                href="/explore?view=map"
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border px-5 py-3 text-base font-semibold transition-colors hover:bg-white/10"
                style={{
                  borderColor: 'rgba(220,229,221,0.4)',
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  color: colors.ivory50,
                }}
              >
                <MapPin className="w-5 h-5" style={{ color: colors.gold500 }} aria-hidden="true" />
                <span>{liveMapLabel}</span>
              </Link>
              {canAccessCoordinator && (
                <Link
                  href="/coordinator"
                  className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold"
                  style={{ borderColor: colors.sage600, color: colors.ivory50 }}
                >
                  <span>{t(lang, 'navCoordinator')}</span>
                </Link>
              )}
            </div>

            {/* Live Network Counters */}
            <div className="grid grid-cols-3 gap-3 max-w-md pt-2 tabular-nums">
              <div
                className="rounded-xl border px-3.5 py-2.5"
                style={{ borderColor: 'rgba(220,229,221,0.2)', backgroundColor: 'rgba(16,42,31,0.7)' }}
              >
                <p className="text-xs font-medium" style={{ color: colors.sage200 }}>
                  {t(lang, 'activeEquipment')}
                </p>
                <p className="text-2xl font-bold mt-0.5" style={{ color: colors.gold500 }}>
                  {activeEquipmentCount}
                </p>
              </div>
              <div
                className="rounded-xl border px-3.5 py-2.5"
                style={{ borderColor: 'rgba(220,229,221,0.2)', backgroundColor: 'rgba(16,42,31,0.7)' }}
              >
                <p className="text-xs font-medium" style={{ color: colors.sage200 }}>
                  {t(lang, 'talukaLabel')}s
                </p>
                <p className="text-2xl font-bold mt-0.5" style={{ color: colors.gold500 }}>
                  {GUJARAT_LOCATION_PRESETS.length}
                </p>
              </div>
              <div
                className="rounded-xl border px-3.5 py-2.5"
                style={{ borderColor: 'rgba(220,229,221,0.2)', backgroundColor: 'rgba(16,42,31,0.7)' }}
              >
                <p className="text-xs font-medium" style={{ color: colors.sage200 }}>
                  {t(lang, 'completedBookings')}
                </p>
                <p className="text-2xl font-bold mt-0.5" style={{ color: colors.gold500 }}>
                  {completedBookingsCount}
                </p>
              </div>
            </div>
          </div>

          {/* Embedded Instant Search Panel */}
          <form
            action="/explore"
            method="get"
            className="rounded-2xl border p-5 sm:p-6 space-y-4 shadow-lg"
            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200, color: colors.ink900 }}
          >
            <div>
              <h2 className="text-xl font-bold" style={{ color: colors.forest900 }}>
                {t(lang, 'homeSearchHeading')}
              </h2>
              <p className="text-sm mt-0.5" style={{ color: colors.sage600 }}>
                {t(lang, 'homeSearchHint')}
              </p>
            </div>

            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-sm font-semibold" style={{ color: colors.ink900 }}>
                  {t(lang, 'homeVillageLabel')}
                </span>
                <select
                  name="preset"
                  defaultValue="pune"
                  className="min-h-[48px] w-full rounded-xl border px-3.5 text-base font-medium"
                  style={{ backgroundColor: colors.ivory100, borderColor: colors.sage600, color: colors.ink900 }}
                >
                  {GUJARAT_LOCATION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.village} · {preset.district}, {preset.state}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-sm font-semibold" style={{ color: colors.ink900 }}>
                  {t(lang, 'homeTaskLabel')}
                </span>
                <select
                  name="work"
                  defaultValue="all"
                  className="min-h-[48px] w-full rounded-xl border px-3.5 text-base font-medium"
                  style={{ backgroundColor: colors.ivory100, borderColor: colors.sage600, color: colors.ink900 }}
                >
                  <option value="all">{t(lang, 'allOperations')}</option>
                  {FARMWORK_CARDS.map((card) => (
                    <option key={card.id} value={card.id}>
                      {t(lang, card.labelKey)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="submit"
              className="min-h-[50px] w-full inline-flex items-center justify-between rounded-xl px-5 py-3 text-base font-bold transition-opacity hover:opacity-95"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              <span>{t(lang, 'homeFindMachines')}</span>
              <ArrowUpRight className="w-5 h-5" style={{ color: colors.gold500 }} aria-hidden="true" />
            </button>

            <p className="text-xs sm:text-sm flex items-start gap-2 pt-1" style={{ color: colors.sage600 }}>
              <ShieldCheck
                className="w-4 h-4 shrink-0 mt-0.5"
                style={{ color: colors.statusSuccess }}
                aria-hidden="true"
              />
              <span>{t(lang, 'homeTrustLine')}</span>
            </p>
          </form>
        </div>
      </section>

      {/* FarmWork Quick-Launch Grid */}
      <section className="space-y-4" aria-labelledby="farmwork-quick-heading">
        <div
          className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3"
          style={{ borderColor: colors.sage200 }}
        >
          <h2 id="farmwork-quick-heading" className="text-xl font-bold" style={{ color: colors.forest900 }}>
            {t(lang, 'homeTaskSection')}
          </h2>
          <Link href="/explore" className="text-sm font-semibold underline" style={{ color: colors.forest700 }}>
            {t(lang, 'exploreTitle')}
          </Link>
        </div>

        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {FARMWORK_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.id}
                href={`/explore?work=${card.id}`}
                className="rounded-xl border p-4 flex flex-col justify-between gap-4 min-h-[122px] transition-all hover:-translate-y-0.5 hover:shadow-sm"
                style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
              >
                <span
                  className="w-10 h-10 rounded-lg grid place-items-center"
                  style={{ backgroundColor: colors.forest900, color: colors.gold500 }}
                  aria-hidden="true"
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span
                  className="flex items-center justify-between gap-2 text-base font-semibold"
                  style={{ color: colors.forest900 }}
                >
                  <span>{t(lang, card.labelKey)}</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" style={{ color: colors.sage600 }} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Live Nearby Machinery Preview (Strictly Real Supabase Records) */}
      {featuredMachines.length > 0 && (
        <section className="space-y-4" aria-labelledby="nearby-machines-heading">
          <div
            className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3"
            style={{ borderColor: colors.sage200 }}
          >
            <h2 id="nearby-machines-heading" className="text-xl font-bold" style={{ color: colors.forest900 }}>
              {nearbySectionTitle}
            </h2>
            <div className="flex items-center gap-4 text-sm font-semibold">
              <Link href="/explore?view=map" className="inline-flex items-center gap-1 underline" style={{ color: colors.forest700 }}>
                <MapPin className="w-4 h-4" aria-hidden="true" />
                <span>{liveMapLabel}</span>
              </Link>
              <Link href="/explore" className="underline" style={{ color: colors.forest700 }}>
                {t(lang, 'exploreTitle')}
              </Link>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {featuredMachines.map((item) => {
              const primaryPrice = item.hourly_rate_paise
                ? `${formatPaiseToInr(item.hourly_rate_paise)}${t(lang, 'perHour')}`
                : item.per_acre_rate_paise
                  ? `${formatPaiseToInr(item.per_acre_rate_paise)}${t(lang, 'perAcre')}`
                  : `${formatPaiseToInr(item.daily_rate_paise)}${t(lang, 'perDay')}`;

              return (
                <article
                  key={item.id}
                  className="rounded-xl border p-4 flex flex-col justify-between gap-4 transition-shadow hover:shadow-sm"
                  style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                >
                  <div className="space-y-2.5">
                    <EquipmentCardMedia
                      equipmentId={item.id}
                      category={item.category}
                      title={item.title}
                      mediaRows={featuredMediaMap[item.id]}
                      supabaseUrl={getPublicSupabaseUrl()}
                      href={`/equipment/${item.id}`}
                    />
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="text-xs font-bold uppercase tracking-wide"
                        style={{ color: colors.sage600 }}
                      >
                        {item.category.replace(/_/g, ' ')}
                      </span>
                      {item.equipment_verified_at && (
                        <span
                          className="text-xs font-bold px-2 py-0.5 rounded"
                          style={{ backgroundColor: '#E9F5EE', color: colors.statusSuccess }}
                        >
                          {t(lang, 'verifiedBadge')}
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold leading-snug" style={{ color: colors.forest900 }}>
                      {item.title}
                    </h3>
                    <p className="text-sm" style={{ color: colors.sage600 }}>
                      {item.brand_model} · {item.village}, {item.taluka}
                    </p>
                  </div>

                  <div className="space-y-3 pt-2 border-t" style={{ borderColor: colors.sage200 }}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xl font-bold tabular-nums" style={{ color: colors.forest900 }}>
                        {primaryPrice}
                      </span>
                      <span className="text-xs font-medium" style={{ color: colors.sage600 }}>
                        {item.operator_included ? t(lang, 'operatorIncluded') : t(lang, 'fuelExtra')}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href={`/equipment/${item.id}`}
                        className="min-h-[42px] inline-flex items-center justify-center rounded-lg border px-3 text-sm font-semibold"
                        style={{
                          backgroundColor: colors.ivory50,
                          borderColor: colors.sage600,
                          color: colors.forest900,
                        }}
                      >
                        {t(lang, 'viewDetails')}
                      </Link>
                      <Link
                        href={`/equipment/${item.id}/book`}
                        className="min-h-[42px] inline-flex items-center justify-center rounded-lg px-3 text-sm font-bold"
                        style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                      >
                        {t(lang, 'requestBooking')}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Android App Companion Showcase Banner */}
      <section
        className="rounded-2xl border p-6 grid gap-6 md:grid-cols-[auto_minmax(0,1fr)_auto] items-center"
        style={{ backgroundColor: colors.ivory100, borderColor: colors.gold500 }}
      >
        <img
          src="/khetrio-logo.png"
          alt="Khetrio Android App Icon"
          width={76}
          height={76}
          className="w-[76px] h-[76px] rounded-2xl object-cover shadow-md ring-2 ring-amber-400/45"
        />

        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider" style={{ color: colors.forest700 }}>
            Android APK · Live GPS Map &amp; Voice Discovery
          </div>
          <h2 className="text-2xl font-bold" style={{ color: colors.forest900 }}>
            {t(lang, 'downloadTitle')}
          </h2>
          <p className="text-base max-w-2xl" style={{ color: colors.sage600 }}>
            {t(lang, 'downloadSubtitle')}
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-sm font-medium" style={{ color: colors.ink900 }}>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" style={{ color: colors.statusSuccess }} aria-hidden="true" />
              Offline Booking Drafts
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" style={{ color: colors.statusSuccess }} aria-hidden="true" />
              English, Hindi &amp; Marathi Voice Search
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" style={{ color: colors.statusSuccess }} aria-hidden="true" />
              Satellite Map &amp; GPS
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row md:flex-col gap-2.5">
          <Link
            href="/download"
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-bold whitespace-nowrap"
            style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
          >
            <Download className="w-5 h-5" style={{ color: colors.gold500 }} aria-hidden="true" />
            <span>{t(lang, 'downloadApkCta')}</span>
          </Link>
          <Link
            href={
              userId && (profile?.role === 'owner' || profile?.role === 'admin')
                ? '/owner/equipment'
                : '/login?mode=signup'
            }
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-semibold whitespace-nowrap"
            style={{ borderColor: colors.forest700, color: colors.forest900, backgroundColor: colors.ivory50 }}
          >
            <span>{t(lang, 'homeOwnerAction')}</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {profile && userId && (
        <section
          className="rounded-xl border p-5 flex flex-wrap items-center justify-between gap-4"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <div>
            <p className="text-sm" style={{ color: colors.sage600 }}>
              {t(lang, 'signedInAs')}
            </p>
            <p className="text-lg font-semibold" style={{ color: colors.forest900 }}>
              {profile.full_name ?? userLabel}
            </p>
          </div>
          <RoleControls lang={lang} userId={userId} currentRole={profile.role} />
        </section>
      )}
    </main>
  );
}
