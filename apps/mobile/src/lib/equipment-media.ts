import type { ImageSourcePropType } from 'react-native';
import {
  buildEquipmentMediaList,
  EQUIPMENT_MEDIA_BUCKET,
  getDefaultEquipmentImageKey,
  inferEquipmentMediaType,
  isSafeMediaUrl,
  type DefaultEquipmentImageKey,
  type EquipmentCategory,
  type EquipmentMediaRow,
  type EquipmentMediaType,
  type ResolvedEquipmentMedia,
} from '@khetrio/shared';
import { getMobileSupabaseEnv, getSupabaseClient } from './supabase';

const LOCAL_EQUIPMENT_IMAGES: Record<DefaultEquipmentImageKey, ImageSourcePropType> = {
  tractor: require('../../assets/images/equipment/tractor.jpg'),
  rotavator: require('../../assets/images/equipment/rotavator.jpg'),
  harvester: require('../../assets/images/equipment/harvester.jpg'),
  seed_drill: require('../../assets/images/equipment/seed_drill.jpg'),
  sprayer: require('../../assets/images/equipment/sprayer.jpg'),
  laser_leveler: require('../../assets/images/equipment/laser_leveler.jpg'),
};

const mediaCache = new Map<string, EquipmentMediaRow[]>();

export function getMobileDefaultEquipmentImage(
  category: EquipmentCategory
): ImageSourcePropType {
  const key = getDefaultEquipmentImageKey(category);
  return LOCAL_EQUIPMENT_IMAGES[key] ?? LOCAL_EQUIPMENT_IMAGES.tractor;
}

export function getCachedMobileEquipmentMedia(equipmentId: string): EquipmentMediaRow[] {
  return mediaCache.get(equipmentId) ?? [];
}

export function getResolvedMobileMedia(
  category: EquipmentCategory,
  equipmentId: string,
  rows?: readonly EquipmentMediaRow[] | null
): ResolvedEquipmentMedia[] {
  const env = getMobileSupabaseEnv();
  return buildEquipmentMediaList(category, equipmentId, rows, env?.url ?? null);
}

export async function fetchMobileEquipmentMediaMap(
  equipmentIds: readonly string[]
): Promise<Record<string, EquipmentMediaRow[]>> {
  const uniqueIds = Array.from(new Set(equipmentIds.filter(Boolean)));
  const result: Record<string, EquipmentMediaRow[]> = {};
  for (const id of uniqueIds) {
    const cached = mediaCache.get(id);
    if (cached) result[id] = cached;
  }

  const supabase = getSupabaseClient();
  if (!supabase || uniqueIds.length === 0) return result;

  try {
    const { data, error } = await supabase
      .from('equipment_images')
      .select('*')
      .in('equipment_id', uniqueIds)
      .order('is_primary', { ascending: false })
      .order('sort_order', { ascending: true });

    if (error || !Array.isArray(data)) return result;

    const grouped: Record<string, EquipmentMediaRow[]> = {};
    for (const id of uniqueIds) {
      grouped[id] = [];
    }
    for (const row of data as EquipmentMediaRow[]) {
      const list = grouped[row.equipment_id] ?? [];
      list.push(row);
      grouped[row.equipment_id] = list;
    }
    for (const [id, list] of Object.entries(grouped)) {
      mediaCache.set(id, list);
      result[id] = list;
    }
    return result;
  } catch {
    return result;
  }
}

export async function fetchMobileEquipmentMediaForId(
  equipmentId: string
): Promise<EquipmentMediaRow[]> {
  if (!equipmentId) return [];
  const map = await fetchMobileEquipmentMediaMap([equipmentId]);
  return map[equipmentId] ?? [];
}

export async function insertMobileEquipmentMediaItems(
  equipmentId: string,
  items: readonly { storagePath: string; mediaType?: EquipmentMediaType }[],
  existingCount = 0
): Promise<{ addedCount: number; errors: string[] }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { addedCount: 0, errors: ['Supabase is not configured.'] };

  let addedCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const entry = items[i]!;
    const rawPath = entry.storagePath.trim();
    if (!rawPath) continue;

    // Validate external URLs while allowing relative Supabase Storage paths
    if (rawPath.includes('://') && !isSafeMediaUrl(rawPath)) {
      errors.push(`Invalid media URL: ${rawPath}`);
      continue;
    }

    const mediaType = entry.mediaType ?? inferEquipmentMediaType(rawPath);
    const isPrimary = existingCount === 0 && addedCount === 0 && mediaType === 'image';

    const { error } = await supabase.from('equipment_images').insert({
      equipment_id: equipmentId,
      storage_path: rawPath,
      media_type: mediaType,
      sort_order: existingCount + addedCount,
      is_primary: isPrimary,
      caption: null,
    });

    if (!error) {
      addedCount += 1;
      continue;
    }

    // Backwards-compatible retry if migration 0014 hasn't been applied yet
    if (
      error.code === '42703' ||
      error.message.includes('media_type') ||
      error.message.includes('caption')
    ) {
      const { error: fallbackError } = await supabase.from('equipment_images').insert({
        equipment_id: equipmentId,
        storage_path: rawPath,
        sort_order: existingCount + addedCount,
        is_primary: isPrimary,
      });
      if (!fallbackError) {
        addedCount += 1;
      } else {
        errors.push(fallbackError.message);
      }
    } else {
      errors.push(error.message);
    }
  }

  return { addedCount, errors };
}

export async function deleteMobileEquipmentMediaRow(
  row: EquipmentMediaRow
): Promise<{ error: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { error: 'Supabase is not configured.' };

  const { error } = await supabase.from('equipment_images').delete().eq('id', row.id);
  if (error) return { error: error.message };

  if (
    row.storage_path &&
    !row.storage_path.startsWith('http://') &&
    !row.storage_path.startsWith('https://') &&
    !row.storage_path.startsWith('/')
  ) {
    await supabase.storage.from(EQUIPMENT_MEDIA_BUCKET).remove([row.storage_path]);
  }
  return { error: null };
}
