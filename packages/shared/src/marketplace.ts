import type { EquipmentCategory, EquipmentCondition } from './types';

export type FarmWorkOperation =
  | 'ploughing'
  | 'rotavation'
  | 'sowing'
  | 'spraying'
  | 'harvesting'
  | 'haulage'
  | 'leveling';

export interface FarmWorkOperationDef {
  id: FarmWorkOperation;
  categories: readonly EquipmentCategory[];
}

export const FARMWORK_OPERATIONS: readonly FarmWorkOperationDef[] = [
  { id: 'ploughing', categories: ['plough', 'cultivator', 'tractor'] },
  { id: 'rotavation', categories: ['rotavator', 'tractor'] },
  { id: 'sowing', categories: ['seed_drill', 'tractor'] },
  { id: 'spraying', categories: ['sprayer'] },
  { id: 'harvesting', categories: ['harvester', 'thresher'] },
  { id: 'haulage', categories: ['tractor', 'trailer'] },
  { id: 'leveling', categories: ['laser_leveler', 'tractor'] },
] as const;

export interface GujaratLocationPreset {
  id: string;
  village: string;
  taluka: string;
  district: string;
  lat: number;
  lng: number;
}

export const GUJARAT_LOCATION_PRESETS: readonly GujaratLocationPreset[] = [
  { id: 'ribda', village: 'Ribda', taluka: 'Gondal', district: 'Rajkot', lat: 22.118, lng: 70.795 },
  { id: 'shapar', village: 'Shapar', taluka: 'Kotda Sangani', district: 'Rajkot', lat: 22.1489, lng: 70.7931 },
  { id: 'gondal', village: 'Gondal', taluka: 'Gondal', district: 'Rajkot', lat: 21.9619, lng: 70.7923 },
  { id: 'rajkot', village: 'Rajkot', taluka: 'Rajkot', district: 'Rajkot', lat: 22.3039, lng: 70.8022 },
  { id: 'jasdan', village: 'Jasdan', taluka: 'Jasdan', district: 'Rajkot', lat: 22.0367, lng: 71.204 },
  { id: 'atkot', village: 'Atkot', taluka: 'Jasdan', district: 'Rajkot', lat: 22.0225, lng: 71.1536 },
  { id: 'kalol', village: 'Kalol', taluka: 'Kalol', district: 'Gandhinagar', lat: 23.2257, lng: 72.4959 },
] as const;

