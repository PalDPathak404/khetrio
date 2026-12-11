import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { OfflineBookingDraft } from '@khetrio/shared';

const LEGACY_STORAGE_KEY = 'khetrio_offline_booking_drafts_v1';
const INDEX_STORAGE_KEY = 'khetrio_offline_draft_index_v2';
const ITEM_KEY_PREFIX = 'khetrio_draft_v2_';

type DraftsListener = (drafts: OfflineBookingDraft[]) => void;

const listeners = new Set<DraftsListener>();
let memoryDrafts: OfflineBookingDraft[] | null = null;

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function getWebStorage(): WebStorageLike | undefined {
  return (globalThis as { localStorage?: WebStorageLike }).localStorage;
}

function makeItemKey(idempotencyKey: string): string {
  const safe = idempotencyKey.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 48);
  return `${ITEM_KEY_PREFIX}${safe}`;
}

async function storeGet(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return getWebStorage()?.getItem(key) ?? null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function storeSet(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Keep memory cache working even if native SecureStore throws
  }
}

async function storeDelete(key: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      getWebStorage()?.removeItem?.(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore cleanup errors
  }
}

function notifyDraftListeners(drafts: OfflineBookingDraft[]): void {
  for (const listener of listeners) {
    try {
      listener(drafts);
    } catch {
      // Ignore listener errors
    }
  }
}

export function subscribeMobileOfflineDrafts(listener: DraftsListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function readMobileOfflineDrafts(): Promise<OfflineBookingDraft[]> {
  if (memoryDrafts !== null) {
    return memoryDrafts;
  }

  const collected: OfflineBookingDraft[] = [];
  const seenKeys = new Set<string>();

  // 1. Read v2 per-item entries (each entry stays tiny, well below Android SecureStore's 2048-byte limit)
  const rawIndex = await storeGet(INDEX_STORAGE_KEY);
  if (rawIndex) {
    try {
      const keys = JSON.parse(rawIndex);
      if (Array.isArray(keys)) {
        const loaded = await Promise.all(
          keys
            .filter((k): k is string => typeof k === 'string' && k.length > 0)
            .map(async (idKey) => {
              const rawItem = await storeGet(makeItemKey(idKey));
              if (!rawItem) return null;
              try {
                return JSON.parse(rawItem) as OfflineBookingDraft;
              } catch {
                return null;
              }
            })
        );
        for (const draft of loaded) {
          if (draft?.idempotency_key && !seenKeys.has(draft.idempotency_key)) {
            seenKeys.add(draft.idempotency_key);
            collected.push(draft);
          }
        }
      }
    } catch {
      // Ignore corrupt index
    }
  }

  // 2. Migrate any legacy v1 drafts stored in the single-key array
  const rawLegacy = await storeGet(LEGACY_STORAGE_KEY);
  if (rawLegacy) {
    try {
      const parsed = JSON.parse(rawLegacy);
      if (Array.isArray(parsed)) {
        for (const draft of parsed as OfflineBookingDraft[]) {
          if (draft?.idempotency_key && !seenKeys.has(draft.idempotency_key)) {
            seenKeys.add(draft.idempotency_key);
            collected.push(draft);
          }
        }
      }
    } catch {
      // Ignore corrupt legacy JSON
    }
  }

  memoryDrafts = collected;
  return collected;
}

export async function saveMobileOfflineDraft(
  draft: OfflineBookingDraft
): Promise<OfflineBookingDraft[]> {
  const existing = (await readMobileOfflineDrafts()).filter(
    (d) => d.idempotency_key !== draft.idempotency_key
  );
  // Keep latest 25 drafts so index stays compact
  const next = [draft, ...existing].slice(0, 25);
  memoryDrafts = next;
  notifyDraftListeners(next);

  await Promise.all([
    storeSet(makeItemKey(draft.idempotency_key), JSON.stringify(draft)),
    storeSet(
      INDEX_STORAGE_KEY,
      JSON.stringify(next.map((d) => d.idempotency_key))
    ),
  ]);

  return next;
}

export async function removeMobileOfflineDraft(
  idempotencyKey: string
): Promise<OfflineBookingDraft[]> {
  const existing = await readMobileOfflineDrafts();
  const next = existing.filter((d) => d.idempotency_key !== idempotencyKey);
  memoryDrafts = next;
  notifyDraftListeners(next);

  await Promise.all([
    storeDelete(makeItemKey(idempotencyKey)),
    storeSet(
      INDEX_STORAGE_KEY,
      JSON.stringify(next.map((d) => d.idempotency_key))
    ),
  ]);

  return next;
}
