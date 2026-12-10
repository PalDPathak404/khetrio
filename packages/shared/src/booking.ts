import { DEMO_EQUIPMENT_CATALOG, type EquipmentListingItem } from './marketplace';
import type { Booking, BookingStatus, EquipmentCategory, PricingUnit } from './types';

export interface OfflineBookingDraft {
  idempotency_key: string;
  /** Authenticated farmer who created this draft, used to prevent cross-account sync. */
  farmer_id?: string | null;
  equipment_id: string;
  equipment_title: string;
  start_iso: string;
  end_iso: string;
  pricing_unit: PricingUnit;
  quantity: number;
  delivery_required: boolean;
  work_type: string;
  plot_village: string;
  farmer_notes: string;
  estimated_all_in_paise: number;
  status: 'draft_offline';
  created_at: string;
}

export interface BookingWithEquipment extends Booking {
  equipment?: {
    id: string;
    title: string;
    category: EquipmentCategory;
    village: string;
    brand_model: string;
  } | null;
}

/**
 * Generates a RFC 4122 v4 UUID without DOM or Node crypto dependencies.
 */
export function generateIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getNearbyAlternatives(
  targetCategory: EquipmentCategory,
  excludeEquipmentId: string,
  catalog: readonly EquipmentListingItem[] = DEMO_EQUIPMENT_CATALOG,
  limit: number = 3
): EquipmentListingItem[] {
  return catalog
    .filter((item) => item.id !== excludeEquipmentId && item.category === targetCategory)
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, limit)
    .concat(
      catalog
        .filter((item) => item.id !== excludeEquipmentId && item.category !== targetCategory)
        .sort((a, b) => a.distance_km - b.distance_km)
    )
    .slice(0, limit);
}

/**
 * Recommends verified, available replacement machinery within the farmer's taluka/radius
 * when an owner declines (`rejected`) or cancels (`cancelled_by_owner`) an accepted booking.
 */
export function findRescueAlternatives(
  cancelledOrRejectedBooking: Pick<
    BookingWithEquipment,
    'equipment_id' | 'owner_id' | 'status' | 'plot_village' | 'equipment'
  >,
  catalog: readonly EquipmentListingItem[] = DEMO_EQUIPMENT_CATALOG,
  maxRadiusKm: number = 35,
  limit: number = 3
): EquipmentListingItem[] {
  if (
    cancelledOrRejectedBooking.status !== 'rejected' &&
    cancelledOrRejectedBooking.status !== 'cancelled_by_owner' &&
    cancelledOrRejectedBooking.status !== 'expired'
  ) {
    return [];
  }

  const targetCategory = cancelledOrRejectedBooking.equipment?.category;
  const excludeOwner = cancelledOrRejectedBooking.status === 'cancelled_by_owner';
  const plotVillageLower = cancelledOrRejectedBooking.plot_village.trim().toLowerCase();

  const eligible = catalog.filter((item) => {
    if (item.id === cancelledOrRejectedBooking.equipment_id) return false;
    if (excludeOwner && item.owner_id === cancelledOrRejectedBooking.owner_id) return false;
    if (item.is_available_for_window === false) return false;
    if (item.distance_km > maxRadiusKm) return false;
    return true;
  });

  const scoreItem = (item: EquipmentListingItem): number => {
    let score = 0;
    if (item.equipment_verified_at) score += 100;
    if (targetCategory && item.category === targetCategory) score += 60;
    if (
      item.village.toLowerCase() === plotVillageLower ||
      item.taluka.toLowerCase() === plotVillageLower
    ) {
      score += 30;
    }
    score -= Math.min(item.distance_km, maxRadiusKm);
    return score;
  };

  return [...eligible].sort((a, b) => scoreItem(b) - scoreItem(a)).slice(0, limit);
}

