import { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import {
  DEMO_EQUIPMENT_CATALOG,
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  VOICE_SAMPLE_PHRASES,
  calculateHaversineKm,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  getLowestRatePaise,
  parseVoiceDiscoveryQuery,
  t,
  type EquipmentListingItem,
  type FarmWorkOperation,
  type PreferredLanguage,
  type VoiceDiscoveryResult,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';
import { getSupabaseClient } from '../src/lib/supabase';

const RADIUS_OPTIONS = [10, 15, 25, 50] as const;

function getOperationLabel(lang: PreferredLanguage, op: FarmWorkOperation): string {
  switch (op) {
    case 'ploughing':
      return t(lang, 'opPloughing');
    case 'rotavation':
      return t(lang, 'opRotavation');
    case 'sowing':
      return t(lang, 'opSowing');
    case 'spraying':
      return t(lang, 'opSpraying');
    case 'harvesting':
      return t(lang, 'opHarvesting');
    case 'haulage':
      return t(lang, 'opHaulage');
    case 'leveling':
      return t(lang, 'opLeveling');
  }
}

export default function ExploreScreen() {
  const router = useRouter();
  const { lang } = useAuth();
  const [presetId, setPresetId] = useState('ribda');
  const [radiusKm, setRadiusKm] = useState(25);
  const [operation, setOperation] = useState<FarmWorkOperation | 'all'>('all');
  const [sortMode, setSortMode] = useState<'nearest' | 'lowest_rate'>('nearest');
  const [voiceText, setVoiceText] = useState('');
  const [voiceParsed, setVoiceParsed] = useState<VoiceDiscoveryResult | null>(null);
  const [items, setItems] = useState<EquipmentListingItem[]>([]);
  const [usingDemoData, setUsingDemoData] = useState(true);
  const [loading, setLoading] = useState(true);

  const selectedPreset = useMemo(
    () =>
      GUJARAT_LOCATION_PRESETS.find((p) => p.id === presetId) ?? GUJARAT_LOCATION_PRESETS[0]!,
    [presetId]
  );

  useEffect(() => {
    let active = true;

    const loadFallback = () => {
      const computed = DEMO_EQUIPMENT_CATALOG.map((item) => ({
        ...item,
        distance_km:
          item.lat !== undefined && item.lng !== undefined
            ? Number(
                calculateHaversineKm(
                  selectedPreset.lat,
                  selectedPreset.lng,
                  item.lat,
                  item.lng
                ).toFixed(1)
              )
            : item.distance_km,
      })).filter((item) => item.distance_km <= radiusKm);

      if (active) {
        setItems(computed);
        setUsingDemoData(true);
        setLoading(false);
      }
    };

    const supabase = getSupabaseClient();
    if (!supabase) {
      loadFallback();
      return () => {
        active = false;
      };
    }

    setLoading(true);
    supabase
      .rpc('search_nearby_equipment', {
        p_lat: selectedPreset.lat,
        p_lng: selectedPreset.lng,
        p_radius_km: radiusKm,
        p_category: null,
      })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          loadFallback();
          return;
        }
        setItems((data as EquipmentListingItem[]) ?? []);
        setUsingDemoData(false);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedPreset, radiusKm]);

  const filteredItems = useMemo(() => {
    const opDef =
      operation === 'all' ? null : FARMWORK_OPERATIONS.find((o) => o.id === operation) ?? null;
    const list = items.filter((item) => {
      if (opDef && !opDef.categories.includes(item.category)) return false;
      return true;
    });
    return [...list].sort((a, b) =>
      sortMode === 'lowest_rate'
        ? getLowestRatePaise(a) - getLowestRatePaise(b)
        : a.distance_km - b.distance_km
    );
  }, [items, operation, sortMode]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: t(lang, 'exploreTitle') }} />
      <ScrollView contentContainerStyle={styles.container}>
        {usingDemoData && (
          <View style={styles.demoBanner}>
            <Text style={styles.demoBannerText}>{t(lang, 'demoDataBanner')}</Text>
          </View>
        )}

        <View style={styles.voiceCard}>
          <Text style={styles.label}>{t(lang, 'voiceSearchTitle')}</Text>
          <TextInput
            value={voiceText}
            onChangeText={setVoiceText}
            placeholder="રીબડા પાસે રોટાવેટર જોઈએ"
            style={styles.voiceInput}
          />
          <Pressable
            onPress={() => {
              const res = parseVoiceDiscoveryQuery(voiceText);
              setVoiceParsed(res);
              if (res.operation) setOperation(res.operation);
              if (res.locationPresetId) setPresetId(res.locationPresetId);
            }}
            accessibilityRole="button"
            style={styles.voiceButton}
          >
            <Text style={styles.primaryButtonText}>{t(lang, 'voiceApplyFilters')}</Text>
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.chipRow}>
              {VOICE_SAMPLE_PHRASES.map((sample) => (
                <Pressable
                  key={sample.label}
                  onPress={() => {
                    setVoiceText(sample.phrase);
                    const res = parseVoiceDiscoveryQuery(sample.phrase);
                    setVoiceParsed(res);
                    if (res.operation) setOperation(res.operation);
                    if (res.locationPresetId) setPresetId(res.locationPresetId);
                  }}
                  style={styles.demoChip}
                >
                  <Text style={styles.chipText}>{sample.label}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          {voiceParsed && (voiceParsed.operation || voiceParsed.locationPresetId) && (
            <Text style={styles.pulseText}>
              {t(lang, 'voiceDetectedLabel')}:{' '}
              {[voiceParsed.operation, voiceParsed.locationPresetId].filter(Boolean).join(' · ')}
            </Text>
          )}
        </View>

        <View style={styles.filterCard}>
          <Text style={styles.label}>{t(lang, 'locationPresetLabel')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.chipRow}>
              {GUJARAT_LOCATION_PRESETS.map((p) => {
                const active = p.id === presetId;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setPresetId(p.id)}
                    accessibilityRole="button"
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {p.village}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <Text style={styles.label}>{t(lang, 'radiusLabel')}</Text>
          <View style={styles.chipRow}>
            {RADIUS_OPTIONS.map((km) => {
              const active = km === radiusKm;
              return (
                <Pressable
                  key={km}
                  onPress={() => setRadiusKm(km)}
                  accessibilityRole="button"
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{km} km</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>{t(lang, 'farmWorkTitle')}</Text>
          <View style={styles.chipRow}>
            <Pressable
              onPress={() => setOperation('all')}
              accessibilityRole="button"
              style={[styles.chip, operation === 'all' && styles.chipActive]}
            >
              <Text style={[styles.chipText, operation === 'all' && styles.chipTextActive]}>
                {t(lang, 'allOperations')}
              </Text>
            </Pressable>
            {FARMWORK_OPERATIONS.map((op) => {
              const active = operation === op.id;
              return (
                <Pressable
                  key={op.id}
                  onPress={() => setOperation(op.id)}
                  accessibilityRole="button"
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {getOperationLabel(lang, op.id)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.chipRow}>
            <Pressable
              onPress={() => setSortMode('nearest')}
              style={[styles.chip, sortMode === 'nearest' && styles.chipActive]}
            >
              <Text style={[styles.chipText, sortMode === 'nearest' && styles.chipTextActive]}>
                {t(lang, 'sortNearest')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSortMode('lowest_rate')}
              style={[styles.chip, sortMode === 'lowest_rate' && styles.chipActive]}
            >
              <Text style={[styles.chipText, sortMode === 'lowest_rate' && styles.chipTextActive]}>
                {t(lang, 'sortLowestRate')}
              </Text>
            </Pressable>
          </View>
        </View>

        {loading ? (
          <Text style={styles.bodyText}>Loading...</Text>
        ) : filteredItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.bodyText}>{t(lang, 'noEquipmentFound')}</Text>
            <Pressable
              onPress={() => setRadiusKm(50)}
              accessibilityRole="button"
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t(lang, 'expandRadius')}</Text>
            </Pressable>
          </View>
        ) : (
          filteredItems.map((item) => {
            const pulse = getAvailabilityPulseStatus(item.availability_confirmed_at);
            return (
              <View key={item.id} style={styles.equipmentCard}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.pulseText}>
                    {pulse.status === 'fresh' ? t(lang, 'pulseFresh') : t(lang, 'pulseRecent')}
                  </Text>
                  <Text style={styles.distanceText}>
                    {item.distance_km.toFixed(1)} km · {item.village}
                  </Text>
                </View>

                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardSub}>
                  {item.brand_model} · {item.condition}
                </Text>

                <Text style={styles.priceLine}>
                  {formatPaiseToInr(item.hourly_rate_paise)}
                  {t(lang, 'perHour')} · {t(lang, 'deliveryFeeLabel')}:{' '}
                  {formatPaiseToInr(item.delivery_fee_paise)}
                </Text>

                <Pressable
                  onPress={() => router.push(`/equipment/${item.id}`)}
                  accessibilityRole="button"
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{t(lang, 'viewDetails')}</Text>
                </Pressable>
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
  demoBanner: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  demoBannerText: { color: colors.statusWarning, fontSize: typography.captionMinPx, fontWeight: '600' },
  filterCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  label: { color: colors.ink900, fontSize: typography.captionMinPx, fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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
  equipmentCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.xs },
  pulseText: { color: colors.statusSuccess, fontSize: typography.captionMinPx, fontWeight: '700' },
  distanceText: { color: colors.sage600, fontSize: typography.captionMinPx, fontWeight: '600' },
  cardTitle: { color: colors.ink900, fontSize: typography.cardTitlePx, fontWeight: '700', marginTop: spacing.xs },
  cardSub: { color: colors.sage600, fontSize: typography.bodyMinPx },
  priceLine: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700', marginVertical: spacing.xs },
  emptyCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  primaryButton: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  primaryButtonText: { color: colors.ivory50, fontSize: typography.bodyMinPx, fontWeight: '700' },
  voiceCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  voiceInput: {
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.ivory50,
    borderColor: colors.sage600,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.bodyMinPx,
    color: colors.ink900,
  },
  voiceButton: {
    minHeight: touchTargets.voiceButtonDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  demoChip: {
    minHeight: touchTargets.mobileMinDp,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.gold500,
    backgroundColor: colors.gold100,
    justifyContent: 'center',
  },
});

