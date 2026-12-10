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
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  DEMO_BOOKINGS,
  DEMO_EQUIPMENT_CATALOG,
  computeFairRateComparison,
  computeOwnerReliability,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  t,
  type AvailabilityBlock,
  type Equipment,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import {
  fetchMobileSavedEquipmentIds,
  toggleMobileSavedEquipmentId,
} from '../../src/lib/saved-equipment';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function EquipmentDetailScreen() {
  const { id, date, start, end } = useLocalSearchParams<{
    id: string;
    date?: string;
    start?: string;
    end?: string;
  }>();
  const router = useRouter();
  const { lang, configured } = useAuth();
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [blocks, setBlocks] = useState<AvailabilityBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [usingDemoData, setUsingDemoData] = useState(!configured);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (id) {
      void fetchMobileSavedEquipmentIds().then(({ ids }) => {
        setSaved(ids.includes(id));
      });
    }

    const supabase = getSupabaseClient();
    const fallback = DEMO_EQUIPMENT_CATALOG.find((item) => item.id === id);

    if (!supabase || !id) {
      if (fallback) {
        setEquipment({
          ...fallback,
          is_active: true,
          created_at: '2026-12-01T10:00:00Z',
          updated_at: '2026-12-10T05:00:00Z',
        });
      }
      setUsingDemoData(true);
      setLoading(false);
      return;
    }

    Promise.all([
      supabase.from('equipment').select('*').eq('id', id).maybeSingle(),
      supabase.from('availability_blocks').select('*').eq('equipment_id', id).limit(5),
    ])
      .then(([eqRes, blkRes]) => {
        if (eqRes.data) {
          setEquipment(eqRes.data as Equipment);
          setBlocks((blkRes.data as AvailabilityBlock[]) ?? []);
          setUsingDemoData(false);
        } else if (fallback) {
          setEquipment({
            ...fallback,
            is_active: true,
            created_at: '2026-12-01T10:00:00Z',
            updated_at: '2026-12-10T05:00:00Z',
          });
          setUsingDemoData(true);
        }
        if (eqRes.error) setError(eqRes.error.message);
        setLoading(false);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : 'Could not load this machine.');
        if (fallback) {
          setEquipment({
            ...fallback,
            is_active: true,
            created_at: '2026-12-01T10:00:00Z',
            updated_at: '2026-12-10T05:00:00Z',
          });
          setUsingDemoData(true);
        }
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Stack.Screen options={{ title: t(lang, 'viewDetails') }} />
        <View style={styles.container}>
          <View style={styles.loadingCard}>
            <Text style={styles.bodyText}>{t(lang, 'searchLoading')}</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!equipment) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Stack.Screen options={{ title: t(lang, 'viewDetails') }} />
        <View style={styles.container}>
          <Text style={styles.bodyText}>{error ?? t(lang, 'equipmentNotFound')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const pulse = getAvailabilityPulseStatus(equipment.availability_confirmed_at);
  const fairRate = computeFairRateComparison(equipment, DEMO_EQUIPMENT_CATALOG);
  const reliability = computeOwnerReliability(equipment.owner_id, DEMO_BOOKINGS);

  const handleToggleSave = async () => {
    const res = await toggleMobileSavedEquipmentId(equipment.id, saved);
    setSaved(res.saved);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: equipment.title }} />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.heroBox}>
          <Text style={styles.heroTitle}>{equipment.title}</Text>
          <Text style={styles.heroSub}>
            {equipment.brand_model}
            {equipment.horsepower ? ` · ${equipment.horsepower} HP` : ''}
          </Text>
          <Text style={styles.heroSub}>
            {equipment.village}, {equipment.taluka}, {equipment.district}
          </Text>
          <Pressable
            onPress={() => void handleToggleSave()}
            accessibilityRole="button"
            style={[styles.saveChip, saved && styles.saveChipActive]}
          >
            <Ionicons
              name={saved ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={saved ? colors.ink900 : colors.ivory50}
            />
            <Text style={[styles.saveChipText, saved && styles.saveChipTextActive]}>
              {saved ? t(lang, 'savedEquipment') : t(lang, 'saveEquipment')}
            </Text>
          </Pressable>
        </View>

        {usingDemoData && (
          <View style={styles.demoBanner}>
            <Text style={styles.demoBannerText}>{t(lang, 'demoDataBanner')}</Text>
          </View>
        )}
        {error && <Text style={styles.errorText}>{error}</Text>}

        <View style={styles.card}>
          <Text style={styles.badgeText}>
            {equipment.equipment_verified_at
              ? t(lang, 'verifiedBadge')
              : t(lang, 'pendingVerificationBadge')}
          </Text>
          <Text style={styles.pulseText}>
            {pulse.status === 'fresh' ? t(lang, 'pulseFresh') : t(lang, 'pulseRecent')}
          </Text>
          <Text style={styles.priceText}>
            Hourly: {formatPaiseToInr(equipment.hourly_rate_paise)} · Per-Acre:{' '}
            {formatPaiseToInr(equipment.per_acre_rate_paise)}
          </Text>
          <Text style={styles.bodyText}>
            {t(lang, 'deliveryFeeLabel')}: {formatPaiseToInr(equipment.delivery_fee_paise)}
          </Text>
          <Text style={styles.bodyText}>
            {equipment.operator_included ? t(lang, 'operatorIncluded') : 'No Operator'} ·{' '}
            {equipment.fuel_included ? t(lang, 'fuelIncluded') : t(lang, 'fuelExtra')}
          </Text>
        </View>

        {fairRate && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t(lang, 'fairRateTitle')}</Text>
            <Text style={styles.badgeText}>
              {fairRate.badge === 'below_avg'
                ? t(lang, 'fairRateBelow')
                : fairRate.badge === 'above_avg'
                  ? t(lang, 'fairRateAbove')
                  : t(lang, 'fairRateAtMarket')}{' '}
              ({fairRate.deltaPercent > 0 ? '+' : ''}
              {fairRate.deltaPercent}%) · {t(lang, 'fairRatePeerMedian')}:{' '}
              {formatPaiseToInr(fairRate.peerMedianPaise)}
            </Text>
            <Text style={styles.captionText}>{fairRate.disclaimer}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(lang, 'reliabilityTitle')}</Text>
          {reliability.isNewListing ? (
            <Text style={styles.captionText}>{t(lang, 'reliabilityNewListing')}</Text>
          ) : (
            <Text style={styles.bodyText}>
              {reliability.label}
              {reliability.acceptanceRatePercent !== null
                ? ` · ${t(lang, 'reliabilityAcceptance')}: ${reliability.acceptanceRatePercent}%`
                : ''}
            </Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(lang, 'upcomingBlocksTitle')}</Text>
          {blocks.length === 0 ? (
            <Text style={styles.captionText}>{t(lang, 'noUpcomingBlocks')}</Text>
          ) : (
            blocks.map((b) => (
              <Text key={b.id} style={styles.captionText}>
                {b.reason}: {b.time_range}
              </Text>
            ))
          )}
        </View>

        <View style={styles.privacyBanner}>
          <Ionicons name="lock-closed" size={18} color={colors.forest900} />
          <Text style={styles.privacyText}>{t(lang, 'contactLockedNotice')}</Text>
        </View>

        <Pressable
          onPress={() =>
            router.push(
              `/book/${equipment.id}?date=${encodeURIComponent(Array.isArray(date) ? (date[0] ?? '') : (date ?? ''))}&start=${encodeURIComponent(Array.isArray(start) ? (start[0] ?? '') : (start ?? ''))}&end=${encodeURIComponent(Array.isArray(end) ? (end[0] ?? '') : (end ?? ''))}`
            )
          }
          accessibilityRole="button"
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>{t(lang, 'requestBooking')}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md },
  loadingCard: {
    minHeight: 120,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.ivory100,
    borderWidth: 1,
    borderColor: colors.sage200,
    borderRadius: radii.lg,
  },
  demoBanner: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  demoBannerText: {
    color: colors.statusWarning,
    fontSize: typography.bodyMinPx,
    fontWeight: '700',
  },
  errorText: { color: colors.statusWarning, fontSize: typography.bodyMinPx },
  heroBox: {
    backgroundColor: colors.forest900,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  heroTitle: { color: colors.ivory50, fontSize: typography.displayMobilePx, fontWeight: '700' },
  heroSub: { color: colors.sage200, fontSize: typography.bodyMinPx },
  saveChip: {
    marginTop: spacing.sm,
    minHeight: touchTargets.mobileMinDp,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage200,
    paddingHorizontal: spacing.md,
  },
  saveChipActive: { backgroundColor: colors.gold500, borderColor: colors.gold500 },
  saveChipText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '700' },
  saveChipTextActive: { color: colors.ink900 },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  badgeText: { color: colors.statusSuccess, fontSize: typography.captionMinPx, fontWeight: '700' },
  pulseText: { color: colors.forest700, fontSize: typography.captionMinPx, fontWeight: '600' },
  priceText: {
    color: colors.ink900,
    fontSize: typography.cardTitlePx,
    fontWeight: '700',
    marginTop: spacing.xs,
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  captionText: { color: colors.sage600, fontSize: typography.captionMinPx },
  privacyBanner: {
    backgroundColor: colors.gold100,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  privacyText: {
    flex: 1,
    color: colors.ink900,
    fontSize: typography.captionMinPx,
    fontWeight: '600',
  },
  primaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryButtonText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '700' },
});
