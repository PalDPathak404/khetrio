import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  combineE164Phone,
  DEFAULT_DIAL_CODE,
  LANGUAGE_LABELS,
  profileOnboardingSchema,
  splitE164Phone,
  t,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { CountryCodePhoneInput } from '../src/components/CountryCodePhoneInput';
import { useAuth } from '../src/context/AuthContext';
import { getSupabaseClient } from '../src/lib/supabase';

function getSafeNextPath(raw: string | string[] | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  return value;
}

export default function MobileOnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ next?: string }>();
  const safeNext = getSafeNextPath(params.next);
  const { user, profile, privateContact, lang, setLang, refreshProfile, configured } = useAuth();

  const [role, setRole] = useState<'farmer' | 'owner'>('farmer');
  const [fullName, setFullName] = useState('');
  const [village, setVillage] = useState('');
  const [taluka, setTaluka] = useState('');
  const [district, setDistrict] = useState('Rajkot');
  const [phoneDialCode, setPhoneDialCode] = useState(DEFAULT_DIAL_CODE);
  const [phoneDigits, setPhoneDigits] = useState('');
  const [sameAsMobile, setSameAsMobile] = useState(true);
  const [whatsappDialCode, setWhatsappDialCode] = useState(DEFAULT_DIAL_CODE);
  const [whatsappDigits, setWhatsappDigits] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      if (profile.role === 'farmer' || profile.role === 'owner') {
        setRole(profile.role);
      }
      setFullName(profile.full_name ?? '');
      setVillage(profile.village ?? '');
      setTaluka(profile.taluka ?? '');
      setDistrict(profile.district ?? 'Rajkot');
    } else if (user?.user_metadata) {
      const meta = user.user_metadata as Record<string, unknown>;
      const nameFromAuth =
        (typeof meta.full_name === 'string' && meta.full_name) ||
        (typeof meta.name === 'string' && meta.name) ||
        '';
      if (nameFromAuth) setFullName((prev) => prev || nameFromAuth);
    }

    const rawPhone = privateContact?.phone_e164 ?? user?.phone ?? '';
    const parsedPhone = splitE164Phone(rawPhone);
    setPhoneDialCode(parsedPhone.dialCode);
    setPhoneDigits(parsedPhone.nationalNumber);

    const rawWa = privateContact?.whatsapp_e164 ?? '';
    if (rawWa) {
      const parsedWa = splitE164Phone(rawWa);
      setWhatsappDialCode(parsedWa.dialCode);
      setWhatsappDigits(parsedWa.nationalNumber);
      setSameAsMobile(
        parsedPhone.nationalNumber.length > 0 &&
          parsedWa.dialCode === parsedPhone.dialCode &&
          parsedWa.nationalNumber === parsedPhone.nationalNumber
      );
    } else {
      setWhatsappDialCode(parsedPhone.dialCode);
      setWhatsappDigits(parsedPhone.nationalNumber);
      setSameAsMobile(true);
    }
  }, [profile, privateContact, user]);

  function handlePhoneDialCodeChange(code: string) {
    setPhoneDialCode(code);
    if (sameAsMobile) setWhatsappDialCode(code);
  }

  function handlePhoneDigitsChange(digits: string) {
    setPhoneDigits(digits);
    if (sameAsMobile) setWhatsappDigits(digits);
  }

  function handleToggleSameAsMobile() {
    setSameAsMobile((prev) => {
      const nextVal = !prev;
      if (nextVal) {
        setWhatsappDialCode(phoneDialCode);
        setWhatsappDigits(phoneDigits);
      }
      return nextVal;
    });
  }

  async function handleSave() {
    setError(null);
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setError(t(lang, 'authRequiredNotice'));
      return;
    }

    const combinedPhone = combineE164Phone(phoneDialCode, phoneDigits);
    const combinedWhatsapp = sameAsMobile
      ? combinedPhone || null
      : combineE164Phone(whatsappDialCode, whatsappDigits) || null;

    const parsed = profileOnboardingSchema.safeParse({
      role,
      full_name: fullName,
      village,
      taluka,
      district,
      preferred_language: lang,
      phone_e164: combinedPhone,
      whatsapp_e164: combinedWhatsapp,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check all required fields.');
      return;
    }

    const persistedRole =
      profile?.role === 'admin' || profile?.role === 'coordinator'
        ? profile.role
        : parsed.data.role;

    setBusy(true);
    const basePayload = {
      id: user.id,
      role: persistedRole,
      full_name: parsed.data.full_name,
      village: parsed.data.village,
      taluka: parsed.data.taluka,
      district: parsed.data.district,
      preferred_language: parsed.data.preferred_language,
    };

    let { error: profileErr } = await supabase.from('profiles').upsert(basePayload);

    // Graceful fallback if SQL migration 0012 (adding 'mr' to preferred_lang enum) hasn't been run yet
    if (profileErr && parsed.data.preferred_language === 'mr') {
      const retry = await supabase.from('profiles').upsert({
        ...basePayload,
        preferred_language: 'en',
      });
      profileErr = retry.error;
    }

    if (profileErr) {
      setBusy(false);
      setError(profileErr.message);
      return;
    }

    const { error: contactErr } = await supabase.from('private_contacts').upsert({
      user_id: user.id,
      phone_e164: parsed.data.phone_e164,
      whatsapp_e164: parsed.data.whatsapp_e164 ?? null,
    });

    if (contactErr) {
      setBusy(false);
      setError(contactErr.message);
      return;
    }

    await refreshProfile();
    setBusy(false);

    // Redirect straight back to the requested destination or home dashboard
    router.replace((safeNext ?? '/(tabs)') as never);
  }

  if (!configured) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <View style={styles.card}>
          <Text style={styles.title}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
          <Text style={styles.subtitle}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <View style={styles.card}>
          <Text style={styles.title}>{t(lang, 'onboardingTitle')}</Text>
          <Text style={styles.subtitle}>{t(lang, 'authRequiredNotice')}</Text>
          <Pressable
            onPress={() =>
              router.replace(
                (safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : '/login') as never
              )
            }
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>{t(lang, 'signIn')}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const effectiveWhatsappDial = sameAsMobile ? phoneDialCode : whatsappDialCode;
  const effectiveWhatsappDigits = sameAsMobile ? phoneDigits : whatsappDigits;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: Math.max(insets.bottom, 24) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Text style={styles.title}>{t(lang, 'onboardingTitle')}</Text>
            <Text style={styles.subtitle}>{t(lang, 'onboardingSubtitle')}</Text>

            {error && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color={colors.statusDanger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Text style={styles.label}>{t(lang, 'languageLabel')}</Text>
            <View style={styles.langRow}>
              {(['en', 'hi', 'mr', 'gu'] as PreferredLanguage[]).map((code) => {
                const active = lang === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setLang(code)}
                    style={[styles.langChip, active && styles.langChipActive]}
                  >
                    <Text style={[styles.langText, active && styles.langTextActive]}>
                      {LANGUAGE_LABELS[code]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {profile?.role !== 'admin' && profile?.role !== 'coordinator' && (
              <>
                <Text style={styles.label}>{t(lang, 'roleLabel')}</Text>
                <View style={styles.roleCol}>
                  {(['farmer', 'owner'] as const).map((option) => {
                    const active = role === option;
                    return (
                      <Pressable
                        key={option}
                        onPress={() => setRole(option)}
                        style={[styles.roleBtn, active && styles.roleBtnActive]}
                      >
                        <Text style={[styles.roleBtnText, active && styles.roleBtnTextActive]}>
                          {option === 'farmer'
                            ? t(lang, 'roleFarmer')
                            : t(lang, 'roleOwner')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <Text style={styles.label}>{t(lang, 'fullNameLabel')}</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              placeholder="Rameshbhai Patel"
              placeholderTextColor={colors.sage600}
              style={styles.input}
            />

            <Text style={styles.label}>{t(lang, 'villageLabel')}</Text>
            <TextInput
              value={village}
              onChangeText={setVillage}
              placeholder="e.g. Baramati, Niphad, Dewas"
              placeholderTextColor={colors.sage600}
              style={styles.input}
            />

            <Text style={styles.label}>{t(lang, 'talukaLabel')}</Text>
            <TextInput
              value={taluka}
              onChangeText={setTaluka}
              placeholder="e.g. Pune, Nashik, Indore"
              placeholderTextColor={colors.sage600}
              style={styles.input}
            />

            <Text style={styles.label}>{t(lang, 'districtLabel')}</Text>
            <TextInput
              value={district}
              onChangeText={setDistrict}
              placeholder="Rajkot"
              placeholderTextColor={colors.sage600}
              style={styles.input}
            />

            <Text style={styles.label}>{t(lang, 'phoneLabel')}</Text>
            <CountryCodePhoneInput
              dialCode={phoneDialCode}
              onDialCodeChange={handlePhoneDialCodeChange}
              nationalNumber={phoneDigits}
              onNationalNumberChange={handlePhoneDigitsChange}
              placeholder={t(lang, 'phonePlaceholder')}
              modalTitle={t(lang, 'selectCountryCode')}
            />

            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: sameAsMobile }}
              onPress={handleToggleSameAsMobile}
              style={styles.checkboxRow}
            >
              <View style={[styles.checkboxBox, sameAsMobile && styles.checkboxBoxChecked]}>
                {sameAsMobile && <Ionicons name="checkmark" size={16} color={colors.ivory50} />}
              </View>
              <Text style={styles.checkboxLabel}>{t(lang, 'sameAsMobileWhatsapp')}</Text>
            </Pressable>

            <Text style={styles.label}>{t(lang, 'whatsappLabel')}</Text>
            <CountryCodePhoneInput
              dialCode={effectiveWhatsappDial}
              onDialCodeChange={setWhatsappDialCode}
              nationalNumber={effectiveWhatsappDigits}
              onNationalNumberChange={setWhatsappDigits}
              placeholder={t(lang, 'phonePlaceholder')}
              disabled={sameAsMobile}
              modalTitle={t(lang, 'selectCountryCode')}
            />

            <Text style={styles.privacyNote}>{t(lang, 'contactPrivacyNote')}</Text>

            <Pressable onPress={handleSave} disabled={busy} style={styles.primaryBtn}>
              {busy ? (
                <ActivityIndicator color={colors.ivory50} />
              ) : (
                <Text style={styles.primaryBtnText}>{t(lang, 'saveProfile')}</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory50 },
  scroll: { padding: 16 },
  card: {
    backgroundColor: colors.ivory100,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.sage200,
    padding: 18,
    gap: 12,
  },
  title: { fontSize: 22, fontWeight: '700', color: colors.forest900 },
  subtitle: { fontSize: 15, color: colors.sage600, lineHeight: 22 },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink900, marginTop: 4 },
  input: {
    minHeight: 50,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory50,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.ink900,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.forest700,
    backgroundColor: colors.ivory50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: {
    backgroundColor: colors.forest700,
    borderColor: colors.forest700,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.forest900,
  },
  langRow: { flexDirection: 'row', gap: 8 },
  langChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langChipActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  langText: { fontSize: 14, fontWeight: '600', color: colors.forest900 },
  langTextActive: { color: colors.ivory50 },
  roleCol: { gap: 8 },
  roleBtn: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory50,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  roleBtnActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  roleBtnText: { fontSize: 15, fontWeight: '600', color: colors.ink900 },
  roleBtnTextActive: { color: colors.ivory50 },
  privacyNote: { fontSize: 13, color: colors.sage600, lineHeight: 20, marginTop: 4 },
  primaryBtn: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: colors.forest700,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: colors.ivory50 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#FDECEC',
    borderWidth: 1,
    borderColor: colors.statusDanger,
  },
  errorText: { flex: 1, color: colors.statusDanger, fontSize: 14, fontWeight: '600' },
});
