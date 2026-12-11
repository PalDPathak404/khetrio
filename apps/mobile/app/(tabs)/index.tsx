import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  formatPaiseToInr,
  t,
  type BookingWithEquipment,
  type EquipmentListingItem,
  type EquipmentMediaRow,
  type FarmWorkOperation,
  type PreferredLanguage,
  type TranslationKey,
} from '@khetrio/shared';
import { colors, spacing, typography } from '@khetrio/ui-tokens';
import { MobileEquipmentCardPhoto } from '../../src/components/MobileEquipmentMedia';
import { useAuth } from '../../src/context/AuthContext';
import {
  haversineDistanceKm,
  resolveEquipmentMapPoint,
} from '../../src/lib/geo';
import { rememberEquipmentResults } from '../../src/lib/equipment-cache';
import { fetchMobileEquipmentMediaMap } from '../../src/lib/equipment-media';
import { getSupabaseClient } from '../../src/lib/supabase';

const HERO_IMAGE = require('../../assets/images/home-hero.jpg');
const BRAND_ICON = require('../../assets/images/icon.png');

const LANGUAGES: readonly { code: PreferredLanguage; short: string }[] = [
  { code: 'en', short: 'EN' },
  { code: 'hi', short: 'हिं' },
  { code: 'mr', short: 'मर' },
  { code: 'gu', short: 'ગુજ' },
];

const WORK_ICONS: Record<FarmWorkOperation, keyof typeof Ionicons.glyphMap> = {
  ploughing: 'construct-outline',
  rotavation: 'sync-circle-outline',
  sowing: 'leaf-outline',
  spraying: 'water-outline',
  harvesting: 'sunny-outline',
  haulage: 'car-outline',
  leveling: 'layers-outline',
};

const WORK_LABEL_KEYS: Record<FarmWorkOperation, TranslationKey> = {
  ploughing: 'opPloughing',
  rotavation: 'opRotavation',
  sowing: 'opSowing',
  spraying: 'opSpraying',
  harvesting: 'opHarvesting',
  haulage: 'opHaulage',
  leveling: 'opLeveling',
};

