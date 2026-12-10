import { useEffect, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { profileOnboardingSchema, t } from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';
import { getSupabaseClient } from '../src/lib/supabase';

export default function OnboardingScreen() {
  const router = useRouter();
  const { configured, user, profile, privateContact, lang, refreshProfile } = useAuth();

  const [role, setRole] = useState<'farmer' | 'owner'>('farmer');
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
    if (profile) {
      if (profile.role === 'farmer' || profile.role === 'owner') {
        setRole(profile.role);
      }
      setFullName(profile.full_name ?? '');
      setVillage(profile.village ?? '');
      setTaluka(profile.taluka ?? '');
      setDistrict(profile.district ?? 'Rajkot');
    } else if (user) {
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
    if (privateContact) {
      setPhoneE164(privateContact.phone_e164 ?? '');
      setWhatsappE164(privateContact.whatsapp_e164 ?? '');
    } else if (user?.phone) {
      setPhoneE164(user.phone);
    }
  }, [profile, privateContact, user]);

  const handleSave = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;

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
      id: user.id,
      role: parsed.data.role,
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
      user_id: user.id,
      phone_e164: parsed.data.phone_e164,
      whatsapp_e164: parsed.data.whatsapp_e164 ?? null,
    });

    setBusy(false);

    if (contactError) {
      setError(contactError.message);
      return;
    }

    await refreshProfile();
    setSuccess(t(lang, 'profileSaved'));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: t(lang, 'onboardingTitle') }} />
      <ScrollView contentContainerStyle={styles.container}>
        {!configured ? (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        ) : !user ? (
          <View style={styles.card}>
            <Text style={styles.bodyText}>{t(lang, 'authRequiredNotice')}</Text>
            <Pressable
              onPress={() => router.replace('/login')}
              accessibilityRole="button"
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t(lang, 'signIn')}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            {error && <Text style={styles.errorText}>{error}</Text>}
            {success && <Text style={styles.successText}>{success}</Text>}

            <Text style={styles.label}>{t(lang, 'roleLabel')}</Text>
            <View style={styles.roleRow}>
              {(['farmer', 'owner'] as const).map((option) => {
                const selected = role === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => setRole(option)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.roleCard, selected && styles.roleCardSelected]}
                  >
                    <Text style={[styles.roleText, selected && styles.roleTextSelected]}>
                      {option === 'farmer' ? t(lang, 'roleFarmer') : t(lang, 'roleOwner')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>{t(lang, 'fullNameLabel')}</Text>
            <TextInput value={fullName} onChangeText={setFullName} style={styles.input} />

            <Text style={styles.label}>{t(lang, 'villageLabel')}</Text>
            <TextInput value={village} onChangeText={setVillage} style={styles.input} />

            <Text style={styles.label}>{t(lang, 'talukaLabel')}</Text>
            <TextInput value={taluka} onChangeText={setTaluka} style={styles.input} />

            <Text style={styles.label}>{t(lang, 'districtLabel')}</Text>
            <TextInput value={district} onChangeText={setDistrict} style={styles.input} />

            <Text style={styles.label}>{t(lang, 'phoneLabel')}</Text>
            <TextInput
              value={phoneE164}
              onChangeText={setPhoneE164}
              placeholder="+91XXXXXXXXXX"
              keyboardType="phone-pad"
              autoCapitalize="none"
              style={styles.input}
            />

            <Text style={styles.label}>{t(lang, 'whatsappLabel')}</Text>
            <TextInput
              value={whatsappE164}
              onChangeText={setWhatsappE164}
              placeholder="+91XXXXXXXXXX"
              keyboardType="phone-pad"
              autoCapitalize="none"
              style={styles.input}
            />

            <Text style={styles.privacyNote}>{t(lang, 'contactPrivacyNote')}</Text>

            <Pressable
              disabled={busy}
              onPress={handleSave}
              accessibilityRole="button"
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>
                {busy ? t(lang, 'saving') : t(lang, 'saveProfile')}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.lg },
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
    gap: spacing.sm,
  },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  label: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '600', marginTop: spacing.xs },
  roleRow: { gap: spacing.sm },
  roleCard: {
    minHeight: touchTargets.mobileMinDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory50,
    padding: spacing.md,
    justifyContent: 'center',
  },
  roleCardSelected: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  roleText: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '600' },
  roleTextSelected: { color: colors.ivory50 },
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
  privacyNote: {
    color: colors.sage600,
    fontSize: typography.captionMinPx,
    marginTop: spacing.xs,
  },
  primaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  primaryButtonText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '700' },
  errorText: {
    backgroundColor: colors.statusDangerBg,
    color: colors.statusDanger,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
  successText: {
    backgroundColor: colors.statusSuccessBg,
    color: colors.statusSuccess,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
});

