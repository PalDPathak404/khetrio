import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  KHETRIO_APP_META,
  getSharedHealth,
  type BookingStatus,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';

const INITIAL_STATUS: BookingStatus = 'pending';

export default function HomeScreen() {
  const health = getSharedHealth();

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ title: KHETRIO_APP_META.name }} />
      <StatusBar style="light" />

      <View style={styles.heroCard}>
        <Text style={styles.eyebrow}>ANDROID-FIRST FOUNDATION</Text>
        <Text style={styles.title}>{KHETRIO_APP_META.name}</Text>
        <Text style={styles.subtitle}>{KHETRIO_APP_META.tagline}</Text>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.cardHeading}>Workspace &amp; Token Check</Text>
        <Text style={styles.bodyText}>
          Shared: {health.status.toUpperCase()} (v{health.version})
        </Text>
        <Text style={styles.bodyText}>
          Languages: {KHETRIO_APP_META.supportedLanguages.join(' / ')}
        </Text>
        <Text style={styles.bodyText}>Initial Booking State: {INITIAL_STATUS}</Text>
        <Text style={styles.captionText}>
          Min Touch Target: {touchTargets.mobileMinDp}dp
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue in Khetrio"
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.primaryButtonPressed,
          ]}
        >
          <Text style={styles.primaryButtonText}>Ready for Phase 1</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.ivory50,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  heroCard: {
    backgroundColor: colors.forest900,
    borderRadius: radii.lg,
    padding: spacing.xl,
  },
  eyebrow: {
    color: colors.gold500,
    fontSize: typography.captionMinPx,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  title: {
    color: colors.ivory50,
    fontSize: typography.displayMobilePx,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  subtitle: {
    color: colors.sage200,
    fontSize: typography.bodyMinPx,
    marginTop: spacing.xs,
  },
  infoCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  cardHeading: {
    color: colors.ink900,
    fontSize: typography.cardTitlePx,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  bodyText: {
    color: colors.ink900,
    fontSize: typography.bodyMinPx,
  },
  captionText: {
    color: colors.sage600,
    fontSize: typography.captionMinPx,
    marginTop: spacing.xs,
  },
  primaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  primaryButtonPressed: {
    backgroundColor: colors.forest900,
  },
  primaryButtonText: {
    color: colors.ivory50,
    fontSize: typography.bodyMinPx,
    fontWeight: '600',
  },
});

