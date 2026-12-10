import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { getSupabaseClient } from './supabase';

const STORAGE_KEY = 'khetrio_saved_equipment_ids_v1';

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getWebStorage(): WebStorageLike | undefined {
  return (globalThis as { localStorage?: WebStorageLike }).localStorage;
}

async function readLocalSavedIds(): Promise<string[]> {
  try {
    const raw =
      Platform.OS === 'web'
        ? (getWebStorage()?.getItem(STORAGE_KEY) ?? null)
        : await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

async function writeLocalSavedIds(ids: string[]): Promise<void> {
  const unique = Array.from(new Set(ids));
  const payload = JSON.stringify(unique);
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.setItem(STORAGE_KEY, payload);
      return;
    }
    await SecureStore.setItemAsync(STORAGE_KEY, payload);
  } catch {
    // Ignore secure store errors in restricted environments
  }
}

export async function fetchMobileSavedEquipmentIds(): Promise<{
  ids: string[];
  source: 'supabase' | 'local';
}> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data, error } = await supabase
        .from('saved_equipment')
        .select('equipment_id')
        .eq('user_id', user.id);
      if (!error && data) {
        const ids = data.map((row: { equipment_id: string }) => row.equipment_id);
        await writeLocalSavedIds(ids);
        return { ids, source: 'supabase' };
      }
    }
  }
  return { ids: await readLocalSavedIds(), source: 'local' };
}

export async function toggleMobileSavedEquipmentId(
  equipmentId: string,
  currentlySaved: boolean
): Promise<{ saved: boolean; ids: string[] }> {
  const localIds = await readLocalSavedIds();
  const nextLocal = currentlySaved
    ? localIds.filter((id) => id !== equipmentId)
    : Array.from(new Set([equipmentId, ...localIds]));
  await writeLocalSavedIds(nextLocal);

  const supabase = getSupabaseClient();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      if (currentlySaved) {
        await supabase
          .from('saved_equipment')
          .delete()
          .eq('user_id', user.id)
          .eq('equipment_id', equipmentId);
      } else {
        await supabase
          .from('saved_equipment')
          .upsert({ user_id: user.id, equipment_id: equipmentId }, { onConflict: 'user_id,equipment_id' });
      }
    }
  }

  return { saved: !currentlySaved, ids: nextLocal };
}
