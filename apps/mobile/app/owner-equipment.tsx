import { useCallback, useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Image,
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
  INDIA_LOCATION_PRESETS,
  computeOwnerAnalytics,
  equipmentCreateSchema,
  formatPaiseToInr,
  inferEquipmentMediaType,
  isSafeMediaUrl,
  rangeBounds,
  resolveEquipmentMediaUrl,
  t,
  type BookingStatus,
  type Equipment,
  type EquipmentCategory,
  type EquipmentMediaRow,
  type EquipmentMediaType,
} from '@khetrio/shared';
import { colors, radii, spacing, touchTargets, typography } from '@khetrio/ui-tokens';
import { MobileEquipmentCardPhoto } from '../src/components/MobileEquipmentMedia';
import {
  MobileMediaPickerButton,
  type UploadedMobileMediaItem,
} from '../src/components/MobileMediaPickerButton';
import { useAuth } from '../src/context/AuthContext';
import {
  deleteMobileEquipmentMediaRow,
  fetchMobileEquipmentMediaMap,
  getMobileDefaultEquipmentImage,
  getResolvedMobileMedia,
  insertMobileEquipmentMediaItems,
} from '../src/lib/equipment-media';
import { getMobileSupabaseEnv, getSupabaseClient } from '../src/lib/supabase';

const CATEGORY_OPTIONS: readonly EquipmentCategory[] = [
  'rotavator',
  'tractor',
  'seed_drill',
  'sprayer',
  'harvester',
  'thresher',
  'plough',
  'cultivator',
  'laser_leveler',
  'trailer',
];

interface QueuedMobileMedia {
  id: string;
  storagePath: string;
  mediaType: EquipmentMediaType;
  label: string;
}