export function formatPaiseToInr(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) {
    return '—';
  }
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString('en-IN')}`;
}

export type PulseFreshness = 'fresh' | 'recent' | 'stale';

export function getAvailabilityPulseStatus(
  confirmedAt: string | null | undefined,
  nowMs: number = Date.now()
): { status: PulseFreshness; hoursAgo: number | null } {
  if (!confirmedAt) {
    return { status: 'stale', hoursAgo: null };
  }
  const ts = new Date(confirmedAt).getTime();
  if (!Number.isFinite(ts)) {
    return { status: 'stale', hoursAgo: null };
  }
  const hoursAgo = Math.max(0, Math.round((nowMs - ts) / (1000 * 60 * 60)));
  if (hoursAgo <= 24) {
    return { status: 'fresh', hoursAgo };
  }
  if (hoursAgo <= 72) {
    return { status: 'recent', hoursAgo };
  }
  return { status: 'stale', hoursAgo };
}

export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface EquipmentListingItem {
  id: string;
  owner_id: string;
  category: EquipmentCategory;
  title: string;
  brand_model: string;
  horsepower: number | null;
  condition: EquipmentCondition;
  hourly_rate_paise: number | null;
  daily_rate_paise: number | null;
  per_acre_rate_paise: number | null;
  delivery_fee_paise: number;
  operator_included: boolean;
  fuel_included: boolean;
  service_radius_km: number;
  village: string;
  taluka: string;
  district: string;
  equipment_verified_at: string | null;
  availability_confirmed_at: string | null;
  distance_km: number;
  is_available_for_window: boolean | null;
  lat?: number;
  lng?: number;
}

/** Returns an ISO date input value for a day relative to India's local calendar. */
export function getIndiaDateInputValue(daysFromToday = 0, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  const date = new Date(Date.UTC(year, month - 1, day + daysFromToday));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

/** Builds a Postgres tstzrange for a local Gujarat date and 24-hour time inputs. */
export function buildIndiaTimeRange(date: string, start: string, end: string, nowMs = Date.now()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const normalizedDate = new Date(Date.UTC(year!, month! - 1, day!));
  const isValidDate = normalizedDate.getUTCFullYear() === year && normalizedDate.getUTCMonth() === month! - 1 && normalizedDate.getUTCDate() === day;
  const [startHour, startMinute] = start.split(':').map(Number);
  const [endHour, endMinute] = end.split(':').map(Number);
  if (!isValidDate || startHour! > 23 || endHour! > 23 || startMinute! > 59 || endMinute! > 59) return null;
  const startIso = `${date}T${start}:00+05:30`;
  const endIso = `${date}T${end}:00+05:30`;
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs || startMs <= nowMs) return null;
  return `[${startIso},${endIso})`;
}

export const DEMO_EQUIPMENT_CATALOG: readonly EquipmentListingItem[] = [
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
    owner_id: '22222222-2222-4222-8222-222222222201',
    category: 'rotavator',
    title: 'Mahindra 575 DI + 6ft Rotavator',
    brand_model: 'Mahindra 575 DI XP Plus',
    horsepower: 47,
    condition: 'excellent',
    hourly_rate_paise: 95000,
    daily_rate_paise: 680000,
    per_acre_rate_paise: 120000,
    delivery_fee_paise: 20000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 20,
    village: 'Shapar',
    taluka: 'Kotda Sangani',
    district: 'Rajkot',
    equipment_verified_at: '2026-12-01T10:00:00Z',
    availability_confirmed_at: '2026-12-10T05:00:00Z',
    distance_km: 3.4,
    is_available_for_window: true,
    lat: 22.1489,
    lng: 70.7931,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
    owner_id: '22222222-2222-4222-8222-222222222201',
    category: 'seed_drill',
    title: '9-Tyne Multi-Crop Seed Drill',
    brand_model: 'Shaktiman 9-Row',
    horsepower: 45,
    condition: 'good',
    hourly_rate_paise: 85000,
    daily_rate_paise: 600000,
    per_acre_rate_paise: 95000,
    delivery_fee_paise: 15000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 20,
    village: 'Shapar',
    taluka: 'Kotda Sangani',
    district: 'Rajkot',
    equipment_verified_at: '2026-12-01T10:00:00Z',
    availability_confirmed_at: '2026-12-10T04:00:00Z',
    distance_km: 3.4,
    is_available_for_window: true,
    lat: 22.1489,
    lng: 70.7931,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
    owner_id: '22222222-2222-4222-8222-222222222202',
    category: 'tractor',
    title: 'Swaraj 744 FE Heavy Duty Tractor',
    brand_model: 'Swaraj 744 FE',
    horsepower: 48,
    condition: 'good',
    hourly_rate_paise: 80000,
    daily_rate_paise: 580000,
    per_acre_rate_paise: null,
    delivery_fee_paise: 25000,
    operator_included: true,
    fuel_included: false,
    service_radius_km: 25,
    village: 'Gondal',
    taluka: 'Gondal',
    district: 'Rajkot',
    equipment_verified_at: '2026-12-02T09:00:00Z',
    availability_confirmed_at: '2026-12-09T09:00:00Z',
    distance_km: 17.4,
    is_available_for_window: true,
    lat: 21.9619,
    lng: 70.7923,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa04',
    owner_id: '22222222-2222-4222-8222-222222222202',
    category: 'sprayer',
    title: 'Tractor-Mounted Boom Sprayer 400L',
    brand_model: 'Aspee 400L Boom',
    horsepower: 35,
    condition: 'excellent',
    hourly_rate_paise: 60000,
    daily_rate_paise: 420000,
    per_acre_rate_paise: 45000,
    delivery_fee_paise: 10000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 30,
    village: 'Jasdan',
    taluka: 'Jasdan',
    district: 'Rajkot',
    equipment_verified_at: '2026-12-02T09:00:00Z',
    availability_confirmed_at: '2026-12-10T02:00:00Z',
    distance_km: 43.1,
    is_available_for_window: true,
    lat: 22.0367,
    lng: 71.204,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa05',
    owner_id: '22222222-2222-4222-8222-222222222202',
    category: 'harvester',
    title: 'Groundnut Digger & Harvester',
    brand_model: 'Khedut Groundnut Digger',
    horsepower: 50,
    condition: 'good',
    hourly_rate_paise: 140000,
    daily_rate_paise: 950000,
    per_acre_rate_paise: 180000,
    delivery_fee_paise: 35000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 35,
    village: 'Gondal',
    taluka: 'Gondal',
    district: 'Rajkot',
    equipment_verified_at: '2026-12-02T09:00:00Z',
    availability_confirmed_at: '2026-12-08T10:00:00Z',
    distance_km: 17.4,
    is_available_for_window: true,
    lat: 21.9619,
    lng: 70.7923,
  },
] as const;

export function getLowestRatePaise(item: EquipmentListingItem): number {
  const candidates = [
    item.hourly_rate_paise,
    item.per_acre_rate_paise,
    item.daily_rate_paise,
  ].filter((v): v is number => v !== null && v > 0);
  return candidates.length > 0 ? Math.min(...candidates) : Number.MAX_SAFE_INTEGER;
}

