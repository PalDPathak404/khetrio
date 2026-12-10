import { useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  FARMWORK_OPERATIONS,
  GUJARAT_LOCATION_PRESETS,
  LANGUAGE_LABELS,
  t,
  type FarmWorkOperation,
  type PreferredLanguage,
  type UserRole,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';

const LANGUAGES: readonly PreferredLanguage[] = ['gu', 'hi', 'en'];

function operationLabel(lang: PreferredLanguage, operation: FarmWorkOperation): string {
  switch (operation) {
    case 'ploughing': return t(lang, 'opPloughing');
    case 'rotavation': return t(lang, 'opRotavation');
    case 'sowing': return t(lang, 'opSowing');
    case 'spraying': return t(lang, 'opSpraying');
    case 'harvesting': return t(lang, 'opHarvesting');
    case 'haulage': return t(lang, 'opHaulage');
    case 'leveling': return t(lang, 'opLeveling');
  }
}

function roleLabel(lang: PreferredLanguage, role: UserRole): string {
  switch (role) {
    case 'owner': return t(lang, 'roleOwner');
    case 'coordinator': return t(lang, 'roleCoordinator');
    case 'admin': return t(lang, 'roleAdmin');
    default: return t(lang, 'roleFarmer');
  }
}

export default function HomeScreen() {
  const router = useRouter();
  const { configured, loading, lang, setLang, user, profile, toggleRole, signOut } = useAuth();
  const [selectedOperation, setSelectedOperation] = useState<FarmWorkOperation>('rotavation');
  const [presetId, setPresetId] = useState('ribda');
  const [roleError, setRoleError] = useState<string | null>(null);
  const selectedVillage = GUJARAT_LOCATION_PRESETS.find((preset) => preset.id === presetId) ?? GUJARAT_LOCATION_PRESETS[0]!;

  const handleToggleRole = async () => {
    setRoleError(null);
    const err = await toggleRole();
    if (err) setRoleError(err);
  };
  const goToResults = () => router.push(`/explore?preset=${presetId}&operation=${selectedOperation}`);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: t(lang, 'appName'), headerShown: false }} />
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topLine}>
          <View style={styles.brandLockup}>
            <View style={styles.brandMark}><Text style={styles.brandLetter}>K</Text></View>
            <View><Text style={styles.brandName}>Khetrio</Text><Text style={styles.brandCaption}>{t(lang, 'homeEyebrow')}</Text></View>
          </View>
          <View style={styles.langRow}>
            {LANGUAGES.map((item) => {
              const active = item === lang;
              return <Pressable key={item} onPress={() => setLang(item)} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={LANGUAGE_LABELS[item]} style={[styles.langChip, active && styles.langChipActive]}><Text style={[styles.langText, active && styles.langTextActive]}>{item.toUpperCase()}</Text></Pressable>;
            })}
          </View>
        </View>

        {!configured && <View style={styles.warningCard}><Text style={styles.warningTitle}>{t(lang, 'supabaseNotConfiguredTitle')}</Text><Text style={styles.warningBody}>{t(lang, 'supabaseNotConfiguredBody')}</Text></View>}

        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}><Text style={styles.heroEyebrow}>{t(lang, 'homeForFarmers')}</Text><View style={styles.heroMark}><View style={styles.heroMarkInner} /></View></View>
          <Text style={styles.heroTitle}>{t(lang, 'homeHeading')}</Text>
          <Text style={styles.heroBody}>{t(lang, 'homeIntro')}</Text>
          <View style={styles.localityBadge}><View style={styles.localityDot} /><Text style={styles.localityText}>{selectedVillage.village} · {selectedVillage.taluka}</Text></View>
        </View>

        <View style={styles.searchSection}>
          <View style={styles.sectionHeadingRow}><View><Text style={styles.sectionKicker}>{t(lang, 'homeTaskSection')}</Text><Text style={styles.sectionTitle}>{t(lang, 'homeSearchHeading')}</Text></View><Text style={styles.sectionNumber}>01</Text></View>
          <Text style={styles.bodyText}>{t(lang, 'homeSearchHint')}</Text>
          <Text style={styles.label}>{t(lang, 'homeTaskLabel')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalChips}>
            {FARMWORK_OPERATIONS.map((operation) => {
              const active = selectedOperation === operation.id;
              return <Pressable key={operation.id} onPress={() => setSelectedOperation(operation.id)} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.taskChip, active && styles.taskChipActive]}><Text style={[styles.taskChipText, active && styles.taskChipTextActive]}>{operationLabel(lang, operation.id)}</Text></Pressable>;
            })}
          </ScrollView>
          <Text style={styles.label}>{t(lang, 'homeVillageLabel')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalChips}>
            {GUJARAT_LOCATION_PRESETS.map((preset) => {
              const active = preset.id === presetId;
              return <Pressable key={preset.id} onPress={() => setPresetId(preset.id)} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.villageChip, active && styles.villageChipActive]}><Text style={[styles.villageChipText, active && styles.villageChipTextActive]}>{preset.village}</Text></Pressable>;
            })}
          </ScrollView>
          <Pressable onPress={goToResults} accessibilityRole="button" style={styles.primaryButton}><Text style={styles.primaryButtonText}>{t(lang, 'homeFindMachines')}</Text><Text style={styles.buttonArrow}>↗</Text></Pressable>
          <Text style={styles.privacyText}>{t(lang, 'homeTrustLine')}</Text>
        </View>

        <View style={styles.ownerCard}>
          <View style={styles.ownerAccent} />
          <View style={styles.ownerCardText}><Text style={styles.ownerTitle}>{t(lang, 'homeOwnerTitle')}</Text><Text style={styles.ownerBody}>{t(lang, 'homeOwnerBody')}</Text></View>
          <Pressable onPress={() => router.push(user ? '/owner-equipment' : '/login')} accessibilityRole="button" style={styles.ownerButton}><Text style={styles.ownerButtonText}>{t(lang, 'homeOwnerAction')}</Text><Text style={styles.buttonArrow}>↗</Text></Pressable>
        </View>

        {loading ? <View accessibilityLabel="Loading profile" style={styles.loadingBlock}><View style={styles.loadingLine} /><View style={styles.loadingLineShort} /></View> : user ? (
          <View style={styles.accountCard}>
            <Text style={styles.accountEyebrow}>{t(lang, 'signedInAs')}</Text>
            <Text style={styles.accountName}>{profile?.full_name ?? user.phone ?? user.email ?? user.id}</Text>
            {profile && <View style={styles.roleBadge}><Text style={styles.roleBadgeText}>{roleLabel(lang, profile.role)}</Text></View>}
            {roleError && <Text accessibilityRole="alert" style={styles.errorText}>{roleError}</Text>}
            {profile && (profile.role === 'farmer' || profile.role === 'owner') && <Pressable onPress={handleToggleRole} accessibilityRole="button" style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{profile.role === 'farmer' ? t(lang, 'switchRoleToOwner') : t(lang, 'switchRoleToFarmer')}</Text></Pressable>}
            <Pressable onPress={() => router.push('/onboarding')} accessibilityRole="button" style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>{profile ? t(lang, 'editProfile') : t(lang, 'completeProfile')}</Text></Pressable>
            <Pressable onPress={signOut} accessibilityRole="button" style={styles.textButton}><Text style={styles.textButtonText}>{t(lang, 'signOut')}</Text></Pressable>
          </View>
        ) : <Pressable onPress={() => router.push('/login')} accessibilityRole="button" style={styles.signInLink}><Text style={styles.signInText}>{t(lang, 'signIn')}</Text><Text style={styles.buttonArrow}>↗</Text></Pressable>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.ivory50 },
  container: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.md },
  topLine: { minHeight: 58, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  brandMark: { width: 39, height: 39, borderTopLeftRadius: radii.md, borderTopRightRadius: radii.md, borderBottomRightRadius: radii.md, borderBottomLeftRadius: 3, backgroundColor: colors.forest900, justifyContent: 'center', alignItems: 'center' },
  brandLetter: { color: colors.ivory50, fontSize: 22, fontFamily: 'Georgia', fontWeight: '700' },
  brandName: { color: colors.forest900, fontSize: 20, fontFamily: 'Georgia', fontWeight: '700', lineHeight: 22 },
  brandCaption: { color: colors.sage600, fontSize: 10, fontWeight: '600' },
  langRow: { flexDirection: 'row', gap: 4 },
  langChip: { minWidth: 40, minHeight: 42, paddingHorizontal: 7, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  langChipActive: { borderBottomColor: colors.gold500 },
  langText: { color: colors.sage600, fontSize: 12, fontWeight: '700' },
  langTextActive: { color: colors.forest900 },
  warningCard: { backgroundColor: colors.statusWarningBg, borderColor: colors.gold500, borderWidth: 1, borderRadius: radii.md, padding: spacing.md, gap: spacing.xs },
  warningTitle: { color: colors.statusWarning, fontSize: typography.cardTitlePx, fontWeight: '700' },
  warningBody: { color: colors.statusWarning, fontSize: typography.bodyMinPx },
  heroCard: { overflow: 'hidden', backgroundColor: colors.forest900, borderRadius: radii.lg, padding: spacing.xl, gap: spacing.sm },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroEyebrow: { color: '#E9C36F', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  heroMark: { width: 42, height: 42, borderWidth: 1, borderColor: 'rgba(251,249,244,.48)', borderRadius: 50, justifyContent: 'center', alignItems: 'center' },
  heroMarkInner: { width: 13, height: 13, borderRadius: 8, backgroundColor: '#E9C36F' },
  heroTitle: { marginTop: spacing.xs, maxWidth: 340, color: colors.ivory50, fontFamily: 'Georgia', fontSize: 35, fontWeight: '500', lineHeight: 40, letterSpacing: -1 },
  heroBody: { maxWidth: 380, color: colors.sage200, fontSize: typography.bodyMinPx, lineHeight: 24 },
  localityBadge: { alignSelf: 'flex-start', minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: 'rgba(220,229,221,.35)', borderRadius: radii.pill },
  localityDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#E9C36F' },
  localityText: { color: colors.ivory50, fontSize: 13, fontWeight: '700' },
  searchSection: { padding: spacing.lg, borderWidth: 1, borderColor: colors.sage200, backgroundColor: colors.ivory100, borderRadius: radii.lg, gap: spacing.sm },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  sectionKicker: { color: colors.sage600, fontSize: 12, fontWeight: '700' },
  sectionTitle: { color: colors.forest900, fontSize: 21, fontWeight: '800' },
  sectionNumber: { color: colors.gold500, fontFamily: 'Georgia', fontSize: 22 },
  bodyText: { color: colors.sage600, fontSize: typography.bodyMinPx, lineHeight: 23 },
  label: { marginTop: spacing.xs, color: colors.ink900, fontSize: 14, fontWeight: '700' },
  horizontalChips: { flexDirection: 'row', gap: spacing.sm, paddingRight: spacing.lg },
  taskChip: { minHeight: touchTargets.mobileMinDp, justifyContent: 'center', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.sage600, borderRadius: radii.md, backgroundColor: colors.ivory50 },
  taskChipActive: { backgroundColor: colors.forest700, borderColor: colors.forest700 },
  taskChipText: { color: colors.ink900, fontSize: 14, fontWeight: '700' },
  taskChipTextActive: { color: colors.ivory50 },
  villageChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.sage200, borderRadius: radii.pill, backgroundColor: colors.ivory50 },
  villageChipActive: { borderColor: colors.gold500, backgroundColor: colors.gold100 },
  villageChipText: { color: colors.ink900, fontSize: 14, fontWeight: '600' },
  villageChipTextActive: { color: colors.forest900, fontWeight: '800' },
  primaryButton: { minHeight: 56, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radii.md, backgroundColor: colors.forest700 },
  primaryButtonText: { color: colors.ivory50, fontSize: 16, fontWeight: '800' },
  buttonArrow: { color: '#E9C36F', fontSize: 22, fontWeight: '700' },
  privacyText: { color: colors.sage600, fontSize: 12, lineHeight: 18 },
  ownerCard: { overflow: 'hidden', flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderColor: colors.sage200, borderRadius: radii.lg, backgroundColor: '#F1F0E5' },
  ownerAccent: { width: 4, alignSelf: 'stretch', borderRadius: 3, backgroundColor: colors.gold500 },
  ownerCardText: { flex: 1, gap: 4 },
  ownerTitle: { color: colors.forest900, fontSize: 18, fontWeight: '800' },
  ownerBody: { color: colors.sage600, fontSize: 14, lineHeight: 21 },
  ownerButton: { minHeight: 48, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.sm },
  ownerButtonText: { color: colors.forest900, fontSize: 13, fontWeight: '800' },
  accountCard: { gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderColor: colors.sage200, backgroundColor: colors.ivory100, borderRadius: radii.lg },
  accountEyebrow: { color: colors.sage600, fontSize: 12 },
  accountName: { color: colors.ink900, fontSize: 18, fontWeight: '800' },
  roleBadge: { alignSelf: 'flex-start', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.pill, backgroundColor: colors.gold100 },
  roleBadgeText: { color: colors.ink900, fontSize: 13, fontWeight: '700' },
  secondaryButton: { minHeight: touchTargets.mobileMinDp, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.sage600, borderRadius: radii.md, backgroundColor: colors.ivory50 },
  secondaryButtonText: { color: colors.ink900, fontSize: 16, fontWeight: '700' },
  textButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  textButtonText: { color: colors.sage600, fontSize: 14, fontWeight: '700' },
  errorText: { color: colors.statusDanger, backgroundColor: colors.statusDangerBg, padding: spacing.md, borderRadius: radii.md },
  signInLink: { minHeight: 50, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.sage200, backgroundColor: colors.ivory100, borderRadius: radii.md },
  signInText: { color: colors.forest900, fontSize: 15, fontWeight: '700' },
  loadingBlock: { padding: spacing.lg, gap: spacing.sm, borderWidth: 1, borderColor: colors.sage200, backgroundColor: colors.ivory100 },
  loadingLine: { height: 14, width: '48%', backgroundColor: colors.sage200, borderRadius: 4 },
  loadingLineShort: { height: 12, width: '28%', backgroundColor: colors.sage200, borderRadius: 4 },
});
