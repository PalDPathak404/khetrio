import type { OfflineBookingDraft } from '@khetrio/shared';

const STORAGE_KEY = 'khetrio_offline_booking_drafts_v1';

export function readOfflineDrafts(): OfflineBookingDraft[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineBookingDraft[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineDraft(draft: OfflineBookingDraft): OfflineBookingDraft[] {
  const existing = readOfflineDrafts().filter(
    (d) => d.idempotency_key !== draft.idempotency_key
  );
  const next = [draft, ...existing];
  if (typeof window === 'undefined') {
    throw new Error('OFFLINE_DRAFT_STORAGE_UNAVAILABLE');
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    throw new Error('OFFLINE_DRAFT_STORAGE_UNAVAILABLE');
  }
  return next;
}

export function removeOfflineDraft(idempotencyKey: string): OfflineBookingDraft[] {
  const next = readOfflineDrafts().filter((d) => d.idempotency_key !== idempotencyKey);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

