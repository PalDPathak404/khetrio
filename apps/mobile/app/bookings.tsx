import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Network from 'expo-network';
import { Stack, useRouter } from 'expo-router';
import {
  DEMO_BOOKINGS,
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  getNearbyAlternatives,
  isContactUnlocked,
  reviewCreateSchema,
  t,
  type BookingStatus,
  type BookingWithEquipment,
  type OfflineBookingDraft,
  type PrivateContact,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';
import {
  readMobileOfflineDrafts,
  removeMobileOfflineDraft,
  saveMobileOfflineDraft,
} from '../src/lib/offline-drafts';
import { getSupabaseClient } from '../src/lib/supabase';

export default function FarmerBookingsScreen() {
  const router = useRouter();
  const { user, lang } = useAuth();
  const [drafts, setDrafts] = useState<OfflineBookingDraft[]>([]);
  const [bookings, setBookings] = useState<BookingWithEquipment[]>([]);
  const [contacts, setContacts] = useState<Record<string, PrivateContact>>({});
  const [usingDemoData, setUsingDemoData] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const autoSyncing = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<Record<string, number>>({});
  const [reviewComment, setReviewComment] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setDrafts(await readMobileOfflineDrafts());
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setBookings([...DEMO_BOOKINGS]);
      setUsingDemoData(true);
      return;
    }

    const { data, error: fetchError } = await supabase
      .from('bookings')
      .select('*, equipment(id, title, category, village, brand_model)')
      .eq('farmer_id', user.id)
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      return;
    }

    const list = (data as BookingWithEquipment[]) ?? [];
    setBookings(list);
    setUsingDemoData(false);

    const unlockedOwners = Array.from(
      new Set(list.filter((b) => isContactUnlocked(b.status)).map((b) => b.owner_id))
    );

    if (unlockedOwners.length > 0) {
      const { data: contactData } = await supabase
        .from('private_contacts')
        .select('*')
        .in('user_id', unlockedOwners);
      const map: Record<string, PrivateContact> = {};
      for (const c of (contactData as PrivateContact[] | null) ?? []) {
        map[c.user_id] = c;
      }
      setContacts(map);
    } else {
      setContacts({});
    }
  }, [user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const syncQueuedDrafts = useCallback(async () => {
    if (!user || autoSyncing.current) return;
    autoSyncing.current = true;
    let synced = 0;
    try {
      const networkState = await Network.getNetworkStateAsync();
      const online = networkState.isInternetReachable ?? networkState.isConnected ?? false;
      setIsOnline(online);
      if (!online) return;

      const supabase = getSupabaseClient();
      if (!supabase) return;
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (!currentUser || currentUser.id !== user.id) return;

      for (const draft of await readMobileOfflineDrafts()) {
        if (draft.farmer_id !== currentUser.id) continue;
        const { error: rpcError } = await supabase.rpc('create_booking_request', {
          p_equipment_id: draft.equipment_id,
          p_idempotency_key: draft.idempotency_key,
          p_time_range: `[${draft.start_iso},${draft.end_iso})`,
          p_pricing_unit: draft.pricing_unit,
          p_quantity: draft.quantity,
          p_delivery_required: draft.delivery_required,
          p_work_type: draft.work_type,
          p_plot_village: draft.plot_village,
          p_plot_lat: null,
          p_plot_lng: null,
          p_farmer_notes: draft.farmer_notes || null,
          p_farmer_id: null,
        });
        if (rpcError) {
          setError(rpcError.message.includes('EQUIPMENT_BLOCKED_FOR_WINDOW') || rpcError.message.includes('SLOT_ALREADY_BOOKED')
            ? t(lang, 'unavailableWindowError')
            : rpcError.message.includes('BOOKING_START_MUST_BE_FUTURE')
              ? t(lang, 'invalidSearchWindow')
              : rpcError.message);
          break;
        }
        await removeMobileOfflineDraft(draft.idempotency_key);
        synced += 1;
      }
      setDrafts(await readMobileOfflineDrafts());
      if (synced > 0) {
        setNotice(t(lang, 'offlineDraftSynced'));
        await loadAll();
      }
    } finally {
      autoSyncing.current = false;
    }
  }, [lang, loadAll, user]);

  useEffect(() => {
    let mounted = true;
    const applyNetworkState = (state: Network.NetworkState) => {
      const online = state.isInternetReachable ?? state.isConnected ?? false;
      setIsOnline(online);
      if (online) void syncQueuedDrafts();
    };
    void Network.getNetworkStateAsync().then((state) => {
      if (mounted) applyNetworkState(state);
    });
    const subscription = Network.addNetworkStateListener(applyNetworkState);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [syncQueuedDrafts]);

  const sendDraft = async (draft: OfflineBookingDraft, farmerId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }
    setError(null);
    const draftToSend = { ...draft, farmer_id: farmerId };
    if (draft.farmer_id !== farmerId) {
      try {
        await saveMobileOfflineDraft(draftToSend);
      } catch {
        setError(t(lang, 'offlineDraftStorageError'));
        return;
      }
    }
    const { error: rpcError } = await supabase.rpc('create_booking_request', {
      p_equipment_id: draftToSend.equipment_id,
      p_idempotency_key: draftToSend.idempotency_key,
      p_time_range: `[${draftToSend.start_iso},${draftToSend.end_iso})`,
      p_pricing_unit: draftToSend.pricing_unit,
      p_quantity: draftToSend.quantity,
      p_delivery_required: draftToSend.delivery_required,
      p_work_type: draftToSend.work_type,
      p_plot_village: draftToSend.plot_village,
      p_plot_lat: null,
      p_plot_lng: null,
      p_farmer_notes: draftToSend.farmer_notes || null,
      p_farmer_id: null,
    });

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    await removeMobileOfflineDraft(draft.idempotency_key);
    setNotice(t(lang, 'offlineDraftSynced'));
    await loadAll();
  };

  const handleSyncDraft = async (draft: OfflineBookingDraft) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }
    const { data: { user: currentUser } } = await supabase.auth.getUser();
    if (!currentUser) {
      Alert.alert(t(lang, 'signIn'), t(lang, 'draftNeedsSignIn'), [
        { text: t(lang, 'cancelAction'), style: 'cancel' },
        { text: t(lang, 'signIn'), onPress: () => router.push('/login') },
      ]);
      return;
    }
    if (draft.farmer_id && draft.farmer_id !== currentUser.id) {
      setError(t(lang, 'draftAccountMismatch'));
      return;
    }
    if (!draft.farmer_id) {
      Alert.alert(t(lang, 'syncDraftNow'), t(lang, 'draftClaimConfirm'), [
        { text: t(lang, 'cancelAction'), style: 'cancel' },
        { text: t(lang, 'syncDraftNow'), onPress: () => { void sendDraft(draft, currentUser.id); } },
      ]);
      return;
    }
    await sendDraft(draft, currentUser.id);
  };

  const handleTransition = async (bookingId: string, nextStatus: BookingStatus) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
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
    await loadAll();
  };

  const handleReviewSubmit = async (booking: BookingWithEquipment) => {
    setError(null);
    setNotice(null);
    const rating = reviewRating[booking.id] ?? 5;
    const comment = reviewComment[booking.id]?.trim() || null;
    const parsed = reviewCreateSchema.safeParse({
      booking_id: booking.id,
      rating,
      comment,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid review');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase || !user || usingDemoData) {
      setNotice(`${t(lang, 'reviewSavedNotice')} (Demo Preview)`);
      return;
    }

    const { error: revError } = await supabase.from('reviews').insert({
      booking_id: parsed.data.booking_id,
      reviewer_id: user.id,
      reviewee_id: booking.owner_id,
      rating: parsed.data.rating,
      comment: parsed.data.comment ?? null,
    });
    if (revError) {
      setError(revError.message);
      return;
    }
    setNotice(t(lang, 'reviewSavedNotice'));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: t(lang, 'myBookingsTitle') }} />
      <ScrollView contentContainerStyle={styles.container}>
        {usingDemoData && (
          <View style={styles.demoBanner}>
            <Text style={styles.demoBannerText}>{t(lang, 'demoDataBanner')}</Text>
          </View>
        )}

        {!isOnline && <View style={styles.offlineBanner} accessibilityRole="alert"><Text style={styles.offlineBannerText}>{t(lang, 'offlineDraftBanner')} · {drafts.length} {t(lang, 'offlineDraftsCount')}</Text></View>}

        {error && <Text style={styles.errorText}>{error}</Text>}
        {notice && <Text style={styles.noticeText}>{notice}</Text>}

        {drafts.map((draft) => (
          <View key={draft.idempotency_key} style={styles.draftCard}>
            <Text style={styles.draftTitle}>{t(lang, 'offlineDraftBanner')}</Text>
            <Text style={styles.cardTitle}>
              {draft.equipment_title} · {formatPaiseToInr(draft.estimated_all_in_paise)}
            </Text>
            {!user ? (
              <Pressable onPress={() => router.push('/login')} accessibilityRole="button" style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>{t(lang, 'signIn')}</Text>
              </Pressable>
            ) : (!draft.farmer_id || draft.farmer_id === user.id) ? (
              <Pressable onPress={() => handleSyncDraft(draft)} accessibilityRole="button" style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>{t(lang, 'syncDraftNow')}</Text>
              </Pressable>
            ) : <Text style={styles.bodyText}>{t(lang, 'draftAccountMismatch')}</Text>}
            <Pressable
              onPress={async () => {
                await removeMobileOfflineDraft(draft.idempotency_key);
                await loadAll();
              }}
              accessibilityRole="button"
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>{t(lang, 'discardDraft')}</Text>
            </Pressable>
          </View>
        ))}

        {bookings.map((booking) => {
          const contact = isContactUnlocked(booking.status)
            ? contacts[booking.owner_id]
            : undefined;
          const ownerPhone = contact?.phone_e164 ?? (usingDemoData ? '+919800000201' : null);
          const showAlternatives =
            booking.status === 'rejected' || booking.status === 'expired';
          const alternatives = showAlternatives
            ? getNearbyAlternatives(
                booking.equipment?.category ?? 'rotavator',
                booking.equipment_id
              )
            : [];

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

              {(booking.status === 'accepted' || booking.status === 'in_progress') && (
                <View style={styles.rentalPass}>
                  <Text style={styles.rentalPassTitle}>
                    {t(lang, 'rentalPassTitle')} · {booking.booking_code}
                  </Text>
                  <Text style={styles.rentalPassMeta}>
                    {booking.plot_village} ·{' '}
                    {formatPaiseToInr(booking.all_in_price_paise)}
                  </Text>
                </View>
              )}

              {booking.status === 'completed' && (
                <View style={styles.reviewBox}>
                  <Text style={styles.reviewTitle}>{t(lang, 'rateAndReviewTitle')}</Text>
                  <View style={styles.starRow}>
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = (reviewRating[booking.id] ?? 5) === star;
                      return (
                        <Pressable
                          key={star}
                          onPress={() =>
                            setReviewRating((prev) => ({ ...prev, [booking.id]: star }))
                          }
                          style={[styles.starChip, active && styles.starChipActive]}
                        >
                          <Text style={styles.starText}>{star} ★</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={reviewComment[booking.id] ?? ''}
                    onChangeText={(txt) =>
                      setReviewComment((prev) => ({ ...prev, [booking.id]: txt }))
                    }
                    placeholder="Feedback..."
                    style={styles.reviewInput}
                  />
                  <Pressable
                    onPress={() => handleReviewSubmit(booking)}
                    accessibilityRole="button"
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>{t(lang, 'submitReviewBtn')}</Text>
                  </Pressable>
                </View>
              )}

              {isContactUnlocked(booking.status) ? (
                <View style={styles.unlockedBox}>
                  <Text style={styles.unlockedTitle}>{t(lang, 'contactUnlockedTitle')}</Text>
                  {ownerPhone ? <>
                    <Text style={styles.unlockedTitle}>{ownerPhone}{usingDemoData && !contact?.phone_e164 ? ' · Demo' : ''}</Text>
                    <Pressable onPress={() => Linking.openURL(`tel:${ownerPhone}`)} accessibilityRole="button" style={styles.primaryButton}>
                      <Text style={styles.primaryButtonText}>{t(lang, 'callOwner')}</Text>
                    </Pressable>
                  </> : <Text style={styles.bodyText}>{t(lang, 'contactUnavailable')}</Text>}
                </View>
              ) : (
                <Text style={styles.metaText}>{t(lang, 'contactLockedNotice')}</Text>
              )}

              {!usingDemoData && (booking.status === 'pending' || booking.status === 'accepted') && (
                <Pressable
                  onPress={() => handleTransition(booking.id, 'cancelled_by_farmer')}
                  accessibilityRole="button"
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>{t(lang, 'cancelBookingBtn')}</Text>
                </Pressable>
              )}

              {!usingDemoData && booking.status === 'in_progress' && (
                <Pressable
                  onPress={() => handleTransition(booking.id, 'completed')}
                  accessibilityRole="button"
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{t(lang, 'markCompletedBtn')}</Text>
                </Pressable>
              )}

              {alternatives.length > 0 && (
                <View style={styles.altBox}>
                  <Text style={styles.cardTitle}>{t(lang, 'nearbyAlternativesTitle')}</Text>
                  {alternatives.map((alt) => (
                    <Pressable
                      key={alt.id}
                      onPress={() => router.push(`/equipment/${alt.id}`)}
                      accessibilityRole="button"
                      style={styles.secondaryButton}
                    >
                      <Text style={styles.secondaryButtonText}>
                        {alt.title} ({alt.distance_km.toFixed(1)} km)
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md },
  demoBanner: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  demoBannerText: { color: colors.statusWarning, fontSize: typography.captionMinPx, fontWeight: '600' },
  offlineBanner: { backgroundColor: colors.statusWarningBg, borderColor: colors.gold500, borderWidth: 1, borderRadius: radii.md, padding: spacing.md },
  offlineBannerText: { color: colors.statusWarning, fontSize: typography.bodyMinPx, fontWeight: '700' },
  draftCard: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  draftTitle: { color: colors.statusWarning, fontSize: typography.captionMinPx, fontWeight: '700' },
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
  altBox: { marginTop: spacing.sm, gap: spacing.xs },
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
  noticeText: {
    backgroundColor: colors.statusSuccessBg,
    color: colors.statusSuccess,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
  rentalPass: {
    backgroundColor: colors.forest900,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  rentalPassTitle: { color: colors.gold500, fontSize: typography.bodyMinPx, fontWeight: '700' },
  rentalPassMeta: { color: colors.ivory50, fontSize: typography.captionMinPx },
  reviewBox: {
    backgroundColor: colors.ivory50,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  reviewTitle: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  starRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  starChip: {
    minHeight: touchTargets.mobileMinDp,
    minWidth: touchTargets.mobileMinDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.gold500,
    backgroundColor: colors.ivory100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  starChipActive: { backgroundColor: colors.gold500 },
  starText: { color: colors.ink900, fontSize: typography.captionMinPx, fontWeight: '700' },
  reviewInput: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory100,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.bodyMinPx,
    color: colors.ink900,
  },
});

