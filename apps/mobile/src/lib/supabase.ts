import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

declare const process: {
  env: Record<string, string | undefined>;
};

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getWebStorage(): WebStorageLike | undefined {
  return (globalThis as { localStorage?: WebStorageLike }).localStorage;
}

/**
 * Android SecureStore enforces a ~2048-byte limit per key, while Supabase Google
 * OAuth sessions routinely exceed 2500–3800 bytes. Chunking large payloads across
 * numbered SecureStore keys ensures sessions always persist reliably on Android.
 */
const CHUNK_SIZE = 1800;

function sanitizeSecureKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function clearChunks(baseKey: string): Promise<void> {
  const countRaw = await SecureStore.getItemAsync(`${baseKey}.__chunks`).catch(() => null);
  const count = countRaw ? Number.parseInt(countRaw, 10) : 0;
  if (Number.isFinite(count) && count > 0) {
    await Promise.all(
      Array.from({ length: count }, (_, idx) =>
        SecureStore.deleteItemAsync(`${baseKey}.__chunk_${idx}`).catch(() => undefined)
      )
    );
  }
  await SecureStore.deleteItemAsync(`${baseKey}.__chunks`).catch(() => undefined);
}

const SecureStoreAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      return getWebStorage()?.getItem(key) ?? null;
    }
    const safeKey = sanitizeSecureKey(key);
    const countRaw = await SecureStore.getItemAsync(`${safeKey}.__chunks`).catch(() => null);
    if (countRaw) {
      const count = Number.parseInt(countRaw, 10);
      if (Number.isFinite(count) && count > 0) {
        const parts = await Promise.all(
          Array.from({ length: count }, (_, idx) =>
            SecureStore.getItemAsync(`${safeKey}.__chunk_${idx}`).catch(() => null)
          )
        );
        if (parts.every((part) => typeof part === 'string')) {
          return parts.join('');
        }
      }
    }
    return SecureStore.getItemAsync(safeKey).catch(() => null);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      getWebStorage()?.setItem(key, value);
      return;
    }
    const safeKey = sanitizeSecureKey(key);
    await clearChunks(safeKey);

    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(safeKey, value);
      return;
    }

    await SecureStore.deleteItemAsync(safeKey).catch(() => undefined);
    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) {
      chunks.push(value.slice(i, i + CHUNK_SIZE));
    }
    await Promise.all(
      chunks.map((chunk, idx) => SecureStore.setItemAsync(`${safeKey}.__chunk_${idx}`, chunk))
    );
    await SecureStore.setItemAsync(`${safeKey}.__chunks`, String(chunks.length));
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      getWebStorage()?.removeItem(key);
      return;
    }
    const safeKey = sanitizeSecureKey(key);
    await clearChunks(safeKey);
    await SecureStore.deleteItemAsync(safeKey).catch(() => undefined);
  },
};

export function getMobileSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }

  return { url, anonKey };
}

export const isMobileSupabaseConfigured = getMobileSupabaseEnv() !== null;

let mobileClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const env = getMobileSupabaseEnv();
  if (!env) {
    return null;
  }

  if (!mobileClient) {
    mobileClient = createClient(env.url, env.anonKey, {
      auth: {
        storage: SecureStoreAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    });
  }

  return mobileClient;
}
