export type UserRole = 'farmer' | 'owner' | 'coordinator' | 'admin';

export type PreferredLanguage = 'en' | 'hi' | 'mr' | 'gu';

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

export type EquipmentCondition = 'excellent' | 'good' | 'fair';

export type PricingUnit = 'hourly' | 'daily' | 'per_acre';

export type BlockReason = 'maintenance' | 'owner_personal_use' | 'seasonal_off' | 'other';

export type BookingStatus =
  | 'pending'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'rejected'
  | 'expired'
  | 'cancelled_by_farmer'
  | 'cancelled_by_owner'
  | 'disputed';

export type SettlementStatus = 'unpaid' | 'cash_settled' | 'upi_settled' | 'disputed';

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  village: string | null;
  taluka: string | null;
  district: string | null;
  state: string;
  preferred_language: PreferredLanguage;
  phone_verified_at: string | null;
  owner_verified_at: string | null;
  availability_confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PrivateContact {
  user_id: string;
  phone_e164: string;
  whatsapp_e164: string | null;
  upi_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Equipment {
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
  is_active: boolean;
  equipment_verified_at: string | null;
  availability_confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AvailabilityBlock {
  id: string;
  equipment_id: string;
  time_range: string;
  reason: BlockReason;
  notes: string | null;
  created_at: string;
}

export interface PriceBreakdown {
  pricing_unit: PricingUnit;
  unit_rate_paise: number;
  quantity: number;
  base_paise: number;
  delivery_required: boolean;
  delivery_fee_paise: number;
  operator_included: boolean;
  fuel_included: boolean;
  all_in_price_paise: number;
}

export interface Booking {
  id: string;
  booking_code: string;
  equipment_id: string;
  farmer_id: string;
  owner_id: string;
  created_by_coordinator_id: string | null;
  idempotency_key: string;
  time_range: string;
  pricing_unit: PricingUnit;
  quantity: number;
  delivery_required: boolean;
  work_type: string;
  plot_village: string;
  farmer_notes: string | null;
  all_in_price_paise: number;
  price_breakdown: PriceBreakdown;
  settlement_status: SettlementStatus;
  status: BookingStatus;
  expires_at: string;
  accepted_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedEquipment {
  user_id: string;
  equipment_id: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  booking_id: string | null;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface Review {
  id: string;
  booking_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  condition_rating: number | null;
  on_time: boolean | null;
  comment: string | null;
  created_at: string;
}


