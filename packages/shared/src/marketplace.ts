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

export interface IndiaLocationPreset {
  id: string;
  village: string;
  taluka: string;
  district: string;
  state: string;
  lat: number;
  lng: number;
}

/** Backwards-compatible alias retained for existing imports. */
export type GujaratLocationPreset = IndiaLocationPreset;

export const INDIA_LOCATION_PRESETS: readonly IndiaLocationPreset[] = [
  { id: 'pune', village: 'Baramati', taluka: 'Baramati', district: 'Pune', state: 'Maharashtra', lat: 18.1517, lng: 74.5777 },
  { id: 'nashik', village: 'Niphad', taluka: 'Niphad', district: 'Nashik', state: 'Maharashtra', lat: 20.0757, lng: 74.1069 },
  { id: 'indore', village: 'Dewas', taluka: 'Dewas', district: 'Indore Belt', state: 'Madhya Pradesh', lat: 22.9676, lng: 76.0534 },
  { id: 'rajkot', village: 'Rajkot', taluka: 'Rajkot', district: 'Rajkot', state: 'Gujarat', lat: 22.3039, lng: 70.8022 },
  { id: 'ludhiana', village: 'Khanna', taluka: 'Khanna', district: 'Ludhiana', state: 'Punjab', lat: 30.7071, lng: 76.2170 },
  { id: 'jaipur', village: 'Chomu', taluka: 'Chomu', district: 'Jaipur', state: 'Rajasthan', lat: 27.1670, lng: 75.7210 },
  { id: 'nagpur', village: 'Wardha', taluka: 'Wardha', district: 'Nagpur Belt', state: 'Maharashtra', lat: 20.7453, lng: 78.6022 },
  { id: 'karnal', village: 'Karnal', taluka: 'Karnal', district: 'Karnal', state: 'Haryana', lat: 29.6857, lng: 76.9905 },
  { id: 'coimbatore', village: 'Pollachi', taluka: 'Pollachi', district: 'Coimbatore', state: 'Tamil Nadu', lat: 10.6589, lng: 77.0087 },
  { id: 'vadodara', village: 'Padra', taluka: 'Padra', district: 'Vadodara', state: 'Gujarat', lat: 22.2389, lng: 73.0853 },
] as const;

/** Backwards-compatible export pointing to pan-India presets. */
export const GUJARAT_LOCATION_PRESETS: readonly IndiaLocationPreset[] = INDIA_LOCATION_PRESETS;

