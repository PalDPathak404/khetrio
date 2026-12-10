import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { OfflineBookingDraft } from '@khetrio/shared';

const STORAGE_KEY = 'khetrio_offline_booking_drafts_v1';

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getWebStorage(): WebStorageLike | undefined {
  return (globalThis as { localStorage?: WebStorageLike }).localStorage;
}

export async function readMobileOfflineDrafts(): Promise<OfflineBookingDraft[]> {
  try {
    const raw =
      Platform.OS === 'web'
        ? (getWebStorage()?.getItem(STORAGE_KEY) ?? null)
        : await SecureStore.getItemAsync(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineBookingDraft[]) : [];
  } catch {
    return [];
  }
}

async function writeMobileOfflineDrafts(drafts: OfflineBookingDraft[]): Promise<void> {
  const payload = JSON.stringify(drafts);
  if (Platform.OS === 'web') {
    const storage = getWebStorage();
    if (!storage) throw new Error('OFFLINE_DRAFT_STORAGE_UNAVAILABLE');
    storage.setItem(STORAGE_KEY, payload);
    return;
  }
  await SecureStore.setItemAsync(STORAGE_KEY, payload);
}

export async function saveMobileOfflineDraft(
  draft: OfflineBookingDraft
): Promise<OfflineBookingDraft[]> {
  const existing = (await readMobileOfflineDrafts()).filter(
    (d) => d.idempotency_key !== draft.idempotency_key
  );
  const next = [draft, ...existing];
  await writeMobileOfflineDrafts(next);
  return next;
}

export async function removeMobileOfflineDraft(
  idempotencyKey: string
): Promise<OfflineBookingDraft[]> {
  const next = (await readMobileOfflineDrafts()).filter(
    (d) => d.idempotency_key !== idempotencyKey
  );
  await writeMobileOfflineDrafts(next);
  return next;
}

