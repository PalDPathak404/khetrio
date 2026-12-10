import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  isContactUnlocked,
  t,
  type BookingStatus,
  type BookingWithEquipment,
  type PrivateContact,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';
import { getSupabaseClient } from '../src/lib/supabase';

export default function OwnerBookingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, profile, configured, lang } = useAuth();
  const [bookings, setBookings] = useState<BookingWithEquipment[]>([]);
  const [contacts, setContacts] = useState<Record<string, PrivateContact>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isOwnerOrAdmin = profile?.role === 'owner' || profile?.role === 'admin';

  const loadInbox = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    if (!supabase || !user || !isOwnerOrAdmin) {
      setBookings([]);
      setContacts({});
      setLoading(false);
      return;
    }

    const { data, error: fetchError } = await supabase
      .from('bookings')
      .select('*, equipment(id, title, category, village, brand_model)')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    const list = (data as BookingWithEquipment[]) ?? [];
    setBookings(list);

    const unlockedFarmers = Array.from(
      new Set(list.filter((b) => isContactUnlocked(b.status)).map((b) => b.farmer_id))
    );

    if (unlockedFarmers.length > 0) {
      const { data: contactData } = await supabase
        .from('private_contacts')
        .select('*')
        .in('user_id', unlockedFarmers);
      const map: Record<string, PrivateContact> = {};
      for (const c of (contactData as PrivateContact[] | null) ?? []) {
        map[c.user_id] = c;
      }
      setContacts(map);
    } else {
      setContacts({});
    }
    setLoading(false);
  }, [user, isOwnerOrAdmin]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  const handleAccept = async (bookingId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setError(null);
    const { error: rpcError } = await supabase.rpc('accept_booking', {
      p_booking_id: bookingId,
    });
    if (rpcError) {
      if (rpcError.message.includes('SLOT_ALREADY_BOOKED') || rpcError.code === '23P01') {
        setError(t(lang, 'slotConflictError'));
      } else {
        setError(rpcError.message);
      }
      return;
    }
    await loadInbox();
  };

  const handleTransition = async (bookingId: string, nextStatus: BookingStatus) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setError(null);
    const { error: rpcError } = await supabase.rpc('transition_booking_status', {
      p_booking_id: bookingId,
      p_next_status: nextStatus,
      p_reason: null,
    });
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    await loadInbox();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <Stack.Screen options={{ title: t(lang, 'ownerBookingsTitle') }} />
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingBottom: Math.max(insets.bottom, 24) + 24 },
        ]}
      >
        {error && <Text style={styles.errorText}>{error}</Text>}

        {!configured ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        ) : !user ? (
          <View style={styles.card}>
            <Text style={styles.bodyText}>{t(lang, 'authRequiredNotice')}</Text>
            <Pressable onPress={() => router.replace('/login')} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>{t(lang, 'signIn')}</Text>
            </Pressable>
          </View>
        ) : !isOwnerOrAdmin ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Owner Account Required</Text>
            <Text style={styles.bodyText}>
              Switch your role to Equipment Owner in Profile to manage booking requests.
            </Text>
            <Pressable onPress={() => router.push('/onboarding')} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Open Profile</Text>
            </Pressable>
          </View>
        ) : loading ? (
          <Text style={styles.bodyText}>{t(lang, 'searchLoading')}</Text>
        ) : bookings.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.bodyText}>No incoming booking requests yet.</Text>
          </View>
        ) : (
          bookings.map((booking) => {
            const contact = isContactUnlocked(booking.status)
              ? contacts[booking.farmer_id]
              : undefined;

            return (
              <View key={booking.id} style={styles.card}>
                <Text style={styles.metaText}>
                  {booking.booking_code} · {t(lang, getBookingStatusTranslationKey(booking.status))}
                </Text>
                <Text style={styles.cardTitle}>
                  {booking.equipment?.title ?? booking.work_type}
                </Text>
                <Text style={styles.bodyText}>
                  {booking.work_type} · {booking.plot_village} ·{' '}
                  {formatPaiseToInr(booking.all_in_price_paise)}
                </Text>

                {isContactUnlocked(booking.status) ? (
                  <View style={styles.unlockedBox}>
                    <Text style={styles.unlockedTitle}>{t(lang, 'contactUnlockedTitle')}</Text>
                    <Text style={styles.unlockedTitle}>
                      {contact?.phone_e164 ?? t(lang, 'contactUnavailable')}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.metaText}>{t(lang, 'contactLockedNotice')}</Text>
                )}

                {booking.status === 'pending' && (
                  <>
                    <Pressable
                      onPress={() => void handleAccept(booking.id)}
                      accessibilityRole="button"
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>{t(lang, 'acceptBookingBtn')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleTransition(booking.id, 'rejected')}
                      accessibilityRole="button"
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.secondaryButtonText}>{t(lang, 'rejectBookingBtn')}</Text>
                    </Pressable>
                  </>
                )}

                {booking.status === 'accepted' && (
                  <Pressable
                    onPress={() => void handleTransition(booking.id, 'in_progress')}
                    accessibilityRole="button"
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>{t(lang, 'startWorkBtn')}</Text>
                  </Pressable>
                )}

                {booking.status === 'in_progress' && (
                  <Pressable
                    onPress={() => void handleTransition(booking.id, 'completed')}
                    accessibilityRole="button"
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>{t(lang, 'markCompletedBtn')}</Text>
                  </Pressable>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md },
  warningBox: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  warningTitle: { color: colors.statusWarning, fontSize: typography.bodyMinPx, fontWeight: '700' },
  warningBody: { color: colors.statusWarning, fontSize: typography.captionMinPx },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  metaText: { color: colors.sage600, fontSize: typography.captionMinPx, fontWeight: '600' },
  cardTitle: { color: colors.ink900, fontSize: typography.cardTitlePx, fontWeight: '700' },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  unlockedBox: {
    backgroundColor: colors.statusSuccessBg,
    borderColor: colors.statusSuccess,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  unlockedTitle: { color: colors.statusSuccess, fontSize: typography.bodyMinPx, fontWeight: '700' },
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
    marginTop: spacing.xs,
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