export default function OwnerEquipmentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { configured, session, user, profile, lang } = useAuth();
  const supabaseEnv = getMobileSupabaseEnv();
  const isOwnerOrAdmin = profile?.role === 'owner' || profile?.role === 'admin';

  const [items, setItems] = useState<Equipment[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, EquipmentMediaRow[]>>({});
  const [existingUrlInputs, setExistingUrlInputs] = useState<Record<string, string>>({});
  const [ownerBookings, setOwnerBookings] = useState<
    {
      id: string;
      status: BookingStatus;
      all_in_price_paise: number;
      time_range: string;
      completed_at: string | null;
      equipment_id: string;
    }[]
  >([]);
  const [availabilityBlocks, setAvailabilityBlocks] = useState<
    { id: string; equipment_id: string; time_range: string; reason: string }[]
  >([]);

  // Add Equipment form state
  const [category, setCategory] = useState<EquipmentCategory>('rotavator');
  const [presetId, setPresetId] = useState<string>(INDIA_LOCATION_PRESETS[0]?.id ?? 'pune');
  const [title, setTitle] = useState('');
  const [brandModel, setBrandModel] = useState('');
  const [hourlyRateInr, setHourlyRateInr] = useState('900');
  const [queuedMedia, setQueuedMedia] = useState<QueuedMobileMedia[]>([]);
  const [newMediaUrl, setNewMediaUrl] = useState('');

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
    const [bookingResult, blockResult, fetchedMedia] = await Promise.all([
      supabase
        .from('bookings')
        .select('id,status,all_in_price_paise,time_range,completed_at,equipment_id')
        .eq('owner_id', uid),
      list.length
        ? supabase
            .from('availability_blocks')
            .select('id,equipment_id,time_range,reason')
            .in(
              'equipment_id',
              list.map((item) => item.id)
            )
        : Promise.resolve({ data: [], error: null }),
      list.length
        ? fetchMobileEquipmentMediaMap(list.map((item) => item.id))
        : Promise.resolve({}),
    ]);
    if (bookingResult.error) setError(bookingResult.error.message);
    else setOwnerBookings((bookingResult.data ?? []) as typeof ownerBookings);
    if (blockResult.error) setError(blockResult.error.message);
    else setAvailabilityBlocks((blockResult.data ?? []) as typeof availabilityBlocks);
    setMediaMap(fetchedMedia);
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

  const handleQueueUploadedForNew = (uploaded: UploadedMobileMediaItem[]) => {
    setError(null);
    setQueuedMedia((prev) => [
      ...prev,
      ...uploaded.map((item) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        storagePath: item.storagePath,
        mediaType: item.mediaType,
        label: item.fileName,
      })),
    ]);
    setNotice(`Attached ${uploaded.length} file${uploaded.length === 1 ? '' : 's'} to new listing.`);
  };

  const handleAddQueuedUrl = () => {
    const trimmed = newMediaUrl.trim();
    if (!trimmed) return;
    if (!isSafeMediaUrl(trimmed)) {
      setError('Enter a valid https:// photo, MP4 video, or YouTube URL.');
      return;
    }
    setError(null);
    const mediaType = inferEquipmentMediaType(trimmed);
    setQueuedMedia((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        storagePath: trimmed,
        mediaType,
        label: trimmed,
      },
    ]);
    setNewMediaUrl('');
  };

  const handleAttachUploadedToExisting = async (
    equipmentId: string,
    uploaded: UploadedMobileMediaItem[]
  ) => {
    if (!user || uploaded.length === 0) return;
    setError(null);
    setNotice(null);
    const existingCount = mediaMap[equipmentId]?.length ?? 0;
    const res = await insertMobileEquipmentMediaItems(
      equipmentId,
      uploaded.map((u) => ({ storagePath: u.storagePath, mediaType: u.mediaType })),
      existingCount
    );
    if (res.errors.length > 0) {
      setError(res.errors[0]!);
    }
    if (res.addedCount > 0) {
      setNotice(
        `Added ${res.addedCount} photo/video item${res.addedCount === 1 ? '' : 's'} to listing.`
      );
      await loadList(user.id);
    }
  };

  const handleAttachUrlToExisting = async (equipmentId: string) => {
    const trimmed = (existingUrlInputs[equipmentId] ?? '').trim();
    if (!trimmed || !user) return;
    setError(null);
    setNotice(null);
    const existingCount = mediaMap[equipmentId]?.length ?? 0;
    const res = await insertMobileEquipmentMediaItems(
      equipmentId,
      [{ storagePath: trimmed }],
      existingCount
    );
    if (res.errors.length > 0) {
      setError(res.errors[0]!);
      return;
    }
    if (res.addedCount > 0) {
      setExistingUrlInputs((prev) => ({ ...prev, [equipmentId]: '' }));
      setNotice('Photo/video link added.');
      await loadList(user.id);
    }
  };

  const handleDeleteMediaRow = async (row: EquipmentMediaRow) => {
    if (!user) return;
    setError(null);
    const res = await deleteMobileEquipmentMediaRow(row);
    if (res.error) {
      setError(res.error);
      return;
    }
    setNotice('Media item removed.');
    await loadList(user.id);
  };

  const handleAddEquipment = async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    setError(null);
    setNotice(null);

    const preset =
      INDIA_LOCATION_PRESETS.find((p) => p.id === presetId) ?? INDIA_LOCATION_PRESETS[0]!;
    const parsed = equipmentCreateSchema.safeParse({
      category,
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
    const { data: insertedRow, error: insertError } = await supabase
      .from('equipment')
      .insert({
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
      })
      .select('id')
      .single();

    if (insertError || !insertedRow?.id) {
      setBusy(false);
      setError(insertError?.message ?? 'Unable to save equipment listing.');
      return;
    }

    let mediaCount = 0;
    const mediaErrors: string[] = [];
    if (queuedMedia.length > 0) {
      const attachRes = await insertMobileEquipmentMediaItems(
        insertedRow.id as string,
        queuedMedia.map((q) => ({ storagePath: q.storagePath, mediaType: q.mediaType })),
        0
      );
      mediaCount = attachRes.addedCount;
      mediaErrors.push(...attachRes.errors);
    }

    setBusy(false);
    setTitle('');
    setBrandModel('');
    setQueuedMedia([]);
    setNewMediaUrl('');

    if (mediaErrors.length > 0) {
      setError(`Equipment saved, but some media failed: ${mediaErrors[0]}`);
    } else {
      setNotice(
        mediaCount > 0
          ? `Equipment listing saved with ${mediaCount} photo/video item${mediaCount === 1 ? '' : 's'}.`
          : 'Equipment listing saved.'
      );
    }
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
        keyboardShouldPersistTaps="handled"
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
            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                <Pressable
                  onPress={() => user && void loadList(user.id)}
                  accessibilityRole="button"
                  style={styles.retryButton}
                >
                  <Text style={styles.retryButtonText}>{t(lang, 'retry')}</Text>
                </Pressable>
              </View>
            )}
            {notice && <Text style={styles.successText}>{notice}</Text>}

            {/* Earnings & Utilization Analytics */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(lang, 'utilizationTitle')}</Text>
              {(() => {
                const analytics = computeOwnerAnalytics(items, ownerBookings);
                const { summary } = analytics;
                return (
                  <>
                    <View style={styles.metricGrid}>
                      {[
                        [
                          t(lang, 'completedEarnings'),
                          formatPaiseToInr(summary.completedEarningsPaise),
                        ],
                        [
                          t(lang, 'confirmedUpcomingValue'),
                          formatPaiseToInr(summary.confirmedUpcomingValuePaise),
                        ],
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

            {/* Existing Fleet Items + Unlimited Media Manager */}
            {items.map((item) => {
              const rawRows = mediaMap[item.id] ?? [];
              const resolvedMedia = getResolvedMobileMedia(item.category, item.id, rawRows);

              return (
                <View key={item.id} style={styles.card}>
                  <MobileEquipmentCardPhoto
                    equipmentId={item.id}
                    category={item.category}
                    title={item.title}
                    mediaRows={rawRows}
                    height={150}
                    onPressCard={() => router.push(`/equipment/${item.id}`)}
                  />
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.bodyText}>
                    {item.brand_model} · {formatPaiseToInr(item.hourly_rate_paise)}
                    {t(lang, 'perHour')}
                  </Text>

                  {/* Uploaded Gallery Thumbnails */}
                  {rawRows.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.thumbRow}
                    >
                      {resolvedMedia.map((m) => {
                        const row = rawRows.find((r) => r.id === m.id);
                        return (
                          <View key={m.id} style={styles.thumbCard}>
                            <Image
                              source={
                                m.mediaType === 'video'
                                  ? m.youtubeId
                                    ? {
                                        uri: `https://img.youtube.com/vi/${m.youtubeId}/hqdefault.jpg`,
                                      }
                                    : getMobileDefaultEquipmentImage(item.category)
                                  : { uri: m.url }
                              }
                              style={styles.thumbImg}
                              resizeMode="cover"
                            />
                            {m.mediaType === 'video' && (
                              <View style={styles.thumbVideoBadge}>
                                <Ionicons name="play" size={14} color="#FFFFFF" />
                              </View>
                            )}
                            {row && (
                              <Pressable
                                onPress={() => void handleDeleteMediaRow(row)}
                                accessibilityLabel="Remove media item"
                                style={styles.thumbDeleteBtn}
                              >
                                <Ionicons name="trash-outline" size={13} color="#FFFFFF" />
                              </Pressable>
                            )}
                          </View>
                        );
                      })}
                    </ScrollView>
                  )}

                  {/* Add Unlimited Photos & Videos from Phone */}
                  {supabaseEnv && session?.access_token && (
                    <MobileMediaPickerButton
                      supabaseUrl={supabaseEnv.url}
                      supabaseAnonKey={supabaseEnv.anonKey}
                      accessToken={session.access_token}
                      userId={user.id}
                      folderId={item.id}
                      label="Add Photos & Videos from Phone"
                      onUploaded={(uploaded) =>
                        void handleAttachUploadedToExisting(item.id, uploaded)
                      }
                      onError={(msg) => setError(msg)}
                    />
                  )}

                  {/* Paste Photo / Video / YouTube Link */}
                  <View style={styles.urlRow}>
                    <TextInput
                      value={existingUrlInputs[item.id] ?? ''}
                      onChangeText={(txt) =>
                        setExistingUrlInputs((prev) => ({ ...prev, [item.id]: txt }))
                      }
                      placeholder="Paste photo, MP4 video, or YouTube URL"
                      placeholderTextColor={colors.sage600}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[styles.input, styles.urlInput]}
                    />
                    <Pressable
                      onPress={() => void handleAttachUrlToExisting(item.id)}
                      accessibilityRole="button"
                      style={styles.urlAddBtn}
                    >
                      <Text style={styles.urlAddBtnText}>Add Link</Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => void handleConfirmPulse(item.id)}
                    accessibilityRole="button"
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>{t(lang, 'confirmAvailableNow')}</Text>
                  </Pressable>
                </View>
              );
            })}

            {/* Add New Equipment Form with Unlimited Photos & Videos */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t(lang, 'addEquipment')}</Text>

              <Text style={styles.label}>Category</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {CATEGORY_OPTIONS.map((cat) => {
                  const active = cat === category;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[styles.choiceChip, active && styles.choiceChipActive]}
                    >
                      <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                        {cat.replace(/_/g, ' ')}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={styles.label}>Location Hub</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {INDIA_LOCATION_PRESETS.map((hub) => {
                  const active = hub.id === presetId;
                  return (
                    <Pressable
                      key={hub.id}
                      onPress={() => setPresetId(hub.id)}
                      style={[styles.choiceChip, active && styles.choiceChipActive]}
                    >
                      <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                        {hub.village}, {hub.district}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={styles.label}>Title</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="John Deere 5050 D + 7ft Rotavator"
                placeholderTextColor={colors.sage600}
                style={styles.input}
              />
              <Text style={styles.label}>Brand &amp; Model</Text>
              <TextInput
                value={brandModel}
                onChangeText={setBrandModel}
                placeholder="John Deere 5050 D"
                placeholderTextColor={colors.sage600}
                style={styles.input}
              />
              <Text style={styles.label}>Hourly Rate (₹)</Text>
              <TextInput
                value={hourlyRateInr}
                onChangeText={setHourlyRateInr}
                keyboardType="numeric"
                style={styles.input}
              />

              {/* Unlimited Photos & Videos Section */}
              <View style={styles.mediaBox}>
                <Text style={styles.mediaBoxTitle}>Photos &amp; Demo Videos (Unlimited)</Text>
                <Text style={styles.metricLabel}>
                  Add as many photos and videos as you want from your phone or paste YouTube / MP4 links.
                </Text>

                {supabaseEnv && session?.access_token && (
                  <MobileMediaPickerButton
                    supabaseUrl={supabaseEnv.url}
                    supabaseAnonKey={supabaseEnv.anonKey}
                    accessToken={session.access_token}
                    userId={user.id}
                    folderId="drafts"
                    label="Select Photos & Videos from Phone"
                    onUploaded={handleQueueUploadedForNew}
                    onError={(msg) => setError(msg)}
                  />
                )}

                <View style={styles.urlRow}>
                  <TextInput
                    value={newMediaUrl}
                    onChangeText={setNewMediaUrl}
                    placeholder="Paste image, MP4 video, or YouTube URL"
                    placeholderTextColor={colors.sage600}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.input, styles.urlInput]}
                  />
                  <Pressable
                    onPress={handleAddQueuedUrl}
                    accessibilityRole="button"
                    style={styles.urlAddBtn}
                  >
                    <Text style={styles.urlAddBtnText}>Add Link</Text>
                  </Pressable>
                </View>

                {queuedMedia.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Text style={styles.queuedCount}>
                      Ready to attach: {queuedMedia.length} item
                      {queuedMedia.length === 1 ? '' : 's'}
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.thumbRow}
                    >
                      {queuedMedia.map((q) => {
                        const previewUrl = resolveEquipmentMediaUrl(
                          q.storagePath,
                          supabaseEnv?.url
                        );
                        return (
                          <View key={q.id} style={styles.thumbCard}>
                            <Image
                              source={
                                q.mediaType === 'video'
                                  ? getMobileDefaultEquipmentImage(category)
                                  : { uri: previewUrl }
                              }
                              style={styles.thumbImg}
                              resizeMode="cover"
                            />
                            {q.mediaType === 'video' && (
                              <View style={styles.thumbVideoBadge}>
                                <Ionicons name="videocam" size={14} color="#FFFFFF" />
                              </View>
                            )}
                            <Pressable
                              onPress={() =>
                                setQueuedMedia((prev) => prev.filter((item) => item.id !== q.id))
                              }
                              accessibilityLabel="Remove queued media"
                              style={styles.thumbDeleteBtn}
                            >
                              <Ionicons name="close" size={14} color="#FFFFFF" />
                            </Pressable>
                          </View>
                        );
                      })}
                    </ScrollView>
                  </View>
                )}
              </View>

              <Pressable
                disabled={busy}
                onPress={() => void handleAddEquipment()}
                accessibilityRole="button"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>
                  {busy ? 'Saving Listing…' : t(lang, 'addEquipment')}
                </Text>
              </Pressable>
            </View>

            {/* 7-Day Availability Timeline */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {t(lang, 'availabilityTimeline')} · {t(lang, 'nextSevenDays')}
              </Text>
              {items.length === 0 ? (
                <Text style={styles.bodyText}>{t(lang, 'noOwnerEquipment')}</Text>
              ) : (
                items.map((item) => (
                  <View key={`timeline-${item.id}`} style={styles.timelineEquipment}>
                    <Text style={styles.timelineTitle}>{item.title}</Text>
                    {Array.from({ length: 7 }, (_, offset) => {
                      const start = new Date();
                      start.setHours(0, 0, 0, 0);
                      start.setDate(start.getDate() + offset);
                      const end = new Date(start);
                      end.setDate(end.getDate() + 1);
                      const slots: { id: string; text: string; blocked: boolean }[] = [];
                      for (const booking of ownerBookings) {
                        if (
                          booking.equipment_id !== item.id ||
                          !['accepted', 'in_progress'].includes(booking.status)
                        )
                          continue;
                        const bounds = rangeBounds(booking.time_range);
                        if (bounds && bounds.start < end && bounds.end > start) {
                          slots.push({
                            id: booking.id,
                            text: `${t(lang, 'bookedSlot')} · ${new Intl.DateTimeFormat('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(bounds.start)}–${new Intl.DateTimeFormat('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(bounds.end)}`,
                            blocked: false,
                          });
                        }
                      }
                      for (const block of availabilityBlocks) {
                        if (block.equipment_id !== item.id) continue;
                        const bounds = rangeBounds(block.time_range);
                        if (bounds && bounds.start < end && bounds.end > start) {
                          slots.push({
                            id: block.id,
                            text: `${
                              block.reason === 'maintenance'
                                ? t(lang, 'blockedMaintenance')
                                : t(lang, 'blockedPersonalUse')
                            } · ${new Intl.DateTimeFormat('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(bounds.start)}–${new Intl.DateTimeFormat('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              hour: '2-digit',
                              minute: '2-digit',
                            }).format(bounds.end)}`,
                            blocked: true,
                          });
                        }
                      }
                      return (
                        <View key={start.toISOString()} style={styles.timelineDay}>
                          <Text style={styles.timelineDate}>
                            {new Intl.DateTimeFormat(
                              lang === 'mr'
                                ? 'mr-IN'
                                : lang === 'hi'
                                  ? 'hi-IN'
                                  : lang === 'gu'
                                    ? 'gu-IN'
                                    : 'en-IN',
                              {
                                timeZone: 'Asia/Kolkata',
                                weekday: 'short',
                                day: 'numeric',
                                month: 'short',
                              }
                            ).format(start)}
                          </Text>
                          {slots.length ? (
                            slots.map((slot) => (
                              <Text
                                key={slot.id}
                                style={slot.blocked ? styles.blockedSlot : styles.bookedSlot}
                              >
                                {slot.text}
                              </Text>
                            ))
                          ) : (
                            <Text style={styles.openSlot}>{t(lang, 'openWindow')}</Text>
                          )}
                        </View>
                      );
                    })}
                  </View>
                ))
              )}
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
  errorBox: {
    backgroundColor: colors.statusDangerBg,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  retryButton: {
    minHeight: touchTargets.mobileMinDp,
    borderColor: colors.statusDanger,
    borderWidth: 1,
    borderRadius: radii.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  retryButtonText: {
    color: colors.statusDanger,
    fontSize: typography.bodyMinPx,
    fontWeight: '700',
  },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metric: {
    width: '48%',
    backgroundColor: colors.ivory50,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 2,
  },
  metricLabel: { color: colors.sage600, fontSize: typography.captionMinPx },
  metricValue: { color: colors.ink900, fontSize: typography.cardTitlePx, fontWeight: '700' },
  timelineEquipment: {
    gap: spacing.xs,
    borderTopWidth: 1,
    borderColor: colors.sage200,
    paddingTop: spacing.sm,
  },
  timelineTitle: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '700' },
  timelineDay: {
    backgroundColor: colors.ivory50,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  timelineDate: { color: colors.ink900, fontSize: typography.bodyMinPx, fontWeight: '600' },
  bookedSlot: {
    color: colors.forest900,
    backgroundColor: colors.sage200,
    padding: spacing.xs,
    fontSize: typography.captionMinPx,
  },
  blockedSlot: {
    color: colors.statusWarning,
    backgroundColor: colors.gold100,
    padding: spacing.xs,
    fontSize: typography.captionMinPx,
  },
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
  chipRow: { gap: 8, paddingVertical: 2 },
  choiceChip: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sage200,
    backgroundColor: colors.ivory50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  choiceChipActive: {
    backgroundColor: colors.forest900,
    borderColor: colors.forest900,
  },
  choiceChipText: {
    color: colors.ink900,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  choiceChipTextActive: {
    color: colors.ivory50,
  },
  mediaBox: {
    backgroundColor: colors.ivory50,
    borderColor: colors.sage200,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: 4,
  },
  mediaBoxTitle: {
    color: colors.forest900,
    fontSize: 14,
    fontWeight: '800',
  },
  queuedCount: {
    color: colors.forest700,
    fontSize: 12,
    fontWeight: '700',
  },
  urlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  urlInput: {
    flex: 1,
    minHeight: 44,
    fontSize: 13,
  },
  urlAddBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.forest700,
    backgroundColor: colors.ivory50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  urlAddBtnText: {
    color: colors.forest900,
    fontSize: 13,
    fontWeight: '700',
  },
  thumbRow: { gap: 8, paddingVertical: 2 },
  thumbCard: {
    width: 86,
    height: 62,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.sage200,
    position: 'relative',
    backgroundColor: colors.sage200,
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbVideoBadge: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbDeleteBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(180,28,28,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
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
