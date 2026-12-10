import { existsSync } from 'node:fs';
import { join } from 'node:path';
import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Mic,
  ShieldCheck,
  Smartphone,
  Terminal,
  WifiOff,
} from 'lucide-react';
import { t, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';

const DEFAULT_RELEASES_URL = 'https://github.com/PalDPathak404/khetrio/releases/latest';
const LOCAL_REPO_APK_PATH = '/downloads/khetrio.apk';

function hasRepoHostedApk(): boolean {
  const candidates = [
    join(process.cwd(), 'public', 'downloads', 'khetrio.apk'),
    join(process.cwd(), 'apps', 'web', 'public', 'downloads', 'khetrio.apk'),
  ];
  return candidates.some((candidate) => existsSync(candidate));
}

export default async function DownloadAndroidPage() {
  const cookieStore = await cookies();
  const lang: PreferredLanguage = normalizeLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);

  const configuredApkUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim();
  const hasValidEnvApk = Boolean(
    configuredApkUrl && (/^https?:\/\//i.test(configuredApkUrl) || configuredApkUrl.startsWith('/'))
  );
  const repoApkPresent = hasRepoHostedApk();

  const isDirectApk = hasValidEnvApk || repoApkPresent;
  const downloadHref = hasValidEnvApk
    ? configuredApkUrl!
    : repoApkPresent
      ? LOCAL_REPO_APK_PATH
      : DEFAULT_RELEASES_URL;

  return (
    <main className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6 space-y-8">
      {/* Hero Banner */}
      <section
        className="rounded-xl border p-6 sm:p-8 grid gap-6 md:grid-cols-[minmax(0,1fr)_280px] items-center"
        style={{ backgroundColor: colors.forest900, borderColor: colors.forest700, color: colors.ivory50 }}
      >
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: colors.gold500 }}>
            <Smartphone className="w-4 h-4" aria-hidden="true" />
            <span>Android APK · com.paldpathak404.khetrio</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold">
            {t(lang, 'downloadTitle')}
          </h1>
          <p className="text-base sm:text-lg max-w-2xl" style={{ color: colors.sage200 }}>
            {t(lang, 'downloadSubtitle')}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            {isDirectApk ? (
              <a
                href={downloadHref}
                download="Khetrio.apk"
                className="min-h-[48px] inline-flex items-center gap-2 rounded-lg px-5 py-3 text-base font-bold"
                style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
              >
                <Download className="w-5 h-5" aria-hidden="true" />
                <span>{t(lang, 'downloadApkCta')}</span>
              </a>
            ) : (
              <a
                href={downloadHref}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] inline-flex items-center gap-2 rounded-lg px-5 py-3 text-base font-bold"
                style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
              >
                <ExternalLink className="w-5 h-5" aria-hidden="true" />
                <span>{t(lang, 'downloadReleasesFallback')}</span>
              </a>
            )}

            <Link
              href="/explore"
              className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border px-5 py-3 text-base font-semibold"
              style={{ borderColor: colors.sage600, color: colors.ivory50 }}
            >
              <span>{t(lang, 'exploreTitle')}</span>
            </Link>
          </div>

          {!isDirectApk && (
            <p className="text-sm" style={{ color: colors.sage200 }}>
              Place your built APK at <code className="font-mono">apps/web/public/downloads/khetrio.apk</code> or set{' '}
              <code className="font-mono">NEXT_PUBLIC_ANDROID_APK_URL</code> to enable instant 1-tap direct APK downloads.
            </p>
          )}
        </div>

        <div
          className="rounded-xl border p-5 space-y-3 text-center"
          style={{ backgroundColor: colors.ivory50, borderColor: colors.gold500, color: colors.ink900 }}
        >
          <p className="text-sm font-bold" style={{ color: colors.forest900 }}>
            Expo Android Companion
          </p>
          <div
            className="mx-auto w-36 h-36 rounded-lg border grid place-items-center"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <svg width="112" height="112" viewBox="0 0 11 11" shapeRendering="crispEdges" role="img" aria-label="Khetrio Android Release Reference">
              <rect width="11" height="11" fill={colors.ivory50} />
              {[
                [0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2],
                [8, 0], [9, 0], [10, 0], [8, 1], [10, 1], [8, 2], [9, 2], [10, 2],
                [0, 8], [1, 8], [2, 8], [0, 9], [2, 9], [0, 10], [1, 10], [2, 10],
                [4, 1], [6, 1], [5, 3], [4, 5], [6, 5], [5, 7], [8, 5], [9, 6], [7, 8], [10, 9], [5, 10],
              ].map(([x, y]) => (
                <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={colors.forest900} />
              ))}
            </svg>
          </div>
          <p className="text-xs font-mono" style={{ color: colors.sage600 }}>
            scheme: khetrio://login
          </p>
        </div>
      </section>

      {/* Field-First Capabilities */}
      <section className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-xl border p-5 space-y-2" style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}>
          <WifiOff className="w-6 h-6" style={{ color: colors.forest700 }} aria-hidden="true" />
          <h2 className="text-lg font-semibold">Offline Booking Drafts</h2>
          <p className="text-base" style={{ color: colors.sage600 }}>
            Save requests locally as DRAFT_OFFLINE on weak 2G/4G village networks and sync idempotently on reconnect.
          </p>
        </article>
        <article className="rounded-xl border p-5 space-y-2" style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}>
          <Mic className="w-6 h-6" style={{ color: colors.forest700 }} aria-hidden="true" />
          <h2 className="text-lg font-semibold">56dp Voice Discovery</h2>
          <p className="text-base" style={{ color: colors.sage600 }}>
            Speak in Gujarati, Hindi, or English to filter nearby tractors, rotavators, seed drills, and harvesters.
          </p>
        </article>
        <article className="rounded-xl border p-5 space-y-2" style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}>
          <ShieldCheck className="w-6 h-6" style={{ color: colors.forest700 }} aria-hidden="true" />
          <h2 className="text-lg font-semibold">Zero-Trust Contact Privacy</h2>
          <p className="text-base" style={{ color: colors.sage600 }}>
            Phone and WhatsApp numbers stay locked behind database RLS until an owner accepts the booking.
          </p>
        </article>
      </section>

      {/* Install Steps & EAS Guide */}
      <section className="grid gap-6 md:grid-cols-2">
        <article className="rounded-xl border p-6 space-y-4" style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}>
          <h2 className="text-xl font-semibold" style={{ color: colors.forest900 }}>
            {t(lang, 'downloadStepsTitle')}
          </h2>
          <ol className="space-y-3 text-base">
            {[t(lang, 'downloadStep1'), t(lang, 'downloadStep2'), t(lang, 'downloadStep3')].map((step, idx) => (
              <li key={step} className="flex items-start gap-3">
                <span
                  className="w-7 h-7 rounded-full shrink-0 grid place-items-center text-sm font-bold tabular-nums"
                  style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                >
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </article>

        <article className="rounded-xl border p-6 space-y-4" style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}>
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
            <h2 className="text-xl font-semibold" style={{ color: colors.forest900 }}>
              {t(lang, 'expoGoTitle')}
            </h2>
          </div>
          <p className="text-base" style={{ color: colors.sage600 }}>
            {t(lang, 'expoGoBody')}
          </p>
          <div className="rounded-lg border p-3.5 font-mono text-sm overflow-x-auto space-y-1" style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}>
            <p>cd apps/mobile</p>
            <p>npx eas build --platform android --profile preview</p>
            <p># Save APK to apps/web/public/downloads/khetrio.apk</p>
          </div>
          <p className="text-sm flex items-center gap-1.5" style={{ color: colors.statusSuccess }}>
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Full parity with Web: role-based tabs, Google OAuth, FairRate &amp; Rescue Booking.</span>
          </p>
        </article>
      </section>
    </main>
  );
}
