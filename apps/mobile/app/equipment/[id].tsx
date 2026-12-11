import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  computeFairRateComparison,
  computeOwnerReliability,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  t,
  type AvailabilityBlock,
  type Booking,
  type Equipment,
  type EquipmentMediaRow,
  type Review,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { MobileEquipmentDetailGallery } from '../../src/components/MobileEquipmentMedia';
import { useAuth } from '../../src/context/AuthContext';
import {
  fetchPublicEquipmentById,
  getCachedEquipmentById,
} from '../../src/lib/equipment-cache';
import {
  fetchMobileEquipmentMediaForId,
  getCachedMobileEquipmentMedia,
} from '../../src/lib/equipment-media';
import {
  fetchMobileSavedEquipmentIds,
  subscribeMobileSavedIds,
  toggleMobileSavedEquipmentId,
} from '../../src/lib/saved-equipment';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function MobileEquipmentDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { lang, user } = useAuth();

  const [equipment, setEquipment] = useState<Equipment | null>(() =>
    id ? getCachedEquipmentById(id) : null
  );
  const [mediaRows, setMediaRows] = useState<EquipmentMediaRow[]>(() =>
    id ? getCachedMobileEquipmentMedia(id) : []
  );
  const [blocks, setBlocks] = useState<AvailabilityBlock[]>([]);
  const [ownerBookings, setOwnerBookings] = useState<Booking[]>([]);
  const [ownerReviews, setOwnerReviews] = useState<Review[]>([]);
  const [peerEquipments, setPeerEquipments] = useState<Equipment[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => !(id && getCachedEquipmentById(id)));

  useEffect(() => {
    void fetchMobileSavedEquipmentIds().then(({ ids }) => setSavedIds(ids));
    return subscribeMobileSavedIds((nextIds) => setSavedIds(nextIds));
  }, [user]);

  const handleToggleSave = async () => {
    if (!equipment) return;
    const currentlySaved = savedIds.includes(equipment.id);
    const optimistic = currentlySaved
      ? savedIds.filter((itemId) => itemId !== equipment.id)
      : [equipment.id, ...savedIds];
    setSavedIds(optimistic);
    const res = await toggleMobileSavedEquipmentId(equipment.id, currentlySaved, savedIds);
    setSavedIds(res.ids);
    setSaveToast(res.saved ? 'Saved to your Saved list' : 'Removed from Saved');
    setTimeout(() => setSaveToast(null), 2200);
  };

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      if (!getCachedEquipmentById(id)) {
        setLoading(true);
      }

      const [eq, fetchedMedia] = await Promise.all([
        fetchPublicEquipmentById(id),
        fetchMobileEquipmentMediaForId(id),
      ]);
      if (!active) return;

      setMediaRows(fetchedMedia);

      if (!eq) {
        setEquipment(null);
        setLoading(false);
        return;
      }

      setEquipment(eq);
      setLoading(false);

      const supabase = getSupabaseClient();
      if (!supabase) return;

      try {
        const [{ data: blockRows }, { data: peerRows }] = await Promise.all([
          supabase.from('availability_blocks').select('*').eq('equipment_id', eq.id),
          supabase
            .from('equipment')
            .select('*')
            .eq('category', eq.category)
            .eq('is_active', true)
            .limit(20),
        ]);

        if (!active) return;
        setBlocks((blockRows as AvailabilityBlock[] | null) ?? []);
        setPeerEquipments((peerRows as Equipment[] | null) ?? []);

        if (user) {
          const [{ data: bRows }, { data: revRows }] = await Promise.all([
            supabase.from('bookings').select('*').eq('owner_id', eq.owner_id),
            supabase.from('reviews').select('*').eq('reviewee_id', eq.owner_id),
          ]);
          if (!active) return;
          setOwnerBookings((bRows as Booking[] | null) ?? []);
          setOwnerReviews((revRows as Review[] | null) ?? []);
        }
      } catch {
        // Optional metadata should never block equipment viewing
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id, user]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: t(lang, 'viewDetails') }} />
        <ActivityIndicator style={{ marginTop: 48 }} size="large" color={colors.forest700} />
      </SafeAreaView>
    );
  }

  if (!equipment) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: t(lang, 'viewDetails') }} />
        <View style={styles.emptyCard}>
          <Ionicons name="alert-circle-outline" size={32} color={colors.sage600} />
          <Text style={styles.emptyText}>{t(lang, 'equipmentNotFound')}</Text>
          <Pressable
            onPress={() => router.replace('/(tabs)/explore')}
            style={styles.backExploreBtn}
          >
            <Text style={styles.backExploreBtnText}>{t(lang, 'exploreTitle')}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const pulse = getAvailabilityPulseStatus(equipment.availability_confirmed_at);
  const pulseLabel =
    pulse.status === 'fresh'
      ? t(lang, 'pulseFresh')
      : pulse.status === 'recent'
        ? t(lang, 'pulseRecent')
        : t(lang, 'pulseStale');

  const fairRate = computeFairRateComparison(equipment, peerEquipments);
  const reliability = computeOwnerReliability(equipment.owner_id, ownerBookings, ownerReviews);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: equipment.title }} />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 24) + 28 },
        ]}
      >
        <MobileEquipmentDetailGallery
          equipmentId={equipment.id}
          category={equipment.category}
          title={equipment.title}
          mediaRows={mediaRows}
        />

        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.kicker}>
                {equipment.category.replace(/_/g, ' ').toUpperCase()} · {equipment.brand_model}
              </Text>
              <Text style={styles.title}>{equipment.title}</Text>
            </View>
            <Pressable
              onPress={() => void handleToggleSave()}
              accessibilityRole="button"
              accessibilityLabel={
                savedIds.includes(equipment.id)
                  ? t(lang, 'savedEquipment')
                  : t(lang, 'saveEquipment')
              }
              style={[
                styles.heroSaveBtn,
                savedIds.includes(equipment.id) && styles.heroSaveBtnActive,
              ]}
            >
              <Ionicons
                name={savedIds.includes(equipment.id) ? 'bookmark' : 'bookmark-outline'}
                size={21}
                color={savedIds.includes(equipment.id) ? colors.ink900 : colors.ivory50}
              />
            </Pressable>
          </View>
          <Text style={styles.location}>
            {equipment.village}, {equipment.taluka}, {equipment.district}
          </Text>

          <View style={styles.badgeRow}>
            {equipment.equipment_verified_at && (
              <Text style={styles.verifiedBadge}>{t(lang, 'verifiedBadge')}</Text>
            )}
            <Text style={styles.pulseBadge}>{pulseLabel}</Text>
          </View>
          {saveToast ? <Text style={styles.saveToastText}>{saveToast}</Text> : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(lang, 'allInPriceTitle')}</Text>
          <View style={styles.priceGrid}>
            {equipment.hourly_rate_paise ? (
              <View style={styles.priceTile}>
                <Text style={styles.priceLabel}>{t(lang, 'perHour')}</Text>
                <Text style={styles.priceValue}>
                  {formatPaiseToInr(equipment.hourly_rate_paise)}
                </Text>
              </View>
            ) : null}
            {equipment.daily_rate_paise ? (
              <View style={styles.priceTile}>
                <Text style={styles.priceLabel}>{t(lang, 'perDay')}</Text>
                <Text style={styles.priceValue}>
                  {formatPaiseToInr(equipment.daily_rate_paise)}
                </Text>
              </View>
            ) : null}
            {equipment.per_acre_rate_paise ? (
              <View style={styles.priceTile}>
                <Text style={styles.priceLabel}>{t(lang, 'perAcre')}</Text>
                <Text style={styles.priceValue}>
                  {formatPaiseToInr(equipment.per_acre_rate_paise)}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.specLine}>
            • {equipment.operator_included ? t(lang, 'operatorIncluded') : 'Without operator'}
          </Text>
          <Text style={styles.specLine}>
            • {equipment.fuel_included ? t(lang, 'fuelIncluded') : t(lang, 'fuelExtra')}
          </Text>
          <Text style={styles.specLine}>
            • {t(lang, 'deliveryFeeLabel')}: {formatPaiseToInr(equipment.delivery_fee_paise)}
          </Text>
          <Text style={styles.specLine}>
            • Condition: {equipment.condition}
            {equipment.horsepower ? ` · ${equipment.horsepower} HP` : ''}
          </Text>
        </View>

        {fairRate ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t(lang, 'fairRateTitle')}</Text>
            <Text style={styles.fairBadge}>
              {fairRate.badge === 'below_avg'
                ? t(lang, 'fairRateBelow')
                : fairRate.badge === 'above_avg'
                  ? t(lang, 'fairRateAbove')
                  : t(lang, 'fairRateAtMarket')}
            </Text>
            <Text style={styles.specLine}>
              {t(lang, 'fairRatePeerMedian')}: {formatPaiseToInr(fairRate.peerMedianPaise)}
            </Text>
            <Text style={styles.disclaimerText}>{fairRate.disclaimer}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(lang, 'reliabilityTitle')}</Text>
          {reliability.isNewListing ? (
            <Text style={styles.specLine}>{t(lang, 'reliabilityNewListing')}</Text>
          ) : (
            <View style={styles.ledgerGrid}>
              <View style={styles.ledgerCell}>
                <Text style={styles.ledgerVal}>
                  {reliability.acceptanceRatePercent !== null
                    ? `${reliability.acceptanceRatePercent}%`
                    : '—'}
                </Text>
                <Text style={styles.ledgerLbl}>{t(lang, 'reliabilityAcceptance')}</Text>
              </View>
              <View style={styles.ledgerCell}>
                <Text style={styles.ledgerVal}>
                  {reliability.onTimeCompletionRate !== null
                    ? `${reliability.onTimeCompletionRate}%`
                    : '—'}
                </Text>
                <Text style={styles.ledgerLbl}>{t(lang, 'reliabilityOnTime')}</Text>
              </View>
              <View style={styles.ledgerCell}>
                <Text style={styles.ledgerVal}>{reliability.cancellationCount}</Text>
                <Text style={styles.ledgerLbl}>{t(lang, 'reliabilityCancellations')}</Text>
              </View>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t(lang, 'upcomingBlocksTitle')}</Text>
          {blocks.length === 0 ? (
            <Text style={styles.specLine}>{t(lang, 'noUpcomingBlocks')}</Text>
          ) : (
            blocks.map((block) => (
              <Text key={block.id} style={styles.specLine}>
                • {block.reason}: {block.time_range}
              </Text>
            ))
          )}
          <Text style={styles.privacyBox}>{t(lang, 'contactLockedNotice')}</Text>
        </View>

        <Pressable
          onPress={() => router.push(`/book/${equipment.id}`)}
          style={styles.bookBtn}
        >
          <Ionicons name="calendar-outline" size={20} color={colors.ivory50} />
          <Text style={styles.bookBtnText}>{t(lang, 'requestBooking')}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory50 },
  scroll: { padding: 16, gap: 14 },
  heroCard: {
    backgroundColor: colors.forest900,
    borderRadius: 16,
    padding: 18,
    gap: 6,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroSaveBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(251,249,244,0.35)',
    backgroundColor: 'rgba(251,249,244,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSaveBtnActive: {
    backgroundColor: colors.gold500,
    borderColor: colors.gold500,
  },
  saveToastText: {
    color: colors.gold100,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  kicker: { color: colors.gold500, fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  title: { color: colors.ivory50, fontSize: 22, fontWeight: '800' },
  location: { color: colors.sage200, fontSize: 14 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  verifiedBadge: {
    backgroundColor: '#E9F5EE',
    color: colors.statusSuccess,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
  },
  pulseBadge: {
    backgroundColor: colors.ivory100,
    color: colors.forest900,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
  },
  card: {
    backgroundColor: colors.ivory100,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.sage200,
    padding: 16,
    gap: 8,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.forest900 },
  priceGrid: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  priceTile: {
    flex: 1,
    minWidth: 100,
    backgroundColor: colors.ivory50,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage200,
    padding: 10,
  },
  priceLabel: { fontSize: 12, color: colors.sage600 },
  priceValue: { fontSize: 18, fontWeight: '800', color: colors.forest900 },
  specLine: { fontSize: 14, color: colors.ink900, lineHeight: 20 },
  disclaimerText: { fontSize: 12, color: colors.sage600, lineHeight: 18 },
  fairBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E9F5EE',
    color: colors.statusSuccess,
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: 'hidden',
  },
  ledgerGrid: { flexDirection: 'row', gap: 8 },
  ledgerCell: {
    flex: 1,
    backgroundColor: colors.ivory50,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage200,
    padding: 10,
    alignItems: 'center',
  },
  ledgerVal: { fontSize: 18, fontWeight: '800', color: colors.forest900 },
  ledgerLbl: { fontSize: 11, color: colors.sage600, textAlign: 'center', marginTop: 2 },
  privacyBox: {
    marginTop: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.ivory50,
    borderWidth: 1,
    borderColor: colors.sage200,
    fontSize: 13,
    color: colors.sage600,
  },
  bookBtn: {
    minHeight: 54,
    borderRadius: 12,
    backgroundColor: colors.forest700,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookBtnText: { fontSize: 16, fontWeight: '700', color: colors.ivory50 },
  emptyCard: {
    margin: 16,
    padding: 24,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory100,
    alignItems: 'center',
    gap: 12,
  },
  emptyText: { fontSize: 15, color: colors.sage600, textAlign: 'center', lineHeight: 22 },
  backExploreBtn: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: colors.forest700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backExploreBtnText: { fontSize: 14, fontWeight: '700', color: colors.ivory50 },
});
