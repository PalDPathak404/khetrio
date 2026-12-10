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
  WifiOff,
} from 'lucide-react';
import { t, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';

const GITHUB_RELEASES_PAGE_URL = 'https://github.com/PalDPathak404/khetrio/releases/latest';
const GITHUB_LATEST_APK_URL =
  'https://github.com/PalDPathak404/khetrio/releases/latest/download/khetrio.apk';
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

  const downloadHref = hasValidEnvApk
    ? configuredApkUrl!
    : repoApkPresent
      ? LOCAL_REPO_APK_PATH
      : GITHUB_LATEST_APK_URL;

  const isLocalFile = downloadHref.startsWith('/');

  const allReleasesLabel =
    lang === 'gu' ? 'બધા રિલીઝ જુઓ' : lang === 'hi' ? 'सभी रिलीज़ देखें' : 'View Release Notes';

  const appDetailsTitle =
    lang === 'gu' ? 'એપ વિગતો' : lang === 'hi' ? 'ऐप विवरण' : 'App Details';

  return (
    <main className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6 space-y-8">
      {/* Hero Banner */}
      <section
        className="rounded-xl border p-6 sm:p-8 grid gap-6 md:grid-cols-[minmax(0,1fr)_280px] items-center"
        style={{
          backgroundColor: colors.forest900,
          borderColor: colors.forest700,
          color: colors.ivory50,
        }}
      >
        <div className="space-y-4">
          <div
            className="inline-flex items-center gap-2 text-sm font-semibold"
            style={{ color: colors.gold500 }}
          >
            <Smartphone className="w-4 h-4" aria-hidden="true" />
            <span>Android APK · v0.1.0</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold">
            {t(lang, 'downloadTitle')}
          </h1>
          <p className="text-base sm:text-lg max-w-2xl" style={{ color: colors.sage200 }}>
            {t(lang, 'downloadSubtitle')}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={downloadHref}
              download={isLocalFile ? 'khetrio.apk' : undefined}
              rel={isLocalFile ? undefined : 'noopener noreferrer'}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-lg px-5 py-3 text-base font-bold transition-opacity hover:opacity-95"
              style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
            >
              <Download className="w-5 h-5" aria-hidden="true" />
              <span>{t(lang, 'downloadApkCta')}</span>
            </a>

            <a
              href={GITHUB_RELEASES_PAGE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border px-5 py-3 text-base font-semibold"
              style={{ borderColor: colors.sage600, color: colors.ivory50 }}
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
              <span>{allReleasesLabel}</span>
            </a>

            <Link
              href="/explore"
              className="min-h-[48px] inline-flex items-center gap-2 rounded-lg border px-5 py-3 text-base font-semibold"
              style={{
                borderColor: 'rgba(220,229,221,0.28)',
                backgroundColor: 'rgba(255,255,255,0.06)',
                color: colors.ivory50,
              }}
            >
              <span>{t(lang, 'exploreTitle')}</span>
            </Link>
          </div>
        </div>

        <div
          className="rounded-xl border p-5 space-y-3 text-center"
          style={{
            backgroundColor: colors.ivory50,
            borderColor: colors.gold500,
            color: colors.ink900,
          }}
        >
          <p className="text-sm font-bold" style={{ color: colors.forest900 }}>
            Khetrio Android Companion
          </p>
          <div
            className="mx-auto w-32 h-32 rounded-xl border grid place-items-center"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <Smartphone className="w-14 h-14" style={{ color: colors.forest900 }} aria-hidden="true" />
          </div>
          <div className="space-y-0.5 text-xs font-medium" style={{ color: colors.sage600 }}>
            <p className="font-mono">com.paldpathak404.khetrio</p>
            <p>Android 8.0+ · Direct APK</p>
          </div>
        </div>
      </section>

      {/* Field-First Capabilities */}
      <section className="grid gap-4 sm:grid-cols-3">
        <article
          className="rounded-xl border p-5 space-y-2"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <WifiOff className="w-6 h-6" style={{ color: colors.forest700 }} aria-hidden="true" />
          <h2 className="text-lg font-semibold">Offline Booking Drafts</h2>
          <p className="text-base" style={{ color: colors.sage600 }}>
            Save requests locally as DRAFT_OFFLINE on weak 2G/4G village networks and sync
            idempotently on reconnect.
          </p>
        </article>
        <article
          className="rounded-xl border p-5 space-y-2"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <Mic className="w-6 h-6" style={{ color: colors.forest700 }} aria-hidden="true" />
          <h2 className="text-lg font-semibold">56dp Voice Discovery</h2>
          <p className="text-base" style={{ color: colors.sage600 }}>
            Speak in Gujarati, Hindi, or English to filter nearby tractors, rotavators, seed drills,
            and harvesters.
          </p>
        </article>
        <article
          className="rounded-xl border p-5 space-y-2"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <ShieldCheck className="w-6 h-6" style={{ color: colors.forest700 }} aria-hidden="true" />
          <h2 className="text-lg font-semibold">Zero-Trust Contact Privacy</h2>
          <p className="text-base" style={{ color: colors.sage600 }}>
            Phone and WhatsApp numbers stay locked behind database RLS until an owner accepts the
            booking.
          </p>
        </article>
      </section>

      {/* Install Steps & Release Details */}
      <section className="grid gap-6 md:grid-cols-2">
        <article
          className="rounded-xl border p-6 space-y-4"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <h2 className="text-xl font-semibold" style={{ color: colors.forest900 }}>
            {t(lang, 'downloadStepsTitle')}
          </h2>
          <ol className="space-y-3 text-base">
            {[t(lang, 'downloadStep1'), t(lang, 'downloadStep2'), t(lang, 'downloadStep3')].map(
              (step, idx) => (
                <li key={step} className="flex items-start gap-3">
                  <span
                    className="w-7 h-7 rounded-full shrink-0 grid place-items-center text-sm font-bold tabular-nums"
                    style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                  >
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              )
            )}
          </ol>
        </article>

        <article
          className="rounded-xl border p-6 space-y-4"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <h2 className="text-xl font-semibold" style={{ color: colors.forest900 }}>
            {appDetailsTitle}
          </h2>
          <dl className="space-y-2.5 text-base">
            <div
              className="flex items-center justify-between gap-2 pb-2 border-b"
              style={{ borderColor: colors.sage200 }}
            >
              <dt style={{ color: colors.sage600 }}>Version</dt>
              <dd className="font-semibold tabular-nums">0.1.0</dd>
            </div>
            <div
              className="flex items-center justify-between gap-2 pb-2 border-b"
              style={{ borderColor: colors.sage200 }}
            >
              <dt style={{ color: colors.sage600 }}>Package</dt>
              <dd className="font-mono text-sm">com.paldpathak404.khetrio</dd>
            </div>
            <div
              className="flex items-center justify-between gap-2 pb-2 border-b"
              style={{ borderColor: colors.sage200 }}
            >
              <dt style={{ color: colors.sage600 }}>Distribution</dt>
              <dd className="font-semibold">Direct Signed APK (Latest Release)</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt style={{ color: colors.sage600 }}>Languages</dt>
              <dd className="font-semibold">ગુજરાતી · हिन्दी · English</dd>
            </div>
          </dl>
          <p className="text-sm flex items-center gap-1.5 pt-1" style={{ color: colors.statusSuccess }}>
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Full parity with Web: Google Sign-In, role-based tabs, FairRate, and Rescue Booking.
            </span>
          </p>
        </article>
      </section>
    </main>
  );
}
