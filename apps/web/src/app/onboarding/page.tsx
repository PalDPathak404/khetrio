'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  profileOnboardingSchema,
  t,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export default function OnboardingPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<'farmer' | 'owner'>('farmer');
  const [privilegedRole, setPrivilegedRole] = useState<'coordinator' | 'admin' | null>(null);
  const [fullName, setFullName] = useState('');
  const [village, setVillage] = useState('');
  const [taluka, setTaluka] = useState('');
  const [district, setDistrict] = useState('Rajkot');
  const [phoneE164, setPhoneE164] = useState('');
  const [whatsappE164, setWhatsappE164] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    const initialLang = readCookieLang();
    setLang(initialLang);

    const onLang = (ev: Event) => {
      const detail = (ev as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLang);

    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
    }

    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      setUserId(user.id);
      if (user.phone) {
        setPhoneE164(user.phone);
      }

      const [{ data: profile }, { data: contact }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('private_contacts').select('*').eq('user_id', user.id).maybeSingle(),
      ]);

      if (profile) {
        if (profile.role === 'admin' || profile.role === 'coordinator') {
          setPrivilegedRole(profile.role);
        } else if (profile.role === 'farmer' || profile.role === 'owner') {
          setRole(profile.role);
          setPrivilegedRole(null);
        }
        setFullName(profile.full_name ?? '');
        setVillage(profile.village ?? '');
        setTaluka(profile.taluka ?? '');
        setDistrict(profile.district ?? 'Rajkot');
        setLang(normalizeLanguage(profile.preferred_language));
      } else {
        const meta = user.user_metadata as Record<string, unknown> | undefined;
        const metaName =
          (typeof meta?.full_name === 'string' && meta.full_name) ||
          (typeof meta?.name === 'string' && meta.name) ||
          '';
        if (metaName) setFullName(metaName);
        if (meta?.role === 'owner' || meta?.role === 'farmer') {
          setRole(meta.role);
        }
      }

      if (contact) {
        setPhoneE164(contact.phone_e164 ?? '');
        setWhatsappE164(contact.whatsapp_e164 ?? '');
      }

      setLoading(false);
    })();

    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    if (!supabase || !userId) return;

    setError(null);
    setSuccess(null);

    const parsed = profileOnboardingSchema.safeParse({
      role,
      full_name: fullName,
      village,
      taluka,
      district,
      preferred_language: lang,
      phone_e164: phoneE164.trim(),
      whatsapp_e164: whatsappE164.trim() ? whatsappE164.trim() : null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid profile details');
      return;
    }

    setBusy(true);

    const { error: profileError } = await supabase.from('profiles').upsert({
      id: userId,
      role: privilegedRole ?? parsed.data.role,
      full_name: parsed.data.full_name,
      village: parsed.data.village,
      taluka: parsed.data.taluka,
      district: parsed.data.district,
      preferred_language: parsed.data.preferred_language,
    });

    if (profileError) {
      setBusy(false);
      setError(profileError.message);
      return;
    }

    const { error: contactError } = await supabase.from('private_contacts').upsert({
      user_id: userId,
      phone_e164: parsed.data.phone_e164,
      whatsapp_e164: parsed.data.whatsapp_e164 ?? null,
    });

    setBusy(false);

    if (contactError) {
      setError(contactError.message);
      return;
    }

    document.cookie = `${LANGUAGE_COOKIE_NAME}=${parsed.data.preferred_language}; path=/; max-age=31536000; SameSite=Lax`;
    setSuccess(t(lang, 'profileSaved'));
    router.refresh();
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
              <h1 className="text-2xl font-semibold">{t(lang, 'onboardingTitle')}</h1>
              <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                {t(lang, 'onboardingSubtitle')}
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
        ) : loading ? (
          <div
            className="h-64 animate-pulse rounded-xl border"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          />
        ) : !userId ? (
          <section
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <p className="text-base">{t(lang, 'authRequiredNotice')}</p>
            <Link
              href="/login"
              className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-3 text-base font-semibold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'signIn')}
            </Link>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            {error && (
              <p
                role="alert"
                className="rounded-lg p-3 text-base font-medium"
                style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
              >
                {error}
              </p>
            )}

            {success && (
              <p
                role="status"
                className="rounded-lg p-3 text-base font-medium"
                style={{ backgroundColor: colors.statusSuccessBg, color: colors.statusSuccess }}
              >
                {success}
              </p>
            )}

            <fieldset className="space-y-2">
              <legend className="text-base font-semibold">{t(lang, 'roleLabel')}</legend>
              {privilegedRole ? (
                <div
                  className="min-h-[48px] rounded-lg border px-4 py-3 flex items-center justify-between gap-2 text-base font-semibold"
                  style={{
                    backgroundColor: colors.forest900,
                    borderColor: colors.forest700,
                    color: colors.ivory50,
                  }}
                >
                  <span>
                    {privilegedRole === 'admin' ? t(lang, 'navAdmin') : t(lang, 'navCoordinator')}
                  </span>
                  {privilegedRole === 'admin' && (
                    <Link
                      href="/admin"
                      className="text-xs font-bold underline"
                      style={{ color: colors.gold100 }}
                    >
                      {t(lang, 'adminConsoleTitle')}
                    </Link>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(['farmer', 'owner'] as const).map((option) => {
                    const selected = role === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setRole(option)}
                        aria-pressed={selected}
                        className="min-h-[48px] rounded-lg border px-4 py-3 text-left text-base font-semibold"
                        style={{
                          backgroundColor: selected ? colors.forest700 : colors.ivory50,
                          borderColor: selected ? colors.forest700 : colors.sage600,
                          color: selected ? colors.ivory50 : colors.ink900,
                        }}
                      >
                        {option === 'farmer' ? t(lang, 'roleFarmer') : t(lang, 'roleOwner')}
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>

            <div>
              <label htmlFor="full-name" className="block text-base font-medium">
                {t(lang, 'fullNameLabel')}
              </label>
              <input
                id="full-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="village" className="block text-base font-medium">
                  {t(lang, 'villageLabel')}
                </label>
                <input
                  id="village"
                  type="text"
                  required
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
              <div>
                <label htmlFor="taluka" className="block text-base font-medium">
                  {t(lang, 'talukaLabel')}
                </label>
                <input
                  id="taluka"
                  type="text"
                  required
                  value={taluka}
                  onChange={(e) => setTaluka(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
              <div>
                <label htmlFor="district" className="block text-base font-medium">
                  {t(lang, 'districtLabel')}
                </label>
                <input
                  id="district"
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="phone-e164" className="block text-base font-medium">
                  {t(lang, 'phoneLabel')}
                </label>
                <input
                  id="phone-e164"
                  type="tel"
                  required
                  value={phoneE164}
                  onChange={(e) => setPhoneE164(e.target.value)}
                  placeholder="+91XXXXXXXXXX"
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
              <div>
                <label htmlFor="whatsapp-e164" className="block text-base font-medium">
                  {t(lang, 'whatsappLabel')}
                </label>
                <input
                  id="whatsapp-e164"
                  type="tel"
                  value={whatsappE164}
                  onChange={(e) => setWhatsappE164(e.target.value)}
                  placeholder="+91XXXXXXXXXX"
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
            </div>

            <p
              className="rounded-lg border p-3 text-sm"
              style={{
                backgroundColor: colors.ivory50,
                borderColor: colors.sage200,
                color: colors.sage600,
              }}
            >
              {t(lang, 'contactPrivacyNote')}
            </p>

            <button
              type="submit"
              disabled={busy}
              className="min-h-[48px] w-full rounded-lg px-4 py-3 text-base font-semibold disabled:opacity-60"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {busy ? t(lang, 'saving') : t(lang, 'saveProfile')}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

