import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  ArrowUpRight,
  CheckCircle2,
  Droplets,
  Layers,
  Mic,
  Mountain,
  ShieldCheck,
  Smartphone,
  Sprout,
  Tractor,
  Wheat,
} from 'lucide-react';
import {
  DEMO_BOOKINGS,
  DEMO_EQUIPMENT_CATALOG,
  GUJARAT_LOCATION_PRESETS,
  t,
  type FarmWorkOperation,
  type PreferredLanguage,
  type Profile,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { RoleControls } from '@/components/RoleControls';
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
  let lang: PreferredLanguage = normalizeLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);
  const configured = isSupabaseConfigured();
  let userId: string | null = null;
  let userLabel: string | null = null;
  let profile: Profile | null = null;
  let activeEquipmentCount = DEMO_EQUIPMENT_CATALOG.length;
  let completedBookingsCount = DEMO_BOOKINGS.filter((b) => b.status === 'completed').length;
  let isLiveStats = false;

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const [{ data: { user } }, eqCountRes, completedCountRes] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('equipment').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'completed'),
      ]);

      if (!eqCountRes.error && typeof eqCountRes.count === 'number') {
        activeEquipmentCount = eqCountRes.count;
        isLiveStats = true;
      }
      if (!completedCountRes.error && typeof completedCountRes.count === 'number') {
        completedBookingsCount = completedCountRes.count;
      }

      if (user) {
        userId = user.id;
        userLabel = user.phone ?? user.email ?? user.id;
        const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
        if (data) {
          profile = data as Profile;
          if (!cookieStore.get(LANGUAGE_COOKIE_NAME)?.value) {
            lang = normalizeLanguage(profile.preferred_language);
          }
        }
      }
    }
  }

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 space-y-10">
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
          {t(lang, 'demoDataBanner')}
        </div>
      )}

      {/* Hero Split */}
      <section className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)] items-stretch">
        <div className="space-y-6 flex flex-col justify-between">
          <div className="space-y-4">
            <p className="text-sm font-semibold tracking-wide" style={{ color: colors.sage600 }}>
              {t(lang, 'homeEyebrow')}
            </p>
            <h1
              className="font-serif text-4xl sm:text-5xl font-semibold leading-tight tracking-tight whitespace-pre-line"
              style={{ color: colors.forest900 }}
            >
              {t(lang, 'homeHeading')}
            </h1>
            <p className="text-lg max-w-xl" style={{ color: colors.sage600 }}>
              {t(lang, 'homeIntro')}
            </p>
          </div>

          <form
            action="/explore"
            method="get"
            className="rounded-xl border p-5 space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold" style={{ color: colors.forest900 }}>
                  {t(lang, 'homeSearchHeading')}
                </h2>
                <p className="text-sm" style={{ color: colors.sage600 }}>
                  {t(lang, 'homeSearchHint')}
                </p>
              </div>
              <Link
                href="/explore?voice=1"
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold"
                style={{
                  backgroundColor: colors.gold100,
                  borderColor: colors.gold500,
                  color: colors.ink900,
                }}
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
                <span>{t(lang, 'voiceMicStart')}</span>
              </Link>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-sm font-semibold" style={{ color: colors.ink900 }}>
                  {t(lang, 'homeVillageLabel')}
                </span>
                <select
                  name="preset"
                  defaultValue="ribda"
                  className="min-h-[48px] w-full rounded-lg border px-3 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600, color: colors.ink900 }}
                >
                  {GUJARAT_LOCATION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.village} · {preset.taluka}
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
                  className="min-h-[48px] w-full rounded-lg border px-3 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600, color: colors.ink900 }}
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
              className="min-h-[50px] w-full inline-flex items-center justify-between rounded-lg px-5 py-3 text-base font-bold transition-colors"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              <span>{t(lang, 'homeFindMachines')}</span>
              <ArrowUpRight className="w-5 h-5" style={{ color: colors.gold500 }} aria-hidden="true" />
            </button>

            <p className="text-sm flex items-center gap-2" style={{ color: colors.sage600 }}>
              <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: colors.statusSuccess }} aria-hidden="true" />
              <span>{t(lang, 'homeTrustLine')}</span>
            </p>
          </form>
        </div>

        {/* Field Operations Visual & Live Counters */}
        <aside
          className="rounded-xl border p-6 flex flex-col justify-between gap-6"
          style={{ backgroundColor: colors.forest900, borderColor: colors.forest700, color: colors.ivory50 }}
        >
          <div className="space-y-3">
            <p className="text-sm font-semibold" style={{ color: colors.gold500 }}>
              Gujarat · Rajkot · Gondal · Jasdan · Kalol
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-medium leading-snug">
              {t(lang, 'homeFieldTitle')}
            </h2>
            <p className="text-base" style={{ color: colors.sage200 }}>
              {t(lang, 'homeFieldBody')}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-lg border p-3" style={{ borderColor: colors.forest700, backgroundColor: '#193C2D' }}>
              <p className="text-xs font-medium" style={{ color: colors.sage200 }}>
                {t(lang, 'activeEquipment')}
              </p>
              <p className="text-2xl font-bold mt-1" style={{ color: colors.gold500 }}>
                {activeEquipmentCount}
              </p>
            </div>
            <div className="rounded-lg border p-3" style={{ borderColor: colors.forest700, backgroundColor: '#193C2D' }}>
              <p className="text-xs font-medium" style={{ color: colors.sage200 }}>
                {t(lang, 'talukaLabel')}s
              </p>
              <p className="text-2xl font-bold mt-1" style={{ color: colors.gold500 }}>
                {GUJARAT_LOCATION_PRESETS.length}
              </p>
            </div>
            <div className="rounded-lg border p-3" style={{ borderColor: colors.forest700, backgroundColor: '#193C2D' }}>
              <p className="text-xs font-medium" style={{ color: colors.sage200 }}>
                {t(lang, 'completedBookings')}
              </p>
              <p className="text-2xl font-bold mt-1" style={{ color: colors.gold500 }}>
                {completedBookingsCount}
              </p>
            </div>
          </div>

          <div className="space-y-2 border-t pt-4" style={{ borderColor: colors.forest700 }}>
            <p className="text-xs" style={{ color: colors.sage200 }}>
              {isLiveStats ? 'Live Supabase counters' : 'DEMO DATA — Seeded Gujarat belt snapshot'}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={userId ? '/owner/equipment' : '/login'}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold"
                style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
              >
                <span>{t(lang, 'homeOwnerAction')}</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/coordinator"
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold"
                style={{ borderColor: colors.sage600, color: colors.ivory50 }}
              >
                <span>{t(lang, 'navCoordinator')}</span>
              </Link>
            </div>
          </div>
        </aside>
      </section>

      {/* FarmWork Quick-Launch Grid */}
      <section className="space-y-4" aria-labelledby="farmwork-quick-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3" style={{ borderColor: colors.sage200 }}>
          <h2 id="farmwork-quick-heading" className="text-xl font-semibold" style={{ color: colors.forest900 }}>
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
                className="rounded-xl border p-4 flex flex-col justify-between gap-4 min-h-[120px] transition-transform hover:-translate-y-0.5"
                style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
              >
                <span
                  className="w-10 h-10 rounded-lg grid place-items-center"
                  style={{ backgroundColor: colors.forest900, color: colors.gold500 }}
                  aria-hidden="true"
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="flex items-center justify-between gap-2 text-base font-semibold" style={{ color: colors.forest900 }}>
                  <span>{t(lang, card.labelKey)}</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" style={{ color: colors.sage600 }} aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Android App Companion Showcase Banner */}
      <section
        className="rounded-xl border p-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_auto] items-center"
        style={{ backgroundColor: colors.ivory100, borderColor: colors.gold500 }}
      >
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: colors.forest700 }}>
            <Smartphone className="w-4 h-4" aria-hidden="true" />
            <span>Android APK · Expo React Native</span>
          </div>
          <h2 className="text-2xl font-semibold" style={{ color: colors.forest900 }}>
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
              Gujarati &amp; Hindi Voice Search
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" style={{ color: colors.statusSuccess }} aria-hidden="true" />
              Google Sign-In &amp; Mobile OTP
            </span>
          </div>
        </div>

        <Link
          href="/download"
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-base font-bold whitespace-nowrap"
          style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
        >
          <Smartphone className="w-5 h-5" style={{ color: colors.gold500 }} aria-hidden="true" />
          <span>{t(lang, 'getAndroidApp')}</span>
        </Link>
      </section>

      {profile && (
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
          <RoleControls lang={lang} userId={userId!} currentRole={profile.role} />
        </section>
      )}
    </main>
  );
}
