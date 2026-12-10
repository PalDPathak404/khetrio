import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  KHETRIO_APP_META,
  t,
  type FarmWorkOperation,
  type PreferredLanguage,
  type Profile,
} from '@khetrio/shared';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { RoleControls } from '@/components/RoleControls';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { isSupabaseConfigured } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';

function operationLabel(lang: PreferredLanguage, operation: FarmWorkOperation): string {
  switch (operation) {
    case 'ploughing': return t(lang, 'opPloughing');
    case 'rotavation': return t(lang, 'opRotavation');
    case 'sowing': return t(lang, 'opSowing');
    case 'spraying': return t(lang, 'opSpraying');
    case 'harvesting': return t(lang, 'opHarvesting');
    case 'haulage': return t(lang, 'opHaulage');
    case 'leveling': return t(lang, 'opLeveling');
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
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        userId = user.id;
        userLabel = user.phone ?? user.email ?? user.id;
        const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
        if (data) {
          profile = data as Profile;
          if (!cookieStore.get(LANGUAGE_COOKIE_NAME)?.value) lang = normalizeLanguage(profile.preferred_language);
        }
      }
    }
  }

  return (
    <main className="home-page">
      <div className="home-shell">
        <header className="home-nav">
          <Link href="/" className="brand-lockup" aria-label={KHETRIO_APP_META.name}>
            <span className="brand-mark" aria-hidden="true">K</span>
            <span><strong>Khetrio</strong><small>{t(lang, 'tagline')}</small></span>
          </Link>
          <nav className="home-nav-links" aria-label="Main navigation">
            <Link href="/explore">{t(lang, 'exploreTitle')}</Link>
            {userId && <Link href="/bookings">{t(lang, 'myBookingsTitle')}</Link>}
            <Link href={userId ? '/owner/equipment' : '/login'}>{userId ? t(lang, 'ownerEquipmentTitle') : t(lang, 'signIn')}</Link>
          </nav>
          <LanguageSwitcher currentLang={lang} />
        </header>

        {!configured && <div role="status" className="home-demo-note">{t(lang, 'demoDataBanner')}</div>}

        <section className="home-hero">
          <div className="home-copy">
            <p className="home-eyebrow"><span className="eyebrow-dot" />{t(lang, 'homeEyebrow')}</p>
            <h1>{t(lang, 'homeHeading')}</h1>
            <p className="home-intro">{t(lang, 'homeIntro')}</p>

            <form className="home-search" action="/explore" method="get">
              <div className="search-heading">
                <span className="search-index" aria-hidden="true">01</span>
                <div><h2>{t(lang, 'homeSearchHeading')}</h2><p>{t(lang, 'homeSearchHint')}</p></div>
              </div>
              <div className="home-search-fields">
                <label>
                  <span>{t(lang, 'homeVillageLabel')}</span>
                  <select name="preset" defaultValue="ribda">
                    {GUJARAT_LOCATION_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.village} · {preset.taluka}</option>)}
                  </select>
                </label>
                <label>
                  <span>{t(lang, 'homeTaskLabel')}</span>
                  <select name="operation" defaultValue="all">
                    <option value="all">{t(lang, 'allOperations')}</option>
                    {FARMWORK_OPERATIONS.map((operation) => <option key={operation.id} value={operation.id}>{operationLabel(lang, operation.id)}</option>)}
                  </select>
                </label>
              </div>
              <button className="home-search-button" type="submit">
                {t(lang, 'homeFindMachines')}<span aria-hidden="true">↗</span>
              </button>
              <p className="privacy-line"><span aria-hidden="true">◆</span>{t(lang, 'homeTrustLine')}</p>
            </form>
          </div>

          <aside className="field-panel" aria-label={t(lang, 'homeFieldTitle')}>
            <svg className="field-contours" viewBox="0 0 640 570" aria-hidden="true" focusable="false">
              <path d="M-60 98C83 11 224 30 327 107c117 88 215 103 376 35M-52 143c131-77 239-55 345 12 124 79 213 103 417 39M-42 192c113-65 231-54 340 4 127 67 234 108 424 48M-23 244c97-54 215-48 325 1 132 59 248 107 438 59M-10 302c83-44 194-41 304-2 131 46 260 109 439 71M-15 363c72-32 171-34 277-8 138 35 262 108 455 88M-16 430c58-21 146-25 247-11 139 20 276 95 469 92M-2 502c45-11 111-15 212-11 148 7 292 76 483 92" />
              <path d="M68 0c-9 112 15 192 72 255 69 76 93 157 58 315M180-20c-19 111-4 203 48 269 61 78 76 167 44 325M303-16c-27 115-17 203 26 275 51 84 62 176 39 323M427-10c-35 116-31 210 5 288 42 90 50 179 30 321M541-8c-41 114-42 209-10 292 35 91 42 183 25 326" />
            </svg>
            <div className="field-panel-top"><span className="field-coordinate">GUJARAT · LOCAL SEARCH</span><span className="live-pip" />{t(lang, 'searchAreaLabel')}</div>
            <div className="field-center-mark"><span className="field-mark-ring"><span /></span><span className="field-mark-label">{t(lang, 'homeVillageLabel')}</span></div>
            <div className="field-caption">
              <div><span className="caption-rule" /><p>{t(lang, 'homeFieldTitle')}</p></div>
              <span className="caption-arrow" aria-hidden="true">↗</span>
            </div>
          </aside>
        </section>

        <section className="task-strip" aria-labelledby="task-strip-title">
          <div className="task-strip-heading"><h2 id="task-strip-title">{t(lang, 'homeTaskSection')}</h2><span>{t(lang, 'homeForFarmers')}</span></div>
          <div className="task-links">
            {FARMWORK_OPERATIONS.slice(0, 5).map((operation, index) => (
              <Link href={`/explore?preset=ribda&operation=${operation.id}`} key={operation.id} className="task-link">
                <span className="task-number">0{index + 1}</span><span>{operationLabel(lang, operation.id)}</span><span className="task-arrow" aria-hidden="true">↗</span>
              </Link>
            ))}
          </div>
        </section>

        <section className="home-trust-row" aria-label={t(lang, 'homeForFarmers')}>
          <article><span className="trust-mark" aria-hidden="true">01</span><div><h3>{t(lang, 'homeTrustLine')}</h3><p>{t(lang, 'contactPrivacyNote')}</p></div></article>
          <article><span className="trust-mark" aria-hidden="true">02</span><div><h3>{t(lang, 'equipmentOwnerSetRate')}</h3><p>{t(lang, 'homeFieldBody')}</p></div></article>
          <article className="owner-invite"><span className="trust-mark" aria-hidden="true">03</span><div><h3>{t(lang, 'homeOwnerTitle')}</h3><p>{t(lang, 'homeOwnerBody')}</p><Link href={userId ? '/owner/equipment' : '/login'}>{t(lang, 'homeOwnerAction')} <span aria-hidden="true">↗</span></Link></div></article>
        </section>

        {profile && <section className="account-dock"><div><span>{t(lang, 'signedInAs')}</span><strong>{profile.full_name ?? userLabel}</strong></div><RoleControls lang={lang} userId={userId!} currentRole={profile.role} /><Link href="/bookings">{t(lang, 'myBookingsTitle')} ↗</Link></section>}
      </div>
    </main>
  );
}
