'use client';

import { createClient } from './supabase/client';

export async function fetchSavedEquipmentIds(): Promise<{
  ids: string[];
  authenticated: boolean;
  configured: boolean;
}> {
  const supabase = createClient();
  if (!supabase) {
    return { ids: [], authenticated: false, configured: false };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ids: [], authenticated: false, configured: true };
  }

  const { data, error } = await supabase
    .from('saved_equipment')
    .select('equipment_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error || !data) {
    return { ids: [], authenticated: true, configured: true };
  }

  const ids = (data as { equipment_id: string }[]).map((row) => row.equipment_id);
  return { ids, authenticated: true, configured: true };
}

export async function toggleSavedEquipmentId(
  equipmentId: string,
  currentlySaved: boolean
): Promise<{ saved: boolean; requiresAuth: boolean; error: string | null }> {
  const supabase = createClient();
  if (!supabase) {
    return {
      saved: currentlySaved,
      requiresAuth: true,
      error: 'Supabase is not configured.',
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { saved: currentlySaved, requiresAuth: true, error: null };
  }

  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_equipment')
      .delete()
      .eq('user_id', user.id)
      .eq('equipment_id', equipmentId);
    if (error) {
      return { saved: currentlySaved, requiresAuth: false, error: error.message };
    }
    return { saved: false, requiresAuth: false, error: null };
  }

  const { error } = await supabase.from('saved_equipment').upsert({
    user_id: user.id,
    equipment_id: equipmentId,
  });

  if (error) {
    return { saved: currentlySaved, requiresAuth: false, error: error.message };
  }

  return { saved: true, requiresAuth: false, error: null };
}
