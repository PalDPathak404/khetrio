import type { BookingStatus, Equipment } from './types';

export interface OwnerDashboardBooking {
  status: BookingStatus;
  all_in_price_paise: number;
  time_range: string;
  completed_at: string | null;
}

export interface OwnerEarningsSummary {
  completedEarningsPaise: number;
  confirmedUpcomingValuePaise: number;
  completedJobs: number;
  activeFleetCount: number;
}

export function summarizeOwnerEarnings(
  equipment: Pick<Equipment, 'is_active'>[],
  bookings: OwnerDashboardBooking[],
  now = new Date()
): OwnerEarningsSummary {
  const completed = bookings.filter((booking) => booking.status === 'completed');
  const confirmedUpcoming = bookings.filter((booking) => {
    if (booking.status !== 'accepted') return false;
    const start = rangeBounds(booking.time_range)?.start;
    return Boolean(start && start >= now);
  });

  return {
    completedEarningsPaise: completed.reduce((sum, booking) => sum + booking.all_in_price_paise, 0),
    confirmedUpcomingValuePaise: confirmedUpcoming.reduce(
      (sum, booking) => sum + booking.all_in_price_paise,
      0
    ),
    completedJobs: completed.length,
    activeFleetCount: equipment.filter((item) => item.is_active).length,
  };
}

export function rangeBounds(value: string): { start: Date; end: Date } | null {
  const comma = value.indexOf(',');
  if (comma < 0) return null;
  const startValue = value.slice(1, comma).trim().replace(/^\"|\"$/g, '');
  const endValue = value.slice(comma + 1, -1).trim().replace(/^\"|\"$/g, '');
  const start = new Date(startValue);
  const end = new Date(endValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return { start, end };
}
