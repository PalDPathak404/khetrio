import type { BookingStatus, UserRole } from './types';

export const ALLOWED_TRANSITIONS: Readonly<Record<BookingStatus, readonly BookingStatus[]>> = {
  pending: ['accepted', 'rejected', 'cancelled_by_farmer', 'expired'],
  accepted: ['in_progress', 'cancelled_by_farmer', 'cancelled_by_owner'],
  in_progress: ['completed', 'disputed'],
  completed: [],
  rejected: [],
  expired: [],
  cancelled_by_farmer: [],
  cancelled_by_owner: [],
  disputed: [],
};

export type BookingActorRole = Extract<UserRole, 'farmer' | 'owner' | 'coordinator' | 'admin'>;

/**
 * Mirrors server-side transition permissions enforced in
 * `accept_booking` and `transition_booking_status`.
 */
export function canTransitionBooking(
  fromStatus: BookingStatus,
  toStatus: BookingStatus,
  actorRole: BookingActorRole
): boolean {
  if (!ALLOWED_TRANSITIONS[fromStatus].includes(toStatus)) {
    return false;
  }

  if (actorRole === 'admin') {
    return true;
  }

  if (fromStatus === 'pending') {
    if (toStatus === 'accepted' || toStatus === 'rejected') {
      return actorRole === 'owner';
    }
    if (toStatus === 'cancelled_by_farmer') {
      return actorRole === 'farmer' || actorRole === 'coordinator';
    }
    return false;
  }

  if (fromStatus === 'accepted') {
    if (toStatus === 'in_progress' || toStatus === 'cancelled_by_owner') {
      return actorRole === 'owner';
    }
    if (toStatus === 'cancelled_by_farmer') {
      return actorRole === 'farmer';
    }
    return false;
  }

  if (fromStatus === 'in_progress') {
    if (toStatus === 'completed' || toStatus === 'disputed') {
      return actorRole === 'farmer' || actorRole === 'owner';
    }
    return false;
  }

  return false;
}

const CONTACT_UNLOCKED_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'accepted',
  'in_progress',
  'completed',
]);

/**
 * Matches `private_contacts_select_gated` RLS policy.
 */
export function isContactUnlocked(status: BookingStatus): boolean {
  return CONTACT_UNLOCKED_STATUSES.has(status);
}

