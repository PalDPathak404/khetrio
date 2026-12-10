import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  FARMWORK_OPERATIONS,
  LANGUAGE_LABELS,
  formatPaiseToInr,
  t,
  type BookingWithEquipment,
  type FarmWorkOperation,
  type PreferredLanguage,
  type TranslationKey,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import { getSupabaseClient } from '../../src/lib/supabase';

const LANGUAGES: readonly PreferredLanguage[] = ['gu', 'hi', 'en'];

const WORK_ICONS: Record<FarmWorkOperation, keyof typeof Ionicons.glyphMap> = {
  ploughing: 'construct-outline',
  rotavation: 'sync-circle-outline',
  sowing: 'leaf-outline',
  spraying: 'water-outline',
  harvesting: 'sunny-outline',
  haulage: 'car-outline',
  leveling: 'layers-outline',
};

const WORK_LABEL_KEYS: Record<FarmWorkOperation, TranslationKey> = {
  ploughing: 'opPloughing',
  rotavation: 'opRotavation',
  sowing: 'opSowing',
  spraying: 'opSpraying',
  harvesting: 'opHarvesting',
  haulage: 'opHaulage',
  leveling: 'opLeveling',
};

export default function HomeTabScreen() {
  const router = useRouter();
  const { lang, setLang, user, profile, toggleRole } = useAuth();
  const [roleBusy, setRoleBusy] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [activePass, setActivePass] = useState<BookingWithEquipment | null>(null);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setActivePass(null);
      return;
    }

    let mounted = true;
    void supabase
      .from('bookings')
      .select('*, equipment(id, title, category, village, brand_model)')
      .eq('farmer_id', user.id)
      .in('status', ['accepted', 'in_progress'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (mounted) {
          setActivePass((data as BookingWithEquipment | null) ?? null);
        }
      });

    return () => {
      mounted = false;
    };
  }, [user]);

  const handleToggleRole = async () => {
    setRoleBusy(true);
    setRoleError(null);
    const err = await toggleRole();
    setRoleBusy(false);
    if (err) setRoleError(err);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* Deep Forest Hero */}
        <View style={styles.hero}>
          <View style={styles.heroTopRow}>
            <Text style={styles.eyebrow}>{t(lang, 'homeEyebrow')}</Text>
            {user && profile && (profile.role === 'farmer' || profile.role === 'owner') ? (
              <Pressable
                disabled={roleBusy}
                onPress={() => void handleToggleRole()}
                accessibilityRole="button"
                style={styles.rolePill}
              >
                <Ionicons name="swap-horizontal" size={16} color={colors.ink900} />
                <Text style={styles.rolePillText}>
                  {profile.role === 'owner' ? t(lang, 'roleOwner') : t(lang, 'roleFarmer')}
                </Text>
              </Pressable>
            ) : !user ? (
              <Pressable
                onPress={() => router.push('/login')}
                accessibilityRole="button"
                style={styles.rolePill}
              >
                <Ionicons name="log-in-outline" size={16} color={colors.ink900} />
                <Text style={styles.rolePillText}>{t(lang, 'signIn')}</Text>
              </Pressable>
            ) : null}
          </View>

          <Text style={styles.heroTitle}>{t(lang, 'homeHeading')}</Text>
          <Text style={styles.heroSubtitle}>{t(lang, 'homeIntro')}</Text>

          {/* Language Switcher */}
          <View style={styles.langRow}>
            {LANGUAGES.map((code) => {
              const active = code === lang;
              return (
                <Pressable
                  key={code}
                  onPress={() => setLang(code)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.langChip, active && styles.langChipActive]}
                >
                  <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                    {LANGUAGE_LABELS[code]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 56dp Voice Search Shortcut */}
          <Pressable
            onPress={() => router.push('/(tabs)/explore?voice=1')}
            accessibilityRole="button"
            style={styles.voiceShortcut}
          >
            <Ionicons name="mic" size={24} color={colors.ink900} />
            <Text style={styles.voiceShortcutText}>{t(lang, 'voiceMicStart')}</Text>
          </Pressable>
        </View>

        {roleError && <Text style={styles.errorText}>{roleError}</Text>}

        {/* Active Rental Pass Quick Card (Real Booking Only) */}
        {activePass && (
          <Pressable
            onPress={() => router.push('/(tabs)/bookings')}
            accessibilityRole="button"
            style={styles.passCard}
          >
            <View style={styles.passHeader}>
              <View style={styles.passTitleRow}>
                <Ionicons name="qr-code-outline" size={20} color={colors.gold500} />
                <Text style={styles.passEyebrow}>{t(lang, 'activeRentalPassQuick')}</Text>
              </View>
              <Text style={styles.passCode}>{activePass.booking_code}</Text>
            </View>
            <Text style={styles.passMachine}>{activePass.equipment?.title ?? activePass.work_type}</Text>
            <Text style={styles.passMeta}>
              {activePass.plot_village} · {formatPaiseToInr(activePass.all_in_price_paise)}
            </Text>
          </Pressable>
        )}

        {/* One-Tap FarmWork Quick-Launch Cards */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t(lang, 'farmWorkTitle')}</Text>
          <Pressable onPress={() => router.push('/(tabs)/explore')}>
            <Text style={styles.seeAllText}>{t(lang, 'exploreTitle')}</Text>
          </Pressable>
        </View>

        <View style={styles.workGrid}>
          {FARMWORK_OPERATIONS.map((op) => {
            const iconName = WORK_ICONS[op.id];
            const label = t(lang, WORK_LABEL_KEYS[op.id]);
            return (
              <Pressable
                key={op.id}
                onPress={() => router.push(`/(tabs)/explore?work=${encodeURIComponent(op.id)}`)}
                accessibilityRole="button"
                style={styles.workCard}
              >
                <View style={styles.workIconBox}>
                  <Ionicons name={iconName} size={24} color={colors.forest700} />
                </View>
                <Text style={styles.workLabel} numberOfLines={2}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Quick Navigation */}
        <View style={styles.quickRow}>
          <Pressable
            onPress={() => router.push('/(tabs)/explore')}
            accessibilityRole="button"
            style={styles.primaryCta}
          >
            <Ionicons name="search" size={20} color={colors.ivory50} />
            <Text style={styles.primaryCtaText}>{t(lang, 'exploreTitle')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.lg },
  hero: {
    backgroundColor: colors.forest900,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.gold500,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    flex: 1,
  },
  rolePill: {
    minHeight: 40,
    backgroundColor: colors.gold500,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rolePillText: { color: colors.ink900, fontSize: 14, fontWeight: '700' },
  heroTitle: {
    color: colors.ivory50,
    fontSize: typography.displayMobilePx,
    fontWeight: '800',
    lineHeight: 32,
  },
  heroSubtitle: { color: colors.sage200, fontSize: typography.bodyMinPx, lineHeight: 22 },
  langRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  langChip: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage600,
  },
  langChipActive: { backgroundColor: colors.ivory50, borderColor: colors.ivory50 },
  langChipText: { color: colors.ivory50, fontSize: 15, fontWeight: '700' },
  langChipTextActive: { color: colors.forest900 },
  voiceShortcut: {
    minHeight: 56,
    backgroundColor: colors.gold500,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  voiceShortcutText: { color: colors.ink900, fontSize: 17, fontWeight: '800' },
  errorText: {
    backgroundColor: colors.statusDangerBg,
    color: colors.statusDanger,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
  passCard: {
    backgroundColor: colors.forest900,
    borderColor: colors.gold500,
    borderWidth: 1.5,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  passHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  passTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  passEyebrow: {
    color: colors.gold500,
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  passCode: {
    color: colors.ivory50,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  passMachine: { color: colors.ivory50, fontSize: 18, fontWeight: '700' },
  passMeta: {
    color: colors.sage200,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { color: colors.ink900, fontSize: 19, fontWeight: '800' },
  seeAllText: { color: colors.forest700, fontSize: 16, fontWeight: '700' },
  workGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  workCard: {
    width: '48%',
    minHeight: 96,
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  workIconBox: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.sage200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workLabel: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  quickRow: { gap: spacing.sm },
  primaryCta: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  primaryCtaText: { color: colors.ivory50, fontSize: 17, fontWeight: '700' },
});
