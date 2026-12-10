import { useCallback, useEffect, useState } from 'react';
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
  formatPaiseToInr,
  t,
  type EquipmentListingItem,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import {
  fetchMobileSavedEquipmentIds,
  toggleMobileSavedEquipmentId,
} from '../../src/lib/saved-equipment';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function SavedTabScreen() {
  const router = useRouter();
  const { lang, user, configured } = useAuth();
  const [savedItems, setSavedItems] = useState<EquipmentListingItem[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    const { ids, authenticated } = await fetchMobileSavedEquipmentIds();
    setSavedIds(ids);

    if (!authenticated || ids.length === 0) {
      setSavedItems([]);
      setLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setSavedItems([]);
      setLoading(false);
      return;
    }

    const { data } = await supabase.from('equipment').select('*').in('id', ids);
    const mapped: EquipmentListingItem[] = ((data ?? []) as EquipmentListingItem[]).map((eq) => ({
      ...eq,
      distance_km: eq.distance_km ?? 0,
      is_available_for_window: null,
    }));
    setSavedItems(mapped);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved, user]);

  const handleRemove = async (id: string) => {
    const res = await toggleMobileSavedEquipmentId(id, true, savedIds);
    if (!res.error) {
      setSavedIds(res.ids);
      setSavedItems((prev) => prev.filter((item) => item.id !== id));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.screenTitle}>{t(lang, 'savedTitle')}</Text>
        <Text style={styles.subtitle}>{t(lang, 'savedSubtitle')}</Text>

        {!configured ? (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        ) : !user ? (
          <View style={styles.emptyCard}>
            <Ionicons name="lock-closed-outline" size={36} color={colors.forest700} />
            <Text style={styles.emptyText}>{t(lang, 'authRequiredNotice')}</Text>
            <Pressable
              onPress={() => router.push('/login')}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t(lang, 'signIn')}</Text>
            </Pressable>
          </View>
        ) : loading ? (
          <Text style={styles.bodyText}>{t(lang, 'searchLoading')}</Text>
        ) : savedItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="bookmark-outline" size={36} color={colors.sage600} />
            <Text style={styles.emptyText}>{t(lang, 'savedEmpty')}</Text>
            <Pressable
              onPress={() => router.push('/(tabs)/explore')}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t(lang, 'exploreTitle')}</Text>
            </Pressable>
          </View>
        ) : (
          savedItems.map((item) => (
            <View key={item.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.leftCol}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.captionText}>
                    {item.village}, {item.taluka} · {formatPaiseToInr(item.hourly_rate_paise)}
                    {t(lang, 'perHour')}
                  </Text>
                </View>
                <Pressable
                  onPress={() => void handleRemove(item.id)}
                  accessibilityRole="button"
                  style={styles.iconBtn}
                >
                  <Ionicons name="bookmark" size={22} color={colors.forest700} />
                </Pressable>
              </View>
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => router.push(`/equipment/${item.id}`)}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>{t(lang, 'viewDetails')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push(`/book/${item.id}`)}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{t(lang, 'requestBooking')}</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md },
  screenTitle: { color: colors.forest900, fontSize: 24, fontWeight: '800' },
  subtitle: { color: colors.sage600, fontSize: typography.bodyMinPx },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  warningCard: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  warningTitle: { color: colors.statusWarning, fontSize: 16, fontWeight: '700' },
  warningBody: { color: colors.statusWarning, fontSize: 15 },
  emptyCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyText: { color: colors.sage600, fontSize: typography.bodyMinPx, textAlign: 'center' },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  leftCol: { flex: 1, gap: 2 },
  cardTitle: { color: colors.ink900, fontSize: 18, fontWeight: '800' },
  captionText: { color: colors.sage600, fontSize: 15, fontVariant: ['tabular-nums'] },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.gold500,
    backgroundColor: colors.gold100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  primaryButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  primaryButtonText: { color: colors.ivory50, fontSize: 15, fontWeight: '700' },
  secondaryButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory50,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: { color: colors.ink900, fontSize: 15, fontWeight: '700' },
});
