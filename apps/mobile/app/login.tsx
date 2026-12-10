import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { LANGUAGE_LABELS, t, type PreferredLanguage } from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';
import { getSupabaseClient } from '../src/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

const LANGUAGES: readonly PreferredLanguage[] = ['gu', 'hi', 'en'];
const GOOGLE_REDIRECT_URL = 'khetrio://login';

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { configured, lang, setLang, refreshProfile } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>(
    params.mode === 'signup' ? 'signup' : 'signin'
  );
  const [signInMethod, setSignInMethod] = useState<'email' | 'otp'>('email');

  // Sign In / Sign Up state
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'farmer' | 'owner'>('farmer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const routeAfterAuth = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      router.replace('/(tabs)');
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.replace('/onboarding');
      return;
    }
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();

    await refreshProfile();
    if (!profile) {
      router.replace('/onboarding');
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleSendOtp = async () => {
    const supabase = getSupabaseClient();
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

  const handleVerifyOtp = async () => {
    const supabase = getSupabaseClient();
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
    await routeAfterAuth();
  };

  const handleEmailSignIn = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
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

  const handleEmailSignUp = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setError(null);
    setNotice(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address.');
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
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: trimmedName,
          role,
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
      await refreshProfile();
      router.replace('/onboarding');
      return;
    }

    setNotice(
      'Account created! Please check your email inbox to confirm your address, then sign in.'
    );
    setMode('signin');
    setSignInMethod('email');
    setPassword('');
    setConfirmPassword('');
  };

  const handleGoogleSignIn = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: GOOGLE_REDIRECT_URL,
          skipBrowserRedirect: true,
        },
      });
      if (oauthError || !data.url) throw oauthError ?? new Error('OAuth URL unavailable');

      const result = await WebBrowser.openAuthSessionAsync(data.url, GOOGLE_REDIRECT_URL);
      if (result.type !== 'success' || !result.url) {
        setBusy(false);
        return;
      }

      const parsed = Linking.parse(result.url);
      const code = parsed.queryParams?.code;
      if (typeof code === 'string') {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
      } else {
        const hashPart = result.url.split('#')[1] ?? '';
        const hashMap: Record<string, string> = {};
        for (const pair of hashPart.split('&')) {
          const [rawKey, rawVal] = pair.split('=');
          if (rawKey && rawVal) {
            hashMap[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal);
          }
        }
        const accessToken = hashMap.access_token;
        const refreshToken = hashMap.refresh_token;
        if (!accessToken || !refreshToken) {
          throw new Error('Authorization code unavailable');
        }
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (sessionError) throw sessionError;
      }

      await routeAfterAuth();
    } catch {
      setError(t(lang, 'googleSignInError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: mode === 'signup' ? 'Create Account' : t(lang, 'signIn') }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.langRow}>
          {LANGUAGES.map((item) => {
            const active = item === lang;
            return (
              <Pressable
                key={item}
                onPress={() => setLang(item)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.langChip, active && styles.langChipActive]}
              >
                <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                  {LANGUAGE_LABELS[item]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {!configured ? (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        ) : (
          <View style={styles.card}>
            {/* Top Mode Switcher: Sign In vs Create Account */}
            <View style={styles.tabRow}>
              <Pressable
                onPress={() => {
                  setMode('signin');
                  setError(null);
                  setNotice(null);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === 'signin' }}
                style={[styles.tabButton, mode === 'signin' && styles.tabButtonActive]}
              >
                <Text style={[styles.tabText, mode === 'signin' && styles.tabTextActive]}>
                  {t(lang, 'signIn')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMode('signup');
                  setError(null);
                  setNotice(null);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === 'signup' }}
                style={[styles.tabButton, mode === 'signup' && styles.tabButtonActive]}
              >
                <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>
                  Create Account
                </Text>
              </Pressable>
            </View>

            {error && <Text style={styles.errorText}>{error}</Text>}
            {notice && <Text style={styles.noticeText}>{notice}</Text>}

            {/* Continue with Google */}
            <Pressable
              disabled={busy}
              onPress={() => void handleGoogleSignIn()}
              accessibilityRole="button"
              style={styles.googleButton}
            >
              <Ionicons name="logo-google" size={20} color={colors.forest900} />
              <Text style={styles.googleButtonText}>{t(lang, 'continueWithGoogle')}</Text>
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.helperText}>
                {lang === 'gu' ? 'અથવા' : lang === 'hi' ? 'या' : 'or'}
              </Text>
              <View style={styles.dividerLine} />
            </View>

            {mode === 'signup' ? (
              <View style={styles.formGap}>
                <Text style={styles.label}>{t(lang, 'fullNameLabel')}</Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Your full name"
                  autoCapitalize="words"
                  style={styles.input}
                />

                <Text style={styles.label}>{t(lang, 'roleLabel')}</Text>
                <View style={styles.tabRow}>
                  {(['farmer', 'owner'] as const).map((option) => {
                    const selected = role === option;
                    return (
                      <Pressable
                        key={option}
                        onPress={() => setRole(option)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        style={[styles.roleChip, selected && styles.roleChipActive]}
                      >
                        <Text style={[styles.roleChipText, selected && styles.roleChipTextActive]}>
                          {option === 'farmer' ? t(lang, 'roleFarmer') : t(lang, 'roleOwner')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.label}>{t(lang, 'emailLabel')}</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={styles.input}
                />

                <Text style={styles.label}>{t(lang, 'passwordLabel')}</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Minimum 8 characters"
                  secureTextEntry
                  style={styles.input}
                />

                <Text style={styles.label}>Confirm Password</Text>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter password"
                  secureTextEntry
                  style={styles.input}
                />

                <Pressable
                  disabled={busy}
                  onPress={() => void handleEmailSignUp()}
                  accessibilityRole="button"
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>
                    {busy ? 'Creating Account…' : 'Create Account'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.formGap}>
                <View style={styles.subTabRow}>
                  <Pressable
                    onPress={() => {
                      setSignInMethod('email');
                      setError(null);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: signInMethod === 'email' }}
                    style={[styles.subTabBtn, signInMethod === 'email' && styles.subTabBtnActive]}
                  >
                    <Text
                      style={[
                        styles.subTabText,
                        signInMethod === 'email' && styles.subTabTextActive,
                      ]}
                    >
                      Email &amp; Password
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setSignInMethod('otp');
                      setError(null);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: signInMethod === 'otp' }}
                    style={[styles.subTabBtn, signInMethod === 'otp' && styles.subTabBtnActive]}
                  >
                    <Text
                      style={[
                        styles.subTabText,
                        signInMethod === 'otp' && styles.subTabTextActive,
                      ]}
                    >
                      {t(lang, 'phoneOtpTab')}
                    </Text>
                  </Pressable>
                </View>

                {signInMethod === 'otp' ? (
                  <View style={styles.formGap}>
                    <Text style={styles.label}>{t(lang, 'phoneLabel')}</Text>
                    <TextInput
                      value={phone}
                      onChangeText={setPhone}
                      placeholder={t(lang, 'phonePlaceholder')}
                      keyboardType="phone-pad"
                      autoCapitalize="none"
                      style={styles.input}
                    />
                    <Pressable
                      disabled={busy}
                      onPress={() => void handleSendOtp()}
                      accessibilityRole="button"
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>{t(lang, 'sendOtp')}</Text>
                    </Pressable>

                    {otpSent && (
                      <>
                        <Text style={styles.label}>{t(lang, 'otpLabel')}</Text>
                        <TextInput
                          value={otp}
                          onChangeText={setOtp}
                          placeholder="123456"
                          keyboardType="number-pad"
                          style={styles.input}
                        />
                        <Pressable
                          disabled={busy}
                          onPress={() => void handleVerifyOtp()}
                          accessibilityRole="button"
                          style={styles.primaryButton}
                        >
                          <Text style={styles.primaryButtonText}>{t(lang, 'verifyOtp')}</Text>
                        </Pressable>
                      </>
                    )}
                  </View>
                ) : (
                  <View style={styles.formGap}>
                    <Text style={styles.label}>{t(lang, 'emailLabel')}</Text>
                    <TextInput
                      value={email}
                      onChangeText={setEmail}
                      placeholder="you@example.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      style={styles.input}
                    />

                    <Text style={styles.label}>{t(lang, 'passwordLabel')}</Text>
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Enter password"
                      secureTextEntry
                      style={styles.input}
                    />

                    <Pressable
                      disabled={busy}
                      onPress={() => void handleEmailSignIn()}
                      accessibilityRole="button"
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>{t(lang, 'signInWithEmail')}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.lg },
  langRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  langChip: {
    minHeight: touchTargets.mobileMinDp,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory100,
  },
  langChipActive: { backgroundColor: colors.gold500, borderColor: colors.gold500 },
  langChipText: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '600' },
  langChipTextActive: { color: colors.ink900 },
  warningCard: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  warningTitle: { color: colors.statusWarning, fontSize: typography.cardTitlePx, fontWeight: '700' },
  warningBody: { color: colors.statusWarning, fontSize: typography.bodyMinPx },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  tabRow: { flexDirection: 'row', gap: spacing.sm },
  tabButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.forest700,
    backgroundColor: colors.ivory50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabButtonActive: { backgroundColor: colors.forest700 },
  tabText: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  tabTextActive: { color: colors.ivory50 },
  subTabRow: { flexDirection: 'row', gap: spacing.xs },
  subTabBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subTabBtnActive: { backgroundColor: colors.gold100, borderColor: colors.gold500 },
  subTabText: { color: colors.sage600, fontSize: 14, fontWeight: '600' },
  subTabTextActive: { color: colors.ink900, fontWeight: '700' },
  roleChip: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory50,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  roleChipActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  roleChipText: { color: colors.ink900, fontSize: 15, fontWeight: '600' },
  roleChipTextActive: { color: colors.ivory50, fontWeight: '700' },
  formGap: { gap: spacing.sm },
  label: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '600' },
  helperText: { color: colors.sage600, fontSize: typography.captionMinPx },
  input: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory50,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.bodyMinPx,
    color: colors.ink900,
  },
  primaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  primaryButtonText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '700' },
  googleButton: {
    minHeight: touchTargets.mobileMinDp,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.forest700,
    backgroundColor: colors.ivory50,
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  googleButtonText: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dividerLine: { height: 1, flex: 1, backgroundColor: colors.sage200 },
  errorText: {
    backgroundColor: colors.statusDangerBg,
    color: colors.statusDanger,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
  noticeText: {
    backgroundColor: colors.statusSuccessBg,
    color: colors.statusSuccess,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
});
