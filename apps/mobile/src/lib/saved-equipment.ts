import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { getSupabaseClient } from './supabase';

const LOCAL_KEY_PREFIX = 'khetrio_saved_eq_v1_';
const GUEST_SCOPE = 'local';

type SavedListener = (ids: string[]) => void;

const listeners = new Set<SavedListener>();
const memoryCache = new Map<string, string[]>();

function getStorageKey(scope: string): string {
  const safeScope = scope.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 48);
  return `${LOCAL_KEY_PREFIX}${safeScope}`;
}

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getWebStorage(): WebStorageLike | undefined {
  return (globalThis as { localStorage?: WebStorageLike }).localStorage;
}

function notifyListeners(ids: string[]): void {
  for (const listener of listeners) {
    try {
      listener(ids);
    } catch {
      // Ignore individual subscriber errors
    }
  }
}

export function subscribeMobileSavedIds(listener: SavedListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function readLocalIds(scope: string): Promise<string[]> {
  const cached = memoryCache.get(scope);
  if (cached) return cached;

  const key = getStorageKey(scope);
  try {
    const raw =
      Platform.OS === 'web'
        ? (getWebStorage()?.getItem(key) ?? null)
        : await SecureStore.getItemAsync(key);
    if (!raw) {
      memoryCache.set(scope, []);
      return [];
    }
    const parsed = JSON.parse(raw);
    const ids = Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    memoryCache.set(scope, ids);
    return ids;
  } catch {
    return memoryCache.get(scope) ?? [];
  }
}

async function writeLocalIds(scope: string, ids: string[]): Promise<string[]> {
  // Keep capped at 40 IDs so SecureStore payload stays comfortably under Android's 2048-byte key limit
  const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))).slice(0, 40);
  memoryCache.set(scope, unique);
  notifyListeners(unique);

  const key = getStorageKey(scope);
  const payload = JSON.stringify(unique);
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.setItem(key, payload);
    } else {
      await SecureStore.setItemAsync(key, payload);
    }
  } catch {
    // In-memory cache remains authoritative even if SecureStore fails
  }
  return unique;
}

async function resolveCurrentUserId(): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user?.id) return session.user.id;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

export async function fetchMobileSavedEquipmentIds(): Promise<{
  ids: string[];
  authenticated: boolean;
}> {
  const supabase = getSupabaseClient();
  const userId = await resolveCurrentUserId();

  if (!supabase || !userId) {
    const localGuestIds = await readLocalIds(GUEST_SCOPE);
    return { ids: localGuestIds, authenticated: Boolean(userId) };
  }

  const [userLocalIds, guestLocalIds] = await Promise.all([
    readLocalIds(userId),
    readLocalIds(GUEST_SCOPE),
  ]);
  const combinedLocal = Array.from(new Set([...userLocalIds, ...guestLocalIds]));

  try {
    const { data, error } = await supabase
      .from('saved_equipment')
      .select('equipment_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error || !data) {
      const saved = await writeLocalIds(userId, combinedLocal);
      return { ids: saved, authenticated: true };
    }

    const remoteIds = (data as { equipment_id: string }[]).map((row) => row.equipment_id);
    const merged = Array.from(new Set([...remoteIds, ...combinedLocal]));

    // Best-effort sync any local-only bookmarks up to Supabase
    const missingRemotely = combinedLocal.filter((id) => !remoteIds.includes(id));
    if (missingRemotely.length > 0) {
      void Promise.all(
        missingRemotely.map((equipmentId) =>
          supabase.from('saved_equipment').insert({ user_id: userId, equipment_id: equipmentId })
        )
      );
    }

    const persisted = await writeLocalIds(userId, merged);
    return { ids: persisted, authenticated: true };
  } catch {
    const saved = await writeLocalIds(userId, combinedLocal);
    return { ids: saved, authenticated: true };
  }
}

export async function toggleMobileSavedEquipmentId(
  equipmentId: string,
  currentlySaved: boolean,
  currentIds: string[] = []
): Promise<{ saved: boolean; ids: string[]; requiresAuth: boolean; error: string | null }> {
  const supabase = getSupabaseClient();
  const userId = await resolveCurrentUserId();
  const scope = userId ?? GUEST_SCOPE;

  const existingLocal = await readLocalIds(scope);
  const baseIds = Array.from(new Set([...currentIds, ...existingLocal]));

  if (currentlySaved) {
    const nextIds = await writeLocalIds(
      scope,
      baseIds.filter((id) => id !== equipmentId)
    );
    if (userId) {
      // Also clear from guest scope if previously saved before sign-in
      const guestIds = await readLocalIds(GUEST_SCOPE);
      if (guestIds.includes(equipmentId)) {
        await writeLocalIds(
          GUEST_SCOPE,
          guestIds.filter((id) => id !== equipmentId)
        );
      }
    }

    if (supabase && userId) {
      try {
        await supabase
          .from('saved_equipment')
          .delete()
          .eq('user_id', userId)
          .eq('equipment_id', equipmentId);
      } catch {
        // Local persistence already reflects removal
      }
    }

    return {
      saved: false,
      ids: nextIds,
      requiresAuth: false,
      error: null,
    };
  }

  const nextIds = await writeLocalIds(scope, [equipmentId, ...baseIds]);

  if (supabase && userId) {
    try {
      await supabase
        .from('saved_equipment')
        .insert({ user_id: userId, equipment_id: equipmentId });
    } catch {
      // Ignore missing-profile (23503), duplicate (23505), or offline errors — local save persists reliably
    }
  }

  return {
    saved: true,
    ids: nextIds,
    requiresAuth: false,
    error: null,
  };
}
