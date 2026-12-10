import { useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  LANGUAGE_LABELS,
  t,
  type PreferredLanguage,
  type UserRole,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';

const LANGUAGES: readonly PreferredLanguage[] = ['gu', 'hi', 'en'];

function roleLabel(lang: PreferredLanguage, role: UserRole): string {
  switch (role) {
    case 'owner':
      return t(lang, 'roleOwner');
    case 'coordinator':
      return t(lang, 'roleCoordinator');
    case 'admin':
      return t(lang, 'roleAdmin');
    default:
      return t(lang, 'roleFarmer');
  }
}

export default function HomeScreen() {
  const router = useRouter();
  const { configured, loading, lang, setLang, user, profile, toggleRole, signOut } = useAuth();
  const [roleError, setRoleError] = useState<string | null>(null);

  const handleToggleRole = async () => {
    setRoleError(null);
    const err = await toggleRole();
    if (err) setRoleError(err);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: t(lang, 'appName') }} />
      <StatusBar style="light" />

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.heroCard}>
          <Text style={styles.title}>{t(lang, 'appName')}</Text>
          <Text style={styles.subtitle}>{t(lang, 'tagline')}</Text>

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
                  <Text style={[styles.langText, active && styles.langTextActive]}>
                    {LANGUAGE_LABELS[item]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {!configured && (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        )}

        <View style={styles.infoCard}>
          <Pressable
            onPress={() => router.push('/explore')}
            accessibilityRole="button"
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>{t(lang, 'exploreTitle')}</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/bookings')}
            accessibilityRole="button"
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>{t(lang, 'myBookingsTitle')}</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/owner-bookings')}
            accessibilityRole="button"
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>{t(lang, 'ownerBookingsTitle')}</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/owner-equipment')}
            accessibilityRole="button"
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>{t(lang, 'ownerEquipmentTitle')}</Text>
          </Pressable>
        </View>

        <View style={styles.infoCard}>
          {loading ? (
            <Text style={styles.bodyText}>Loading...</Text>
          ) : user ? (
            <>
              <Text style={styles.captionText}>{t(lang, 'signedInAs')}</Text>
              <Text style={styles.cardHeading}>
                {profile?.full_name ?? user.phone ?? user.email ?? user.id}
              </Text>
              {profile && (
                <View style={styles.roleBadge}>
                  <Text style={styles.roleBadgeText}>{roleLabel(lang, profile.role)}</Text>
                </View>
              )}

              {roleError && <Text style={styles.errorText}>{roleError}</Text>}

              <Pressable
                onPress={() => router.push('/onboarding')}
                accessibilityRole="button"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>
                  {profile ? t(lang, 'editProfile') : t(lang, 'completeProfile')}
                </Text>
              </Pressable>

              {profile && (profile.role === 'farmer' || profile.role === 'owner') && (
                <Pressable
                  onPress={handleToggleRole}
                  accessibilityRole="button"
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>
                    {profile.role === 'farmer'
                      ? t(lang, 'switchRoleToOwner')
                      : t(lang, 'switchRoleToFarmer')}
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={signOut}
                accessibilityRole="button"
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>{t(lang, 'signOut')}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.bodyText}>{t(lang, 'notSignedIn')}</Text>
              <Pressable
                onPress={() => router.push('/login')}
                accessibilityRole="button"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>{t(lang, 'signIn')}</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/onboarding')}
                accessibilityRole="button"
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>{t(lang, 'onboardingTitle')}</Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.lg },
  heroCard: {
    backgroundColor: colors.forest900,
    borderRadius: radii.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  title: { color: colors.ivory50, fontSize: typography.displayMobilePx, fontWeight: '700' },
  subtitle: { color: colors.sage200, fontSize: typography.bodyMinPx },
  langRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', marginTop: spacing.sm },
  langChip: {
    minHeight: touchTargets.mobileMinDp,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.forest700,
  },
  langChipActive: { backgroundColor: colors.gold500, borderColor: colors.gold500 },
  langText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '600' },
  langTextActive: { color: colors.ink900 },
  warningCard: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  warningTitle: { color: colors.statusWarning, fontSize: typography.cardTitlePx, fontWeight: '700' },
  warningBody: { color: colors.statusWarning, fontSize: typography.bodyMinPx },
  infoCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  captionText: { color: colors.sage600, fontSize: typography.captionMinPx },
  cardHeading: { color: colors.ink900, fontSize: typography.cardTitlePx, fontWeight: '700' },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.gold100,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  roleBadgeText: { color: colors.ink900, fontSize: typography.captionMinPx, fontWeight: '700' },
  primaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  primaryButtonText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '700' },
  secondaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory50,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryButtonText: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '600' },
  errorText: {
    backgroundColor: colors.statusDangerBg,
    color: colors.statusDanger,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
});
