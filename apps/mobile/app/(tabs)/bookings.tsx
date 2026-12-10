import { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  findRescueAlternatives,
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  isContactUnlocked,
  reviewCreateSchema,
  t,
  type BookingWithEquipment,
  type EquipmentListingItem,
  type OfflineBookingDraft,
  type PrivateContact,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import {
  readMobileOfflineDrafts,
  removeMobileOfflineDraft,
} from '../../src/lib/offline-drafts';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function BookingsTabScreen() {
  const router = useRouter();
  const { lang, user, configured } = useAuth();
  const [drafts, setDrafts] = useState<OfflineBookingDraft[]>([]);
  const [bookings, setBookings] = useState<BookingWithEquipment[]>([]);
  const [activeCatalog, setActiveCatalog] = useState<EquipmentListingItem[]>([]);
  const [unlockedContacts, setUnlockedContacts] = useState<Record<string, PrivateContact>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [clusterOptIn, setClusterOptIn] = useState(false);
  const [reviewRating, setReviewRating] = useState<Record<string, number>>({});
  const [reviewComment, setReviewComment] = useState<Record<string, string>>({});

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setDrafts(await readMobileOfflineDrafts());
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setBookings([]);
      setActiveCatalog([]);
      setUnlockedContacts({});
      setLoading(false);
      return;
    }

    const { data, error: fetchError } = await supabase
      .from('bookings')
      .select('*, equipment(id, title, category, village, brand_model)')
      .eq('farmer_id', user.id)
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    const list = (data as BookingWithEquipment[]) ?? [];
    setBookings(list);

    const needsRescue = list.some(
      (b) => b.status === 'rejected' || b.status === 'cancelled_by_owner' || b.status === 'expired'
    );

    const unlockedOwnerIds = Array.from(
      new Set(list.filter((b) => isContactUnlocked(b.status)).map((b) => b.owner_id))
    );

    const [contactsRes, catalogRes] = await Promise.all([
      unlockedOwnerIds.length > 0
        ? supabase.from('private_contacts').select('*').in('user_id', unlockedOwnerIds)
        : Promise.resolve({ data: [] as PrivateContact[] }),
      needsRescue
        ? supabase.from('equipment').select('*').eq('is_active', true).limit(40)
        : Promise.resolve({ data: [] as EquipmentListingItem[] }),
    ]);

    const map: Record<string, PrivateContact> = {};
    for (const c of (contactsRes.data as PrivateContact[] | null) ?? []) {
      map[c.user_id] = c;
    }
    setUnlockedContacts(map);

    setActiveCatalog(
      ((catalogRes.data as EquipmentListingItem[] | null) ?? []).map((eq) => ({
        ...eq,
        distance_km: eq.distance_km ?? 0,
        is_available_for_window: null,
      }))
    );

    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleSyncDraft = async (draft: OfflineBookingDraft) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setError(t(lang, 'draftNeedsSignIn'));
      return;
    }
    setBusyId(draft.idempotency_key);
    setError(null);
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
    setBusyId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setDrafts(await removeMobileOfflineDraft(draft.idempotency_key));
    setNotice(t(lang, 'offlineDraftSynced'));
    await loadBookings();
  };

  const handleSubmitReview = async (booking: BookingWithEquipment) => {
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
    if (!supabase || !user) {
      setError(t(lang, 'authRequiredNotice'));
      return;
    }
    setBusyId(booking.id);
    const { error: revErr } = await supabase.from('reviews').insert({
      booking_id: parsed.data.booking_id,
      reviewer_id: user.id,
      reviewee_id: booking.owner_id,
      rating: parsed.data.rating,
      comment: parsed.data.comment ?? null,
    });
    setBusyId(null);
    if (revErr) setError(revErr.message);
    else setNotice(t(lang, 'reviewSavedNotice'));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.screenTitle}>{t(lang, 'myBookingsTitle')}</Text>

        {error && <Text style={styles.errorText}>{error}</Text>}
        {notice && <Text style={styles.noticeText}>{notice}</Text>}

        {/* Offline Draft Queue */}
        {drafts.map((draft) => (
          <View key={draft.idempotency_key} style={styles.draftCard}>
            <Text style={styles.draftBadge}>DRAFT_OFFLINE (Not yet synced)</Text>
            <Text style={styles.cardTitle}>{draft.equipment_title}</Text>
            <Text style={styles.bodyText}>
              {draft.work_type} · {draft.plot_village} ·{' '}
              {formatPaiseToInr(draft.estimated_all_in_paise)}
            </Text>
            <Text style={styles.captionText}>
              Key: {draft.idempotency_key.slice(0, 8)}…
            </Text>
            <View style={styles.actionRow}>
              <Pressable
                disabled={busyId === draft.idempotency_key}
                onPress={() => void handleSyncDraft(draft)}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>{t(lang, 'syncDraftNow')}</Text>
              </Pressable>
              <Pressable
                onPress={async () => setDrafts(await removeMobileOfflineDraft(draft.idempotency_key))}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>{t(lang, 'discardDraft')}</Text>
              </Pressable>
            </View>
          </View>
        ))}

        {!configured ? (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        ) : !user ? (
          <View style={styles.emptyCard}>
            <Ionicons name="lock-closed-outline" size={36} color={colors.forest700} />
            <Text style={styles.emptyText}>{t(lang, 'authRequiredNotice')}</Text>
            <Pressable onPress={() => router.push('/login')} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>{t(lang, 'signIn')}</Text>
            </Pressable>
          </View>
        ) : loading ? (
          <Text style={styles.bodyText}>{t(lang, 'searchLoading')}</Text>
        ) : bookings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="calendar-outline" size={36} color={colors.sage600} />
            <Text style={styles.emptyText}>No bookings yet. Find a nearby machine to request your first booking.</Text>
            <Pressable onPress={() => router.push('/(tabs)/explore')} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>{t(lang, 'exploreTitle')}</Text>
            </Pressable>
          </View>
        ) : (
          bookings.map((booking) => {
            const unlocked = isContactUnlocked(booking.status);
            const contact = unlocked ? unlockedContacts[booking.owner_id] : undefined;
            const phone = contact?.phone_e164 ?? null;
            const whatsapp = contact?.whatsapp_e164 ?? contact?.phone_e164 ?? null;
            const rescueMatches = findRescueAlternatives(booking, activeCatalog);

            return (
              <View key={booking.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.codeText}>{booking.booking_code}</Text>
                  <Text style={styles.statusText}>
                    {t(lang, getBookingStatusTranslationKey(booking.status))}
                  </Text>
                </View>

                <Text style={styles.cardTitle}>
                  {booking.equipment?.title ?? booking.work_type}
                </Text>
                <Text style={styles.captionText}>
                  {booking.work_type} · {booking.plot_village} ·{' '}
                  {formatPaiseToInr(booking.all_in_price_paise)}
                </Text>

                {(booking.status === 'accepted' || booking.status === 'in_progress') && (
                  <View style={styles.rentalPass}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.passEyebrow}>{t(lang, 'rentalPassTitle')}</Text>
                      <Ionicons name="qr-code" size={20} color={colors.gold500} />
                    </View>
                    <Text style={styles.passCode}>{booking.booking_code}</Text>
                    <Text style={styles.passMeta}>
                      {formatPaiseToInr(booking.all_in_price_paise)} · {booking.plot_village}
                    </Text>
                  </View>
                )}

                {unlocked ? (
                  <View style={styles.unlockedBox}>
                    <Text style={styles.unlockedTitle}>{t(lang, 'contactUnlockedTitle')}</Text>
                    {phone ? (
                      <View style={styles.actionRow}>
                        <Pressable
                          onPress={() => void Linking.openURL(`tel:${phone.replace(/[^+\d]/g, '')}`)}
                          style={styles.primaryButton}
                        >
                          <Ionicons name="call" size={18} color={colors.ivory50} />
                          <Text style={styles.primaryButtonText}>{phone}</Text>
                        </Pressable>
                        {whatsapp && (
                          <Pressable
                            onPress={() =>
                              void Linking.openURL(
                                `https://wa.me/${whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Khetrio ${booking.booking_code}`)}`
                              )
                            }
                            style={styles.secondaryButton}
                          >
                            <Ionicons name="logo-whatsapp" size={18} color={colors.forest700} />
                            <Text style={styles.secondaryButtonText}>WhatsApp</Text>
                          </Pressable>
                        )}
                      </View>
                    ) : (
                      <Text style={styles.captionText}>{t(lang, 'contactUnavailable')}</Text>
                    )}
                  </View>
                ) : (
                  <View style={styles.lockRow}>
                    <Ionicons name="lock-closed" size={16} color={colors.sage600} />
                    <Text style={styles.captionText}>{t(lang, 'contactLockedNotice')}</Text>
                  </View>
                )}

                {/* Rescue Booking Suggestions */}
                {rescueMatches.length > 0 && (
                  <View style={styles.rescueCard}>
                    <Text style={styles.rescueTitle}>{t(lang, 'rescueTitle')}</Text>
                    <Text style={styles.captionText}>{t(lang, 'rescueSubtitle')}</Text>
                    {rescueMatches.map((alt) => (
                      <Pressable
                        key={alt.id}
                        onPress={() => router.push(`/book/${alt.id}`)}
                        style={styles.rescueItem}
                      >
                        <Text style={styles.rescueItemTitle}>{alt.title}</Text>
                        <Text style={styles.captionText}>
                          {alt.village} · {formatPaiseToInr(alt.hourly_rate_paise)}
                          {t(lang, 'perHour')}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}

                {/* 1-5 Star Review */}
                {booking.status === 'completed' && (
                  <View style={styles.reviewBox}>
                    <Text style={styles.sectionTitle}>{t(lang, 'rateAndReviewTitle')}</Text>
                    <View style={styles.starRow}>
                      {[1, 2, 3, 4, 5].map((star) => {
                        const selected = (reviewRating[booking.id] ?? 5) === star;
                        return (
                          <Pressable
                            key={star}
                            onPress={() => setReviewRating((p) => ({ ...p, [booking.id]: star }))}
                            style={[styles.starBtn, selected && styles.starBtnActive]}
                          >
                            <Text style={styles.starText}>{star}</Text>
                            <Ionicons name="star" size={14} color={colors.ink900} />
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextInput
                      value={reviewComment[booking.id] ?? ''}
                      onChangeText={(txt) => setReviewComment((p) => ({ ...p, [booking.id]: txt }))}
                      placeholder="Feedback on punctuality & machine condition..."
                      style={styles.input}
                    />
                    <Pressable
                      disabled={busyId === booking.id}
                      onPress={() => void handleSubmitReview(booking)}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>{t(lang, 'submitReviewBtn')}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* KhetCluster Voluntary Pilot Preview */}
        {user && (
          <View style={styles.clusterCard}>
            <Text style={styles.clusterBadge}>{t(lang, 'khetClusterBetaTag')}</Text>
            <Text style={styles.cardTitle}>{t(lang, 'khetClusterTitle')}</Text>
            <Text style={styles.captionText}>{t(lang, 'khetClusterBody')}</Text>
            <Pressable
              onPress={() => setClusterOptIn((prev) => !prev)}
              style={clusterOptIn ? styles.secondaryButton : styles.primaryButton}
            >
              <Text style={clusterOptIn ? styles.secondaryButtonText : styles.primaryButtonText}>
                {clusterOptIn ? t(lang, 'khetClusterOptedIn') : t(lang, 'khetClusterOptIn')}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md },
  screenTitle: { color: colors.forest900, fontSize: 24, fontWeight: '800' },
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
  errorText: {
    backgroundColor: colors.statusDangerBg,
    color: colors.statusDanger,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: 15,
  },
  noticeText: {
    backgroundColor: colors.statusSuccessBg,
    color: colors.statusSuccess,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: 15,
  },
  draftCard: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1.5,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  draftBadge: {
    color: colors.statusWarning,
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  codeText: { color: colors.sage600, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statusText: { color: colors.forest900, fontSize: 13, fontWeight: '800', textTransform: 'uppercase' },
  cardTitle: { color: colors.ink900, fontSize: 18, fontWeight: '800' },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  captionText: { color: colors.sage600, fontSize: 14 },
  rentalPass: {
    backgroundColor: colors.forest900,
    borderColor: colors.gold500,
    borderWidth: 1.5,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  passEyebrow: { color: colors.gold500, fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  passCode: { color: colors.ivory50, fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  passMeta: { color: colors.sage200, fontSize: 14, fontVariant: ['tabular-nums'] },
  unlockedBox: {
    backgroundColor: colors.statusSuccessBg,
    borderColor: colors.statusSuccess,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  unlockedTitle: { color: colors.statusSuccess, fontSize: 15, fontWeight: '700' },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rescueCard: {
    backgroundColor: colors.gold100,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rescueTitle: { color: colors.ink900, fontSize: 16, fontWeight: '800' },
  rescueItem: {
    backgroundColor: colors.ivory50,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 2,
  },
  rescueItemTitle: { color: colors.forest900, fontSize: 15, fontWeight: '700' },
  reviewBox: {
    backgroundColor: colors.ivory50,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: { color: colors.ink900, fontSize: 15, fontWeight: '700' },
  starRow: { flexDirection: 'row', gap: spacing.xs },
  starBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.gold500,
    backgroundColor: colors.ivory100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  starBtnActive: { backgroundColor: colors.gold500 },
  starText: { color: colors.ink900, fontSize: 15, fontWeight: '700' },
  input: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory100,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.bodyMinPx,
    color: colors.ink900,
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  primaryButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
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
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: { color: colors.ink900, fontSize: 15, fontWeight: '700' },
  clusterCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  clusterBadge: {
    color: colors.statusWarning,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
});
