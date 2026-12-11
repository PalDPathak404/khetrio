import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import {
  DEMO_EQUIPMENT_CATALOG,
  FARMWORK_OPERATIONS,
  INDIA_LOCATION_PRESETS,
  buildIndiaTimeRange,
  computeFairRateComparison,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  getIndiaDateInputValue,
  getLowestRatePaise,
  parseVoiceDiscoveryQuery,
  t,
  type EquipmentCategory,
  type EquipmentListingItem,
  type EquipmentMediaRow,
  type FarmWorkOperation,
  type TranslationKey,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { MobileEquipmentCardPhoto } from '../../src/components/MobileEquipmentMedia';
import { NearbyMachineryMap } from '../../src/components/NearbyMachineryMap';
import { useAuth } from '../../src/context/AuthContext';
import {
  haversineDistanceKm,
  requestUserGpsLocation,
  resolveEquipmentMapPoint,
  type GeoPoint,
} from '../../src/lib/geo';
import {
  fetchMobileSavedEquipmentIds,
  subscribeMobileSavedIds,
  toggleMobileSavedEquipmentId,
} from '../../src/lib/saved-equipment';
import { rememberEquipmentResults } from '../../src/lib/equipment-cache';
import { fetchMobileEquipmentMediaMap } from '../../src/lib/equipment-media';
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

const RADIUS_OPTIONS = [10, 25, 50] as const;

export default function ExploreTabScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ work?: string; voice?: string; view?: string }>();
  const { lang, configured, user } = useAuth();

  const [viewMode, setViewMode] = useState<'list' | 'map'>(
    params.view === 'map' ? 'map' : 'list'
  );
  const [presetId, setPresetId] = useState('pune');
  const [gpsCoords, setGpsCoords] = useState<GeoPoint | null>(null);
  const [gpsLabel, setGpsLabel] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [category, setCategory] = useState<EquipmentCategory | null>(null);
  const [workId, setWorkId] = useState<FarmWorkOperation | null>(null);
  const [maxBudgetInr, setMaxBudgetInr] = useState<number | null>(null);
  const [keywordFilter, setKeywordFilter] = useState('');

  // Voice recognition state
  const [voiceText, setVoiceText] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const latestTranscriptRef = useRef('');
  const handledFinalRef = useRef(false);
  const lastVoiceTokenRef = useRef<string | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Results & saved
  const [results, setResults] = useState<EquipmentListingItem[]>([]);
  const [allCatalogItems, setAllCatalogItems] = useState<EquipmentListingItem[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, EquipmentMediaRow[]>>({});
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const selectedDate = getIndiaDateInputValue(1);
  const selectedStart = '08:00';
  const selectedEnd = '11:00';

  const activePreset = useMemo(
    () => INDIA_LOCATION_PRESETS.find((p) => p.id === presetId) ?? INDIA_LOCATION_PRESETS[0]!,
    [presetId]
  );

  const searchCenter: GeoPoint = useMemo(
    () => gpsCoords ?? { lat: activePreset.lat, lng: activePreset.lng },
    [gpsCoords, activePreset]
  );

  useEffect(() => {
    if (params.view === 'map') {
      setViewMode('map');
    } else if (params.view === 'list') {
      setViewMode('list');
    }
  }, [params.view]);

  useEffect(() => {
    if (params.work) {
      const matched = FARMWORK_OPERATIONS.find((op) => op.id === params.work);
      if (matched) {
        setWorkId(matched.id);
        setCategory(matched.categories[0] ?? null);
      }
    }
  }, [params.work]);

  useFocusEffect(
    useCallback(() => {
      void fetchMobileSavedEquipmentIds().then(({ ids }) => setSavedIds(ids));
    }, [])
  );

  useEffect(() => {
    void fetchMobileSavedEquipmentIds().then(({ ids }) => setSavedIds(ids));
    return subscribeMobileSavedIds((nextIds) => setSavedIds(nextIds));
  }, [user]);

  // Subtle listening pulse animation on the 56dp mic button
  useEffect(() => {
    if (!listening) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.09, duration: 500, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulseAnim]);

  const applyVoiceTranscript = useCallback(
    (raw: string) => {
      const trimmed = raw.trim();
      setVoiceText(trimmed);
      if (!trimmed) {
        setKeywordFilter('');
        setVoiceNote(null);
        return;
      }

      const parsed = parseVoiceDiscoveryQuery(trimmed);
      if (parsed.matchedTokens.length > 0 || parsed.maxBudgetInr) {
        if (parsed.locationPresetId) {
          setGpsCoords(null);
          setGpsLabel(null);
          setPresetId(parsed.locationPresetId);
        }
        if (parsed.operation) setWorkId(parsed.operation);
        if (parsed.category) setCategory(parsed.category);
        if (parsed.maxBudgetInr) setMaxBudgetInr(parsed.maxBudgetInr);
        setKeywordFilter('');
        setVoiceNote(
          `${t(lang, 'voiceDetectedLabel')}: "${trimmed}"${parsed.maxBudgetInr ? ` · ≤ ₹${parsed.maxBudgetInr}/hr` : ''}`
        );
      } else {
        // Fallback: filter equipment list & map directly by spoken keyword (brand, model, village)
        setKeywordFilter(trimmed);
        setVoiceNote(
          lang === 'mr'
            ? `"${trimmed}" साठी यंत्रे फिल्टर केली`
            : lang === 'hi'
              ? `"${trimmed}" के लिए मशीनें फ़िल्टर की गईं`
              : lang === 'gu'
                ? `"${trimmed}" માટે મશીનો ફિલ્ટર કર્યા`
                : `Filtering machinery matching "${trimmed}"`
        );
      }
    },
    [lang]
  );

  // Real-time native Android/iOS speech recognition event listeners
  useSpeechRecognitionEvent('start', () => {
    setListening(true);
    handledFinalRef.current = false;
    latestTranscriptRef.current = '';
    setVoiceNote(
      lang === 'mr'
        ? 'ऐकत आहोत... आता बोला'
        : lang === 'hi'
          ? 'सुन रहे हैं... अब बोलें'
          : lang === 'gu'
            ? 'સાંભળી રહ્યા છીએ... હવે બોલો'
            : 'Listening... speak now'
    );
  });

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results?.[0]?.transcript?.trim() ?? '';
    if (!transcript) return;
    latestTranscriptRef.current = transcript;
    setVoiceText(transcript);

    if (event.isFinal) {
      handledFinalRef.current = true;
      setListening(false);
      applyVoiceTranscript(transcript);
    }
  });

  useSpeechRecognitionEvent('end', () => {
    setListening(false);
    const spoken = latestTranscriptRef.current.trim();
    if (spoken && !handledFinalRef.current) {
      handledFinalRef.current = true;
      applyVoiceTranscript(spoken);
    } else if (!spoken && !handledFinalRef.current) {
      setVoiceNote(
        lang === 'mr'
          ? 'आवाज ऐकू आला नाही — माईक दाबून पुन्हा बोला'
          : lang === 'hi'
            ? 'आवाज़ नहीं मिली — माइक दबाकर फिर बोलें'
            : lang === 'gu'
              ? 'અવાજ સંભળાયો નહીં — માઈક દબાવીને ફરી બોલો'
              : 'No speech detected — tap the mic and speak clearly'
      );
    }
  });

  useSpeechRecognitionEvent('error', (event) => {
    setListening(false);
    if (event.error === 'no-speech') {
      setVoiceNote(
        lang === 'mr'
          ? 'आवाज ऐकू आला नाही — पुन्हा प्रयत्न करा'
          : lang === 'hi'
            ? 'आवाज़ नहीं मिली — कृपया फिर बोलें'
            : lang === 'gu'
              ? 'અવાજ સંભળાયો નહીં — ફરી પ્રયાસ કરો'
              : 'No speech heard — tap the mic and try again'
      );
    } else if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      setVoiceNote(t(lang, 'voiceMicPermission'));
    } else {
      setVoiceNote(event.message || t(lang, 'voiceMicUnavailable'));
    }
  });

  const handleVoiceMicPress = useCallback(async () => {
    if (listening) {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        setListening(false);
      }
      return;
    }

    setVoiceNote(null);
    latestTranscriptRef.current = '';
    handledFinalRef.current = false;

    try {
      const available = ExpoSpeechRecognitionModule.isRecognitionAvailable();
      if (!available) {
        setVoiceNote(t(lang, 'voiceMicUnavailable'));
        return;
      }

      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setVoiceNote(t(lang, 'voiceMicPermission'));
        return;
      }

      ExpoSpeechRecognitionModule.start({
        lang:
          lang === 'mr' ? 'mr-IN' : lang === 'hi' ? 'hi-IN' : lang === 'gu' ? 'gu-IN' : 'en-IN',
        interimResults: true,
        maxAlternatives: 3,
        continuous: false,
        requiresOnDeviceRecognition: false,
      });
    } catch {
      setListening(false);
      setVoiceNote(t(lang, 'voiceMicUnavailable'));
    }
  }, [lang, listening]);

  // Auto-launch voice mic when navigated from Home screen's Voice Search CTA
  useEffect(() => {
    if (params.voice && lastVoiceTokenRef.current !== params.voice) {
      lastVoiceTokenRef.current = params.voice;
      const timer = setTimeout(() => {
        void handleVoiceMicPress();
      }, 350);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [params.voice, handleVoiceMicPress]);

  const handleUseMyGps = useCallback(async () => {
    setGpsLoading(true);
    setGpsError(null);
    const res = await requestUserGpsLocation();
    setGpsLoading(false);
    if (res.coords) {
      setGpsCoords(res.coords);
      setGpsLabel(res.label ?? 'Your Live GPS');
    } else {
      setGpsError(res.error);
    }
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setSearchError(null);
    const supabase = getSupabaseClient();
    const requestedRange = buildIndiaTimeRange(selectedDate, selectedStart, selectedEnd);

    if (!supabase) {
      const demoMapped = DEMO_EQUIPMENT_CATALOG.map((eq) => {
        const pt = resolveEquipmentMapPoint(eq, searchCenter);
        return {
          ...eq,
          distance_km: haversineDistanceKm(searchCenter, pt),
          is_available_for_window: true,
        };
      }).sort((a, b) => a.distance_km - b.distance_km);
      rememberEquipmentResults(demoMapped);
      setAllCatalogItems(demoMapped);
      setResults(demoMapped.filter((eq) => eq.distance_km <= radiusKm));
      setLoading(false);
      return;
    }

    let catalogQuery = supabase.from('equipment').select('*').eq('is_active', true).limit(100);
    if (category) {
      catalogQuery = catalogQuery.eq('category', category);
    }

    const [{ data, error }, { data: catalogRows, error: catalogError }] = await Promise.all([
      supabase.rpc('search_nearby_equipment', {
        p_lat: searchCenter.lat,
        p_lng: searchCenter.lng,
        p_radius_km: radiusKm,
        p_category: category,
        p_requested_range: requestedRange,
      }),
      catalogQuery,
    ]);

    const mappedAll = ((catalogRows as EquipmentListingItem[] | null) ?? [])
      .map((eq) => {
        const pt = resolveEquipmentMapPoint(eq, searchCenter);
        return {
          ...eq,
          lat: pt.lat,
          lng: pt.lng,
          distance_km: haversineDistanceKm(searchCenter, pt),
          is_available_for_window: eq.is_available_for_window ?? true,
        };
      })
      .sort((a, b) => a.distance_km - b.distance_km);
    rememberEquipmentResults(mappedAll);
    setAllCatalogItems(mappedAll);

    if (!error && Array.isArray(data)) {
      const typed = data as EquipmentListingItem[];
      rememberEquipmentResults(typed);
      setResults(typed);
      const allIds = Array.from(
        new Set([...typed.map((item) => item.id), ...mappedAll.map((item) => item.id)])
      );
      if (allIds.length > 0) {
        void fetchMobileEquipmentMediaMap(allIds).then((map) => setMediaMap(map));
      }
      setLoading(false);
      return;
    }

    if (catalogError) {
      setSearchError(error?.message ?? catalogError.message);
      setResults([]);
    } else {
      setResults(mappedAll.filter((eq) => eq.distance_km <= radiusKm));
      if (mappedAll.length > 0) {
        void fetchMobileEquipmentMediaMap(mappedAll.map((item) => item.id)).then((map) =>
          setMediaMap(map)
        );
      }
    }
    setLoading(false);
  }, [searchCenter, radiusKm, category, selectedDate]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const visibleResults = useMemo(() => {
    const kw = keywordFilter.trim().toLowerCase();
    const budgetPaise = maxBudgetInr ? maxBudgetInr * 100 : null;
    return results.filter((item) => {
      if (budgetPaise !== null) {
        const rate = item.hourly_rate_paise ?? getLowestRatePaise(item);
        if (rate > budgetPaise) return false;
      }
      if (!kw) return true;
      const haystack = [
        item.title,
        item.brand_model,
        item.category,
        item.village,
        item.taluka,
        item.district,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(kw);
    });
  }, [results, keywordFilter, maxBudgetInr]);

  const handleToggleSave = async (equipmentId: string) => {
    const isSaved = savedIds.includes(equipmentId);
    // Instant optimistic UI update so tapping Save ALWAYS gives immediate feedback
    const optimisticIds = isSaved
      ? savedIds.filter((id) => id !== equipmentId)
      : [equipmentId, ...savedIds];
    setSavedIds(optimisticIds);
    setSaveToast(isSaved ? 'Removed from Saved' : 'Saved to Saved tab');
    setTimeout(() => setSaveToast(null), 2000);

    const res = await toggleMobileSavedEquipmentId(equipmentId, isSaved, savedIds);
    setSavedIds(res.ids);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Title + List / Map Segmented Switch */}
        <View style={styles.topHeader}>
          <View style={styles.topTitleCol}>
            <Text style={styles.screenTitle}>{t(lang, 'exploreTitle')}</Text>
            <Text style={styles.screenSub}>
              {gpsCoords
                ? `${gpsLabel ?? 'Your GPS'} · ${radiusKm} km`
                : `${activePreset.village}, ${activePreset.taluka} · ${radiusKm} km`}
            </Text>
          </View>

          <View style={styles.viewToggle}>
            <Pressable
              onPress={() => setViewMode('list')}
              accessibilityRole="button"
              accessibilityState={{ selected: viewMode === 'list' }}
              style={[styles.toggleBtn, viewMode === 'list' && styles.toggleBtnActive]}
            >
              <Ionicons
                name="list"
                size={16}
                color={viewMode === 'list' ? colors.ivory50 : colors.forest900}
              />
              <Text
                style={[styles.toggleText, viewMode === 'list' && styles.toggleTextActive]}
              >
                List
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setViewMode('map')}
              accessibilityRole="button"
              accessibilityState={{ selected: viewMode === 'map' }}
              style={[styles.toggleBtn, viewMode === 'map' && styles.toggleBtnActive]}
            >
              <Ionicons
                name="map"
                size={16}
                color={viewMode === 'map' ? colors.ivory50 : colors.forest900}
              />
              <Text
                style={[styles.toggleText, viewMode === 'map' && styles.toggleTextActive]}
              >
                Map
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Real-Time Voice & Keyword Discovery Bar */}
        <View style={styles.voiceCard}>
          <View style={styles.voiceHeaderRow}>
            <Text style={styles.voiceTitle}>{t(lang, 'voiceSearchTitle')}</Text>
            {listening && <Text style={styles.listeningLabel}>LIVE MIC</Text>}
          </View>
          <View style={styles.voiceInputRow}>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <Pressable
                onPress={() => void handleVoiceMicPress()}
                accessibilityRole="button"
                accessibilityLabel={listening ? 'Stop voice search' : t(lang, 'voiceMicStart')}
                style={[styles.micButton, listening && styles.micButtonActive]}
              >
                <Ionicons
                  name={listening ? 'stop' : 'mic'}
                  size={25}
                  color={listening ? colors.ivory50 : colors.ink900}
                />
              </Pressable>
            </Animated.View>
            <View style={styles.inputWrap}>
              <TextInput
                value={voiceText}
                onChangeText={(txt) => {
                  setVoiceText(txt);
                  if (!txt.trim()) {
                    setKeywordFilter('');
                    setVoiceNote(null);
                  }
                }}
                onSubmitEditing={() => applyVoiceTranscript(voiceText)}
                returnKeyType="search"
                placeholder={t(lang, 'voiceSampleRotavation')}
                placeholderTextColor={colors.sage600}
                style={styles.voiceInput}
              />
              {voiceText.length > 0 && (
                <Pressable
                  onPress={() => {
                    setVoiceText('');
                    setKeywordFilter('');
                    setVoiceNote(null);
                  }}
                  accessibilityLabel="Clear search"
                  style={styles.clearBtn}
                >
                  <Ionicons name="close-circle" size={20} color={colors.sage600} />
                </Pressable>
              )}
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sampleRow}
          >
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
          </ScrollView>

          {voiceNote && (
            <View style={styles.voiceStatusRow}>
              <Ionicons
                name={listening ? 'radio-outline' : 'checkmark-circle-outline'}
                size={16}
                color={colors.gold500}
              />
              <Text style={styles.voiceNote}>{voiceNote}</Text>
            </View>
          )}
        </View>

        {/* GPS Location + Radius Bar */}
        <View style={styles.gpsBar}>
          <Pressable
            onPress={() => void handleUseMyGps()}
            disabled={gpsLoading}
            accessibilityRole="button"
            style={[styles.gpsBtn, Boolean(gpsCoords) && styles.gpsBtnActive]}
          >
            {gpsLoading ? (
              <ActivityIndicator size="small" color={gpsCoords ? colors.ivory50 : colors.forest900} />
            ) : (
              <Ionicons
                name="locate"
                size={18}
                color={gpsCoords ? colors.ivory50 : colors.forest900}
              />
            )}
            <Text style={[styles.gpsBtnText, Boolean(gpsCoords) && styles.gpsBtnTextActive]}>
              {gpsCoords ? 'GPS Active' : 'Use My GPS'}
            </Text>
          </Pressable>

          <View style={styles.radiusGroup}>
            {RADIUS_OPTIONS.map((km) => {
              const active = radiusKm === km;
              return (
                <Pressable
                  key={km}
                  onPress={() => setRadiusKm(km)}
                  style={[styles.radiusChip, active && styles.radiusChipActive]}
                >
                  <Text style={[styles.radiusText, active && styles.radiusTextActive]}>
                    {km} km
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {gpsError && <Text style={styles.gpsErrorText}>{gpsError}</Text>}

        {/* Pan-India Hub Presets */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalRow}
        >
          {INDIA_LOCATION_PRESETS.map((preset) => {
            const active = !gpsCoords && preset.id === presetId;
            return (
              <Pressable
                key={preset.id}
                onPress={() => {
                  setGpsCoords(null);
                  setGpsLabel(null);
                  setGpsError(null);
                  setPresetId(preset.id);
                }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {preset.village}, {preset.district}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* FarmWork Operation Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalRow}
        >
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

        {/* Smart Budget Ceiling Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalRow}
        >
          {([null, 700, 900, 1200, 1800] as const).map((limit) => {
            const active = maxBudgetInr === limit;
            return (
              <Pressable
                key={limit ?? 'any'}
                onPress={() => setMaxBudgetInr(limit)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {limit === null ? t(lang, 'anyBudget') : `≤ ₹${limit}/hr`}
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
        {saveToast && (
          <View style={styles.saveToastBanner}>
            <Ionicons name="bookmark" size={15} color={colors.forest900} />
            <Text style={styles.saveToastText}>{saveToast}</Text>
          </View>
        )}

        {/* Live Map View OR Equipment List View (always keeps live map visible on 0 nearby results) */}
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.forest700} />
            <Text style={styles.loadingText}>{t(lang, 'searchLoading')}</Text>
          </View>
        ) : viewMode === 'map' ? (
          <NearbyMachineryMap
            center={searchCenter}
            isGpsActive={Boolean(gpsCoords)}
            radiusKm={radiusKm}
            items={visibleResults}
            allItems={allCatalogItems}
            lang={lang}
            onPressGps={() => void handleUseMyGps()}
            onSelectViewDetails={(id) => router.push(`/equipment/${id}`)}
            onSelectBookNow={(id) => router.push(`/book/${id}`)}
          />
        ) : visibleResults.length === 0 ? (
          <View style={styles.resultsList}>
            <NearbyMachineryMap
              center={searchCenter}
              isGpsActive={Boolean(gpsCoords)}
              radiusKm={radiusKm}
              items={visibleResults}
              allItems={allCatalogItems}
              lang={lang}
              onPressGps={() => void handleUseMyGps()}
              onSelectViewDetails={(id) => router.push(`/equipment/${id}`)}
              onSelectBookNow={(id) => router.push(`/book/${id}`)}
            />
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>{t(lang, 'noEquipmentFound')}</Text>
              <Text style={styles.emptyBody}>
                Zoom out on the map above or tap All India to view machinery across other regions, or widen your search radius.
              </Text>
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => {
                    setRadiusKm(50);
                    setWorkId(null);
                    setCategory(null);
                    setMaxBudgetInr(null);
                    setKeywordFilter('');
                    setVoiceText('');
                  }}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{t(lang, 'expandRadius')}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.resultsList}>
            <Text style={styles.resultCountText}>
              {visibleResults.length}{' '}
              {visibleResults.length === 1 ? 'machine available nearby' : 'machines available nearby'}
            </Text>

            {visibleResults.map((item) => {
              const pulse = getAvailabilityPulseStatus(item.availability_confirmed_at);
              const fairRate = computeFairRateComparison(item, visibleResults);
              const saved = savedIds.includes(item.id);
              const metaParts = [
                `${item.village}, ${item.taluka}`,
                `${item.distance_km.toFixed(1)} km`,
                item.horsepower ? `${item.horsepower} HP` : null,
              ].filter(Boolean);

              return (
                <View key={item.id} style={styles.card}>
                  <MobileEquipmentCardPhoto
                    equipmentId={item.id}
                    category={item.category}
                    title={item.title}
                    mediaRows={mediaMap[item.id]}
                    height={176}
                    onPressCard={() => router.push(`/equipment/${item.id}`)}
                  />
                  <View style={styles.cardTopRow}>
                    <View style={styles.cardHeaderLeft}>
                      <View style={styles.titleRow}>
                        <Text style={styles.cardTitle} numberOfLines={2}>
                          {item.title}
                        </Text>
                      </View>
                      <Text style={styles.cardSub}>{metaParts.join(' · ')}</Text>
                    </View>
                    <Pressable
                      onPress={() => void handleToggleSave(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        saved ? t(lang, 'savedEquipment') : t(lang, 'saveEquipment')
                      }
                      style={[styles.bookmarkBtn, saved && styles.bookmarkBtnActive]}
                    >
                      <Ionicons
                        name={saved ? 'bookmark' : 'bookmark-outline'}
                        size={21}
                        color={saved ? colors.forest900 : colors.sage600}
                      />
                    </Pressable>
                  </View>

                  {/* Clean unboxed inline trust & availability metadata */}
                  <View style={styles.metaInlineRow}>
                    {item.equipment_verified_at && (
                      <View style={styles.metaInlineItem}>
                        <Ionicons name="checkmark-circle" size={15} color={colors.statusSuccess} />
                        <Text style={styles.verifiedInlineText}>{t(lang, 'verifiedBadge')}</Text>
                      </View>
                    )}
                    <Text style={styles.metaSep}>
                      {pulse.status === 'fresh' ? t(lang, 'pulseFresh') : t(lang, 'pulseRecent')}
                    </Text>
                    {fairRate && (
                      <Text style={styles.fairRateInlineText}>
                        ·{' '}
                        {fairRate.badge === 'below_avg'
                          ? t(lang, 'fairRateBelow')
                          : fairRate.badge === 'above_avg'
                            ? t(lang, 'fairRateAbove')
                            : t(lang, 'fairRateAtMarket')}
                      </Text>
                    )}
                  </View>

                  {/* Clear Rate & Inclusions Strip */}
                  <View style={styles.rateStrip}>
                    <View>
                      <Text style={styles.priceText}>
                        {formatPaiseToInr(item.hourly_rate_paise)}
                        <Text style={styles.priceUnit}>{t(lang, 'perHour')}</Text>
                      </Text>
                      <Text style={styles.deliveryText}>
                        {t(lang, 'deliveryFeeLabel')} {formatPaiseToInr(item.delivery_fee_paise)}
                        {item.operator_included ? ` · ${t(lang, 'operatorIncluded')}` : ''}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => router.push(`/equipment/${item.id}`)}
                      style={({ pressed }) => [
                        styles.secondaryButton,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Text style={styles.secondaryButtonText}>{t(lang, 'viewDetails')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push(`/book/${item.id}`)}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        pressed && styles.pressedScale,
                      ]}
                    >
                      <Ionicons name="calendar-outline" size={17} color={colors.ivory50} />
                      <Text style={styles.primaryButtonText}>{t(lang, 'requestBooking')}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: 32 },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  topTitleCol: { flex: 1, gap: 2 },
  screenTitle: { color: colors.forest900, fontSize: 23, fontWeight: '800' },
  screenSub: {
    color: colors.sage600,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: colors.ivory100,
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.sage200,
  },
  toggleBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  toggleBtnActive: { backgroundColor: colors.forest900 },
  toggleText: { color: colors.forest900, fontSize: 13, fontWeight: '700' },
  toggleTextActive: { color: colors.ivory50 },
  voiceCard: {
    backgroundColor: colors.forest900,
    borderRadius: 18,
    padding: spacing.md,
    gap: spacing.sm,
    elevation: 2,
  },
  voiceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  voiceTitle: { color: colors.ivory50, fontSize: 15, fontWeight: '700' },
  listeningLabel: {
    color: colors.gold500,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  voiceInputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  micButton: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.gold500,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  micButtonActive: { backgroundColor: colors.statusDanger },
  inputWrap: {
    flex: 1,
    minHeight: 56,
    backgroundColor: colors.ivory50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
  },
  voiceInput: {
    flex: 1,
    minHeight: 52,
    fontSize: typography.bodyMinPx,
    color: colors.ink900,
  },
  clearBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleRow: { flexDirection: 'row', gap: 8 },
  sampleChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(220,229,221,0.35)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  sampleChipText: { color: colors.sage200, fontSize: 13, fontWeight: '600' },
  voiceStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  voiceNote: { flex: 1, color: colors.gold500, fontSize: 13, fontWeight: '600' },
  gpsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  gpsBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.ivory100,
    borderWidth: 1.5,
    borderColor: colors.forest700,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gpsBtnActive: {
    backgroundColor: colors.forest700,
    borderColor: colors.forest900,
  },
  gpsBtnText: { color: colors.forest900, fontSize: 14, fontWeight: '700' },
  gpsBtnTextActive: { color: colors.ivory50 },
  radiusGroup: { flexDirection: 'row', gap: 6 },
  radiusChip: {
    minHeight: 44,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory100,
    justifyContent: 'center',
  },
  radiusChipActive: { backgroundColor: colors.forest900, borderColor: colors.forest900 },
  radiusText: {
    color: colors.ink900,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  radiusTextActive: { color: colors.ivory50 },
  gpsErrorText: {
    color: colors.statusWarning,
    backgroundColor: colors.statusWarningBg,
    padding: 10,
    borderRadius: 10,
    fontSize: 13,
    fontWeight: '600',
  },
  horizontalRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  filterChip: {
    minHeight: 42,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory100,
  },
  filterChipActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  filterChipText: { color: colors.ink900, fontSize: 14, fontWeight: '600' },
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
  saveToastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.gold100,
    borderColor: colors.gold500,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  saveToastText: { color: colors.forest900, fontSize: 14, fontWeight: '700' },
  loadingBox: { paddingVertical: 40, alignItems: 'center', gap: 10 },
  loadingText: { color: colors.sage600, fontSize: 15, fontWeight: '600' },
  emptyCard: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 18,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.sage200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: colors.ink900, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  emptyBody: { color: colors.sage600, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  resultsList: { gap: spacing.md },
  resultCountText: {
    color: colors.sage600,
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  card: {
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 18,
    padding: spacing.lg,
    gap: spacing.sm,
    elevation: 1,
  },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  cardHeaderLeft: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { color: colors.ink900, fontSize: 18, fontWeight: '800' },
  cardSub: { color: colors.sage600, fontSize: 14, fontWeight: '500', fontVariant: ['tabular-nums'] },
  bookmarkBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkBtnActive: {
    backgroundColor: colors.gold100,
    borderColor: colors.gold500,
  },
  metaInlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  metaInlineItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedInlineText: { color: colors.statusSuccess, fontSize: 13, fontWeight: '700' },
  metaSep: { color: colors.forest700, fontSize: 13, fontWeight: '600' },
  fairRateInlineText: { color: colors.ink900, fontSize: 13, fontWeight: '700' },
  rateStrip: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.sage200,
  },
  priceText: {
    color: colors.forest900,
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  priceUnit: { color: colors.sage600, fontSize: 14, fontWeight: '600' },
  deliveryText: {
    color: colors.sage600,
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 4 },
  primaryButton: {
    flex: 1,
    minHeight: touchTargets.mobileMinDp,
    backgroundColor: colors.forest700,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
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
    paddingHorizontal: spacing.md,
  },
  secondaryButtonText: { color: colors.ink900, fontSize: 15, fontWeight: '700' },
  pressedScale: { transform: [{ scale: 0.98 }], opacity: 0.92 },
});
