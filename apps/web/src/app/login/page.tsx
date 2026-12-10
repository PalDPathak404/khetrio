'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { t, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

type AuthTab = 'otp' | 'email';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export default function LoginPage() {
  const router = useRouter();
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [tab, setTab] = useState<AuthTab>('otp');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  useEffect(() => {
    setLang(readCookieLang());
  }, []);

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const { error: otpError } = await supabase.auth.signInWithOtp({ phone: phone.trim() });
    setBusy(false);

    if (otpError) {
      setError(otpError.message);
      return;
    }
    setOtpSent(true);
    setNotice(t(lang, 'otpSentNotice'));
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    setError(null);

    const { error: verifyError } = await supabase.auth.verifyOtp({
      phone: phone.trim(),
      token: otp.trim(),
      type: 'sms',
    });
    setBusy(false);

    if (verifyError) {
      setError(verifyError.message);
      return;
    }
    router.push('/onboarding');
    router.refresh();
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    setError(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    const { data: profile } = user
      ? await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
      : { data: null };
    router.push(profile?.role === 'admin' ? '/admin' : '/onboarding');
    router.refresh();
  };

  const handleGoogleSignIn = async () => {
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) {
      setBusy(false);
      setError(t(lang, 'googleSignInError'));
    }
  };

  return (
    <main
      className="min-h-screen px-4 py-8 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-xl space-y-6">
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
              <h1 className="text-2xl font-semibold">{t(lang, 'appName')}</h1>
              <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                {t(lang, 'tagline')}
              </p>
            </div>
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center rounded-lg border px-3 py-2 text-base font-medium"
              style={{ borderColor: colors.sage600, color: colors.ivory50 }}
            >
              {t(lang, 'backHome')}
            </Link>
          </div>
          <div className="mt-4">
            <LanguageSwitcher currentLang={lang} onChange={setLang} />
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
        ) : (
          <section
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <div className="flex gap-2" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'otp'}
                onClick={() => {
                  setTab('otp');
                  setError(null);
                }}
                className="min-h-[44px] flex-1 rounded-lg border px-4 py-2 text-base font-semibold"
                style={{
                  backgroundColor: tab === 'otp' ? colors.forest700 : colors.ivory50,
                  borderColor: colors.forest700,
                  color: tab === 'otp' ? colors.ivory50 : colors.ink900,
                }}
              >
                {t(lang, 'phoneOtpTab')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'email'}
                onClick={() => {
                  setTab('email');
                  setError(null);
                }}
                className="min-h-[44px] flex-1 rounded-lg border px-4 py-2 text-base font-semibold"
                style={{
                  backgroundColor: tab === 'email' ? colors.forest700 : colors.ivory50,
                  borderColor: colors.forest700,
                  color: tab === 'email' ? colors.ivory50 : colors.ink900,
                }}
              >
                {t(lang, 'demoEmailTab')}
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg p-3 text-base font-medium"
                style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
              >
                {error}
              </p>
            )}

            {notice && (
              <p
                role="status"
                className="rounded-lg p-3 text-base font-medium"
                style={{ backgroundColor: colors.statusSuccessBg, color: colors.statusSuccess }}
              >
                {notice}
              </p>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleSignIn()}
              className="min-h-[48px] w-full rounded-lg border px-4 py-3 text-base font-semibold disabled:opacity-60"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600, color: colors.ink900 }}
            >
              {t(lang, 'continueWithGoogle')}
            </button>
            <div className="flex items-center gap-3 text-sm" style={{ color: colors.sage600 }}>
              <span className="h-px flex-1" style={{ backgroundColor: colors.sage200 }} />
              <span>{lang === 'gu' ? 'અથવા' : lang === 'hi' ? 'या' : 'or'}</span>
              <span className="h-px flex-1" style={{ backgroundColor: colors.sage200 }} />
            </div>

            {tab === 'otp' ? (
              <div className="space-y-4">
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div>
                    <label htmlFor="phone-input" className="block text-base font-medium">
                      {t(lang, 'phoneLabel')}
                    </label>
                    <input
                      id="phone-input"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t(lang, 'phonePlaceholder')}
                      className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[48px] w-full rounded-lg px-4 py-3 text-base font-semibold disabled:opacity-60"
                    style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                  >
                    {t(lang, 'sendOtp')}
                  </button>
                </form>

                {otpSent && (
                  <form onSubmit={handleVerifyOtp} className="space-y-4 border-t pt-4" style={{ borderColor: colors.sage200 }}>
                    <div>
                      <label htmlFor="otp-input" className="block text-base font-medium">
                        {t(lang, 'otpLabel')}
                      </label>
                      <input
                        id="otp-input"
                        type="text"
                        inputMode="numeric"
                        required
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        placeholder="123456"
                        className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                        style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[48px] w-full rounded-lg px-4 py-3 text-base font-semibold disabled:opacity-60"
                      style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
                    >
                      {t(lang, 'verifyOtp')}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <form onSubmit={handleEmailSignIn} className="space-y-4">
                <div>
                  <p className="text-sm font-medium" style={{ color: colors.sage600 }}>
                    {t(lang, 'demoQuickFill')}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEmail('ramesh.farmer@demo.khetrio.in')}
                      className="min-h-[44px] rounded-lg border px-3 py-2 text-sm font-medium"
                      style={{
                        backgroundColor: colors.gold100,
                        borderColor: colors.gold500,
                        color: colors.ink900,
                      }}
                    >
                      {t(lang, 'demoFarmerLabel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmail('admin@demo.khetrio.in')}
                      className="min-h-[44px] rounded-lg border px-3 py-2 text-sm font-medium"
                      style={{
                        backgroundColor: colors.gold100,
                        borderColor: colors.gold500,
                        color: colors.ink900,
                      }}
                    >
                      {t(lang, 'adminDemoLabel')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmail('harshad.owner@demo.khetrio.in')}
                      className="min-h-[44px] rounded-lg border px-3 py-2 text-sm font-medium"
                      style={{
                        backgroundColor: colors.gold100,
                        borderColor: colors.gold500,
                        color: colors.ink900,
                      }}
                    >
                      {t(lang, 'demoOwnerLabel')}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="email-input" className="block text-base font-medium">
                    {t(lang, 'emailLabel')}
                  </label>
                  <input
                    id="email-input"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ramesh.farmer@demo.khetrio.in"
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <div>
                  <label htmlFor="password-input" className="block text-base font-medium">
                    {t(lang, 'passwordLabel')}
                  </label>
                  <input
                    id="password-input"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full rounded-lg px-4 py-3 text-base font-semibold disabled:opacity-60"
                  style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                >
                  {t(lang, 'signInWithEmail')}
                </button>
              </form>
            )}
          </section>
        )}
      </div>
    </main>
  );
}