export default function HomeTabScreen() {
  const router = useRouter();
  const { lang, setLang, user, profile, toggleRole } = useAuth();
  const [roleBusy, setRoleBusy] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [activePass, setActivePass] = useState<BookingWithEquipment | null>(null);
  const [nearbyItems, setNearbyItems] = useState<EquipmentListingItem[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, EquipmentMediaRow[]>>({});

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setActivePass(null);
      setNearbyItems([]);
      return;
    }

    let mounted = true;
    const defaultOrigin = {
      lat: GUJARAT_LOCATION_PRESETS[0]!.lat,
      lng: GUJARAT_LOCATION_PRESETS[0]!.lng,
    };

    const loadHomeData = async () => {
      const [passRes, eqRes] = await Promise.all([
        user
          ? supabase
              .from('bookings')
              .select('*, equipment(id, title, category, village, brand_model)')
              .eq('farmer_id', user.id)
              .in('status', ['accepted', 'in_progress'])
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from('equipment')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(6),
      ]);

      if (!mounted) return;
      setActivePass((passRes.data as BookingWithEquipment | null) ?? null);
      let eqList = ((eqRes.data as EquipmentListingItem[] | null) ?? []).map((eq) => {
        const pt = resolveEquipmentMapPoint(eq, defaultOrigin);
        return {
          ...eq,
          distance_km: haversineDistanceKm(defaultOrigin, pt),
          is_available_for_window: true,
        };
      });

      if (eqList.length === 0) {
        const { data: rpcRows } = await supabase.rpc('search_nearby_equipment', {
          p_lat: defaultOrigin.lat,
          p_lng: defaultOrigin.lng,
          p_radius_km: 100,
          p_category: null,
          p_requested_range: null,
        });
        if (!mounted) return;
        if (Array.isArray(rpcRows)) {
          eqList = (rpcRows as EquipmentListingItem[]).slice(0, 6);
        }
      }

      rememberEquipmentResults(eqList);
      setNearbyItems(eqList);
      if (eqList.length > 0) {
        const fetchedMedia = await fetchMobileEquipmentMediaMap(eqList.map((e) => e.id));
        if (mounted) setMediaMap(fetchedMedia);
      }
    };

    void loadHomeData();
    return () => {
      mounted = false;
    };
  }, [user]);

  const handleToggleRole = async () => {
    setRoleBusy(true);
    setRoleError(null);
    const err = await toggleRole();
    setRoleBusy(false);
    if (err) setRoleError(err);
  };

  const firstName =
    profile?.full_name?.trim().split(' ')[0] ??
    (user?.email ? user.email.split('@')[0] : null);

  const greetingText =
    lang === 'mr'
      ? firstName
        ? `नमस्कार, ${firstName}`
        : 'नमस्कार शेतकरी मित्र'
      : lang === 'hi'
        ? firstName
          ? `नमस्ते, ${firstName}`
          : 'नमस्ते किसान मित्र'
        : lang === 'gu'
          ? firstName
            ? `નમસ્તે, ${firstName}`
            : 'નમસ્તે ખેડૂત મિત્ર'
          : firstName
            ? `Namaste, ${firstName}`
            : 'Welcome to Khetrio';

  const seeAllLabel =
    lang === 'mr'
      ? 'सर्व पहा'
      : lang === 'hi'
        ? 'सभी देखें'
        : lang === 'gu'
          ? 'બધું જુઓ'
          : 'See all';
  const liveMapLabel =
    lang === 'mr'
      ? 'जवळचा नकाशा'
      : lang === 'hi'
        ? 'नज़दीकी मैप'
        : lang === 'gu'
          ? 'નજીકનો નકશો'
          : 'Nearby Map';

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Brand Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.brandLockup}>
            <Image source={BRAND_ICON} style={styles.brandIcon} />
            <View>
              <Text style={styles.brandName}>Khetrio</Text>
              <Text style={styles.greetingSub} numberOfLines={1}>
                {greetingText}
              </Text>
            </View>
          </View>

          <View style={styles.topActions}>
            <View style={styles.langSegment}>
              {LANGUAGES.map((item) => {
                const active = item.code === lang;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => setLang(item.code)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[styles.langBtn, active && styles.langBtnActive]}
                  >
                    <Text style={[styles.langBtnText, active && styles.langBtnTextActive]}>
                      {item.short}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Visual Editorial Hero Card with Golden-Hour Photography */}
        <View style={styles.heroCard}>
          <ImageBackground
            source={HERO_IMAGE}
            style={styles.heroImage}
            imageStyle={styles.heroImageRadius}
          >
            <LinearGradient
              colors={['rgba(16, 57, 39, 0.42)', 'rgba(16, 57, 39, 0.88)', 'rgba(16, 57, 39, 0.98)']}
              locations={[0, 0.55, 1]}
              style={styles.heroScrim}
            >
              <View style={styles.heroBadgeRow}>
                <Text style={styles.eyebrow}>{t(lang, 'homeEyebrow')}</Text>
                {user && profile && (profile.role === 'farmer' || profile.role === 'owner') ? (
                  <Pressable
                    disabled={roleBusy}
                    onPress={() => void handleToggleRole()}
                    accessibilityRole="button"
                    style={styles.roleSwitchBtn}
                  >
                    <Ionicons name="swap-horizontal" size={14} color={colors.ivory50} />
                    <Text style={styles.roleSwitchText}>
                      {profile.role === 'owner' ? t(lang, 'roleOwner') : t(lang, 'roleFarmer')}
                    </Text>
                  </Pressable>
                ) : !user ? (
                  <Pressable
                    onPress={() => router.push('/login')}
                    accessibilityRole="button"
                    style={styles.roleSwitchBtn}
                  >
                    <Ionicons name="log-in-outline" size={14} color={colors.ivory50} />
                    <Text style={styles.roleSwitchText}>{t(lang, 'signIn')}</Text>
                  </Pressable>
                ) : null}
              </View>

              <Text style={styles.heroTitle}>{t(lang, 'homeHeading')}</Text>
              <Text style={styles.heroSubtitle}>{t(lang, 'homeIntro')}</Text>

              {/* 56dp Harvest Gold Voice Search Primary Action */}
              <Pressable
                onPress={() => router.push(`/(tabs)/explore?voice=${Date.now()}`)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.voicePrimaryBtn,
                  pressed && styles.pressedScale,
                ]}
              >
                <View style={styles.voiceMicCircle}>
                  <Ionicons name="mic" size={22} color={colors.ivory50} />
                </View>
                <View style={styles.voiceLabelCol}>
                  <Text style={styles.voicePrimaryTitle}>{t(lang, 'voiceMicStart')}</Text>
                  <Text style={styles.voicePrimaryHint} numberOfLines={1}>
                    {t(lang, 'voiceSampleRotavation')}
                  </Text>
                </View>
                <Ionicons name="arrow-forward" size={20} color={colors.ink900} />
              </Pressable>

              {/* Quick Secondary Row: Live GPS Map & Browse All */}
              <View style={styles.heroSecondaryRow}>
                <Pressable
                  onPress={() => router.push('/(tabs)/explore?view=map')}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.heroSecondaryBtn,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Ionicons name="map" size={18} color={colors.gold500} />
                  <Text style={styles.heroSecondaryText}>{liveMapLabel}</Text>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/(tabs)/explore')}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.heroSecondaryBtn,
                    pressed && styles.pressedScale,
                  ]}
                >
                  <Ionicons name="search" size={18} color={colors.ivory50} />
                  <Text style={styles.heroSecondaryText}>{t(lang, 'tabExplore')}</Text>
                </Pressable>
              </View>
            </LinearGradient>
          </ImageBackground>
        </View>

        {roleError && <Text style={styles.errorText}>{roleError}</Text>}

        {/* Active Rental Pass Quick Card (Real Confirmed Booking Only) */}
        {activePass && (
          <Pressable
            onPress={() => router.push('/(tabs)/bookings')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.passCard, pressed && styles.pressedScale]}
          >
            <View style={styles.passHeader}>
              <View style={styles.passTitleRow}>
                <Ionicons name="qr-code-outline" size={20} color={colors.gold500} />
                <Text style={styles.passEyebrow}>{t(lang, 'activeRentalPassQuick')}</Text>
              </View>
              <Text style={styles.passCode}>{activePass.booking_code}</Text>
            </View>
            <Text style={styles.passMachine}>
              {activePass.equipment?.title ?? activePass.work_type}
            </Text>
            <Text style={styles.passMeta}>
              {activePass.plot_village} · {formatPaiseToInr(activePass.all_in_price_paise)}
            </Text>
          </Pressable>
        )}

        {/* Live Nearby Machinery Strip (Real Supabase Data) */}
        {nearbyItems.length > 0 && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle} numberOfLines={1}>
                {lang === 'mr'
                  ? 'जवळ उपलब्ध यंत्रे'
                  : lang === 'hi'
                    ? 'नज़दीकी उपलब्ध मशीनें'
                    : lang === 'gu'
                      ? 'નજીક ઉપલબ્ધ મશીનો'
                      : 'Available Near You'}
              </Text>
              <Pressable
                onPress={() => router.push('/(tabs)/explore?view=map')}
                style={styles.seeAllBtn}
              >
                <Text style={styles.seeAllText}>{liveMapLabel}</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.forest700} />
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.nearbyScroll}
            >
              {nearbyItems.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => router.push(`/equipment/${item.id}`)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.nearbyCard, pressed && styles.pressedScale]}
                >
                  <MobileEquipmentCardPhoto
                    equipmentId={item.id}
                    category={item.category}
                    title={item.title}
                    mediaRows={mediaMap[item.id]}
                    height={108}
                    onPressCard={() => router.push(`/equipment/${item.id}`)}
                  />
                  <View style={styles.nearbyCardTop}>
                    <Text style={styles.nearbyCategoryText} numberOfLines={1}>
                      {item.category.replace(/_/g, ' ').toUpperCase()}
                    </Text>
                    {item.equipment_verified_at && (
                      <Ionicons name="checkmark-circle" size={16} color={colors.statusSuccess} />
                    )}
                  </View>
                  <Text style={styles.nearbyTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.nearbyMeta} numberOfLines={1}>
                    {item.village} · {item.distance_km.toFixed(1)} km
                  </Text>
                  <Text style={styles.nearbyPrice}>
                    {formatPaiseToInr(item.hourly_rate_paise)}
                    <Text style={styles.nearbyPriceUnit}>{t(lang, 'perHour')}</Text>
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* FarmWork Operations 2x4 Balanced Grid (Zero Overflow, Zero Orphan Card) */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} numberOfLines={1}>
              {t(lang, 'farmWorkTitle')}
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)/explore')}
              style={styles.seeAllBtn}
            >
              <Text style={styles.seeAllText}>{seeAllLabel}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.forest700} />
            </Pressable>
          </View>

          <View style={styles.workGrid}>
            {FARMWORK_OPERATIONS.map((op) => {
              const iconName = WORK_ICONS[op.id];
              const label = t(lang, WORK_LABEL_KEYS[op.id]);
              return (
                <Pressable
                  key={op.id}
                  onPress={() => router.push(`/(tabs)/explore?work=${encodeURIComponent(op.id)}`)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.workCard, pressed && styles.pressedScale]}
                >
                  <View style={styles.workIconBox}>
                    <Ionicons name={iconName} size={23} color={colors.forest700} />
                  </View>
                  <View style={styles.workBottomRow}>
                    <Text style={styles.workLabel} numberOfLines={1}>
                      {label}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.sage600} />
                  </View>
                </Pressable>
              );
            })}

            {/* 8th Balanced Tile: Interactive Live GPS Map Spotlight */}
            <Pressable
              onPress={() => router.push('/(tabs)/explore?view=map')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.mapSpotlightCard, pressed && styles.pressedScale]}
            >
              <View style={styles.mapIconBox}>
                <Ionicons name="location" size={23} color={colors.ink900} />
              </View>
              <View style={styles.workBottomRow}>
                <Text style={styles.mapSpotlightLabel} numberOfLines={1}>
                  {liveMapLabel}
                </Text>
                <Ionicons name="arrow-forward" size={16} color={colors.gold500} />
              </View>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  brandIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
  },
  brandName: {
    color: colors.forest900,
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  greetingSub: {
    color: colors.sage600,
    fontSize: 13,
    fontWeight: '600',
  },
  topActions: { flexShrink: 0 },
  langSegment: {
    flexDirection: 'row',
    backgroundColor: colors.ivory100,
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.sage200,
  },
  langBtn: {
    minHeight: 34,
    paddingHorizontal: 8,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  langBtnActive: { backgroundColor: colors.forest900 },
  langBtnText: { color: colors.forest900, fontSize: 12, fontWeight: '700' },
  langBtnTextActive: { color: colors.ivory50 },
  heroCard: {
    borderRadius: 22,
    overflow: 'hidden',
    elevation: 4,
    backgroundColor: '#103927',
  },
  heroImage: { width: '100%' },
  heroImageRadius: { borderRadius: 22 },
  heroScrim: {
    padding: spacing.lg,
    paddingTop: 22,
    gap: spacing.md,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  eyebrow: {
    color: '#F2C166',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    flex: 1,
  },
  roleSwitchBtn: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(251, 249, 244, 0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  roleSwitchText: { color: colors.ivory50, fontSize: 12, fontWeight: '700' },
  heroTitle: {
    color: colors.ivory50,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 35,
  },
  heroSubtitle: {
    color: 'rgba(251, 249, 244, 0.9)',
    fontSize: 15,
    lineHeight: 22,
  },
  voicePrimaryBtn: {
    minHeight: 62,
    backgroundColor: colors.gold500,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 2,
  },
  voiceMicCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.forest900,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceLabelCol: { flex: 1, gap: 1 },
  voicePrimaryTitle: { color: colors.ink900, fontSize: 16, fontWeight: '800' },
  voicePrimaryHint: { color: '#3E2B07', fontSize: 13, fontWeight: '600' },
  heroSecondaryRow: { flexDirection: 'row', gap: 10 },
  heroSecondaryBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 249, 244, 0.25)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  heroSecondaryText: { color: colors.ivory50, fontSize: 14, fontWeight: '700' },
  errorText: {
    backgroundColor: colors.statusDangerBg,
    color: colors.statusDanger,
    padding: spacing.md,
    borderRadius: 12,
    fontSize: typography.bodyMinPx,
  },
  passCard: {
    backgroundColor: colors.forest900,
    borderColor: colors.gold500,
    borderWidth: 1.5,
    borderRadius: 18,
    padding: spacing.lg,
    gap: 6,
  },
  passHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  passTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  passEyebrow: {
    color: colors.gold500,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  passCode: {
    color: colors.ivory50,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  passMachine: { color: colors.ivory50, fontSize: 18, fontWeight: '700' },
  passMeta: {
    color: colors.sage200,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  sectionBlock: { gap: spacing.sm },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    flex: 1,
    color: colors.ink900,
    fontSize: 19,
    fontWeight: '800',
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 36,
    paddingLeft: 8,
  },
  seeAllText: { color: colors.forest700, fontSize: 14, fontWeight: '700' },
  nearbyScroll: { gap: 12, paddingRight: 4 },
  nearbyCard: {
    width: 210,
    backgroundColor: colors.ivory100,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.sage200,
    padding: 14,
    gap: 8,
    elevation: 1,
  },
  nearbyCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nearbyCategoryText: {
    color: colors.sage600,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    flex: 1,
  },
  nearbyIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.sage200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearbyTitle: { color: colors.ink900, fontSize: 16, fontWeight: '800', lineHeight: 21 },
  nearbyMeta: {
    color: colors.sage600,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  nearbyPrice: {
    color: colors.forest900,
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  nearbyPriceUnit: { color: colors.sage600, fontSize: 13, fontWeight: '600' },
  workGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  workCard: {
    width: '48.2%',
    minHeight: 102,
    backgroundColor: colors.ivory100,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    justifyContent: 'space-between',
    elevation: 1,
  },
  workIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.sage200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  workLabel: { flex: 1, color: colors.ink900, fontSize: 15, fontWeight: '700' },
  mapSpotlightCard: {
    width: '48.2%',
    minHeight: 102,
    backgroundColor: colors.forest900,
    borderColor: colors.forest700,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    justifyContent: 'space-between',
    elevation: 2,
  },
  mapIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.gold500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapSpotlightLabel: { flex: 1, color: colors.ivory50, fontSize: 15, fontWeight: '800' },
  pressedScale: { transform: [{ scale: 0.98 }], opacity: 0.92 },
});
