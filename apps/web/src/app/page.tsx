import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  KHETRIO_APP_META,
  t,
  type PreferredLanguage,
  type Profile,
  type UserRole,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { DemoGuideBanner } from '@/components/DemoGuideBanner';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { RoleControls } from '@/components/RoleControls';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';

function getRoleLabel(lang: PreferredLanguage, role: UserRole): string {
  switch (role) {
    case 'owner':
      return t(lang, 'roleOwner');
    case 'coordinator':
      return t(lang, 'roleCoordinator');
    case 'admin':
      return t(lang, 'roleAdmin');
    default:
      return t(lang, 'roleFarmer');
  }
}

export default async function HomePage() {
  const cookieStore = await cookies();
  let lang: PreferredLanguage = normalizeLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);

  const configured = isSupabaseConfigured();
  let userId: string | null = null;
  let userLabel: string | null = null;
  let profile: Profile | null = null;

  if (configured) {
    const supabase = await createClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        userId = user.id;
        userLabel = user.phone ?? user.email ?? user.id;
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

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
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p
                className="text-sm font-semibold uppercase tracking-wider"
                style={{ color: colors.gold500 }}
              >
                {KHETRIO_APP_META.name}
              </p>
              <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">{t(lang, 'appName')}</h1>
              <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                {t(lang, 'tagline')}
              </p>
            </div>
            {profile && (
              <span
                className="rounded-full px-3 py-1.5 text-sm font-semibold"
                style={{ backgroundColor: colors.gold100, color: colors.ink900 }}
              >
                {getRoleLabel(lang, profile.role)}
              </span>
            )}
          </div>

          <div className="mt-5">
            <LanguageSwitcher currentLang={lang} />
          </div>
        </header>

        {!configured && (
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
        )}

        <DemoGuideBanner lang={lang} />

        <section
          className="rounded-xl border p-6 space-y-4"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          {userId ? (
            <>
              <div>
                <p className="text-sm font-medium" style={{ color: colors.sage600 }}>
                  {t(lang, 'signedInAs')}
                </p>
                <p className="mt-1 text-lg font-semibold">
                  {profile?.full_name ?? userLabel}
                </p>
                {profile?.village && (
                  <p className="text-base" style={{ color: colors.sage600 }}>
                    {[profile.village, profile.taluka, profile.district].filter(Boolean).join(', ')}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/explore"
                  className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-base font-semibold"
                  style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                >
                  {t(lang, 'exploreTitle')}
                </Link>
                <Link
                  href="/bookings"
                  className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-semibold"
                  style={{
                    backgroundColor: colors.ivory50,
                    borderColor: colors.forest700,
                    color: colors.ink900,
                  }}
                >
                  {t(lang, 'myBookingsTitle')}
                </Link>
                <Link
                  href="/owner/bookings"
                  className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-semibold"
                  style={{
                    backgroundColor: colors.ivory50,
                    borderColor: colors.forest700,
                    color: colors.ink900,
                  }}
                >
                  {t(lang, 'ownerBookingsTitle')}
                </Link>
                <Link
                  href="/owner/equipment"
                  className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-semibold"
                  style={{
                    backgroundColor: colors.ivory50,
                    borderColor: colors.forest700,
                    color: colors.ink900,
                  }}
                >
                  {t(lang, 'ownerEquipmentTitle')}
                </Link>
                <Link
                  href="/onboarding"
                  className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-base font-semibold"
                  style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
                >
                  {profile ? t(lang, 'editProfile') : t(lang, 'completeProfile')}
                </Link>
              </div>

              {profile && (
                <RoleControls lang={lang} userId={userId} currentRole={profile.role} />
              )}
            </>
          ) : (
            <div className="space-y-4">
              <p className="text-base font-medium">{t(lang, 'notSignedIn')}</p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/explore"
                  className="min-h-[48px] inline-flex items-center rounded-lg px-5 py-3 text-base font-semibold"
                  style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                >
                  {t(lang, 'exploreTitle')}
                </Link>
                <Link
                  href="/bookings"
                  className="min-h-[48px] inline-flex items-center rounded-lg border px-5 py-3 text-base font-semibold"
                  style={{
                    backgroundColor: colors.ivory50,
                    borderColor: colors.forest700,
                    color: colors.ink900,
                  }}
                >
                  {t(lang, 'myBookingsTitle')}
                </Link>
                <Link
                  href="/owner/bookings"
                  className="min-h-[48px] inline-flex items-center rounded-lg border px-5 py-3 text-base font-semibold"
                  style={{
                    backgroundColor: colors.ivory50,
                    borderColor: colors.forest700,
                    color: colors.ink900,
                  }}
                >
                  {t(lang, 'ownerBookingsTitle')}
                </Link>
                <Link
                  href="/login"
                  className="min-h-[48px] inline-flex items-center rounded-lg px-5 py-3 text-base font-semibold"
                  style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
                >
                  {t(lang, 'signIn')}
                </Link>
                <Link
                  href="/onboarding"
                  className="min-h-[48px] inline-flex items-center rounded-lg border px-5 py-3 text-base font-medium"
                  style={{
                    backgroundColor: colors.ivory50,
                    borderColor: colors.sage600,
                    color: colors.ink900,
                  }}
                >
                  {t(lang, 'onboardingTitle')}
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
