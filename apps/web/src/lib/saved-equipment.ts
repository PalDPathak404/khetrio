'use client';

import { createClient } from './supabase/client';

const LOCAL_SAVED_KEY = 'khetrio_saved_equipment_v1';

export function readLocalSavedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function writeLocalSavedIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_SAVED_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore localStorage quota errors in restricted preview modes.
  }
}

export async function fetchSavedEquipmentIds(): Promise<{ ids: string[]; usingLocal: boolean }> {
  const supabase = createClient();
  if (!supabase) {
    return { ids: readLocalSavedIds(), usingLocal: true };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ids: readLocalSavedIds(), usingLocal: true };
  }

  const { data, error } = await supabase
    .from('saved_equipment')
    .select('equipment_id')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error || !data) {
    return { ids: readLocalSavedIds(), usingLocal: true };
  }

  const ids = (data as { equipment_id: string }[]).map((row) => row.equipment_id);
  writeLocalSavedIds(ids);
  return { ids, usingLocal: false };
}

export async function toggleSavedEquipmentId(
  equipmentId: string,
  currentlySaved: boolean
): Promise<{ saved: boolean; error: string | null }> {
  const supabase = createClient();
  if (!supabase) {
    const existing = readLocalSavedIds();
    const next = currentlySaved
      ? existing.filter((id) => id !== equipmentId)
      : [equipmentId, ...existing];
    writeLocalSavedIds(next);
    return { saved: !currentlySaved, error: null };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const existing = readLocalSavedIds();
    const next = currentlySaved
      ? existing.filter((id) => id !== equipmentId)
      : [equipmentId, ...existing];
    writeLocalSavedIds(next);
    return { saved: !currentlySaved, error: null };
  }

  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_equipment')
      .delete()
      .eq('user_id', user.id)
      .eq('equipment_id', equipmentId);
    if (error) {
      const existing = readLocalSavedIds().filter((id) => id !== equipmentId);
      writeLocalSavedIds(existing);
      return { saved: false, error: null };
    }
    writeLocalSavedIds(readLocalSavedIds().filter((id) => id !== equipmentId));
    return { saved: false, error: null };
  }

  const { error } = await supabase.from('saved_equipment').upsert({
    user_id: user.id,
    equipment_id: equipmentId,
  });

  if (error) {
    const existing = [equipmentId, ...readLocalSavedIds()];
    writeLocalSavedIds(existing);
    return { saved: true, error: null };
  }

  writeLocalSavedIds([equipmentId, ...readLocalSavedIds()]);
  return { saved: true, error: null };
}
