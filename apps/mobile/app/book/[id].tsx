import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  calculateAllInPricePaise,
  formatPaiseToInr,
  generateIdempotencyKey,
  getIndiaDateInputValue,
  t,
  type Equipment,
  type OfflineBookingDraft,
  type PricingUnit,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import {
  fetchPublicEquipmentById,
  getCachedEquipmentById,
} from '../../src/lib/equipment-cache';
import {
  readMobileOfflineDrafts,
  removeMobileOfflineDraft,
  saveMobileOfflineDraft,
} from '../../src/lib/offline-drafts';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function MobileBookEquipmentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, resumeDraft } = useLocalSearchParams<{ id: string; resumeDraft?: string }>();
  const { lang, user, profile } = useAuth();

  const [equipment, setEquipment] = useState<Equipment | null>(() =>
    id ? getCachedEquipmentById(id) : null
  );
  const [loading, setLoading] = useState(() => !(id && getCachedEquipmentById(id)));
  const [pricingUnit, setPricingUnit] = useState<PricingUnit>('hourly');
  const [quantity, setQuantity] = useState('3');
  const [startDate, setStartDate] = useState(() => getIndiaDateInputValue(1));
  const [startHour, setStartHour] = useState('08:00');
  const [durationHours, setDurationHours] = useState('4');
  const [workType, setWorkType] = useState('Rotavation');
  const [plotVillage, setPlotVillage] = useState(profile?.village ?? '');
  const [farmerNotes, setFarmerNotes] = useState('');
  const [deliveryRequired, setDeliveryRequired] = useState(true);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedOfflineReady, setSavedOfflineReady] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) return;
      if (!getCachedEquipmentById(id)) setLoading(true);
      const eq = await fetchPublicEquipmentById(id);
      if (!active) return;

      if (eq) {
        setEquipment(eq);
        if (!eq.hourly_rate_paise) {
          if (eq.daily_rate_paise) setPricingUnit('daily');
          else if (eq.per_acre_rate_paise) setPricingUnit('per_acre');
        }
      } else {
        setEquipment(null);
      }

      if (resumeDraft) {
        const drafts = await readMobileOfflineDrafts();
        const match = drafts.find((d) => d.idempotency_key === resumeDraft);
        if (match && active) {
          setPricingUnit(match.pricing_unit);
          setQuantity(String(match.quantity));
          setWorkType(match.work_type);
          setPlotVillage(match.plot_village);
          setFarmerNotes(match.farmer_notes ?? '');
          setDeliveryRequired(match.delivery_required);
          setIdempotencyKey(match.idempotency_key);
          const startDt = new Date(match.start_iso);
          const endDt = new Date(match.end_iso);
          if (!Number.isNaN(startDt.getTime())) {
            setStartDate(startDt.toISOString().slice(0, 10));
            setStartHour(
              `${String(startDt.getHours()).padStart(2, '0')}:${String(startDt.getMinutes()).padStart(2, '0')}`
            );
            const hrs = Math.max(
              1,
              Math.round((endDt.getTime() - startDt.getTime()) / (60 * 60 * 1000))
            );
            setDurationHours(String(hrs));
          }
          setNotice('Your booking details are restored. Tap below to send your request.');
        }
      }

      setLoading(false);
    }

    void load();
    return () => {
      active = false;
    };
  }, [id, resumeDraft]);

  useEffect(() => {
    if (profile?.village && !resumeDraft) {
      setPlotVillage(profile.village);
    }
  }, [profile?.village, resumeDraft]);

  const numericQty = Math.max(0.5, Number(quantity) || 1);
  const numericDuration = Math.max(1, Number(durationHours) || 3);

  const unitRatePaise = useMemo(() => {
    if (!equipment) return 0;
    if (pricingUnit === 'hourly') return equipment.hourly_rate_paise ?? 0;
    if (pricingUnit === 'daily') return equipment.daily_rate_paise ?? 0;
    return equipment.per_acre_rate_paise ?? 0;
  }, [equipment, pricingUnit]);

  const breakdown = useMemo(() => {
    if (!equipment || unitRatePaise <= 0) return null;
    try {
      return calculateAllInPricePaise({
        pricing_unit: pricingUnit,
        unit_rate_paise: unitRatePaise,
        quantity: numericQty,
        delivery_required: deliveryRequired,
        delivery_fee_paise: equipment.delivery_fee_paise,
        operator_included: equipment.operator_included,
        fuel_included: equipment.fuel_included,
      });
    } catch {
      return null;
    }
  }, [equipment, pricingUnit, unitRatePaise, numericQty, deliveryRequired]);

  function buildDraftObject(): OfflineBookingDraft | null {
    if (!equipment || !breakdown) return null;
    const startDt = new Date(`${startDate}T${startHour}:00+05:30`);
    if (Number.isNaN(startDt.getTime())) return null;
    const startIso = startDt.toISOString();
    const endIso = new Date(
      startDt.getTime() + numericDuration * 60 * 60 * 1000
    ).toISOString();

    return {
      idempotency_key: idempotencyKey,
      farmer_id: user?.id ?? null,
      equipment_id: equipment.id,
      equipment_title: equipment.title,
      start_iso: startIso,
      end_iso: endIso,
      pricing_unit: pricingUnit,
      quantity: numericQty,
      delivery_required: deliveryRequired,
      work_type: workType.trim() || 'Field Operation',
      plot_village: plotVillage.trim() || equipment.village,
      farmer_notes: farmerNotes.trim(),
      estimated_all_in_paise: breakdown.all_in_price_paise,
      status: 'draft_offline',
      created_at: new Date().toISOString(),
    };
  }

  async function handleSaveOfflineDraft() {
    setError(null);
    const draft = buildDraftObject();
    if (!draft) {
      setError(t(lang, 'invalidSearchWindow'));
      return;
    }
    try {
      await saveMobileOfflineDraft(draft);
      setSavedOfflineReady(true);
      setNotice(t(lang, 'offlineDraftBanner'));
      setIdempotencyKey(generateIdempotencyKey());
    } catch {
      setError('Could not store offline draft on device. Please try again.');
    }
  }

  async function handleSubmit() {
    setError(null);
    setNotice(null);
    if (!equipment || !breakdown) return;

    const draft = buildDraftObject();
    if (!draft) {
      setError(t(lang, 'invalidSearchWindow'));
      return;
    }

    // Guest flow: allow full selection & pricing first, then ask to sign in only at the final step!
    if (!user) {
      await saveMobileOfflineDraft(draft);
      const returnPath = `/book/${equipment.id}?resumeDraft=${encodeURIComponent(draft.idempotency_key)}`;
      router.push(`/login?next=${encodeURIComponent(returnPath)}` as never);
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      await saveMobileOfflineDraft(draft);
      setNotice(t(lang, 'offlineDraftBanner'));
      return;
    }

    setBusy(true);
    try {
      const { error: rpcErr } = await supabase.rpc('create_booking_request', {
        p_equipment_id: equipment.id,
        p_idempotency_key: draft.idempotency_key,
        p_time_range: `[${draft.start_iso},${draft.end_iso})`,
        p_pricing_unit: pricingUnit,
        p_quantity: numericQty,
        p_delivery_required: deliveryRequired,
        p_work_type: draft.work_type,
        p_plot_village: draft.plot_village,
        p_plot_lat: null,
        p_plot_lng: null,
        p_farmer_notes: draft.farmer_notes || null,
        p_farmer_id: null,
      });

      setBusy(false);

      if (rpcErr) {
        if (
          rpcErr.message.includes('SLOT_ALREADY_BOOKED') ||
          rpcErr.message.includes('EQUIPMENT_BLOCKED_FOR_WINDOW') ||
          rpcErr.code === '23P01'
        ) {
          setError(t(lang, 'slotConflictError'));
          return;
        }
        await saveMobileOfflineDraft(draft);
        setError(`${rpcErr.message} — Saved as DRAFT_OFFLINE.`);
        return;
      }

      await removeMobileOfflineDraft(draft.idempotency_key);
      router.replace('/(tabs)/bookings');
    } catch {
      setBusy(false);
      await saveMobileOfflineDraft(draft);
      setNotice(t(lang, 'offlineDraftBanner'));
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: t(lang, 'requestBooking') }} />
        <ActivityIndicator style={{ marginTop: 48 }} size="large" color={colors.forest700} />
      </SafeAreaView>
    );
  }

  if (!equipment) {
    return (
      <SafeAreaView style={styles.safe} edges={['bottom']}>
        <Stack.Screen options={{ title: t(lang, 'requestBooking') }} />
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

  const availableUnits: PricingUnit[] = [
    ...(equipment.hourly_rate_paise ? (['hourly'] as const) : []),
    ...(equipment.daily_rate_paise ? (['daily'] as const) : []),
    ...(equipment.per_acre_rate_paise ? (['per_acre'] as const) : []),
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Stack.Screen options={{ title: t(lang, 'requestBooking') }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: Math.max(insets.bottom, 24) + 28 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.summaryHeader}>
            <Text style={styles.eqTitle}>{equipment.title}</Text>
            <Text style={styles.eqMeta}>
              {equipment.village}, {equipment.taluka}
            </Text>
          </View>

          {!user && (
            <View style={styles.guestBanner}>
              <Ionicons name="information-circle-outline" size={18} color={colors.forest700} />
              <Text style={styles.guestBannerText}>{t(lang, 'guestBookingNote')}</Text>
            </View>
          )}

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
          {notice && (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{notice}</Text>
              {savedOfflineReady && (
                <Pressable
                  onPress={() => router.replace('/(tabs)/bookings')}
                  style={styles.noticeActionBtn}
                >
                  <Ionicons name="folder-open-outline" size={16} color={colors.ivory50} />
                  <Text style={styles.noticeActionBtnText}>Open My Bookings &amp; Drafts</Text>
                </Pressable>
              )}
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.label}>{t(lang, 'pricingUnitLabel')}</Text>
            <View style={styles.unitRow}>
              {availableUnits.map((unit) => {
                const active = pricingUnit === unit;
                const label =
                  unit === 'hourly'
                    ? t(lang, 'perHour')
                    : unit === 'daily'
                      ? t(lang, 'perDay')
                      : t(lang, 'perAcre');
                return (
                  <Pressable
                    key={unit}
                    onPress={() => setPricingUnit(unit)}
                    style={[styles.unitBtn, active && styles.unitBtnActive]}
                  >
                    <Text style={[styles.unitText, active && styles.unitTextActive]}>
                      {label.replace('/', '')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>{t(lang, 'quantityLabel')}</Text>
            <TextInput
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="decimal-pad"
              style={styles.input}
            />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
                <TextInput value={startDate} onChangeText={setStartDate} style={styles.input} />
              </View>
              <View style={{ width: 110 }}>
                <Text style={styles.label}>Start (HH:MM)</Text>
                <TextInput value={startHour} onChangeText={setStartHour} style={styles.input} />
              </View>
            </View>

            <Text style={styles.label}>Slot Duration (Hours)</Text>
            <TextInput
              value={durationHours}
              onChangeText={setDurationHours}
              keyboardType="numeric"
              style={styles.input}
            />

            <Text style={styles.label}>{t(lang, 'workTypeLabel')}</Text>
            <TextInput value={workType} onChangeText={setWorkType} style={styles.input} />

            <Text style={styles.label}>{t(lang, 'plotVillageLabel')}</Text>
            <TextInput value={plotVillage} onChangeText={setPlotVillage} style={styles.input} />

            <Text style={styles.label}>{t(lang, 'farmerNotesLabel')}</Text>
            <TextInput
              value={farmerNotes}
              onChangeText={setFarmerNotes}
              placeholder="Road access, crop type..."
              placeholderTextColor={colors.sage600}
              style={styles.input}
            />

            <View style={styles.switchRow}>
              <Text style={styles.label}>{t(lang, 'deliveryRequiredLabel')}</Text>
              <Switch
                value={deliveryRequired}
                onValueChange={setDeliveryRequired}
                trackColor={{ true: colors.forest700 }}
              />
            </View>
          </View>

          {breakdown && (
            <View style={styles.priceCard}>
              <Text style={styles.priceTitle}>{t(lang, 'allInPriceTitle')}</Text>
              <View style={styles.priceRow}>
                <Text style={styles.priceLbl}>{t(lang, 'baseChargeLabel')}</Text>
                <Text style={styles.priceAmt}>{formatPaiseToInr(breakdown.base_paise)}</Text>
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.priceLbl}>{t(lang, 'deliveryFeeLabel')}</Text>
                <Text style={styles.priceAmt}>
                  {formatPaiseToInr(breakdown.delivery_fee_paise)}
                </Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLbl}>{t(lang, 'totalAllInLabel')}</Text>
                <Text style={styles.totalAmt}>
                  {formatPaiseToInr(breakdown.all_in_price_paise)}
                </Text>
              </View>
              <Text style={styles.privacy}>{t(lang, 'contactLockedNotice')}</Text>
            </View>
          )}

          <Pressable onPress={handleSubmit} disabled={busy} style={styles.primaryBtn}>
            {busy ? (
              <ActivityIndicator color={colors.ivory50} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {user
                  ? t(lang, 'submitBookingRequest')
                  : t(lang, 'signInToCompleteBooking')}
              </Text>
            )}
          </Pressable>

          <Pressable onPress={() => void handleSaveOfflineDraft()} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>{t(lang, 'saveOfflineDraft')}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ivory50 },
  scroll: { padding: 16, gap: 14 },
  summaryHeader: {
    backgroundColor: colors.forest900,
    borderRadius: 14,
    padding: 16,
    gap: 4,
  },
  eqTitle: { color: colors.ivory50, fontSize: 19, fontWeight: '800' },
  eqMeta: { color: colors.sage200, fontSize: 14 },
  guestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EAF3EC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.sage200,
    padding: 12,
  },
  guestBannerText: {
    flex: 1,
    fontSize: 13,
    color: colors.forest900,
    fontWeight: '600',
    lineHeight: 19,
  },
  card: {
    backgroundColor: colors.ivory100,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.sage200,
    padding: 16,
    gap: 10,
  },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink900 },
  input: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory50,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.ink900,
  },
  row2: { flexDirection: 'row', gap: 10 },
  unitRow: { flexDirection: 'row', gap: 8 },
  unitBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitBtnActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  unitText: { fontSize: 14, fontWeight: '600', color: colors.forest900 },
  unitTextActive: { color: colors.ivory50 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  priceCard: {
    backgroundColor: colors.ivory100,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.gold500,
    padding: 16,
    gap: 8,
  },
  priceTitle: { fontSize: 16, fontWeight: '800', color: colors.forest900 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between' },
  priceLbl: { fontSize: 14, color: colors.sage600 },
  priceAmt: { fontSize: 14, fontWeight: '700', color: colors.ink900 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.sage200,
    paddingTop: 8,
  },
  totalLbl: { fontSize: 16, fontWeight: '800', color: colors.forest900 },
  totalAmt: { fontSize: 20, fontWeight: '800', color: colors.forest900 },
  privacy: { fontSize: 12, color: colors.sage600 },
  primaryBtn: {
    minHeight: 54,
    borderRadius: 12,
    backgroundColor: colors.forest700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700', color: colors.ivory50 },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.gold500,
    backgroundColor: '#FFF8EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { fontSize: 15, fontWeight: '700', color: colors.ink900 },
  errorBox: {
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#FDECEC',
    borderWidth: 1,
    borderColor: colors.statusDanger,
  },
  errorText: { color: colors.statusDanger, fontSize: 14, fontWeight: '600' },
  noticeBox: {
    borderRadius: 10,
    padding: 12,
    gap: 10,
    backgroundColor: '#FFF6E6',
    borderWidth: 1,
    borderColor: colors.gold500,
  },
  noticeText: { color: colors.ink900, fontSize: 14, fontWeight: '600' },
  noticeActionBtn: {
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: colors.forest700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  noticeActionBtnText: { color: colors.ivory50, fontSize: 14, fontWeight: '700' },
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