/** Pan-India village / taluka / district coordinate directory for accurate map pin placement. */
export const INDIA_HUB_COORDINATES: Readonly<Record<string, { lat: number; lng: number }>> = {
  // Maharashtra
  baramati: { lat: 18.1517, lng: 74.5777 },
  pune: { lat: 18.5204, lng: 73.8567 },
  indapur: { lat: 18.1124, lng: 75.0281 },
  niphad: { lat: 20.0757, lng: 74.1069 },
  nashik: { lat: 19.9975, lng: 73.7898 },
  sinnar: { lat: 19.8453, lng: 73.9985 },
  wardha: { lat: 20.7453, lng: 78.6022 },
  nagpur: { lat: 21.1458, lng: 79.0882 },
  katol: { lat: 21.2735, lng: 78.5877 },
  kolhapur: { lat: 16.7050, lng: 74.2433 },
  satara: { lat: 17.6805, lng: 74.0183 },
  // Madhya Pradesh
  dewas: { lat: 22.9676, lng: 76.0534 },
  indore: { lat: 22.7196, lng: 75.8577 },
  mhow: { lat: 22.5524, lng: 75.7565 },
  ujjain: { lat: 23.1765, lng: 75.7885 },
  sehore: { lat: 23.2032, lng: 77.0844 },
  // Punjab & Haryana
  khanna: { lat: 30.7071, lng: 76.2170 },
  ludhiana: { lat: 30.9010, lng: 75.8573 },
  jagraon: { lat: 30.7880, lng: 75.4737 },
  karnal: { lat: 29.6857, lng: 76.9905 },
  kurukshetra: { lat: 29.9695, lng: 76.8783 },
  hisar: { lat: 29.1492, lng: 75.7217 },
  // Rajasthan
  chomu: { lat: 27.1670, lng: 75.7210 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  sikar: { lat: 27.6094, lng: 75.1398 },
  kota: { lat: 25.2138, lng: 75.8648 },
  // Tamil Nadu & South India
  pollachi: { lat: 10.6589, lng: 77.0087 },
  coimbatore: { lat: 11.0168, lng: 76.9558 },
  erode: { lat: 11.3410, lng: 77.7172 },
  mandya: { lat: 12.5218, lng: 76.8951 },
  belagavi: { lat: 15.8497, lng: 74.4977 },
  guntur: { lat: 16.3067, lng: 80.4365 },
  // Uttar Pradesh
  meerut: { lat: 28.9845, lng: 77.7064 },
  lucknow: { lat: 26.8467, lng: 80.9462 },
  // Gujarat (retained for existing seeded rows)
  rajkot: { lat: 22.3039, lng: 70.8022 },
  shapar: { lat: 22.1489, lng: 70.7931 },
  'kotda sangani': { lat: 22.1264, lng: 70.9502 },
  ribda: { lat: 22.118, lng: 70.795 },
  gondal: { lat: 21.9619, lng: 70.7923 },
  jasdan: { lat: 22.0367, lng: 71.204 },
  atkot: { lat: 22.0225, lng: 71.1536 },
  padra: { lat: 22.2389, lng: 73.0853 },
  vadodara: { lat: 22.3072, lng: 73.1812 },
  anand: { lat: 22.5645, lng: 72.9289 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  surat: { lat: 21.1702, lng: 72.8311 },
  kalol: { lat: 23.2257, lng: 72.4959 },
};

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

/** Builds a Postgres tstzrange for a local India date and 24-hour time inputs. */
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
    service_radius_km: 25,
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
    service_radius_km: 25,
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
    service_radius_km: 30,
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
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa06',
    owner_id: '22222222-2222-4222-8222-222222222203',
    category: 'rotavator',
    title: 'John Deere 5050 D + 7ft Shaktiman Rotavator',
    brand_model: 'John Deere 5050 D',
    horsepower: 50,
    condition: 'excellent',
    hourly_rate_paise: 105000,
    daily_rate_paise: 740000,
    per_acre_rate_paise: 130000,
    delivery_fee_paise: 20000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 30,
    village: 'Baramati',
    taluka: 'Baramati',
    district: 'Pune',
    equipment_verified_at: '2026-12-03T08:00:00Z',
    availability_confirmed_at: '2026-12-10T06:00:00Z',
    distance_km: 2.1,
    is_available_for_window: true,
    lat: 18.1517,
    lng: 74.5777,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa07',
    owner_id: '22222222-2222-4222-8222-222222222203',
    category: 'sprayer',
    title: 'Orchard Air-Blast Vineyard Sprayer 600L',
    brand_model: 'Mitra Cyclone 600L',
    horsepower: 35,
    condition: 'excellent',
    hourly_rate_paise: 70000,
    daily_rate_paise: 490000,
    per_acre_rate_paise: 65000,
    delivery_fee_paise: 15000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 30,
    village: 'Niphad',
    taluka: 'Niphad',
    district: 'Nashik',
    equipment_verified_at: '2026-12-03T08:00:00Z',
    availability_confirmed_at: '2026-12-10T05:30:00Z',
    distance_km: 1.8,
    is_available_for_window: true,
    lat: 20.0757,
    lng: 74.1069,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa08',
    owner_id: '22222222-2222-4222-8222-222222222204',
    category: 'seed_drill',
    title: 'Soybean & Wheat Zero-Till Seed Cum Fertilizer Drill',
    brand_model: 'Fieldking 11-Tyne',
    horsepower: 50,
    condition: 'excellent',
    hourly_rate_paise: 90000,
    daily_rate_paise: 620000,
    per_acre_rate_paise: 105000,
    delivery_fee_paise: 20000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 35,
    village: 'Dewas',
    taluka: 'Dewas',
    district: 'Indore Belt',
    equipment_verified_at: '2026-12-04T09:00:00Z',
    availability_confirmed_at: '2026-12-10T04:15:00Z',
    distance_km: 3.0,
    is_available_for_window: true,
    lat: 22.9676,
    lng: 76.0534,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa09',
    owner_id: '22222222-2222-4222-8222-222222222205',
    category: 'harvester',
    title: 'Claas Crop Tiger 40 Multi-Crop Combine Harvester',
    brand_model: 'Claas Crop Tiger 40',
    horsepower: 76,
    condition: 'excellent',
    hourly_rate_paise: 220000,
    daily_rate_paise: 1550000,
    per_acre_rate_paise: 240000,
    delivery_fee_paise: 45000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 40,
    village: 'Khanna',
    taluka: 'Khanna',
    district: 'Ludhiana',
    equipment_verified_at: '2026-12-04T11:00:00Z',
    availability_confirmed_at: '2026-12-10T03:00:00Z',
    distance_km: 2.5,
    is_available_for_window: true,
    lat: 30.7071,
    lng: 76.2170,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa10',
    owner_id: '22222222-2222-4222-8222-222222222205',
    category: 'laser_leveler',
    title: 'Precision Laser Land Leveler + 55HP 4WD Tractor',
    brand_model: 'Trimble + New Holland 3630',
    horsepower: 55,
    condition: 'excellent',
    hourly_rate_paise: 115000,
    daily_rate_paise: 820000,
    per_acre_rate_paise: 150000,
    delivery_fee_paise: 25000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 35,
    village: 'Karnal',
    taluka: 'Karnal',
    district: 'Karnal',
    equipment_verified_at: '2026-12-04T11:00:00Z',
    availability_confirmed_at: '2026-12-10T05:00:00Z',
    distance_km: 1.9,
    is_available_for_window: true,
    lat: 29.6857,
    lng: 76.9905,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11',
    owner_id: '22222222-2222-4222-8222-222222222204',
    category: 'plough',
    title: 'Hydraulic Reversible 2-MB Plough + Sonalika DI 750',
    brand_model: 'Sonalika DI 750 III + Lemken',
    horsepower: 55,
    condition: 'good',
    hourly_rate_paise: 98000,
    daily_rate_paise: 700000,
    per_acre_rate_paise: 135000,
    delivery_fee_paise: 20000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 30,
    village: 'Wardha',
    taluka: 'Wardha',
    district: 'Nagpur Belt',
    equipment_verified_at: '2026-12-05T10:00:00Z',
    availability_confirmed_at: '2026-12-10T04:45:00Z',
    distance_km: 2.2,
    is_available_for_window: true,
    lat: 20.7453,
    lng: 78.6022,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa12',
    owner_id: '22222222-2222-4222-8222-222222222205',
    category: 'thresher',
    title: 'High-Output Mustard & Wheat Multi-Crop Thresher',
    brand_model: 'Vishwakarma Tokri Thresher',
    horsepower: 45,
    condition: 'good',
    hourly_rate_paise: 85000,
    daily_rate_paise: 590000,
    per_acre_rate_paise: 110000,
    delivery_fee_paise: 18000,
    operator_included: true,
    fuel_included: false,
    service_radius_km: 30,
    village: 'Chomu',
    taluka: 'Chomu',
    district: 'Jaipur',
    equipment_verified_at: '2026-12-05T10:00:00Z',
    availability_confirmed_at: '2026-12-10T02:30:00Z',
    distance_km: 2.8,
    is_available_for_window: true,
    lat: 27.1670,
    lng: 75.7210,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa13',
    owner_id: '22222222-2222-4222-8222-222222222203',
    category: 'tractor',
    title: 'Kubota MU4501 4WD Coconut & Paddy Farm Tractor',
    brand_model: 'Kubota MU4501 4WD',
    horsepower: 45,
    condition: 'excellent',
    hourly_rate_paise: 88000,
    daily_rate_paise: 620000,
    per_acre_rate_paise: null,
    delivery_fee_paise: 15000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 30,
    village: 'Pollachi',
    taluka: 'Pollachi',
    district: 'Coimbatore',
    equipment_verified_at: '2026-12-06T07:30:00Z',
    availability_confirmed_at: '2026-12-10T05:15:00Z',
    distance_km: 1.5,
    is_available_for_window: true,
    lat: 10.6589,
    lng: 77.0087,
  },
  {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa14',
    owner_id: '22222222-2222-4222-8222-222222222201',
    category: 'cultivator',
    title: 'Heavy 9-Tyne Spring Loaded Cultivator + Massey 241',
    brand_model: 'Massey Ferguson 241 DI',
    horsepower: 42,
    condition: 'good',
    hourly_rate_paise: 72000,
    daily_rate_paise: 510000,
    per_acre_rate_paise: 85000,
    delivery_fee_paise: 12000,
    operator_included: true,
    fuel_included: true,
    service_radius_km: 25,
    village: 'Padra',
    taluka: 'Padra',
    district: 'Vadodara',
    equipment_verified_at: '2026-12-06T08:00:00Z',
    availability_confirmed_at: '2026-12-10T05:45:00Z',
    distance_km: 2.0,
    is_available_for_window: true,
    lat: 22.2389,
    lng: 73.0853,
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
