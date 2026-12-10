import { useCallback, useEffect, useState } from 'react';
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
  GUJARAT_LOCATION_PRESETS,
  equipmentCreateSchema,
  formatPaiseToInr,
  t,
  type Equipment,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { useAuth } from '../src/context/AuthContext';
import { getSupabaseClient } from '../src/lib/supabase';

export default function OwnerEquipmentScreen() {
  const router = useRouter();
  const { configured, user, lang } = useAuth();
  const [items, setItems] = useState<Equipment[]>([]);
  const [title, setTitle] = useState('');
  const [brandModel, setBrandModel] = useState('');
  const [hourlyRateInr, setHourlyRateInr] = useState('900');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async (uid: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const { data, error: fetchError } = await supabase
      .from('equipment')
      .select('*')
      .eq('owner_id', uid)
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      return;
    }
    setItems((data as Equipment[]) ?? []);
  }, []);

  useEffect(() => {
    if (user) {
      loadList(user.id);
    }
  }, [user, loadList]);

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
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: t(lang, 'ownerEquipmentTitle') }} />
      <ScrollView contentContainerStyle={styles.container}>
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
        ) : (
          <>
            {error && <Text style={styles.errorText}>{error}</Text>}
            {notice && <Text style={styles.successText}>{notice}</Text>}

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
});

