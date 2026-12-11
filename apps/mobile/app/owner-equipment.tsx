import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  GUJARAT_LOCATION_PRESETS,
  computeOwnerAnalytics,
  equipmentCreateSchema,
  formatPaiseToInr,
  rangeBounds,
  t,
  type Equipment,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';
import { getSupabaseClient } from '../src/lib/supabase';

export default function OwnerEquipmentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { configured, user, profile, lang } = useAuth();
  const isOwnerOrAdmin = profile?.role === 'owner' || profile?.role === 'admin';
  const [items, setItems] = useState<Equipment[]>([]);
  const [ownerBookings, setOwnerBookings] = useState<{ id: string; status: import('@khetrio/shared').BookingStatus; all_in_price_paise: number; time_range: string; completed_at: string | null; equipment_id: string }[]>([]);
  const [availabilityBlocks, setAvailabilityBlocks] = useState<{ id: string; equipment_id: string; time_range: string; reason: string }[]>([]);
  const [title, setTitle] = useState('');
  const [brandModel, setBrandModel] = useState('');
  const [hourlyRateInr, setHourlyRateInr] = useState('900');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async (uid: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setError(null);
    const { data, error: fetchError } = await supabase
      .from('equipment')
      .select('*')
      .eq('owner_id', uid)
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      return;
    }
    const list = (data as Equipment[]) ?? [];
    setItems(list);
    const [bookingResult, blockResult] = await Promise.all([
      supabase.from('bookings').select('id,status,all_in_price_paise,time_range,completed_at,equipment_id').eq('owner_id', uid),
      list.length ? supabase.from('availability_blocks').select('id,equipment_id,time_range,reason').in('equipment_id', list.map((item) => item.id)) : Promise.resolve({ data: [], error: null }),
    ]);
    if (bookingResult.error) setError(bookingResult.error.message);
    else setOwnerBookings((bookingResult.data ?? []) as typeof ownerBookings);
    if (blockResult.error) setError(blockResult.error.message);
    else setAvailabilityBlocks((blockResult.data ?? []) as typeof availabilityBlocks);
  }, []);

  useEffect(() => {
    if (user && isOwnerOrAdmin) {
      void loadList(user.id);
    }
  }, [user, isOwnerOrAdmin, loadList]);

  const handleConfirmPulse = async (equipmentId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setError(null);
    setNotice(null);
    const { error: updateError } = await supabase
      .from('equipment')
      .update({ availability_confirmed_at: new Date().toISOString() })
      .eq('id', equipmentId);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice(t(lang, 'confirmedJustNow'));
    await loadList(user.id);
  };

  const handleAddEquipment = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setError(null);
    setNotice(null);

    const preset = GUJARAT_LOCATION_PRESETS[1] ?? GUJARAT_LOCATION_PRESETS[0]!;
    const parsed = equipmentCreateSchema.safeParse({
      category: 'rotavator',
      title,
      brand_model: brandModel,
      condition: 'good',
      hourly_rate_paise: Math.round(Number(hourlyRateInr) * 100),
      delivery_fee_paise: 20000,
      operator_included: true,
      fuel_included: true,
      service_radius_km: 20,
      village: preset.village,
      taluka: preset.taluka,
      district: preset.district,
      lat: preset.lat,
      lng: preset.lng,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid equipment details');
      return;
    }

    setBusy(true);
    const { error: insertError } = await supabase.from('equipment').insert({
      owner_id: user.id,
      category: parsed.data.category,
      title: parsed.data.title,
      brand_model: parsed.data.brand_model,
      condition: parsed.data.condition,
      hourly_rate_paise: parsed.data.hourly_rate_paise ?? null,
      delivery_fee_paise: parsed.data.delivery_fee_paise,
      operator_included: parsed.data.operator_included,
      fuel_included: parsed.data.fuel_included,
      service_radius_km: parsed.data.service_radius_km,
      village: parsed.data.village,
      taluka: parsed.data.taluka,
      district: parsed.data.district,
      location: `SRID=4326;POINT(${parsed.data.lng} ${parsed.data.lat})`,
      availability_confirmed_at: new Date().toISOString(),
    });
    setBusy(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setTitle('');
    setBrandModel('');
    setNotice('Equipment listing saved.');
    await loadList(user.id);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <Stack.Screen options={{ title: t(lang, 'ownerEquipmentTitle') }} />
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingBottom: Math.max(insets.bottom, 24) + 24 },
        ]}
      >
        {!configured ? (
          <View style={styles.warningCard}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        ) : !user ? (
          <View style={styles.card}>
            <Text style={styles.bodyText}>{t(lang, 'authRequiredNotice')}</Text>
            <Pressable
              onPress={() => router.replace('/login')}
              accessibilityRole="button"
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t(lang, 'signIn')}</Text>
            </Pressable>
          </View>
        ) : !isOwnerOrAdmin ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Owner Account Required</Text>
            <Text style={styles.bodyText}>
              Switch your role to Equipment Owner in Profile to add and manage machinery.
            </Text>
            <Pressable
              onPress={() => router.push('/onboarding')}
              accessibilityRole="button"
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>Open Profile</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {error && <View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => user && void loadList(user.id)} accessibilityRole="button" style={styles.retryButton}><Text style={styles.retryButtonText}>{t(lang, 'retry')}</Text></Pressable></View>}
            {notice && <Text style={styles.successText}>{notice}</Text>}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(lang, 'utilizationTitle')}</Text>
              {(() => {
                const analytics = computeOwnerAnalytics(items, ownerBookings);
                const { summary } = analytics;
                return (
                  <>
                    <View style={styles.metricGrid}>
                      {[
                        [t(lang, 'completedEarnings'), formatPaiseToInr(summary.completedEarningsPaise)],
                        [t(lang, 'confirmedUpcomingValue'), formatPaiseToInr(summary.confirmedUpcomingValuePaise)],
                        [t(lang, 'fleetUtilizationLabel'), `${analytics.fleetUtilizationPercent}%`],
                        [t(lang, 'bookedHoursLabel'), `${analytics.totalBookedHours} hrs`],
                      ].map(([label, value]) => (
                        <View key={label} style={styles.metric}>
                          <Text style={styles.metricLabel}>{label}</Text>
                          <Text style={styles.metricValue}>{value}</Text>
                        </View>
                      ))}
                    </View>
                    {analytics.machineBreakdown.map((m) => (
                      <View key={`util-${m.equipmentId}`} style={styles.utilRow}>
                        <Text style={styles.timelineTitle} numberOfLines={1}>
                          {m.title} · {m.utilizationPercent}%
                        </Text>
                        <View style={styles.utilTrack}>
                          <View
                            style={[
                              styles.utilFill,
                              {
                                width: `${Math.min(
                                  100,
                                  Math.max(m.utilizationPercent > 0 ? 6 : 0, m.utilizationPercent)
                                )}%`,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.metricLabel}>
                          {formatPaiseToInr(m.completedEarningsPaise + m.upcomingEarningsPaise)} ·{' '}
                          {m.bookedHours} hrs · {m.completedJobs} completed
                        </Text>
                      </View>
                    ))}
                  </>
                );
              })()}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(lang, 'availabilityTimeline')} · {t(lang, 'nextSevenDays')}</Text>
              {items.length === 0 ? <Text style={styles.bodyText}>{t(lang, 'noOwnerEquipment')}</Text> : items.map((item) => (
                <View key={`timeline-${item.id}`} style={styles.timelineEquipment}>
                  <Text style={styles.timelineTitle}>{item.title}</Text>
                  {Array.from({ length: 7 }, (_, offset) => {
                    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() + offset);
                    const end = new Date(start); end.setDate(end.getDate() + 1);
                    const slots: { id: string; text: string; blocked: boolean }[] = [];
                    for (const booking of ownerBookings) {
                      if (booking.equipment_id !== item.id || !['accepted', 'in_progress'].includes(booking.status)) continue;
                      const bounds = rangeBounds(booking.time_range);
                      if (bounds && bounds.start < end && bounds.end > start) slots.push({ id: booking.id, text: `${t(lang, 'bookedSlot')} · ${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(bounds.start)}–${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(bounds.end)}`, blocked: false });
                    }
                    for (const block of availabilityBlocks) {
                      if (block.equipment_id !== item.id) continue;
                      const bounds = rangeBounds(block.time_range);
                      if (bounds && bounds.start < end && bounds.end > start) slots.push({ id: block.id, text: `${block.reason === 'maintenance' ? t(lang, 'blockedMaintenance') : t(lang, 'blockedPersonalUse')} · ${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(bounds.start)}–${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(bounds.end)}`, blocked: true });
                    }
                    return <View key={start.toISOString()} style={styles.timelineDay}><Text style={styles.timelineDate}>{new Intl.DateTimeFormat(lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' }).format(start)}</Text>{slots.length ? slots.map((slot) => <Text key={slot.id} style={slot.blocked ? styles.blockedSlot : styles.bookedSlot}>{slot.text}</Text>) : <Text style={styles.openSlot}>{t(lang, 'openWindow')}</Text>}</View>;
                  })}
                </View>
              ))}
            </View>

            {items.map((item) => (
              <View key={item.id} style={styles.card}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.bodyText}>
                  {item.brand_model} · {formatPaiseToInr(item.hourly_rate_paise)}
                  {t(lang, 'perHour')}
                </Text>
                <Pressable
                  onPress={() => handleConfirmPulse(item.id)}
                  accessibilityRole="button"
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{t(lang, 'confirmAvailableNow')}</Text>
                </Pressable>
              </View>
            ))}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(lang, 'addEquipment')}</Text>
              <Text style={styles.label}>Title</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Mahindra 575 DI + 6ft Rotavator"
                style={styles.input}
              />
              <Text style={styles.label}>Brand &amp; Model</Text>
              <TextInput
                value={brandModel}
                onChangeText={setBrandModel}
                placeholder="Mahindra 575 DI"
                style={styles.input}
              />
              <Text style={styles.label}>Hourly Rate (₹)</Text>
              <TextInput
                value={hourlyRateInr}
                onChangeText={setHourlyRateInr}
                keyboardType="numeric"
                style={styles.input}
              />
              <Pressable
                disabled={busy}
                onPress={handleAddEquipment}
                accessibilityRole="button"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>{t(lang, 'addEquipment')}</Text>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md },
  errorBox: { backgroundColor: colors.statusDangerBg, borderRadius: radii.md, padding: spacing.md, gap: spacing.sm },
  retryButton: { minHeight: touchTargets.mobileMinDp, borderColor: colors.statusDanger, borderWidth: 1, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  retryButtonText: { color: colors.statusDanger, fontSize: typography.bodyMinPx, fontWeight: '700' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metric: { width: '48%', backgroundColor: colors.ivory50, borderRadius: radii.md, padding: spacing.sm, gap: 2 },
  metricLabel: { color: colors.sage600, fontSize: typography.captionMinPx },
  metricValue: { color: colors.ink900, fontSize: typography.cardTitlePx, fontWeight: '700' },
  timelineEquipment: { gap: spacing.xs, borderTopWidth: 1, borderColor: colors.sage200, paddingTop: spacing.sm },
  timelineTitle: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  timelineDay: { backgroundColor: colors.ivory50, borderRadius: radii.md, padding: spacing.sm, gap: spacing.xs },
  timelineDate: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '600' },
  bookedSlot: { color: colors.forest900, backgroundColor: colors.sage200, padding: spacing.xs, fontSize: typography.captionMinPx },
  blockedSlot: { color: colors.statusWarning, backgroundColor: colors.gold100, padding: spacing.xs, fontSize: typography.captionMinPx },
  openSlot: { color: colors.statusSuccess, fontSize: typography.captionMinPx },
  warningCard: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  warningTitle: { color: colors.statusWarning, fontSize: typography.cardTitlePx, fontWeight: '700' },
  warningBody: { color: colors.statusWarning, fontSize: typography.bodyMinPx },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardTitle: { color: colors.ink900, fontSize: typography.cardTitlePx, fontWeight: '700' },
  label: { color: colors.ink900, fontSize: typography.captionMinPx, fontWeight: '600' },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  input: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory50,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.bodyMinPx,
    color: colors.ink900,
  },
  primaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  primaryButtonText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '700' },
  errorText: {
    backgroundColor: colors.statusDangerBg,
    color: colors.statusDanger,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
  successText: {
    backgroundColor: colors.statusSuccessBg,
    color: colors.statusSuccess,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: typography.bodyMinPx,
  },
  utilRow: { gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.sage200 },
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

