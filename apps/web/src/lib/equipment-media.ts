import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ALLOWED_MEDIA_IMAGE_TYPES,
  ALLOWED_MEDIA_VIDEO_TYPES,
  EQUIPMENT_MEDIA_BUCKET,
  MAX_EQUIPMENT_IMAGE_BYTES,
  MAX_EQUIPMENT_VIDEO_BYTES,
  inferEquipmentMediaType,
  isSafeMediaUrl,
  type EquipmentMediaRow,
  type EquipmentMediaType,
} from '@khetrio/shared';

export function getPublicSupabaseUrl(): string | null {
  return process.env.NEXT_PUBLIC_SUPABASE_URL ?? null;
}

export async function fetchEquipmentMediaMap(
  supabase: SupabaseClient | null,
  equipmentIds: readonly string[]
): Promise<Record<string, EquipmentMediaRow[]>> {
  const uniqueIds = Array.from(new Set(equipmentIds.filter(Boolean)));
  if (!supabase || uniqueIds.length === 0) return {};

  try {
    const { data, error } = await supabase
      .from('equipment_images')
      .select('*')
      .in('equipment_id', uniqueIds)
      .order('is_primary', { ascending: false })
      .order('sort_order', { ascending: true });

    if (error || !Array.isArray(data)) return {};

    const grouped: Record<string, EquipmentMediaRow[]> = {};
    for (const raw of data as EquipmentMediaRow[]) {
      const bucket = grouped[raw.equipment_id] ?? [];
      bucket.push(raw);
      grouped[raw.equipment_id] = bucket;
    }
    return grouped;
  } catch {
    return {};
  }
}

export async function fetchSingleEquipmentMedia(
  supabase: SupabaseClient | null,
  equipmentId: string
): Promise<EquipmentMediaRow[]> {
  if (!supabase || !equipmentId) return [];
  const map = await fetchEquipmentMediaMap(supabase, [equipmentId]);
  return map[equipmentId] ?? [];
}

export function validateMediaFile(file: File): {
  ok: boolean;
  mediaType?: EquipmentMediaType;
  error?: string;
} {
  const isImage = (ALLOWED_MEDIA_IMAGE_TYPES as readonly string[]).includes(file.type);
  const isVideo = (ALLOWED_MEDIA_VIDEO_TYPES as readonly string[]).includes(file.type);

  if (!isImage && !isVideo) {
    return {
      ok: false,
      error: `${file.name}: Unsupported file type. Use JPG, PNG, WebP, MP4, WebM, or MOV.`,
    };
  }
  if (isImage && file.size > MAX_EQUIPMENT_IMAGE_BYTES) {
    return { ok: false, error: `${file.name}: Image must be 8 MB or smaller.` };
  }
  if (isVideo && file.size > MAX_EQUIPMENT_VIDEO_BYTES) {
    return { ok: false, error: `${file.name}: Video must be 50 MB or smaller.` };
  }
  return { ok: true, mediaType: isVideo ? 'video' : 'image' };
}

function extensionForFile(file: File): string {
  switch (file.type) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'video/mp4':
      return 'mp4';
    case 'video/webm':
      return 'webm';
    case 'video/quicktime':
      return 'mov';
    default:
      return 'jpg';
  }
}

async function insertEquipmentMediaRow(
  supabase: SupabaseClient,
  payload: {
    equipment_id: string;
    storage_path: string;
    media_type: EquipmentMediaType;
    sort_order: number;
    is_primary: boolean;
    caption?: string | null;
  }
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('equipment_images').insert(payload);
  if (!error) return { error: null };

  // Backwards-compatible retry if migration 0014 (media_type/caption) hasn't been applied yet
  if (
    error.code === '42703' ||
    error.message.includes('media_type') ||
    error.message.includes('caption')
  ) {
    const { error: fallbackError } = await supabase.from('equipment_images').insert({
      equipment_id: payload.equipment_id,
      storage_path: payload.storage_path,
      sort_order: payload.sort_order,
      is_primary: payload.is_primary,
    });
    return { error: fallbackError ? fallbackError.message : null };
  }

  return { error: error.message };
}

export async function uploadEquipmentMediaBatch(
  supabase: SupabaseClient,
  userId: string,
  equipmentId: string,
  files: readonly File[],
  existingCount = 0
): Promise<{ uploadedCount: number; errors: string[] }> {
  let uploadedCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]!;
    const check = validateMediaFile(file);
    if (!check.ok || !check.mediaType) {
      errors.push(check.error ?? `${file.name}: Invalid file.`);
      continue;
    }

    const ext = extensionForFile(file);
    const rand = Math.random().toString(36).slice(2, 8);
    const storagePath = `${userId}/${equipmentId}/${Date.now()}-${i}-${rand}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from(EQUIPMENT_MEDIA_BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });

    if (uploadError) {
      errors.push(
        `${file.name}: ${uploadError.message} (Ensure Supabase migration 0014 is applied for equipment-photos storage).`
      );
      continue;
    }

    const isPrimary = existingCount === 0 && uploadedCount === 0 && check.mediaType === 'image';
    const { error: metaError } = await insertEquipmentMediaRow(supabase, {
      equipment_id: equipmentId,
      storage_path: storagePath,
      media_type: check.mediaType,
      sort_order: existingCount + uploadedCount,
      is_primary: isPrimary,
      caption: null,
    });

    if (metaError) {
      errors.push(`${file.name}: ${metaError}`);
      continue;
    }

    uploadedCount += 1;
  }

  return { uploadedCount, errors };
}

export async function addEquipmentMediaUrls(
  supabase: SupabaseClient,
  equipmentId: string,
  urls: readonly string[],
  existingCount = 0
): Promise<{ addedCount: number; errors: string[] }> {
  let addedCount = 0;
  const errors: string[] = [];

  for (let i = 0; i < urls.length; i += 1) {
    const raw = urls[i]?.trim() ?? '';
    if (!raw) continue;
    if (!isSafeMediaUrl(raw)) {
      errors.push(`Invalid media URL: ${raw}`);
      continue;
    }
    const mediaType = inferEquipmentMediaType(raw);
    const isPrimary = existingCount === 0 && addedCount === 0 && mediaType === 'image';
    const { error } = await insertEquipmentMediaRow(supabase, {
      equipment_id: equipmentId,
      storage_path: raw,
      media_type: mediaType,
      sort_order: existingCount + addedCount,
      is_primary: isPrimary,
      caption: null,
    });
    if (error) {
      errors.push(error);
    } else {
      addedCount += 1;
    }
  }

  return { addedCount, errors };
}

export async function deleteEquipmentMediaItem(
  supabase: SupabaseClient,
  row: EquipmentMediaRow
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('equipment_images').delete().eq('id', row.id);
  if (error) return { error: error.message };

  if (
    row.storage_path &&
    !row.storage_path.startsWith('http://') &&
    !row.storage_path.startsWith('https://') &&
    !row.storage_path.startsWith('/')
  ) {
    // Best-effort cleanup of stored file
    await supabase.storage.from(EQUIPMENT_MEDIA_BUCKET).remove([row.storage_path]);
  }
  return { error: null };
}