export const DEMO_BOOKINGS: readonly BookingWithEquipment[] = [
  {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccc01',
    booking_code: 'KHT-100001',
    equipment_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
    farmer_id: '11111111-1111-4111-8111-111111111101',
    owner_id: '22222222-2222-4222-8222-222222222201',
    created_by_coordinator_id: null,
    idempotency_key: 'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
    time_range: '[2026-12-05T08:00:00+05:30,2026-12-05T11:00:00+05:30)',
    pricing_unit: 'hourly',
    quantity: 3,
    delivery_required: true,
    work_type: 'Cotton stubble rotavation',
    plot_village: 'Ribda',
    farmer_notes: 'Near checkdam road',
    all_in_price_paise: 305000,
    price_breakdown: {
      pricing_unit: 'hourly',
      unit_rate_paise: 95000,
      quantity: 3,
      base_paise: 285000,
      delivery_required: true,
      delivery_fee_paise: 20000,
      operator_included: true,
      fuel_included: true,
      all_in_price_paise: 305000,
    },
    settlement_status: 'cash_settled',
    status: 'completed',
    expires_at: '2026-12-04T20:00:00+05:30',
    accepted_at: '2026-12-04T18:15:00+05:30',
    completed_at: '2026-12-05T11:10:00+05:30',
    cancelled_at: null,
    cancellation_reason: null,
    created_at: '2026-12-04T18:00:00+05:30',
    updated_at: '2026-12-05T11:10:00+05:30',
    equipment: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      title: 'Mahindra 575 DI + 6ft Rotavator',
      category: 'rotavator',
      village: 'Shapar',
      brand_model: 'Mahindra 575 DI XP Plus',
    },
  },
  {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccc02',
    booking_code: 'KHT-100002',
    equipment_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
    farmer_id: '11111111-1111-4111-8111-111111111102',
    owner_id: '22222222-2222-4222-8222-222222222202',
    created_by_coordinator_id: null,
    idempotency_key: 'dddddddd-dddd-4ddd-8ddd-dddddddddd02',
    time_range: '[2026-12-15T07:00:00+05:30,2026-12-15T11:00:00+05:30)',
    pricing_unit: 'hourly',
    quantity: 4,
    delivery_required: true,
    work_type: 'Winter wheat haulage',
    plot_village: 'Atkot',
    farmer_notes: null,
    all_in_price_paise: 345000,
    price_breakdown: {
      pricing_unit: 'hourly',
      unit_rate_paise: 80000,
      quantity: 4,
      base_paise: 320000,
      delivery_required: true,
      delivery_fee_paise: 25000,
      operator_included: true,
      fuel_included: false,
      all_in_price_paise: 345000,
    },
    settlement_status: 'unpaid',
    status: 'accepted',
    expires_at: '2026-12-14T20:00:00+05:30',
    accepted_at: '2026-12-10T09:00:00+05:30',
    completed_at: null,
    cancelled_at: null,
    cancellation_reason: null,
    created_at: '2026-12-10T08:30:00+05:30',
    updated_at: '2026-12-10T09:00:00+05:30',
    equipment: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
      title: 'Swaraj 744 FE Heavy Duty Tractor',
      category: 'tractor',
      village: 'Gondal',
      brand_model: 'Swaraj 744 FE',
    },
  },
  {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccc03',
    booking_code: 'KHT-100003',
    equipment_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
    farmer_id: '11111111-1111-4111-8111-111111111101',
    owner_id: '22222222-2222-4222-8222-222222222201',
    created_by_coordinator_id: null,
    idempotency_key: 'dddddddd-dddd-4ddd-8ddd-dddddddddd03',
    time_range: '[2026-12-18T09:00:00+05:30,2026-12-18T12:00:00+05:30)',
    pricing_unit: 'per_acre',
    quantity: 2.5,
    delivery_required: false,
    work_type: 'Cumin sowing',
    plot_village: 'Ribda',
    farmer_notes: null,
    all_in_price_paise: 237500,
    price_breakdown: {
      pricing_unit: 'per_acre',
      unit_rate_paise: 95000,
      quantity: 2.5,
      base_paise: 237500,
      delivery_required: false,
      delivery_fee_paise: 0,
      operator_included: true,
      fuel_included: true,
      all_in_price_paise: 237500,
    },
    settlement_status: 'unpaid',
    status: 'pending',
    expires_at: '2026-12-18T07:00:00+05:30',
    accepted_at: null,
    completed_at: null,
    cancelled_at: null,
    cancellation_reason: null,
    created_at: '2026-12-10T10:00:00+05:30',
    updated_at: '2026-12-10T10:00:00+05:30',
    equipment: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
      title: '9-Tyne Multi-Crop Seed Drill',
      category: 'seed_drill',
      village: 'Shapar',
      brand_model: 'Shaktiman 9-Row',
    },
  },
  {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccc04',
    booking_code: 'KHT-100004',
    equipment_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa05',
    farmer_id: '11111111-1111-4111-8111-111111111101',
    owner_id: '22222222-2222-4222-8222-222222222202',
    created_by_coordinator_id: null,
    idempotency_key: 'dddddddd-dddd-4ddd-8ddd-dddddddddd04',
    time_range: '[2026-12-16T07:00:00+05:30,2026-12-16T10:00:00+05:30)',
    pricing_unit: 'hourly',
    quantity: 3,
    delivery_required: true,
    work_type: 'Groundnut harvesting',
    plot_village: 'Ribda',
    farmer_notes: 'Dry field ready for digging',
    all_in_price_paise: 455000,
    price_breakdown: {
      pricing_unit: 'hourly',
      unit_rate_paise: 140000,
      quantity: 3,
      base_paise: 420000,
      delivery_required: true,
      delivery_fee_paise: 35000,
      operator_included: true,
      fuel_included: true,
      all_in_price_paise: 455000,
    },
    settlement_status: 'unpaid',
    status: 'cancelled_by_owner',
    expires_at: '2026-12-15T20:00:00+05:30',
    accepted_at: '2026-12-10T06:00:00+05:30',
    completed_at: null,
    cancelled_at: '2026-12-10T08:00:00+05:30',
    cancellation_reason: 'Hydraulic hose breakdown before dispatch',
    created_at: '2026-12-10T05:30:00+05:30',
    updated_at: '2026-12-10T08:00:00+05:30',
    equipment: {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa05',
      title: 'Groundnut Digger & Harvester',
      category: 'harvester',
      village: 'Gondal',
      brand_model: 'Khedut Groundnut Digger',
    },
  },
] as const;

export function getBookingStatusTranslationKey(
  status: BookingStatus
):
  | 'statusPending'
  | 'statusAccepted'
  | 'statusInProgress'
  | 'statusCompleted'
  | 'statusRejected'
  | 'statusExpired'
  | 'statusCancelledByFarmer'
  | 'statusCancelledByOwner'
  | 'statusDisputed' {
  switch (status) {
    case 'pending':
      return 'statusPending';
    case 'accepted':
      return 'statusAccepted';
    case 'in_progress':
      return 'statusInProgress';
    case 'completed':
      return 'statusCompleted';
    case 'rejected':
      return 'statusRejected';
    case 'expired':
      return 'statusExpired';
    case 'cancelled_by_farmer':
      return 'statusCancelledByFarmer';
    case 'cancelled_by_owner':
      return 'statusCancelledByOwner';
    case 'disputed':
      return 'statusDisputed';
  }
}

