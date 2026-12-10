import { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  buildIndiaTimeRange,
  computeFairRateComparison,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  getIndiaDateInputValue,
  parseVoiceDiscoveryQuery,
  t,
  type EquipmentCategory,
  type EquipmentListingItem,
  type FarmWorkOperation,
  type TranslationKey,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import {
  fetchMobileSavedEquipmentIds,
  toggleMobileSavedEquipmentId,
} from '../../src/lib/saved-equipment';
import { getSupabaseClient } from '../../src/lib/supabase';

const WORK_LABEL_KEYS: Record<FarmWorkOperation, TranslationKey> = {
  ploughing: 'opPloughing',
  rotavation: 'opRotavation',
  sowing: 'opSowing',
  spraying: 'opSpraying',
  harvesting: 'opHarvesting',
  haulage: 'opHaulage',
  leveling: 'opLeveling',
};

export default function ExploreTabScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ work?: string; voice?: string }>();
  const { lang, configured, user } = useAuth();

  const [presetId, setPresetId] = useState('ribda');
  const [radiusKm, setRadiusKm] = useState(25);
  const [category, setCategory] = useState<EquipmentCategory | null>(null);
  const [workId, setWorkId] = useState<FarmWorkOperation | null>(null);
  const [voiceText, setVoiceText] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [results, setResults] = useState<EquipmentListingItem[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const selectedDate = getIndiaDateInputValue(1);
  const selectedStart = '08:00';
  const selectedEnd = '11:00';

  useEffect(() => {
    if (params.work) {
      const matched = FARMWORK_OPERATIONS.find((op) => op.id === params.work);
      if (matched) {
        setWorkId(matched.id);
        setCategory(matched.categories[0] ?? null);
      }
    }
  }, [params.work]);

  useEffect(() => {
    if (!user) {
      setSavedIds([]);
      return;
    }
    void fetchMobileSavedEquipmentIds().then(({ ids }) => setSavedIds(ids));
  }, [user]);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setSearchError(null);
    const preset =
      GUJARAT_LOCATION_PRESETS.find((p) => p.id === presetId) ?? GUJARAT_LOCATION_PRESETS[0]!;
    const supabase = getSupabaseClient();
    const requestedRange = buildIndiaTimeRange(selectedDate, selectedStart, selectedEnd);

    if (!supabase) {
      setResults([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase.rpc('search_nearby_equipment', {
      p_lat: preset.lat,
      p_lng: preset.lng,
      p_radius_km: radiusKm,
      p_category: category,
      p_requested_range: requestedRange,
    });

    if (error) {
      setSearchError(error.message);
      setResults([]);
    } else {
      setResults((data as EquipmentListingItem[] | null) ?? []);
    }
    setLoading(false);
  }, [presetId, radiusKm, category, selectedDate]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const applyVoiceTranscript = (raw: string) => {
    setVoiceText(raw);
    const parsed = parseVoiceDiscoveryQuery(raw);
    if (parsed.matchedTokens.length > 0) {
      if (parsed.locationPresetId) setPresetId(parsed.locationPresetId);
      if (parsed.operation) setWorkId(parsed.operation);
      if (parsed.category) setCategory(parsed.category);
      setVoiceNote(t(lang, 'voiceDetectedLabel'));
    } else {
      setVoiceNote(t(lang, 'voiceNoMatch'));
    }
  };

  const handleVoiceMicPress = async () => {
    setVoiceNote(null);
    try {
      const mod = await import('expo-speech-recognition');
      const speech = mod.ExpoSpeechRecognitionModule;
      if (!speech) {
        setVoiceNote(t(lang, 'voiceMicUnavailable'));
        return;
      }
      const perm = await speech.requestPermissionsAsync();
      if (!perm.granted) {
        setVoiceNote(t(lang, 'voiceMicPermission'));
        return;
      }
      setListening(true);
      speech.start({
        lang: lang === 'gu' ? 'gu-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN',
        interimResults: false,
      });
      setTimeout(() => setListening(false), 5000);
    } catch {
      setListening(false);
      setVoiceNote(t(lang, 'voiceMicUnavailable'));
    }
  };

  const handleToggleSave = async (equipmentId: string) => {
    if (!user) {
      router.push('/login');
      return;
    }
    const isSaved = savedIds.includes(equipmentId);
    const res = await toggleMobileSavedEquipmentId(equipmentId, isSaved, savedIds);
    if (res.requiresAuth) {
      router.push('/login');
      return;
    }
    if (!res.error) {
      setSavedIds(res.ids);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.screenTitle}>{t(lang, 'exploreTitle')}</Text>

        {/* 56dp Voice Discovery Bar */}
        <View style={styles.voiceCard}>
          <Text style={styles.voiceTitle}>{t(lang, 'voiceSearchTitle')}</Text>
          <View style={styles.voiceInputRow}>
            <Pressable
              onPress={() => void handleVoiceMicPress()}
              accessibilityRole="button"
              style={[styles.micButton, listening && styles.micButtonActive]}
            >
              <Ionicons
                name={listening ? 'radio' : 'mic'}
                size={24}
                color={listening ? colors.ivory50 : colors.ink900}
              />
            </Pressable>
            <TextInput
              value={voiceText}
              onChangeText={setVoiceText}
              onSubmitEditing={() => applyVoiceTranscript(voiceText)}
              placeholder={t(lang, 'voiceSampleRotavation')}
              style={styles.voiceInput}
            />
          </View>
          <View style={styles.chipRow}>
            {[
              t(lang, 'voiceSampleRotavation'),
              t(lang, 'voiceSampleTractor'),
              t(lang, 'voiceSampleSeedDrill'),
            ].map((sample) => (
              <Pressable
                key={sample}
                onPress={() => applyVoiceTranscript(sample)}
                style={styles.sampleChip}
              >
                <Text style={styles.sampleChipText}>{sample}</Text>
              </Pressable>
            ))}
          </View>
          {voiceNote && <Text style={styles.voiceNote}>{voiceNote}</Text>}
        </View>

        {/* Taluka Presets */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {GUJARAT_LOCATION_PRESETS.map((preset) => {
            const active = preset.id === presetId;
            return (
              <Pressable
                key={preset.id}
                onPress={() => setPresetId(preset.id)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {preset.village}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* FarmWork Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable
            onPress={() => {
              setWorkId(null);
              setCategory(null);
            }}
            style={[styles.filterChip, workId === null && styles.filterChipActive]}
          >
            <Text
              style={[
                styles.filterChipText,
                workId === null && styles.filterChipTextActive,
              ]}
            >
              {t(lang, 'allOperations')}
            </Text>
          </Pressable>
          {FARMWORK_OPERATIONS.map((op) => {
            const active = workId === op.id;
            const label = t(lang, WORK_LABEL_KEYS[op.id]);
            return (
              <Pressable
                key={op.id}
                onPress={() => {
                  setWorkId(op.id);
                  setCategory(op.categories[0] ?? null);
                }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {!configured && (
          <View style={styles.warningBox}>
            <Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text>
            <Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text>
          </View>
        )}

        {searchError && <Text style={styles.errorText}>{searchError}</Text>}

        {/* Results */}
        {loading ? (
          <View style={styles.loadingBox}>
            <Text style={styles.bodyText}>{t(lang, 'searchLoading')}</Text>
          </View>
        ) : results.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.bodyText}>{t(lang, 'noEquipmentFound')}</Text>
            <Pressable
              onPress={() => setRadiusKm(50)}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{t(lang, 'expandRadius')}</Text>
            </Pressable>
          </View>
        ) : (
          results.map((item) => {
            const pulse = getAvailabilityPulseStatus(item.availability_confirmed_at);
            const fairRate = computeFairRateComparison(item, results);
            const saved = savedIds.includes(item.id);

            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardTopRow}>
                  <View style={styles.cardHeaderLeft}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Text style={styles.cardSub}>
                      {item.village}, {item.taluka} · {item.distance_km.toFixed(1)} km
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void handleToggleSave(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel={saved ? t(lang, 'savedEquipment') : t(lang, 'saveEquipment')}
                    style={styles.bookmarkBtn}
                  >
                    <Ionicons
                      name={saved ? 'bookmark' : 'bookmark-outline'}
                      size={22}
                      color={saved ? colors.forest700 : colors.sage600}
                    />
                  </Pressable>
                </View>

                <View style={styles.badgeRow}>
                  {item.equipment_verified_at && (
                    <View style={styles.verifiedTag}>
                      <Ionicons name="checkmark-circle" size={14} color={colors.statusSuccess} />
                      <Text style={styles.verifiedTagText}>{t(lang, 'verifiedBadge')}</Text>
                    </View>
                  )}
                  <View style={styles.pulseTag}>
                    <Text style={styles.pulseTagText}>
                      {pulse.status === 'fresh' ? t(lang, 'pulseFresh') : t(lang, 'pulseRecent')}
                    </Text>
                  </View>
                  {fairRate && (
                    <View style={styles.fairRateTag}>
                      <Text style={styles.fairRateTagText}>
                        {fairRate.badge === 'below_avg'
                          ? t(lang, 'fairRateBelow')
                          : fairRate.badge === 'above_avg'
                            ? t(lang, 'fairRateAbove')
                            : t(lang, 'fairRateAtMarket')}
                      </Text>
                    </View>
                  )}
                </View>

                <Text style={styles.priceText}>
                  {formatPaiseToInr(item.hourly_rate_paise)}
                  {t(lang, 'perHour')} · {t(lang, 'deliveryFeeLabel')}{' '}
                  {formatPaiseToInr(item.delivery_fee_paise)}
                </Text>

                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => router.push(`/equipment/${item.id}`)}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>{t(lang, 'viewDetails')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => router.push(`/book/${item.id}`)}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>{t(lang, 'requestBooking')}</Text>
                  </Pressable>
                </View>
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
  screenTitle: { color: colors.forest900, fontSize: 24, fontWeight: '800' },
  voiceCard: {
    backgroundColor: colors.forest900,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  voiceTitle: { color: colors.ivory50, fontSize: 15, fontWeight: '700' },
  voiceInputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  micButton: {
    width: 56,
    height: 56,
    borderRadius: radii.md,
    backgroundColor: colors.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonActive: { backgroundColor: colors.statusDanger },
  voiceInput: {
    flex: 1,
    minHeight: 56,
    backgroundColor: colors.ivory50,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.bodyMinPx,
    color: colors.ink900,
  },
  chipRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  sampleChip: {
    minHeight: 38,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage600,
  },
  sampleChipText: { color: colors.sage200, fontSize: 13, fontWeight: '600' },
  voiceNote: { color: colors.gold500, fontSize: 13, fontWeight: '600' },
  filterChip: {
    minHeight: touchTargets.mobileMinDp,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage600,
    backgroundColor: colors.ivory100,
  },
  filterChipActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  filterChipText: { color: colors.ink900, fontSize: 15, fontWeight: '600' },
  filterChipTextActive: { color: colors.ivory50 },
  warningBox: {
    backgroundColor: colors.statusWarningBg,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  warningTitle: { color: colors.statusWarning, fontSize: 15, fontWeight: '700' },
  warningBody: { color: colors.statusWarning, fontSize: 14 },
  errorText: {
    backgroundColor: colors.statusDangerBg,
    color: colors.statusDanger,
    padding: spacing.md,
    borderRadius: radii.md,
    fontSize: 15,
  },
  loadingBox: { padding: spacing.lg, alignItems: 'center' },
  bodyText: { color: colors.ink900, fontSize: typography.bodyMinPx },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  cardHeaderLeft: { flex: 1, gap: 2 },
  cardTitle: { color: colors.ink900, fontSize: 18, fontWeight: '800' },
  cardSub: { color: colors.sage600, fontSize: 15, fontVariant: ['tabular-nums'] },
  bookmarkBtn: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  verifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.statusSuccessBg,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  verifiedTagText: { color: colors.statusSuccess, fontSize: 12, fontWeight: '700' },
  pulseTag: {
    backgroundColor: colors.sage200,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  pulseTagText: { color: colors.forest900, fontSize: 12, fontWeight: '700' },
  fairRateTag: {
    backgroundColor: colors.gold100,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  fairRateTagText: { color: colors.ink900, fontSize: 12, fontWeight: '700' },
  priceText: {
    color: colors.ink900,
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  primaryButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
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
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: { color: colors.ink900, fontSize: 15, fontWeight: '700' },
});
