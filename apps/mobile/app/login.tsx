import { useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  combineE164Phone,
  DEFAULT_DIAL_CODE,
  t,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { CountryCodePhoneInput } from '../src/components/CountryCodePhoneInput';
import { useAuth } from '../src/context/AuthContext';
import { signInWithGoogleMobile } from '../src/lib/google-auth';
import { getSupabaseClient } from '../src/lib/supabase';

function getSafeNextPath(raw: string | string[] | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith('/') || value.startsWith('//')) return null;
  return value;
}

export default function MobileLoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ next?: string }>();
  const safeNext = getSafeNextPath(params.next);
  const { lang, setLang, refreshProfile, configured } = useAuth();

  const [authTab, setAuthTab] = useState<'email' | 'phone'>('email');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [phoneDialCode, setPhoneDialCode] = useState(DEFAULT_DIAL_CODE);
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function routeAfterSignIn(userId: string) {
    const supabase = getSupabaseClient();
    await refreshProfile();
    if (!supabase) {
      router.replace((safeNext ?? '/(tabs)') as never);
      return;
    }
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', userId)
      .maybeSingle();

    if (!existingProfile) {
      const target = safeNext
        ? `/onboarding?next=${encodeURIComponent(safeNext)}`
        : '/onboarding';
      router.replace(target as never);
      return;
    }

    router.replace((safeNext ?? '/(tabs)') as never);
  }

  async function handleGoogleSignIn() {
    setError(null);
    setNotice(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }

    setGoogleBusy(true);
    const result = await signInWithGoogleMobile(supabase);
    setGoogleBusy(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    if (result.cancelled) {
      return;
    }

    const { data: userData } = await supabase.auth.getUser();
    if (userData.user) {
      await routeAfterSignIn(userData.user.id);
    }
  }

  async function handleEmailSubmit() {
    setError(null);
    setNotice(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Enter your email and password.');
      return;
    }

    if (authMode === 'signup') {
      if (fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      setBusy(true);
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: fullName.trim() },
        },
      });
      setBusy(false);

      if (signUpErr) {
        setError(signUpErr.message);
        return;
      }

      if (data.session && data.user) {
        await refreshProfile();
        const target = safeNext
          ? `/onboarding?next=${encodeURIComponent(safeNext)}`
          : '/onboarding';
        router.replace(target as never);
        return;
      }

      setNotice('Account created. Check your email inbox to confirm your account, then sign in.');
      setAuthMode('signin');
      setPassword('');
      setConfirmPassword('');
      return;
    }

    setBusy(true);
    const { data, error: signInErr } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    setBusy(false);

    if (signInErr) {
      setError(signInErr.message);
      return;
    }

    if (data.user) {
      await routeAfterSignIn(data.user.id);
    }
  }

  async function handleSendOtp() {
    setError(null);
    setNotice(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }

    const fullPhone = combineE164Phone(phoneDialCode, phoneDigits);
    if (!/^\+[1-9][0-9]{7,14}$/.test(fullPhone)) {
      setError('Please enter a valid mobile number.');
      return;
    }

    setBusy(true);
    const { error: otpErr } = await supabase.auth.signInWithOtp({ phone: fullPhone });
    setBusy(false);
    if (otpErr) {
      setError(otpErr.message);
      return;
    }
    setOtpSent(true);
    setNotice(t(lang, 'otpSentNotice'));
  }

  async function handleVerifyOtp() {
    setError(null);
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const fullPhone = combineE164Phone(phoneDialCode, phoneDigits);
    setBusy(true);
    const { data, error: verifyErr } = await supabase.auth.verifyOtp({
      phone: fullPhone,
      token: otp.trim(),
      type: 'sms',
    });
    setBusy(false);

    if (verifyErr) {
      setError(verifyErr.message);
      return;
    }

    if (data.user) {
      await routeAfterSignIn(data.user.id);
    }
  }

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
          <View style={styles.langRow}>
            {(['gu', 'hi', 'en'] as PreferredLanguage[]).map((code) => {
              const active = lang === code;
              const label = code === 'gu' ? 'ગુજરાતી' : code === 'hi' ? 'हिन्दी' : 'English';
              return (
                <Pressable
                  key={code}
                  onPress={() => setLang(code)}
                  style={[styles.langChip, active && styles.langChipActive]}
                >
                  <Text style={[styles.langText, active && styles.langTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>
              {authMode === 'signup' ? 'Create Account' : t(lang, 'signIn')}
            </Text>
            <Text style={styles.subtitle}>
              {safeNext
                ? 'Sign in or create an account to continue right where you left off.'
                : authMode === 'signup'
                  ? 'Create a Khetrio account to book nearby machinery or list your own.'
                  : 'Sign in with Google, Email, or Mobile OTP.'}
            </Text>

            {!configured && (
              <View style={styles.warnBox}>
                <Text style={styles.warnTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
                <Text style={styles.warnBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
              </View>
            )}

            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}
            {notice && (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            )}

            <Pressable
              onPress={handleGoogleSignIn}
              disabled={busy || googleBusy || !configured}
              style={styles.googleBtn}
            >
              {googleBusy ? (
                <ActivityIndicator color={colors.forest900} />
              ) : (
                <Text style={styles.googleBtnText}>G  {t(lang, 'continueWithGoogle')}</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.tabRow}>
              <Pressable
                onPress={() => {
                  setAuthTab('email');
                  setError(null);
                }}
                style={[styles.tabBtn, authTab === 'email' && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, authTab === 'email' && styles.tabTextActive]}>
                  {t(lang, 'emailLabel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setAuthTab('phone');
                  setError(null);
                }}
                style={[styles.tabBtn, authTab === 'phone' && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, authTab === 'phone' && styles.tabTextActive]}>
                  {t(lang, 'phoneOtpTab')}
                </Text>
              </Pressable>
            </View>

            {authTab === 'email' ? (
              <View style={styles.form}>
                <View style={styles.modeRow}>
                  <Pressable
                    onPress={() => {
                      setAuthMode('signin');
                      setError(null);
                    }}
                    style={[styles.modeBtn, authMode === 'signin' && styles.modeBtnActive]}
                  >
                    <Text style={[styles.modeText, authMode === 'signin' && styles.modeTextActive]}>
                      {t(lang, 'signIn')}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setAuthMode('signup');
                      setError(null);
                    }}
                    style={[styles.modeBtn, authMode === 'signup' && styles.modeBtnActive]}
                  >
                    <Text style={[styles.modeText, authMode === 'signup' && styles.modeTextActive]}>
                      Create Account
                    </Text>
                  </Pressable>
                </View>

                {authMode === 'signup' && (
                  <>
                    <Text style={styles.label}>{t(lang, 'fullNameLabel')}</Text>
                    <TextInput
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder="Rameshbhai Patel"
                      placeholderTextColor={colors.sage600}
                      style={styles.input}
                    />
                  </>
                )}

                <Text style={styles.label}>{t(lang, 'emailLabel')}</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="name@example.com"
                  placeholderTextColor={colors.sage600}
                  style={styles.input}
                />

                <Text style={styles.label}>{t(lang, 'passwordLabel')}</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder={authMode === 'signup' ? 'At least 6 characters' : '••••••••'}
                  placeholderTextColor={colors.sage600}
                  style={styles.input}
                />

                {authMode === 'signup' && (
                  <>
                    <Text style={styles.label}>Confirm Password</Text>
                    <TextInput
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry
                      placeholder="Re-enter password"
                      placeholderTextColor={colors.sage600}
                      style={styles.input}
                    />
                  </>
                )}

                <Pressable
                  onPress={handleEmailSubmit}
                  disabled={busy || !configured}
                  style={styles.primaryBtn}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.ivory50} />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {authMode === 'signup'
                        ? 'Create Account'
                        : t(lang, 'signInWithEmail')}
                    </Text>
                  )}
                </Pressable>
              </View>
            ) : (
              <View style={styles.form}>
                <Text style={styles.label}>{t(lang, 'phoneLabel')}</Text>
                <CountryCodePhoneInput
                  dialCode={phoneDialCode}
                  onDialCodeChange={setPhoneDialCode}
                  nationalNumber={phoneDigits}
                  onNationalNumberChange={setPhoneDigits}
                  placeholder={t(lang, 'phonePlaceholder')}
                  modalTitle={t(lang, 'selectCountryCode')}
                />
                {otpSent && (
                  <>
                    <Text style={styles.label}>{t(lang, 'otpLabel')}</Text>
                    <TextInput
                      value={otp}
                      onChangeText={setOtp}
                      placeholder="123456"
                      placeholderTextColor={colors.sage600}
                      keyboardType="number-pad"
                      style={styles.input}
                    />
                  </>
                )}
                <Pressable
                  onPress={otpSent ? handleVerifyOtp : handleSendOtp}
                  disabled={busy || !configured}
                  style={styles.primaryBtn}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.ivory50} />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {otpSent ? t(lang, 'verifyOtp') : t(lang, 'sendOtp')}
                    </Text>
                  )}
                </Pressable>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory50 },
  scroll: { padding: 16, gap: 14 },
  langRow: { flexDirection: 'row', gap: 8 },
  langChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langChipActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  langText: { fontSize: 15, fontWeight: '600', color: colors.forest900 },
  langTextActive: { color: colors.ivory50 },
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
  googleBtn: {
    minHeight: 50,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.forest700,
    backgroundColor: colors.ivory50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtnText: { fontSize: 16, fontWeight: '700', color: colors.forest900 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.sage200 },
  dividerText: { fontSize: 12, fontWeight: '600', color: colors.sage600, textTransform: 'uppercase' },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  tabText: { fontSize: 15, fontWeight: '600', color: colors.forest900 },
  tabTextActive: { color: colors.ivory50 },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: colors.ivory50,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage200,
    padding: 3,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeBtnActive: {
    backgroundColor: colors.forest900,
  },
  modeText: { fontSize: 14, fontWeight: '600', color: colors.forest900 },
  modeTextActive: { color: colors.ivory50 },
  form: { gap: 10 },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink900 },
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
  primaryBtn: {
    minHeight: 52,
    borderRadius: 10,
    backgroundColor: colors.forest700,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: colors.ivory50 },
  warnBox: {
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#FFF6E6',
    borderWidth: 1,
    borderColor: colors.gold500,
    gap: 4,
  },
  warnTitle: { fontSize: 15, fontWeight: '700', color: colors.ink900 },
  warnBody: { fontSize: 14, color: colors.ink900 },
  errorBox: {
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#FDECEC',
    borderWidth: 1,
    borderColor: colors.statusDanger,
  },
  errorText: { color: colors.statusDanger, fontSize: 14, fontWeight: '600' },
  noticeBox: {
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#E9F5EE',
    borderWidth: 1,
    borderColor: colors.statusSuccess,
  },
  noticeText: { color: colors.statusSuccess, fontSize: 14, fontWeight: '600' },
});
