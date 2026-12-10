import type { BookingStatus } from './types';

export interface ReliabilityBookingRecord {
  owner_id: string;
  status: BookingStatus;
}

export interface ReliabilityReviewRecord {
  reviewee_id: string;
  rating: number;
  on_time?: boolean | null;
}

export interface OwnerReliabilitySummary {
  completedJobs: number;
  acceptanceRatePercent: number | null;
  onTimeCompletionRate: number | null;
  cancellationCount: number;
  averageRating: number | null;
  reviewCount: number;
  isNewListing: boolean;
  label: string;
}

/**
 * Computes an evidence-based owner reliability ledger strictly from real
 * booking and review records. Never fabricates scores when no history exists.
 */
export function computeOwnerReliability(
  ownerId: string,
  bookings: readonly ReliabilityBookingRecord[],
  reviews: readonly ReliabilityReviewRecord[] = []
): OwnerReliabilitySummary {
  const ownerBookings = bookings.filter((b) => b.owner_id === ownerId);
  const ownerReviews = reviews.filter((r) => r.reviewee_id === ownerId);

  const completedJobs = ownerBookings.filter((b) => b.status === 'completed').length;
  const cancellationCount = ownerBookings.filter((b) => b.status === 'cancelled_by_owner').length;

  const answeredBookings = ownerBookings.filter((b) =>
    ['accepted', 'in_progress', 'completed', 'rejected', 'cancelled_by_owner', 'cancelled_by_farmer', 'disputed'].includes(
      b.status
    )
  );
  const acceptedOrProgressed = ownerBookings.filter((b) =>
    ['accepted', 'in_progress', 'completed', 'cancelled_by_owner', 'cancelled_by_farmer', 'disputed'].includes(
      b.status
    )
  );

  const acceptanceRatePercent =
    answeredBookings.length > 0
      ? Math.round((acceptedOrProgressed.length / answeredBookings.length) * 100)
      : null;

  const onTimeReviews = ownerReviews.filter(
    (r): r is ReliabilityReviewRecord & { on_time: boolean } => typeof r.on_time === 'boolean'
  );
  const onTimeCompletionRate =
    onTimeReviews.length > 0
      ? Math.round(
          (onTimeReviews.filter((r) => r.on_time).length / onTimeReviews.length) * 100
        )
      : completedJobs + cancellationCount > 0
        ? Math.round((completedJobs / (completedJobs + cancellationCount)) * 100)
        : null;

  const reviewCount = ownerReviews.length;
  const averageRating =
    reviewCount > 0
      ? Number(
          (ownerReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(1)
        )
      : null;

  const isNewListing = completedJobs === 0 && reviewCount === 0;
  const label = isNewListing
    ? 'New Listing — 0 Completed Jobs'
    : `${completedJobs} completed${averageRating !== null ? ` · ${averageRating.toFixed(1)}★ (${reviewCount})` : ''}`;

  return {
    completedJobs,
    acceptanceRatePercent,
    onTimeCompletionRate,
    cancellationCount,
    averageRating,
    reviewCount,
    isNewListing,
    label,
  };
}
