import { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  LANGUAGE_LABELS,
  computeOwnerAnalytics,
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  t,
  type BookingStatus,
  type BookingWithEquipment,
  type Equipment,
  type PreferredLanguage,
  type SettlementStatus,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import { getSupabaseClient } from '../../src/lib/supabase';

const LANGUAGES: readonly PreferredLanguage[] = ['en', 'hi', 'mr', 'gu'];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export default function ProfileOwnerTabScreen() {
  const router = useRouter();
  const { lang, setLang, user, profile, configured, toggleRole, signOut } = useAuth();
  const [ownerItems, setOwnerItems] = useState<Equipment[]>([]);
  const [ownerBookings, setOwnerBookings] = useState<BookingWithEquipment[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isOwnerOrAdmin = profile?.role === 'owner' || profile?.role === 'admin';

  const loadOwnerHub = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || !isOwnerOrAdmin) {
      setOwnerItems([]);
      setOwnerBookings([]);
      return;
    }

    const [{ data: eqData }, { data: bkData }] = await Promise.all([
      supabase
        .from('equipment')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('bookings')
        .select('*, equipment(id, title, category, village, brand_model)')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
    ]);

    setOwnerItems((eqData as Equipment[]) ?? []);
    setOwnerBookings((bkData as BookingWithEquipment[]) ?? []);
  }, [user, isOwnerOrAdmin]);

  useEffect(() => {
    void loadOwnerHub();
  }, [loadOwnerHub]);

  const handleConfirmPulse = async (equipmentId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setBusyId(equipmentId);
    const { error: upErr } = await supabase
      .from('equipment')
      .update({ availability_confirmed_at: new Date().toISOString() })
      .eq('id', equipmentId);
    setBusyId(null);
    if (upErr) setError(upErr.message);
    else {
      setNotice(t(lang, 'confirmedJustNow'));
      await loadOwnerHub();
    }
  };

  const handleAccept = async (bookingId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setBusyId(bookingId);
    setError(null);
    const { error: rpcErr } = await supabase.rpc('accept_booking', { p_booking_id: bookingId });
    setBusyId(null);
    if (rpcErr) {
      setError(
        rpcErr.message.includes('SLOT_ALREADY_BOOKED') || rpcErr.code === '23P01'
          ? t(lang, 'slotConflictError')
          : rpcErr.message
      );
      return;
    }
    await loadOwnerHub();
  };

  const handleTransition = async (bookingId: string, nextStatus: BookingStatus) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setBusyId(bookingId);
    setError(null);
    const { error: rpcErr } = await supabase.rpc('transition_booking_status', {
      p_booking_id: bookingId,
      p_next_status: nextStatus,
      p_reason: null,
    });
    setBusyId(null);
    if (rpcErr) setError(rpcErr.message);
    else await loadOwnerHub();
  };

  const handleSettlement = async (bookingId: string, nextSettlement: SettlementStatus) => {
    setError(null);
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setBusyId(bookingId);
    const { error: upErr } = await supabase
      .from('bookings')
      .update({ settlement_status: nextSettlement })
      .eq('id', bookingId);
    setBusyId(null);
    if (upErr) setError(upErr.message);
    else await loadOwnerHub();
  };

  const analytics = computeOwnerAnalytics(ownerItems, ownerBookings);
  const summary = analytics.summary;

  const displayName =
    profile?.full_name ||
    (user?.email ? user.email.split('@')[0] : null) ||
    'Welcome to Khetrio';

  const roleLabel =
    profile?.role === 'admin'
      ? t(lang, 'navAdmin')
      : profile?.role === 'coordinator'
        ? t(lang, 'navCoordinator')
        : profile?.role === 'owner'
          ? t(lang, 'roleOwner')
          : t(lang, 'roleFarmer');

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.screenTitle}>
          {isOwnerOrAdmin ? t(lang, 'profileOwnerHubTitle') : t(lang, 'tabProfile')}
        </Text>

        {/* Rich Account Header Card */}
        <View style={styles.heroCard}>
          <View style={styles.profileTopRow}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{getInitials(displayName)}</Text>
            </View>
            <View style={styles.profileInfoCol}>
              <Text style={styles.heroName} numberOfLines={1}>
                {displayName}
              </Text>
              <Text style={styles.heroSub} numberOfLines={2}>
                {profile
                  ? `${roleLabel} · ${[profile.village, profile.district].filter(Boolean).join(', ') || 'Gujarat'}`
                  : user?.email
                    ? `${user.email} · Complete your village setup`
                    : 'Sign in to book machinery, save favorites, or list your fleet.'}
              </Text>
            </View>
          </View>

          {/* Language Selector */}
          <View style={styles.langRow}>
            {LANGUAGES.map((code) => {
              const active = code === lang;
              return (
                <Pressable
                  key={code}
                  onPress={() => setLang(code)}
                  style={[styles.langChip, active && styles.langChipActive]}
                >
                  <Text style={[styles.langChipText, active && styles.langChipTextActive]}>
                    {LANGUAGE_LABELS[code]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Primary Account CTA Row (no duplicate buttons) */}
          <View style={styles.actionRow}>
            {user ? (
              <>
                {profile && (profile.role === 'farmer' || profile.role === 'owner') ? (
                  <Pressable onPress={() => void toggleRole()} style={styles.goldButton}>
                    <Ionicons name="swap-horizontal" size={18} color={colors.ink900} />
                    <Text style={styles.goldButtonText}>
                      {profile.role === 'farmer'
                        ? t(lang, 'switchRoleToOwner')
                        : t(lang, 'switchRoleToFarmer')}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable onPress={() => router.push('/onboarding')} style={styles.goldButton}>
                    <Ionicons name="person-outline" size={18} color={colors.ink900} />
                    <Text style={styles.goldButtonText}>{t(lang, 'onboardingTitle')}</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => void signOut()} style={styles.outlineLightBtn}>
                  <Ionicons name="log-out-outline" size={18} color={colors.ivory50} />
                  <Text style={styles.outlineLightText}>{t(lang, 'signOut')}</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable onPress={() => router.push('/login')} style={styles.goldButton}>
                  <Ionicons name="log-in-outline" size={18} color={colors.ink900} />
                  <Text style={styles.goldButtonText}>{t(lang, 'signIn')}</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/login?mode=signup')}
                  style={styles.outlineLightBtn}
                >
                  <Text style={styles.outlineLightText}>Sign Up</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>

        {!configured && (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        )}

        {error && <Text style={styles.errorText}>{error}</Text>}
        {notice && <Text style={styles.noticeText}>{notice}</Text>}

        {/* Clean Native-Style Account & Quick Actions Menu */}
        <View style={styles.menuCard}>
          {user && (
            <Pressable
              onPress={() => router.push('/onboarding')}
              style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
            >
              <View style={styles.menuIconWrap}>
                <Ionicons name="person-circle-outline" size={22} color={colors.forest700} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>Village &amp; Contact Profile</Text>
                <Text style={styles.menuSub}>
                  {profile?.village
                    ? `${profile.village}, ${profile.taluka ?? profile.district ?? 'Gujarat'}`
                    : 'Add village, taluka & phone for bookings'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.sage600} />
            </Pressable>
          )}

          <Pressable
            onPress={() => router.push('/(tabs)/explore?view=map')}
            style={({ pressed }) => [
              styles.menuRow,
              user && styles.menuRowDivider,
              pressed && styles.menuRowPressed,
            ]}
          >
            <View style={styles.menuIconWrap}>
              <Ionicons name="map-outline" size={22} color={colors.forest700} />
            </View>
            <View style={styles.menuTextCol}>
              <Text style={styles.menuTitle}>Nearby Machinery Map</Text>
              <Text style={styles.menuSub}>Locate tractors &amp; implements around your GPS</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.sage600} />
          </Pressable>

          {user && (
            <Pressable
              onPress={() => router.push('/(tabs)/bookings')}
              style={({ pressed }) => [
                styles.menuRow,
                styles.menuRowDivider,
                pressed && styles.menuRowPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <Ionicons name="calendar-outline" size={22} color={colors.forest700} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t(lang, 'myBookingsTitle')}</Text>
                <Text style={styles.menuSub}>Active rental passes &amp; booking history</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.sage600} />
            </Pressable>
          )}

          {user && (
            <Pressable
              onPress={() => router.push('/(tabs)/saved')}
              style={({ pressed }) => [
                styles.menuRow,
                styles.menuRowDivider,
                pressed && styles.menuRowPressed,
              ]}
            >
              <View style={styles.menuIconWrap}>
                <Ionicons name="bookmark-outline" size={22} color={colors.forest700} />
              </View>
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t(lang, 'savedTitle')}</Text>
                <Text style={styles.menuSub}>Quick access to shortlisted machines</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.sage600} />
            </Pressable>
          )}
        </View>

        {/* Owner Hub sections — strictly visible only for Owner / Admin accounts */}
        {user && isOwnerOrAdmin && (
          <>
            <Text style={styles.sectionTitle}>{t(lang, 'utilizationTitle')}</Text>
            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.captionText}>{t(lang, 'completedEarnings')}</Text>
                <Text style={styles.statValue}>
                  {formatPaiseToInr(summary.completedEarningsPaise)}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.captionText}>{t(lang, 'confirmedUpcomingValue')}</Text>
                <Text style={styles.statValue}>
                  {formatPaiseToInr(summary.confirmedUpcomingValuePaise)}
                </Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.captionText}>{t(lang, 'fleetUtilizationLabel')}</Text>
                <Text style={styles.statValue}>{analytics.fleetUtilizationPercent}%</Text>
                <Text style={styles.captionText}>{analytics.totalBookedHours} hrs booked</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.captionText}>{t(lang, 'avgBookingValueLabel')}</Text>
                <Text style={styles.statValue}>
                  {formatPaiseToInr(analytics.averageBookingValuePaise)}
                </Text>
                <Text style={styles.captionText}>
                  {summary.completedJobs} jobs · {analytics.acceptanceRatePercent}% accepted
                </Text>
              </View>
            </View>

            {analytics.machineBreakdown.length > 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t(lang, 'machineBreakdownTitle')}</Text>
                {analytics.machineBreakdown.map((m) => (
                  <View key={m.equipmentId} style={styles.utilRow}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.utilTitle} numberOfLines={1}>
                        {m.title}
                      </Text>
                      <Text style={styles.utilAmount}>
                        {formatPaiseToInr(m.completedEarningsPaise + m.upcomingEarningsPaise)}
                      </Text>
                    </View>
                    <View style={styles.utilTrack}>
                      <View
                        style={[
                          styles.utilFill,
                          { width: `${Math.min(100, Math.max(m.utilizationPercent > 0 ? 6 : 0, m.utilizationPercent))}%` },
                        ]}
                      />
                    </View>
                    <Text style={styles.captionText}>
                      {m.utilizationPercent}% utilized · {m.bookedHours} hrs · {m.completedJobs} completed
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Fleet & Confirm Available Now */}
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>{t(lang, 'ownerEquipmentTitle')}</Text>
              <Pressable onPress={() => router.push('/owner-equipment')}>
                <Text style={styles.linkText}>{t(lang, 'addEquipment')}</Text>
              </Pressable>
            </View>

            {ownerItems.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.captionText}>{t(lang, 'noOwnerEquipment')}</Text>
              </View>
            ) : (
              ownerItems.map((item) => (
                <View key={item.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.captionText}>
                    {item.village} · {formatPaiseToInr(item.hourly_rate_paise)}
                    {t(lang, 'perHour')}
                  </Text>
                  <Pressable
                    disabled={busyId === item.id}
                    onPress={() => void handleConfirmPulse(item.id)}
                    style={styles.primaryButton}
                  >
                    <Ionicons name="checkmark-circle-outline" size={18} color={colors.ivory50} />
                    <Text style={styles.primaryButtonText}>{t(lang, 'confirmAvailableNow')}</Text>
                  </Pressable>
                </View>
              ))
            )}

            {/* Owner Booking Inbox + Settlement Toggle */}
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>{t(lang, 'ownerBookingsTitle')}</Text>
              <Pressable onPress={() => router.push('/owner-bookings')}>
                <Text style={styles.linkText}>Full Inbox</Text>
              </Pressable>
            </View>

            {ownerBookings.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.captionText}>No incoming booking requests yet.</Text>
              </View>
            ) : (
              ownerBookings.slice(0, 4).map((booking) => (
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
                    {booking.plot_village} · {formatPaiseToInr(booking.all_in_price_paise)} ·{' '}
                    {t(lang, 'settlementLabel')}: {booking.settlement_status}
                  </Text>

                  {booking.status === 'pending' && (
                    <View style={styles.actionRow}>
                      <Pressable
                        disabled={busyId === booking.id}
                        onPress={() => void handleAccept(booking.id)}
                        style={styles.primaryButton}
                      >
                        <Text style={styles.primaryButtonText}>{t(lang, 'acceptBookingBtn')}</Text>
                      </Pressable>
                      <Pressable
                        disabled={busyId === booking.id}
                        onPress={() => void handleTransition(booking.id, 'rejected')}
                        style={styles.dangerButton}
                      >
                        <Text style={styles.dangerButtonText}>{t(lang, 'rejectBookingBtn')}</Text>
                      </Pressable>
                    </View>
                  )}

                  {booking.status === 'accepted' && (
                    <Pressable
                      disabled={busyId === booking.id}
                      onPress={() => void handleTransition(booking.id, 'in_progress')}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>{t(lang, 'startWorkBtn')}</Text>
                    </Pressable>
                  )}

                  {booking.status === 'in_progress' && (
                    <Pressable
                      disabled={busyId === booking.id}
                      onPress={() => void handleTransition(booking.id, 'completed')}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>{t(lang, 'markCompletedBtn')}</Text>
                    </Pressable>
                  )}

                  {booking.settlement_status === 'unpaid' &&
                    ['accepted', 'in_progress', 'completed'].includes(booking.status) && (
                      <View style={styles.actionRow}>
                        <Pressable
                          onPress={() => void handleSettlement(booking.id, 'cash_settled')}
                          style={styles.secondaryButton}
                        >
                          <Text style={styles.secondaryButtonText}>
                            {t(lang, 'markCashSettled')}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleSettlement(booking.id, 'upi_settled')}
                          style={styles.secondaryButton}
                        >
                          <Text style={styles.secondaryButtonText}>
                            {t(lang, 'markUpiSettled')}
                          </Text>
                        </Pressable>
                      </View>
                    )}
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  screenTitle: { color: colors.forest900, fontSize: 24, fontWeight: '800' },
  heroCard: {
    backgroundColor: colors.forest900,
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.md,
    elevation: 3,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.ink900, fontSize: 21, fontWeight: '800' },
  profileInfoCol: { flex: 1, gap: 3 },
  heroName: { color: colors.ivory50, fontSize: 20, fontWeight: '800' },
  heroSub: { color: colors.sage200, fontSize: 14, lineHeight: 19 },
  langRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  langChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(220,229,221,0.35)',
  },
  langChipActive: { backgroundColor: colors.ivory50, borderColor: colors.ivory50 },
  langChipText: { color: colors.ivory50, fontSize: 14, fontWeight: '700' },
  langChipTextActive: { color: colors.forest900 },
  goldButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.gold500,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  goldButtonText: { color: colors.ink900, fontSize: 15, fontWeight: '800' },
  outlineLightBtn: {
    minHeight: touchTargets.mobileMinDp,
    borderWidth: 1,
    borderColor: 'rgba(220,229,221,0.45)',
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
  },
  outlineLightText: { color: colors.ivory50, fontSize: 15, fontWeight: '700' },
  menuCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 18,
    overflow: 'hidden',
    elevation: 1,
  },
  menuRow: {
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuRowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.sage200,
  },
  menuRowPressed: { backgroundColor: colors.sage200 },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.sage200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextCol: { flex: 1, gap: 2 },
  menuTitle: { color: colors.ink900, fontSize: 16, fontWeight: '700' },
  menuSub: { color: colors.sage600, fontSize: 13, fontWeight: '500' },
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
  sectionTitle: { color: colors.ink900, fontSize: 19, fontWeight: '800', marginTop: 4 },
  linkText: { color: colors.forest700, fontSize: 15, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  statBox: {
    width: '48.2%',
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 16,
    padding: spacing.md,
    gap: 4,
  },
  statValue: {
    color: colors.ink900,
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 18,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  codeText: {
    color: colors.sage600,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statusText: {
    color: colors.forest900,
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  cardTitle: { color: colors.ink900, fontSize: 17, fontWeight: '800' },
  captionText: { color: colors.sage600, fontSize: 14, fontVariant: ['tabular-nums'] },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  primaryButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: 12,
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
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  secondaryButtonText: { color: colors.ink900, fontSize: 14, fontWeight: '700' },
  dangerButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory50,
    borderColor: colors.statusDanger,
    borderWidth: 1,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  dangerButtonText: { color: colors.statusDanger, fontSize: 15, fontWeight: '700' },
  utilRow: { gap: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.sage200 },
  utilTitle: { flex: 1, color: colors.forest900, fontSize: 14, fontWeight: '700' },
  utilAmount: {
    color: colors.forest700,
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  utilTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.sage200,
    overflow: 'hidden',
  },
  utilFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.forest700,
  },
});
