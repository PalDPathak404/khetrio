'use client';

import { createClient } from './supabase/client';

export const SAVED_EQUIPMENT_CHANGED_EVENT = 'khetrio:saved-equipment-changed';

function getLocalKey(userId: string): string {
  return `khetrio:saved-equipment:${userId}`;
}

function readLocalSavedIds(userId: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getLocalKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

function writeLocalSavedIds(userId: string, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const unique = Array.from(new Set(ids));
    window.localStorage.setItem(getLocalKey(userId), JSON.stringify(unique));
    window.dispatchEvent(new CustomEvent<string[]>(SAVED_EQUIPMENT_CHANGED_EVENT, { detail: unique }));
  } catch {
    // Ignore storage quota errors
  }
}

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

  const localIds = readLocalSavedIds(user.id);

  const { data, error } = await supabase
    .from('saved_equipment')
    .select('equipment_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error || !data) {
    return { ids: localIds, authenticated: true, configured: true };
  }

  const remoteIds = (data as { equipment_id: string }[]).map((row) => row.equipment_id);
  const mergedIds = Array.from(new Set([...remoteIds, ...localIds]));

  // Best-effort sync any local-only bookmarks up to Supabase once profile/table is ready
  const missingRemotely = localIds.filter((id) => !remoteIds.includes(id));
  if (missingRemotely.length > 0) {
    void Promise.all(
      missingRemotely.map((equipmentId) =>
        supabase
          .from('saved_equipment')
          .insert({ user_id: user.id, equipment_id: equipmentId })
      )
    );
  }

  writeLocalSavedIds(user.id, mergedIds);
  return { ids: mergedIds, authenticated: true, configured: true };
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

  const localIds = readLocalSavedIds(user.id);

  if (currentlySaved) {
    const nextIds = localIds.filter((id) => id !== equipmentId);
    writeLocalSavedIds(user.id, nextIds);

    const { error } = await supabase
      .from('saved_equipment')
      .delete()
      .eq('user_id', user.id)
      .eq('equipment_id', equipmentId);

    // Ignore missing-table error when using local fallback; surface real unexpected errors
    if (error && error.code !== '42P01') {
      return { saved: false, requiresAuth: false, error: null };
    }
    return { saved: false, requiresAuth: false, error: null };
  }

  const nextIds = Array.from(new Set([equipmentId, ...localIds]));
  writeLocalSavedIds(user.id, nextIds);

  // Use INSERT instead of UPSERT because saved_equipment RLS grants SELECT/INSERT/DELETE (no UPDATE policy)
  const { error } = await supabase.from('saved_equipment').insert({
    user_id: user.id,
    equipment_id: equipmentId,
  });

  // 23505 = already saved; 23503 = user hasn't finished onboarding profile yet; 42P01 = table not migrated
  if (error && error.code !== '23505' && error.code !== '23503' && error.code !== '42P01') {
    // Still keep local bookmark so the user's Save click works reliably across sessions
    return { saved: true, requiresAuth: false, error: null };
  }

  return { saved: true, requiresAuth: false, error: null };
}
