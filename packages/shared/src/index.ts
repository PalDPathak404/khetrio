export type UserRole = 'farmer' | 'owner' | 'coordinator' | 'admin';

export type PreferredLanguage = 'gu' | 'hi' | 'en';

export type BookingStatus =
  | 'pending'
  | 'accepted'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'rejected'
  | 'expired'
  | 'cancelled_by_farmer'
  | 'cancelled_by_owner'
  | 'disputed';

export type EquipmentCategory =
  | 'tractor'
  | 'rotavator'
  | 'cultivator'
  | 'plough'
  | 'seed_drill'
  | 'sprayer'
  | 'harvester'
  | 'thresher'
  | 'laser_leveler'
  | 'trailer';

export const KHETRIO_APP_META = {
  name: 'Khetrio',
  tagline: 'Machinery when your farm needs it.',
  supportedLanguages: ['gu', 'hi', 'en'] as const satisfies readonly PreferredLanguage[],
  version: '0.1.0',
} as const;

export interface SharedHealthStatus {
  status: 'ok';
  service: 'khetrio-shared';
  version: string;
}

export function getSharedHealth(): SharedHealthStatus {
  return {
    status: 'ok',
    service: 'khetrio-shared',
    version: KHETRIO_APP_META.version,
  };
}
