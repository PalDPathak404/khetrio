import { getSupabaseClient } from './supabase';

export async function fetchMobileSavedEquipmentIds(): Promise<{
  ids: string[];
  authenticated: boolean;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ids: [], authenticated: false };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ids: [], authenticated: false };
  }

  const { data, error } = await supabase
    .from('saved_equipment')
    .select('equipment_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error || !data) {
    return { ids: [], authenticated: true };
  }

  const ids = data.map((row: { equipment_id: string }) => row.equipment_id);
  return { ids, authenticated: true };
}

export async function toggleMobileSavedEquipmentId(
  equipmentId: string,
  currentlySaved: boolean,
  currentIds: string[] = []
): Promise<{ saved: boolean; ids: string[]; requiresAuth: boolean; error: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      saved: currentlySaved,
      ids: currentIds,
      requiresAuth: true,
      error: 'Supabase is not configured.',
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { saved: currentlySaved, ids: currentIds, requiresAuth: true, error: null };
  }

  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_equipment')
      .delete()
      .eq('user_id', user.id)
      .eq('equipment_id', equipmentId);
    if (error) {
      return { saved: currentlySaved, ids: currentIds, requiresAuth: false, error: error.message };
    }
    return {
      saved: false,
      ids: currentIds.filter((id) => id !== equipmentId),
      requiresAuth: false,
      error: null,
    };
  }

  const { error } = await supabase
    .from('saved_equipment')
    .upsert({ user_id: user.id, equipment_id: equipmentId }, { onConflict: 'user_id,equipment_id' });

  if (error) {
    return { saved: currentlySaved, ids: currentIds, requiresAuth: false, error: error.message };
  }

  return {
    saved: true,
    ids: Array.from(new Set([equipmentId, ...currentIds])),
    requiresAuth: false,
    error: null,
  };
}
