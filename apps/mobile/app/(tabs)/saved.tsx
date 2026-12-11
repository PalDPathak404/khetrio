import { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  DEMO_EQUIPMENT_CATALOG,
  formatPaiseToInr,
  t,
  type EquipmentListingItem,
  type EquipmentMediaRow,
} from '@khetrio/shared';
import { colors, spacing, touchTargets } from '@khetrio/ui-tokens';
import { MobileEquipmentCardPhoto } from '../../src/components/MobileEquipmentMedia';
import { useAuth } from '../../src/context/AuthContext';
import {
  getCachedEquipmentById,
  rememberEquipmentResults,
} from '../../src/lib/equipment-cache';
import { fetchMobileEquipmentMediaMap } from '../../src/lib/equipment-media';
import {
  fetchMobileSavedEquipmentIds,
  subscribeMobileSavedIds,
  toggleMobileSavedEquipmentId,
} from '../../src/lib/saved-equipment';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function SavedTabScreen() {
  const router = useRouter();
  const { lang, user, configured } = useAuth();
  const [savedItems, setSavedItems] = useState<EquipmentListingItem[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, EquipmentMediaRow[]>>({});
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const hydrateSavedItems = useCallback(async (ids: string[]) => {
    if (ids.length === 0) {
      setSavedItems([]);
      setLoading(false);
      return;
    }

    const byId = new Map<string, EquipmentListingItem>();

    // 1. Hydrate immediately from in-memory equipment cache and demo catalog
    for (const id of ids) {
      const cached = getCachedEquipmentById(id);
      if (cached) {
        byId.set(id, {
          ...cached,
          distance_km: (cached as EquipmentListingItem).distance_km ?? 0,
          is_available_for_window: null,
        });
      } else {
        const demoMatch = DEMO_EQUIPMENT_CATALOG.find((item) => item.id === id);
        if (demoMatch) byId.set(id, demoMatch);
      }
    }

    // 2. Fetch fresh records from Supabase for any IDs available online
    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        const { data } = await supabase.from('equipment').select('*').in('id', ids);
        const rows = (data ?? []) as EquipmentListingItem[];
        rememberEquipmentResults(rows);
        for (const eq of rows) {
          byId.set(eq.id, {
            ...eq,
            distance_km: eq.distance_km ?? 0,
            is_available_for_window: null,
          });
        }
      } catch {
        // Keep cached/fallback records if offline
      }
    }

    const ordered = ids
      .map((id) => byId.get(id))
      .filter((item): item is EquipmentListingItem => Boolean(item));

    setSavedItems(ordered);
    if (ordered.length > 0) {
      void fetchMobileEquipmentMediaMap(ordered.map((item) => item.id)).then((map) =>
        setMediaMap(map)
      );
    } else {
      setMediaMap({});
    }
    setLoading(false);
  }, []);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    const { ids } = await fetchMobileSavedEquipmentIds();
    setSavedIds(ids);
    await hydrateSavedItems(ids);
  }, [hydrateSavedItems]);

  // Refetch every time user switches back to the Saved tab
  useFocusEffect(
    useCallback(() => {
      void loadSaved();
    }, [loadSaved])
  );

  // Also react immediately whenever Save/Unsave happens on any screen
  useEffect(() => {
    const unsubscribe = subscribeMobileSavedIds((nextIds) => {
      setSavedIds(nextIds);
      void hydrateSavedItems(nextIds);
    });
    return unsubscribe;
  }, [hydrateSavedItems]);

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
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>{t(lang, 'savedTitle')}</Text>
          <Text style={styles.subtitle}>
            {savedItems.length > 0
              ? `${savedItems.length} saved ${savedItems.length === 1 ? 'machine' : 'machines'}`
              : t(lang, 'savedSubtitle')}
          </Text>
        </View>

        {!configured && (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        )}

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.forest700} />
            <Text style={styles.captionText}>{t(lang, 'searchLoading')}</Text>
          </View>
        ) : savedItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="bookmark-outline" size={30} color={colors.forest700} />
            </View>
            <Text style={styles.emptyTitle}>No saved machinery yet</Text>
            <Text style={styles.emptyText}>{t(lang, 'savedEmpty')}</Text>
            <View style={styles.emptyBtnStack}>
              <Pressable
                onPress={() => router.push('/(tabs)/explore')}
                style={({ pressed }) => [styles.emptyPrimaryBtn, pressed && styles.pressedScale]}
              >
                <Ionicons name="search" size={18} color={colors.ivory50} />
                <Text style={styles.primaryButtonText}>{t(lang, 'exploreTitle')}</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/(tabs)/explore?view=map')}
                style={({ pressed }) => [styles.emptySecondaryBtn, pressed && styles.pressedScale]}
              >
                <Ionicons name="map-outline" size={18} color={colors.forest900} />
                <Text style={styles.secondaryButtonText}>View Live Map</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          savedItems.map((item) => (
            <View key={item.id} style={styles.card}>
              <MobileEquipmentCardPhoto
                equipmentId={item.id}
                category={item.category}
                title={item.title}
                mediaRows={mediaMap[item.id]}
                height={158}
                onPressCard={() => router.push(`/equipment/${item.id}`)}
              />
              <View style={styles.rowBetween}>
                <View style={styles.leftCol}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.captionText}>
                    {item.village}, {item.taluka}, {item.district}
                  </Text>
                </View>
                <Pressable
                  onPress={() => void handleRemove(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel="Remove saved machine"
                  style={styles.iconBtn}
                >
                  <Ionicons name="bookmark" size={21} color={colors.forest900} />
                </Pressable>
              </View>

              <Text style={styles.priceText}>
                {formatPaiseToInr(
                  item.hourly_rate_paise ?? item.per_acre_rate_paise ?? item.daily_rate_paise
                )}
                <Text style={styles.priceUnit}>
                  {item.hourly_rate_paise
                    ? t(lang, 'perHour')
                    : item.per_acre_rate_paise
                      ? t(lang, 'perAcre')
                      : t(lang, 'perDay')}
                </Text>
              </Text>

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => router.push(`/equipment/${item.id}`)}
                  style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressedScale]}
                >
                  <Text style={styles.secondaryButtonText}>{t(lang, 'viewDetails')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push(`/book/${item.id}`)}
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressedScale]}
                >
                  <Ionicons name="calendar-outline" size={17} color={colors.ivory50} />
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
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  headerBlock: { gap: 2 },
  screenTitle: { color: colors.forest900, fontSize: 24, fontWeight: '800' },
  subtitle: { color: colors.sage600, fontSize: 14, fontWeight: '600' },
  loadingBox: { paddingVertical: 44, alignItems: 'center', gap: 10 },
  warningCard: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: 18,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  warningTitle: { color: colors.statusWarning, fontSize: 16, fontWeight: '700' },
  warningBody: { color: colors.statusWarning, fontSize: 15 },
  emptyCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 20,
    padding: 28,
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.sage200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: colors.ink900, fontSize: 19, fontWeight: '800', textAlign: 'center' },
  emptyText: {
    color: colors.sage600,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  emptyBtnStack: { width: '100%', gap: 10, marginTop: 6 },
  emptyPrimaryBtn: {
    width: '100%',
    minHeight: 50,
    backgroundColor: colors.forest700,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
  },
  emptySecondaryBtn: {
    width: '100%',
    minHeight: 48,
    backgroundColor: colors.ivory50,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
  },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 18,
    padding: spacing.lg,
    gap: spacing.sm,
    elevation: 1,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  leftCol: { flex: 1, gap: 2 },
  cardTitle: { color: colors.ink900, fontSize: 18, fontWeight: '800' },
  captionText: { color: colors.sage600, fontSize: 14, fontVariant: ['tabular-nums'] },
  priceText: {
    color: colors.forest900,
    fontSize: 19,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  priceUnit: { color: colors.sage600, fontSize: 14, fontWeight: '600' },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.gold500,
    backgroundColor: colors.gold100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
  primaryButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  primaryButtonText: { color: colors.ivory50, fontSize: 15, fontWeight: '700' },
  secondaryButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory50,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: { color: colors.ink900, fontSize: 15, fontWeight: '700' },
  pressedScale: { transform: [{ scale: 0.98 }], opacity: 0.92 },
});
