import type { Equipment, EquipmentListingItem } from '@khetrio/shared';
import { getSupabaseClient } from './supabase';

const cachedEquipment = new Map<string, Equipment>();

function toEquipmentRecord(row: EquipmentListingItem): Equipment {
  const now = new Date().toISOString();
  return {
    id: row.id,
    owner_id: row.owner_id,
    category: row.category,
    title: row.title,
    brand_model: row.brand_model,
    horsepower: row.horsepower,
    condition: row.condition,
    hourly_rate_paise: row.hourly_rate_paise,
    daily_rate_paise: row.daily_rate_paise,
    per_acre_rate_paise: row.per_acre_rate_paise,
    delivery_fee_paise: row.delivery_fee_paise,
    operator_included: row.operator_included,
    fuel_included: row.fuel_included,
    service_radius_km: row.service_radius_km,
    village: row.village,
    taluka: row.taluka,
    district: row.district,
    is_active: true,
    equipment_verified_at: row.equipment_verified_at,
    availability_confirmed_at: row.availability_confirmed_at,
    created_at: row.availability_confirmed_at ?? now,
    updated_at: row.availability_confirmed_at ?? now,
  };
}

export function rememberEquipmentResults(items: readonly EquipmentListingItem[]): void {
  for (const item of items) {
    cachedEquipment.set(item.id, toEquipmentRecord(item));
  }
}

export function getCachedEquipmentById(id: string): Equipment | null {
  return cachedEquipment.get(id) ?? null;
}

/**
 * Loads public equipment details safely for both signed-in users and guests.
 * Falls back to the local browse cache and search_nearby_equipment RPC when
 * direct table RLS restricts unauthenticated reads, without ever exposing
 * private_contacts.
 */
export async function fetchPublicEquipmentById(id: string): Promise<Equipment | null> {
  if (!id) return null;

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const { data } = await supabase
        .from('equipment')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (data) {
        const record = data as Equipment;
        cachedEquipment.set(record.id, record);
        return record;
      }
    } catch {
      // Fall through to cache / public RPC lookup
    }

    const fromCache = cachedEquipment.get(id);
    if (fromCache) return fromCache;

    try {
      const { data: rpcRows } = await supabase.rpc('search_nearby_equipment', {
        p_lat: 22.1194,
        p_lng: 70.7939,
        p_radius_km: 500,
        p_category: null,
        p_requested_range: null,
      });

      if (Array.isArray(rpcRows)) {
        const typed = rpcRows as EquipmentListingItem[];
        rememberEquipmentResults(typed);
        const match = typed.find((item) => item.id === id);
        if (match) return toEquipmentRecord(match);
      }
    } catch {
      // Ignore fallback RPC error
    }
  }

  return cachedEquipment.get(id) ?? null;
}
