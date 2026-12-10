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
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import {
  DEMO_EQUIPMENT_CATALOG,
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  VOICE_SAMPLE_PHRASES,
  buildIndiaTimeRange,
  calculateHaversineKm,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  getIndiaDateInputValue,
  getLowestRatePaise,
  parseVoiceDiscoveryQuery,
  t,
  type EquipmentListingItem,
  type EquipmentCategory,
  type FarmWorkOperation,
  type PreferredLanguage,
  type VoiceDiscoveryResult,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';
import { getSupabaseClient } from '../src/lib/supabase';

const RADIUS_OPTIONS = [10, 15, 25, 50] as const;
const CATEGORY_OPTIONS: readonly EquipmentCategory[] = ['tractor','rotavator','cultivator','plough','seed_drill','sprayer','harvester','thresher','laser_leveler','trailer'];

const CATEGORY_LABEL_KEYS: Record<EquipmentCategory, Parameters<typeof t>[1]> = {
  tractor: 'categoryTractor', rotavator: 'categoryRotavator', cultivator: 'categoryCultivator',
  plough: 'categoryPlough', seed_drill: 'categorySeedDrill', sprayer: 'categorySprayer',
  harvester: 'categoryHarvester', thresher: 'categoryThresher', laser_leveler: 'categoryLaserLeveler', trailer: 'categoryTrailer',
};

function getCategoryLabel(lang: PreferredLanguage, category: EquipmentCategory): string {
  return t(lang, CATEGORY_LABEL_KEYS[category]);
}

function getConditionLabel(lang: PreferredLanguage, condition: EquipmentListingItem['condition']): string {
  if (condition === 'excellent') return t(lang, 'conditionExcellent');
  if (condition === 'good') return t(lang, 'conditionGood');
  return t(lang, 'conditionFair');
}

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
  const routeParams = useLocalSearchParams<{ preset?: string | string[]; operation?: string | string[] }>();
  const { lang } = useAuth();
  const [presetId, setPresetId] = useState('ribda');
  const [radiusKm, setRadiusKm] = useState(25);
  const [dateStr, setDateStr] = useState(() => getIndiaDateInputValue(1));
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:00');
  const [operation, setOperation] = useState<FarmWorkOperation | 'all'>('all');
  const [category, setCategory] = useState<EquipmentCategory | 'all'>('all');
  const [sortMode, setSortMode] = useState<'nearest' | 'lowest_rate'>('nearest');
  const [voiceText, setVoiceText] = useState('');
  const [voiceParsed, setVoiceParsed] = useState<VoiceDiscoveryResult | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [items, setItems] = useState<EquipmentListingItem[]>([]);
  const [usingDemoData, setUsingDemoData] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useSpeechRecognitionEvent('start', () => setVoiceListening(true));
  useSpeechRecognitionEvent('end', () => setVoiceListening(false));
  useSpeechRecognitionEvent('error', (event) => {
    setVoiceListening(false);
    setVoiceMessage(event.error === 'not-allowed'
      ? t(lang, 'voiceMicPermission')
      : t(lang, 'voiceMicError'));
  });
  useSpeechRecognitionEvent('result', (event) => {
    if (!event.isFinal) return;
    const spoken = event.results[event.results.length - 1]?.transcript?.trim() ?? '';
    if (!spoken) {
      setVoiceMessage(t(lang, 'voiceNoMatch'));
      return;
    }
    setVoiceText(spoken);
    setVoiceMessage(null);
    const result = parseVoiceDiscoveryQuery(spoken);
    setVoiceParsed(result);
    if (result.operation) setOperation(result.operation);
    if (result.category) setCategory(result.category);
    if (result.locationPresetId) setPresetId(result.locationPresetId);
    if (!result.operation && !result.locationPresetId) setVoiceMessage(t(lang, 'voiceNoMatch'));
  });

  const handleVoiceSearch = async () => {
    if (voiceListening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }
    setVoiceMessage(null);
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setVoiceMessage(t(lang, 'voiceMicUnavailable'));
        return;
      }
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setVoiceMessage(t(lang, 'voiceMicPermission'));
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: lang === 'gu' ? 'gu-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN',
        interimResults: true,
        continuous: false,
      });
      setVoiceListening(true);
    } catch {
      setVoiceListening(false);
      setVoiceMessage(t(lang, 'voiceMicUnavailable'));
    }
  };

  useEffect(() => {
    const requestedPreset = Array.isArray(routeParams.preset) ? routeParams.preset[0] : routeParams.preset;
    const requestedOperation = Array.isArray(routeParams.operation) ? routeParams.operation[0] : routeParams.operation;
    if (requestedPreset && GUJARAT_LOCATION_PRESETS.some((preset) => preset.id === requestedPreset)) setPresetId(requestedPreset);
    if (requestedOperation && FARMWORK_OPERATIONS.some((item) => item.id === requestedOperation)) setOperation(requestedOperation as FarmWorkOperation);
  }, [routeParams.operation, routeParams.preset]);

  const selectedPreset = useMemo(
    () =>
      GUJARAT_LOCATION_PRESETS.find((p) => p.id === presetId) ?? GUJARAT_LOCATION_PRESETS[0]!,
    [presetId]
  );
  const requestedTimeRange = useMemo(
    () => buildIndiaTimeRange(dateStr, startTime, endTime),
    [dateStr, startTime, endTime]
  );

  useEffect(() => {
    let active = true;

    if (!requestedTimeRange) {
      setItems([]);
      setLoading(false);
      return () => { active = false; };
    }

    const loadFallback = () => {
      const computed = DEMO_EQUIPMENT_CATALOG.map((item) => ({
        ...item,
        is_available_for_window: null,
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
    setError(null);
    supabase
      .rpc('search_nearby_equipment', {
        p_lat: selectedPreset.lat,
        p_lng: selectedPreset.lng,
        p_radius_km: radiusKm,
        p_category: category === 'all' ? null : category,
        p_requested_range: requestedTimeRange,
      })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setError(error.message);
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
  }, [selectedPreset, radiusKm, category, requestedTimeRange, retryCount]);

  const filteredItems = useMemo(() => {
    const opDef =
      operation === 'all' ? null : FARMWORK_OPERATIONS.find((o) => o.id === operation) ?? null;
    const list = items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (opDef && !opDef.categories.includes(item.category)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (a.is_available_for_window !== b.is_available_for_window) {
        if (a.is_available_for_window === true) return -1;
        if (b.is_available_for_window === true) return 1;
      }
      return sortMode === 'lowest_rate'
        ? getLowestRatePaise(a) - getLowestRatePaise(b)
        : a.distance_km - b.distance_km;
    });
  }, [items, operation, category, sortMode]);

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
          <View style={styles.voiceHeadingRow}>
            <Text style={styles.label}>{t(lang, 'voiceSearchTitle')}</Text>
            <Pressable
              onPress={handleVoiceSearch}
              accessibilityRole="button"
              accessibilityState={{ selected: voiceListening }}
              style={[styles.voiceButton, voiceListening && styles.voiceButtonListening]}
            >
              <Text style={styles.primaryButtonText}>
                {voiceListening ? t(lang, 'voiceMicListening') : t(lang, 'voiceMicStart')}
              </Text>
            </Pressable>
          </View>
          <TextInput
            value={voiceText}
            onChangeText={setVoiceText}
            placeholder="રીબડા પાસે રોટાવેટર જોઈએ"
            accessibilityLabel={t(lang, 'voiceSearchTitle')}
            style={styles.voiceInput}
          />
          <Pressable
            onPress={() => {
              const res = parseVoiceDiscoveryQuery(voiceText);
              setVoiceParsed(res);
              if (res.operation) setOperation(res.operation);
              if (res.category) setCategory(res.category);
              if (res.locationPresetId) setPresetId(res.locationPresetId);
              setVoiceMessage(res.confidence === 'low' ? t(lang, 'voiceNoMatch') : null);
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
                  key={sample.id}
                  onPress={() => {
                    setVoiceText(sample.phrase);
                    const res = parseVoiceDiscoveryQuery(sample.phrase);
                    setVoiceParsed(res);
                    if (res.operation) setOperation(res.operation);
                    if (res.category) setCategory(res.category);
                    if (res.locationPresetId) setPresetId(res.locationPresetId);
                    setVoiceMessage(null);
                  }}
                  style={styles.demoChip}
                >
                  <Text style={styles.chipText}>{t(lang, ({
                    rotavation: 'voiceSampleRotavation',
                    tractor: 'voiceSampleTractor',
                    seed_drill: 'voiceSampleSeedDrill',
                    harvest: 'voiceSampleHarvest',
                  } as const)[sample.id])}</Text>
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
          {voiceMessage && <Text accessibilityRole="alert" style={styles.voiceMessage}>{voiceMessage}</Text>}
        </View>

        <View style={styles.filterCard}>
          <Text style={styles.label}>{t(lang, 'searchWindowLabel')}</Text>
          <TextInput value={dateStr} onChangeText={setDateStr} accessibilityLabel={t(lang, 'searchWindowLabel')} placeholder="YYYY-MM-DD" style={styles.filterInput} />
          <View style={styles.timeRangeRow}>
            <View style={styles.timeField}><Text style={styles.label}>{t(lang, 'searchStartTime')}</Text><TextInput value={startTime} onChangeText={setStartTime} accessibilityLabel={t(lang, 'searchStartTime')} placeholder="08:00" style={styles.filterInput} /></View>
            <View style={styles.timeField}><Text style={styles.label}>{t(lang, 'searchEndTime')}</Text><TextInput value={endTime} onChangeText={setEndTime} accessibilityLabel={t(lang, 'searchEndTime')} placeholder="11:00" style={styles.filterInput} /></View>
          </View>
          {!requestedTimeRange && <Text style={styles.errorText}>{t(lang, 'invalidSearchWindow')}</Text>}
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

          <Text style={styles.label}>{t(lang, 'equipmentCategory')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable onPress={() => setCategory('all')} accessibilityRole="button" accessibilityState={{ selected: category === 'all' }} style={[styles.chip, category === 'all' && styles.chipActive]}><Text style={[styles.chipText, category === 'all' && styles.chipTextActive]}>{t(lang, 'allOperations')}</Text></Pressable>
            {CATEGORY_OPTIONS.map((item) => <Pressable key={item} onPress={() => setCategory(item)} accessibilityRole="button" accessibilityState={{ selected: category === item }} style={[styles.chip, category === item && styles.chipActive]}><Text style={[styles.chipText, category === item && styles.chipTextActive]}>{getCategoryLabel(lang, item)}</Text></Pressable>)}
          </ScrollView>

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

        {error && <View style={styles.errorPanel}><Text style={styles.errorText}>{error}</Text><Pressable onPress={() => setRetryCount((count) => count + 1)} accessibilityRole="button" style={styles.retryButton}><Text style={styles.retryButtonText}>{t(lang, 'retry')}</Text></Pressable></View>}
        <View style={styles.resultsHeading}><Text style={styles.resultsTitle}>{t(lang, 'exploreTitle')}</Text><Text style={styles.resultsCount}>{loading ? '…' : filteredItems.length} {t(lang, 'machinesFound')}</Text></View>

        {loading ? (
          <View style={styles.skeletonCard}><View style={styles.skeletonLine} /><View style={styles.skeletonLineShort} /></View>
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
                  <Text style={styles.availabilityText}>
                    {item.is_available_for_window === true ? t(lang, 'availableForWindow') : item.is_available_for_window === false ? t(lang, 'busyForWindow') : t(lang, 'confirmWindow')}
                  </Text>
                  <Text style={styles.pulseText}>
                    {pulse.status === 'fresh' ? t(lang, 'pulseFresh') : pulse.status === 'recent' ? t(lang, 'pulseRecent') : t(lang, 'pulseStale')}
                  </Text>
                  <Text style={styles.distanceText}>
                    {item.distance_km.toFixed(1)} km · {item.village}
                  </Text>
                </View>

                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardSub}>
                  {item.brand_model} · {getConditionLabel(lang, item.condition)}
                </Text>

                <Text style={styles.priceLine}>
                  {formatPaiseToInr(item.hourly_rate_paise)}
                  {t(lang, 'perHour')} · {t(lang, 'deliveryFeeLabel')}:{' '}
                  {formatPaiseToInr(item.delivery_fee_paise)}
                </Text>

                <Pressable
                  onPress={() => router.push(`/equipment/${item.id}?date=${dateStr}&start=${startTime}&end=${endTime}`)}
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
  errorPanel: { backgroundColor: colors.statusDangerBg, padding: spacing.md, borderRadius: radii.md, gap: spacing.sm },
  errorText: { color: colors.statusDanger, fontSize: typography.bodyMinPx },
  retryButton: { minHeight: touchTargets.mobileMinDp, borderWidth: 1, borderColor: colors.statusDanger, borderRadius: radii.md, justifyContent: 'center', alignItems: 'center' },
  retryButtonText: { color: colors.statusDanger, fontSize: typography.bodyMinPx, fontWeight: '700' },
  resultsHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  resultsTitle: { color: colors.forest900, fontSize: typography.sectionHeadingPx, fontWeight: '800' },
  resultsCount: { color: colors.sage600, fontSize: typography.captionMinPx, fontWeight: '600' },
  skeletonCard: { minHeight: 150, justifyContent: 'center', padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: colors.sage200, backgroundColor: colors.ivory100 },
  skeletonLine: { width: '62%', height: 18, backgroundColor: colors.sage200, borderRadius: 4 },
  skeletonLineShort: { width: '38%', height: 14, backgroundColor: colors.sage200, borderRadius: 4 },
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
  filterInput: { minHeight: touchTargets.mobileMinDp, borderWidth: 1, borderColor: colors.sage600, borderRadius: radii.md, backgroundColor: colors.ivory50, color: colors.ink900, paddingHorizontal: spacing.md, fontSize: typography.bodyMinPx },
  timeRangeRow: { flexDirection: 'row', gap: spacing.sm },
  timeField: { flex: 1, gap: spacing.xs },
  availabilityText: { color: colors.forest700, fontSize: typography.captionMinPx, fontWeight: '700' },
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
  machineTypeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  machineType: { color: colors.forest700, fontSize: 13, fontWeight: '800', textTransform: 'uppercase' },
  verifiedTag: { color: colors.statusSuccess, backgroundColor: colors.statusSuccessBg, fontSize: 12, fontWeight: '700', paddingHorizontal: spacing.sm, paddingVertical: 3 },
  pendingTag: { color: colors.sage600, backgroundColor: colors.ivory50, fontSize: 12, fontWeight: '700', paddingHorizontal: spacing.sm, paddingVertical: 3 },
  rateBox: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, padding: spacing.sm, borderWidth: 1, borderColor: colors.sage200, backgroundColor: colors.ivory50 },
  rateLine: { color: colors.ink900, fontSize: 16, fontWeight: '800' },
  rateUnit: { color: colors.sage600, fontSize: 12, fontWeight: '600' },
  deliveryLine: { color: colors.sage600, fontSize: 13, alignSelf: 'center' },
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
  voiceHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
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
    minHeight: touchTargets.mobileMinDp,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  voiceButtonListening: { backgroundColor: colors.gold500 },
  voiceMessage: { color: colors.ink900, fontSize: typography.captionMinPx, fontWeight: '600' },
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

