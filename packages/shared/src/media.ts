import type { EquipmentCategory } from './types';

export type EquipmentMediaType = 'image' | 'video';

export interface EquipmentMediaRow {
  id: string;
  equipment_id: string;
  storage_path: string;
  media_type?: EquipmentMediaType | null;
  sort_order: number;
  is_primary: boolean;
  caption?: string | null;
  created_at?: string;
}

export interface ResolvedEquipmentMedia {
  id: string;
  url: string;
  mediaType: EquipmentMediaType;
  isPrimary: boolean;
  caption: string | null;
  isDefaultFallback: boolean;
  youtubeId: string | null;
  storagePath: string;
}

export const EQUIPMENT_MEDIA_BUCKET = 'equipment-photos';

export const ALLOWED_MEDIA_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_MEDIA_VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const;

export const MAX_EQUIPMENT_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB per photo
export const MAX_EQUIPMENT_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB per video

export type DefaultEquipmentImageKey =
  | 'tractor'
  | 'rotavator'
  | 'harvester'
  | 'seed_drill'
  | 'sprayer'
  | 'laser_leveler';

const CATEGORY_TO_IMAGE_KEY: Record<EquipmentCategory, DefaultEquipmentImageKey> = {
  tractor: 'tractor',
  rotavator: 'rotavator',
  cultivator: 'rotavator',
  plough: 'tractor',
  seed_drill: 'seed_drill',
  sprayer: 'sprayer',
  harvester: 'harvester',
  thresher: 'harvester',
  laser_leveler: 'laser_leveler',
  trailer: 'tractor',
};

const CATEGORY_SECONDARY_KEYS: Record<EquipmentCategory, readonly DefaultEquipmentImageKey[]> = {
  tractor: ['tractor', 'rotavator'],
  rotavator: ['rotavator', 'tractor'],
  cultivator: ['rotavator', 'seed_drill'],
  plough: ['tractor', 'rotavator'],
  seed_drill: ['seed_drill', 'tractor'],
  sprayer: ['sprayer', 'tractor'],
  harvester: ['harvester', 'tractor'],
  thresher: ['harvester', 'seed_drill'],
  laser_leveler: ['laser_leveler', 'tractor'],
  trailer: ['tractor', 'laser_leveler'],
};

export function getDefaultEquipmentImageKey(
  category: EquipmentCategory
): DefaultEquipmentImageKey {
  return CATEGORY_TO_IMAGE_KEY[category] ?? 'tractor';
}

export function getDefaultEquipmentImagePath(category: EquipmentCategory): string {
  return `/images/equipment/${getDefaultEquipmentImageKey(category)}.jpg`;
}

export function getDefaultEquipmentGalleryKeys(
  category: EquipmentCategory
): readonly DefaultEquipmentImageKey[] {
  return CATEGORY_SECONDARY_KEYS[category] ?? ['tractor'];
}

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function inferEquipmentMediaType(
  pathOrUrl: string,
  explicitType?: string | null,
  mimeType?: string | null
): EquipmentMediaType {
  if (explicitType === 'video' || explicitType === 'image') {
    return explicitType;
  }
  if (mimeType && mimeType.toLowerCase().startsWith('video/')) {
    return 'video';
  }
  if (extractYouTubeId(pathOrUrl)) {
    return 'video';
  }
  const clean = pathOrUrl.split('?')[0]?.toLowerCase() ?? '';
  if (/\.(mp4|webm|mov|m4v|ogv)$/.test(clean)) {
    return 'video';
  }
  return 'image';
}

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/images/')) return true;
  if (trimmed.startsWith('data:image/')) return true;
  return /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(trimmed);
}

export function resolveEquipmentMediaUrl(
  storagePath: string,
  supabaseUrl?: string | null
): string {
  const trimmed = storagePath.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  const base = (supabaseUrl ?? '').replace(/\/+$/, '');
  if (!base) {
    return trimmed;
  }
  const encoded = trimmed
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${base}/storage/v1/object/public/${EQUIPMENT_MEDIA_BUCKET}/${encoded}`;
}

export function buildEquipmentMediaList(
  category: EquipmentCategory,
  equipmentId: string,
  rows: readonly EquipmentMediaRow[] | null | undefined,
  supabaseUrl?: string | null
): ResolvedEquipmentMedia[] {
  const sorted = [...(rows ?? [])].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });

  const resolvedUploaded: ResolvedEquipmentMedia[] = sorted
    .filter((row) => Boolean(row.storage_path?.trim()))
    .map((row) => {
      const url = resolveEquipmentMediaUrl(row.storage_path, supabaseUrl);
      const mediaType = inferEquipmentMediaType(row.storage_path, row.media_type);
      return {
        id: row.id,
        url,
        mediaType,
        isPrimary: Boolean(row.is_primary),
        caption: row.caption ?? null,
        isDefaultFallback: false,
        youtubeId: mediaType === 'video' ? extractYouTubeId(url) : null,
        storagePath: row.storage_path,
      };
    });

  if (resolvedUploaded.length > 0) {
    return resolvedUploaded;
  }

  // Every product always has authentic, high-resolution agricultural machinery imagery
  const fallbackKey = getDefaultEquipmentImageKey(category);
  return [
    {
      id: `default-${equipmentId}-${fallbackKey}`,
      url: getDefaultEquipmentImagePath(category),
      mediaType: 'image',
      isPrimary: true,
      caption: null,
      isDefaultFallback: true,
      youtubeId: null,
      storagePath: getDefaultEquipmentImagePath(category),
    },
  ];
}
