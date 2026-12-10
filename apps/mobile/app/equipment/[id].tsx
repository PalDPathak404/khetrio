import { useEffect, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  DEMO_EQUIPMENT_CATALOG,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  t,
  type AvailabilityBlock,
  type Equipment,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function EquipmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { lang } = useAuth();
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [blocks, setBlocks] = useState<AvailabilityBlock[]>([]);
  const [bookingNotice, setBookingNotice] = useState(false);

  useEffect(() => {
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
      return;
    }

    Promise.all([
      supabase.from('equipment').select('*').eq('id', id).maybeSingle(),
      supabase.from('availability_blocks').select('*').eq('equipment_id', id).limit(5),
    ]).then(([eqRes, blkRes]) => {
      if (eqRes.data) {
        setEquipment(eqRes.data as Equipment);
        setBlocks((blkRes.data as AvailabilityBlock[]) ?? []);
      } else if (fallback) {
        setEquipment({
          ...fallback,
          is_active: true,
          created_at: '2026-12-01T10:00:00Z',
          updated_at: '2026-12-10T05:00:00Z',
        });
      }
    });
  }, [id]);

  if (!equipment) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Stack.Screen options={{ title: t(lang, 'viewDetails') }} />
        <View style={styles.container}>
          <Text style={styles.bodyText}>Equipment not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const pulse = getAvailabilityPulseStatus(equipment.availability_confirmed_at);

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
        </View>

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
          <Text style={styles.privacyText}>
            Owner phone &amp; WhatsApp unlock automatically once your booking is accepted.
          </Text>
        </View>

        <Pressable
          onPress={() => setBookingNotice(true)}
          accessibilityRole="button"
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>{t(lang, 'requestBooking')}</Text>
        </Pressable>

        {bookingNotice && (
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              Booking request form and accept_booking inbox will be enabled in Task 007.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md },
  heroBox: {
    backgroundColor: colors.forest900,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  heroTitle: { color: colors.ivory50, fontSize: typography.displayMobilePx, fontWeight: '700' },
  heroSub: { color: colors.sage200, fontSize: typography.bodyMinPx },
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
  priceText: { color: colors.ink900, fontSize: typography.cardTitlePx, fontWeight: '700', marginTop: spacing.xs },
  sectionTitle: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  captionText: { color: colors.sage600, fontSize: typography.captionMinPx },
  privacyBanner: {
    backgroundColor: colors.gold100,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  privacyText: { color: colors.ink900, fontSize: typography.captionMinPx, fontWeight: '600' },
  primaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryButtonText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '700' },
});
