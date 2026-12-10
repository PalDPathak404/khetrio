import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  DEMO_EQUIPMENT_CATALOG,
  bookingRequestInputSchema,
  calculateAllInPricePaise,
  formatPaiseToInr,
  generateIdempotencyKey,
  t,
  type Equipment,
  type OfflineBookingDraft,
  type PricingUnit,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import {
  removeMobileOfflineDraft,
  saveMobileOfflineDraft,
} from '../../src/lib/offline-drafts';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function BookEquipmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { lang } = useAuth();

  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [dateStr, setDateStr] = useState('2026-12-22');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:00');
  const [pricingUnit, setPricingUnit] = useState<PricingUnit>('hourly');
  const [quantity, setQuantity] = useState('3');
  const [deliveryRequired, setDeliveryRequired] = useState(true);
  const [workType, setWorkType] = useState('Cotton stubble rotavation');
  const [plotVillage, setPlotVillage] = useState('Ribda');
  const [farmerNotes, setFarmerNotes] = useState('');
  const [idempotencyKey] = useState(() => generateIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedDraft, setSavedDraft] = useState<OfflineBookingDraft | null>(null);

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

    supabase
      .from('equipment')
      .select('*')
      .eq('id', id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setEquipment(data as Equipment);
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

  const unitRatePaise = useMemo(() => {
    if (!equipment) return 0;
    if (pricingUnit === 'hourly') return equipment.hourly_rate_paise ?? 0;
    if (pricingUnit === 'daily') return equipment.daily_rate_paise ?? 0;
    return equipment.per_acre_rate_paise ?? 0;
  }, [equipment, pricingUnit]);

  const breakdown = useMemo(() => {
    const qty = Number(quantity);
    if (!equipment || unitRatePaise <= 0 || !Number.isFinite(qty) || qty <= 0) {
      return null;
    }
    return calculateAllInPricePaise({
      pricing_unit: pricingUnit,
      unit_rate_paise: unitRatePaise,
      quantity: qty,
      delivery_required: deliveryRequired,
      delivery_fee_paise: equipment.delivery_fee_paise,
      operator_included: equipment.operator_included,
      fuel_included: equipment.fuel_included,
    });
  }, [equipment, pricingUnit, unitRatePaise, quantity, deliveryRequired]);

  const buildDraft = (): OfflineBookingDraft | null => {
    if (!equipment || !breakdown) return null;
    return {
      idempotency_key: idempotencyKey,
      equipment_id: equipment.id,
      equipment_title: equipment.title,
      start_iso: `${dateStr}T${startTime}:00+05:30`,
      end_iso: `${dateStr}T${endTime}:00+05:30`,
      pricing_unit: pricingUnit,
      quantity: Number(quantity),
      delivery_required: deliveryRequired,
      work_type: workType.trim(),
      plot_village: plotVillage.trim(),
      farmer_notes: farmerNotes.trim(),
      estimated_all_in_paise: breakdown.all_in_price_paise,
      status: 'draft_offline',
      created_at: new Date().toISOString(),
    };
  };

  const handleSaveOffline = async () => {
    setError(null);
    const draft = buildDraft();
    if (!draft) {
      setError('Select valid quantity and pricing unit.');
      return;
    }
    await saveMobileOfflineDraft(draft);
    setSavedDraft(draft);
  };

  const handleSubmit = async (draftToSend?: OfflineBookingDraft) => {
    const draft = draftToSend ?? buildDraft();
    if (!draft) {
      setError('Select valid quantity and pricing unit.');
      return;
    }

    const parsed = bookingRequestInputSchema.safeParse({
      equipment_id: draft.equipment_id,
      idempotency_key: draft.idempotency_key,
      start_iso: draft.start_iso,
      end_iso: draft.end_iso,
      pricing_unit: draft.pricing_unit,
      quantity: draft.quantity,
      delivery_required: draft.delivery_required,
      work_type: draft.work_type,
      plot_village: draft.plot_village,
      farmer_notes: draft.farmer_notes || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid booking input');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      await saveMobileOfflineDraft(draft);
      setSavedDraft(draft);
      return;
    }

    setBusy(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc('create_booking_request', {
      p_equipment_id: parsed.data.equipment_id,
      p_idempotency_key: parsed.data.idempotency_key,
      p_time_range: `[${parsed.data.start_iso},${parsed.data.end_iso})`,
      p_pricing_unit: parsed.data.pricing_unit,
      p_quantity: parsed.data.quantity,
      p_delivery_required: parsed.data.delivery_required,
      p_work_type: parsed.data.work_type,
      p_plot_village: parsed.data.plot_village,
      p_plot_lat: null,
      p_plot_lng: null,
      p_farmer_notes: parsed.data.farmer_notes ?? null,
      p_farmer_id: null,
    });
    setBusy(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    await removeMobileOfflineDraft(draft.idempotency_key);
    router.replace('/bookings');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: t(lang, 'bookingRequestTitle') }} />
      <ScrollView contentContainerStyle={styles.container}>
        {savedDraft && (
          <View style={styles.draftBanner}>
            <Text style={styles.draftBannerText}>{t(lang, 'offlineDraftBanner')}</Text>
            <Pressable
              onPress={() => handleSubmit(savedDraft)}
              accessibilityRole="button"
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t(lang, 'syncDraftNow')}</Text>
            </Pressable>
          </View>
        )}

        {!equipment ? (
          <Text style={styles.bodyText}>Loading equipment...</Text>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{equipment.title}</Text>
            {error && <Text style={styles.errorText}>{error}</Text>}

            <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
            <TextInput value={dateStr} onChangeText={setDateStr} style={styles.input} />

            <View style={styles.row}>
              <View style={styles.flexOne}>
                <Text style={styles.label}>Start (HH:MM)</Text>
                <TextInput value={startTime} onChangeText={setStartTime} style={styles.input} />
              </View>
              <View style={styles.flexOne}>
                <Text style={styles.label}>End (HH:MM)</Text>
                <TextInput value={endTime} onChangeText={setEndTime} style={styles.input} />
              </View>
            </View>

            <Text style={styles.label}>{t(lang, 'pricingUnitLabel')}</Text>
            <View style={styles.row}>
              {(['hourly', 'daily', 'per_acre'] as const).map((unit) => {
                const active = pricingUnit === unit;
                return (
                  <Pressable
                    key={unit}
                    onPress={() => setPricingUnit(unit)}
                    accessibilityRole="button"
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{unit}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>{t(lang, 'quantityLabel')}</Text>
            <TextInput
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="numeric"
              style={styles.input}
            />

            <Text style={styles.label}>{t(lang, 'workTypeLabel')}</Text>
            <TextInput value={workType} onChangeText={setWorkType} style={styles.input} />

            <Text style={styles.label}>{t(lang, 'plotVillageLabel')}</Text>
            <TextInput value={plotVillage} onChangeText={setPlotVillage} style={styles.input} />

            <View style={styles.switchRow}>
              <Text style={styles.label}>
                {t(lang, 'deliveryRequiredLabel')} ({formatPaiseToInr(equipment.delivery_fee_paise)})
              </Text>
              <Switch value={deliveryRequired} onValueChange={setDeliveryRequired} />
            </View>

            <Text style={styles.label}>{t(lang, 'farmerNotesLabel')}</Text>
            <TextInput value={farmerNotes} onChangeText={setFarmerNotes} style={styles.input} />

            {breakdown && (
              <View style={styles.priceBox}>
                <Text style={styles.priceTitle}>{t(lang, 'allInPriceTitle')}</Text>
                <Text style={styles.bodyText}>
                  {t(lang, 'baseChargeLabel')}: {formatPaiseToInr(breakdown.base_paise)}
                </Text>
                <Text style={styles.bodyText}>
                  {t(lang, 'deliveryFeeLabel')}: {formatPaiseToInr(breakdown.delivery_fee_paise)}
                </Text>
                <Text style={styles.totalText}>
                  {t(lang, 'totalAllInLabel')}: {formatPaiseToInr(breakdown.all_in_price_paise)}
                </Text>
              </View>
            )}

            <Pressable
              disabled={busy}
              onPress={() => handleSubmit()}
              accessibilityRole="button"
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t(lang, 'submitBookingRequest')}</Text>
            </Pressable>

            <Pressable
              onPress={handleSaveOffline}
              accessibilityRole="button"
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>{t(lang, 'saveOfflineDraft')}</Text>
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
  draftBanner: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  draftBannerText: { color: colors.statusWarning, fontSize: typography.bodyMinPx, fontWeight: '700' },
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
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  flexOne: { flex: 1, minWidth: 120 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  chip: {
    minHeight: touchTargets.mobileMinDp,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory50,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  chipText: { color: colors.ink900, fontSize: typography.captionMinPx, fontWeight: '600' },
  chipTextActive: { color: colors.ivory50 },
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
  priceBox: {
    backgroundColor: colors.ivory50,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  priceTitle: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  totalText: { color: colors.forest900, fontSize: typography.cardTitlePx, fontWeight: '700' },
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

