'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Mail, Phone, ShieldCheck, UserPlus } from 'lucide-react';
import {
  COUNTRY_DIAL_CODES,
  DEFAULT_DIAL_CODE,
  combineE164Phone,
  t,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

type AuthMode = 'signin' | 'signup';
type SignInMethod = 'email' | 'otp';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'en';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

function getSafeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return null;
  return raw;
}

function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.87-3c-1.07.72-2.45 1.15-4.08 1.15-3.14 0-5.8-2.12-6.75-4.97H1.25v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.25 14.27a7.2 7.2 0 0 1 0-4.54V6.64H1.25a12 12 0 0 0 0 10.72l4-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.25 6.64l4 3.09C6.2 6.88 8.86 4.76 12 4.76Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [lang, setLang] = useState<PreferredLanguage>('en');
  const [mode, setMode] = useState<AuthMode>('signin');
  const [method, setMethod] = useState<SignInMethod>('email');
  const [nextPath, setNextPath] = useState<string | null>(null);

  // Sign In / Sign Up shared fields
  const [fullName, setFullName] = useState('');
  const [signupRole, setSignupRole] = useState<'farmer' | 'owner'>('farmer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phoneDialCode, setPhoneDialCode] = useState(DEFAULT_DIAL_CODE);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    const initialLang = readCookieLang();
    setLang(initialLang);
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'signup') {
      setMode('signup');
    }
    setNextPath(getSafeNextPath(params.get('next')));
    if (params.get('error')) {
      setError(t(initialLang, 'googleSignInError'));
    }

    const onLangChange = (ev: Event) => {
      const detail = (ev as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);
  }, []);

  const routeAfterAuth = async () => {
    const supabase = createClient();
    if (!supabase) {
      router.push('/');
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.push('/onboarding');
      return;
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile) {
      router.push(nextPath ? `/onboarding?next=${encodeURIComponent(nextPath)}` : '/onboarding');
    } else if (nextPath) {
      router.push(nextPath);
    } else if (profile.role === 'admin') {
      router.push('/admin');
    } else if (profile.role === 'coordinator') {
      router.push('/coordinator');
    } else if (profile.role === 'owner') {
      router.push('/owner/equipment');
    } else {
      router.push('/explore');
    }
    router.refresh();
  };

  const handleGoogleSignIn = async () => {
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const callbackUrl = new URL('/auth/callback', window.location.origin);
    if (nextPath) callbackUrl.searchParams.set('next', nextPath);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callbackUrl.toString() },
    });
    if (oauthError) {
      setBusy(false);
      setError(oauthError.message || t(lang, 'googleSignInError'));
    }
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);

    if (signInError) {
      setError(signInError.message);
      return;
    }
    await routeAfterAuth();
  };

  const handleEmailSignUp = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return;

    setError(null);
    setNotice(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    const callbackUrl = new URL('/auth/callback', window.location.origin);
    callbackUrl.searchParams.set(
      'next',
      nextPath ? `/onboarding?next=${encodeURIComponent(nextPath)}` : '/onboarding'
    );

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: callbackUrl.toString(),
        data: {
          full_name: fullName.trim(),
          role: signupRole,
          preferred_language: lang,
        },
      },
    });
    setBusy(false);

    if (signUpError) {
      setError(signUpError.message);
      return;
    }

    if (data.session) {
      router.push(nextPath ? `/onboarding?next=${encodeURIComponent(nextPath)}` : '/onboarding');
      router.refresh();
      return;
    }

    setNotice(
      lang === 'gu'
        ? 'ખાતું બનાવાયું છે! કૃપા કરીને તમારા ઇમેઇલ પર આવેલી કન્ફર્મેશન લિંક ખોલીને સાઇન ઇન કરો.'
        : lang === 'hi'
          ? 'खाता बन गया है! कृपया अपने ईमेल पर भेजे गए कन्फर्मेशन लिंक को खोलें और साइन इन करें।'
          : 'Account created! Please open the verification link sent to your email, then complete your profile.'
    );
  };

  const formatOtpError = (rawMessage: string): string => {
    const lower = rawMessage.toLowerCase();
    if (lower.includes('unsupported phone provider') || lower.includes('phone logins are disabled')) {
      return 'Phone SMS OTP is not enabled yet in Supabase Authentication → Providers → Phone. Enable Phone Auth with Twilio / MSG91 / Test OTP first.';
    }
    return rawMessage;
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    const fullPhone = combineE164Phone(phoneDialCode, phone);
    if (!/^\+[1-9][0-9]{7,14}$/.test(fullPhone)) {
      setBusy(false);
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    const { error: otpError } = await supabase.auth.signInWithOtp({
      phone: fullPhone,
      options: {
        shouldCreateUser: true,
        channel: 'sms',
      },
    });
    setBusy(false);

    if (otpError) {
      setError(formatOtpError(otpError.message));
      return;
    }
    setOtpSent(true);
    setOtp('');
    setResendCooldown(60);
    setNotice(`${t(lang, 'otpSentNotice')} (${fullPhone})`);
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase) return;
    const cleanOtp = otp.replace(/\D/g, '').trim();
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your mobile number.');
      return;
    }

    setBusy(true);
    setError(null);

    const fullPhone = combineE164Phone(phoneDialCode, phone);
    const { error: verifyError } = await supabase.auth.verifyOtp({
      phone: fullPhone,
      token: cleanOtp,
      type: 'sms',
    });
    setBusy(false);

    if (verifyError) {
      setError(formatOtpError(verifyError.message));
      return;
    }
    await routeAfterAuth();
  };

  const signUpLabel = lang === 'gu' ? 'નવું ખાતું બનાવો' : lang === 'hi' ? 'साइन अप करें' : 'Create Account';

  return (
    <div
      className="min-h-screen px-4 py-8 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-lg space-y-6">
        <header
          className="rounded-xl border p-6"
          style={{
            backgroundColor: colors.forest900,
            borderColor: colors.forest700,
            color: colors.ivory50,
          }}
        >
          <p
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
            style={{ color: colors.gold500 }}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            <span>{mode === 'signup' ? signUpLabel : t(lang, 'signIn')}</span>
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{t(lang, 'appName')}</h1>
          <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
            {t(lang, 'tagline')}
          </p>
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
            {/* Primary Mode Toggle: Sign In vs Sign Up */}
            <div
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setNotice(null);
                }}
                className="min-h-[44px] rounded-lg px-3 py-2 text-base font-bold transition-colors"
                style={{
                  backgroundColor: mode === 'signin' ? colors.forest900 : 'transparent',
                  color: mode === 'signin' ? colors.ivory50 : colors.ink900,
                }}
              >
                {t(lang, 'signIn')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setNotice(null);
                }}
                className="min-h-[44px] rounded-lg px-3 py-2 text-base font-bold transition-colors"
                style={{
                  backgroundColor: mode === 'signup' ? colors.forest900 : 'transparent',
                  color: mode === 'signup' ? colors.ivory50 : colors.ink900,
                }}
              >
                {signUpLabel}
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg p-3.5 text-base font-medium"
                style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
              >
                {error}
              </p>
            )}

            {notice && (
              <p
                role="status"
                className="rounded-lg p-3.5 text-base font-medium"
                style={{ backgroundColor: colors.statusSuccessBg, color: colors.statusSuccess }}
              >
                {notice}
              </p>
            )}

            {/* Google Sign-In / Sign-Up via Supabase OAuth */}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleSignIn()}
              className="min-h-[48px] w-full inline-flex items-center justify-center gap-3 rounded-lg border-2 px-4 py-3 text-base font-bold disabled:opacity-60 transition-colors"
              style={{
                backgroundColor: colors.ivory50,
                borderColor: colors.forest700,
                color: colors.ink900,
              }}
            >
              <GoogleMark />
              <span>{t(lang, 'continueWithGoogle')}</span>
            </button>

            <div className="flex items-center gap-3 text-sm" style={{ color: colors.sage600 }}>
              <span className="h-px flex-1" style={{ backgroundColor: colors.sage200 }} />
              <span>{lang === 'gu' ? 'અથવા' : lang === 'hi' ? 'या' : 'or'}</span>
              <span className="h-px flex-1" style={{ backgroundColor: colors.sage200 }} />
            </div>

            {mode === 'signup' ? (
              <form onSubmit={handleEmailSignUp} className="space-y-4">
                <div>
                  <label htmlFor="signup-name" className="block text-base font-medium">
                    {t(lang, 'fullNameLabel')}
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rameshbhai Patel"
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-base font-medium">{t(lang, 'roleLabel')}</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(['farmer', 'owner'] as const).map((r) => {
                      const active = signupRole === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSignupRole(r)}
                          className="min-h-[44px] rounded-lg border px-3 py-2 text-sm font-bold"
                          style={{
                            backgroundColor: active ? colors.forest700 : colors.ivory50,
                            borderColor: active ? colors.forest700 : colors.sage600,
                            color: active ? colors.ivory50 : colors.ink900,
                          }}
                        >
                          {r === 'farmer' ? t(lang, 'roleFarmer') : t(lang, 'roleOwner')}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="signup-email" className="block text-base font-medium">
                    {t(lang, 'emailLabel')}
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <div>
                  <label htmlFor="signup-password" className="block text-base font-medium">
                    {t(lang, 'passwordLabel')}
                  </label>
                  <input
                    id="signup-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <div>
                  <label htmlFor="signup-confirm" className="block text-base font-medium">
                    {lang === 'gu'
                      ? 'પાસવર્ડ ફરી લખો'
                      : lang === 'hi'
                        ? 'पासवर्ड की पुष्टि करें'
                        : 'Confirm Password'}
                  </label>
                  <input
                    id="signup-confirm"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-base font-bold disabled:opacity-60"
                  style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{signUpLabel}</span>
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-pressed={method === 'email'}
                    onClick={() => {
                      setMethod('email');
                      setError(null);
                    }}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"
                    style={{
                      backgroundColor: method === 'email' ? colors.forest700 : colors.ivory50,
                      borderColor: colors.forest700,
                      color: method === 'email' ? colors.ivory50 : colors.ink900,
                    }}
                  >
                    <Mail className="w-4 h-4" aria-hidden="true" />
                    <span>{t(lang, 'emailLabel')}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={method === 'otp'}
                    onClick={() => {
                      setMethod('otp');
                      setError(null);
                    }}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"
                    style={{
                      backgroundColor: method === 'otp' ? colors.forest700 : colors.ivory50,
                      borderColor: colors.forest700,
                      color: method === 'otp' ? colors.ivory50 : colors.ink900,
                    }}
                  >
                    <Phone className="w-4 h-4" aria-hidden="true" />
                    <span>{t(lang, 'phoneOtpTab')}</span>
                  </button>
                </div>

                {method === 'email' ? (
                  <form onSubmit={handleEmailSignIn} className="space-y-4">
                    <div>
                      <label htmlFor="email-input" className="block text-base font-medium">
                        {t(lang, 'emailLabel')}
                      </label>
                      <input
                        id="email-input"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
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
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                        style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-base font-bold disabled:opacity-60"
                      style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                    >
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      <span>{t(lang, 'signIn')}</span>
                    </button>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <form onSubmit={handleSendOtp} className="space-y-4">
                      <div>
                        <label htmlFor="phone-input" className="block text-base font-medium">
                          {t(lang, 'phoneLabel')}
                        </label>
                        <p className="text-xs mt-0.5" style={{ color: colors.sage600 }}>
                          Works for both new accounts and existing users via 6-digit SMS OTP.
                        </p>
                        <div className="mt-1.5 flex gap-2">
                          <select
                            aria-label={t(lang, 'selectCountryCode')}
                            value={phoneDialCode}
                            onChange={(e) => {
                              setPhoneDialCode(e.target.value);
                              if (otpSent) setOtpSent(false);
                            }}
                            className="min-h-[44px] w-[124px] shrink-0 rounded-lg border px-2.5 py-2 text-sm font-semibold tabular-nums"
                            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                          >
                            {COUNTRY_DIAL_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.flag} {c.code}
                              </option>
                            ))}
                          </select>
                          <input
                            id="phone-input"
                            type="tel"
                            inputMode="numeric"
                            required
                            value={phone}
                            onChange={(e) => {
                              setPhone(e.target.value.replace(/[^\d\s]/g, ''));
                              if (otpSent) setOtpSent(false);
                            }}
                            placeholder={t(lang, 'phonePlaceholder')}
                            className="min-h-[44px] flex-1 min-w-0 rounded-lg border px-3 py-2 text-base tabular-nums"
                            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                          />
                        </div>
                      </div>
                      {!otpSent && (
                        <button
                          type="submit"
                          disabled={busy}
                          className="min-h-[48px] w-full rounded-lg px-4 py-3 text-base font-bold disabled:opacity-60"
                          style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                        >
                          {t(lang, 'sendOtp')}
                        </button>
                      )}
                    </form>

                    {otpSent && (
                      <form
                        onSubmit={handleVerifyOtp}
                        className="space-y-4 border-t pt-4"
                        style={{ borderColor: colors.sage200 }}
                      >
                        <div>
                          <label htmlFor="otp-input" className="block text-base font-medium">
                            {t(lang, 'otpLabel')}
                          </label>
                          <input
                            id="otp-input"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            required
                            value={otp}
                            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="6-digit OTP"
                            className="mt-1 min-h-[48px] w-full rounded-lg border px-3 py-2 text-center text-xl font-bold tracking-[0.35em] tabular-nums"
                            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <button
                            type="button"
                            onClick={() => {
                              setOtpSent(false);
                              setOtp('');
                              setNotice(null);
                            }}
                            className="font-semibold underline underline-offset-2"
                            style={{ color: colors.forest700 }}
                          >
                            Change number
                          </button>
                          <button
                            type="button"
                            disabled={busy || resendCooldown > 0}
                            onClick={(ev) => void handleSendOtp(ev as unknown as FormEvent)}
                            className="font-semibold disabled:opacity-50"
                            style={{ color: colors.forest700 }}
                          >
                            {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                          </button>
                        </div>
                        <button
                          type="submit"
                          disabled={busy}
                          className="min-h-[48px] w-full rounded-lg px-4 py-3 text-base font-bold disabled:opacity-60"
                          style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
                        >
                          {t(lang, 'verifyOtp')}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
