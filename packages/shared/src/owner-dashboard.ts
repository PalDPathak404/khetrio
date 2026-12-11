import type { BookingStatus, Equipment } from './types';

export interface OwnerDashboardBooking {
  equipment_id?: string;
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

export interface MachineUtilizationMetric {
  equipmentId: string;
  title: string;
  category: Equipment['category'];
  isActive: boolean;
  completedJobs: number;
  upcomingJobs: number;
  bookedHours: number;
  utilizationPercent: number;
  earningsPaise: number;
  completedEarningsPaise: number;
  upcomingEarningsPaise: number;
}

export interface MonthlyRevenuePoint {
  monthKey: string;
  label: string;
  monthLabel: string;
  earnedPaise: number;
  upcomingPaise: number;
  earningsPaise: number;
  bookingsCount: number;
}

export interface OwnerAnalyticsReport extends OwnerEarningsSummary {
  summary: OwnerEarningsSummary;
  fleetUtilizationPercent: number;
  totalBookedHours: number;
  averageBookingValuePaise: number;
  acceptanceRatePercent: number;
  machineBreakdown: MachineUtilizationMetric[];
  monthlyTrend: MonthlyRevenuePoint[];
}

export function summarizeOwnerEarnings(
  equipment: Pick<Equipment, 'is_active'>[],
  bookings: OwnerDashboardBooking[],
  now = new Date()
): OwnerEarningsSummary {
  const completed = bookings.filter((booking) => booking.status === 'completed');
  const confirmedUpcoming = bookings.filter((booking) => {
    if (booking.status !== 'accepted' && booking.status !== 'in_progress') return false;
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

/**
 * Computes full earnings, fleet utilization %, per-machine breakdown, and 6-month
 * revenue trend from real owner equipment & booking records.
 */
export function computeOwnerAnalytics(
  equipment: Pick<Equipment, 'id' | 'title' | 'category' | 'is_active'>[],
  bookings: OwnerDashboardBooking[],
  now = new Date()
): OwnerAnalyticsReport {
  const base = summarizeOwnerEarnings(equipment, bookings, now);

  // Baseline monthly workable capacity per active machine: 180 hours (30 days × 6 field hrs/day)
  const CAPACITY_HOURS_PER_MACHINE = 180;

  const billableStatuses: BookingStatus[] = ['accepted', 'in_progress', 'completed'];
  const respondedStatuses: BookingStatus[] = [
    'accepted',
    'in_progress',
    'completed',
    'rejected',
    'cancelled_by_owner',
  ];

  const getHours = (timeRange: string): number => {
    const bounds = rangeBounds(timeRange);
    if (!bounds) return 3;
    const diff = (bounds.end.getTime() - bounds.start.getTime()) / (1000 * 60 * 60);
    return Number.isFinite(diff) && diff > 0 ? Math.min(240, diff) : 3;
  };

  let totalBookedHours = 0;
  const machineBreakdown: MachineUtilizationMetric[] = equipment.map((machine) => {
    const machineBookings = bookings.filter((b) => b.equipment_id === machine.id);
    const completed = machineBookings.filter((b) => b.status === 'completed');
    const upcoming = machineBookings.filter(
      (b) => b.status === 'accepted' || b.status === 'in_progress'
    );
    const activeWork = machineBookings.filter((b) => billableStatuses.includes(b.status));
    const bookedHours = Number(
      activeWork.reduce((sum, b) => sum + getHours(b.time_range), 0).toFixed(1)
    );
    totalBookedHours += bookedHours;

    const utilizationPercent = Math.min(
      100,
      Math.round((bookedHours / CAPACITY_HOURS_PER_MACHINE) * 100)
    );
    const completedEarningsPaise = completed.reduce((sum, b) => sum + b.all_in_price_paise, 0);
    const upcomingEarningsPaise = upcoming.reduce((sum, b) => sum + b.all_in_price_paise, 0);

    return {
      equipmentId: machine.id,
      title: machine.title,
      category: machine.category,
      isActive: machine.is_active,
      completedJobs: completed.length,
      upcomingJobs: upcoming.length,
      bookedHours,
      utilizationPercent,
      earningsPaise: completedEarningsPaise,
      completedEarningsPaise,
      upcomingEarningsPaise,
    };
  });

  // Sort highest earning / most utilized machines first
  machineBreakdown.sort(
    (a, b) =>
      b.completedEarningsPaise +
      b.upcomingEarningsPaise -
      (a.completedEarningsPaise + a.upcomingEarningsPaise) || b.bookedHours - a.bookedHours
  );

  const activeMachines = Math.max(1, equipment.filter((e) => e.is_active).length);
  const fleetUtilizationPercent =
    equipment.length === 0
      ? 0
      : Math.min(
          100,
          Math.round((totalBookedHours / (activeMachines * CAPACITY_HOURS_PER_MACHINE)) * 100)
        );

  const revenueBookings = bookings.filter((b) => billableStatuses.includes(b.status));
  const averageBookingValuePaise =
    revenueBookings.length > 0
      ? Math.round(
          revenueBookings.reduce((sum, b) => sum + b.all_in_price_paise, 0) /
            revenueBookings.length
        )
      : 0;

  const responded = bookings.filter((b) => respondedStatuses.includes(b.status));
  const accepted = bookings.filter((b) => billableStatuses.includes(b.status));
  const acceptanceRatePercent =
    responded.length > 0 ? Math.round((accepted.length / responded.length) * 100) : 0;

  // Build rolling 6-month trend buckets ending on current month
  const monthFormatter = new Intl.DateTimeFormat('en-IN', { month: 'short' });
  const buckets = new Map<string, MonthlyRevenuePoint>();
  for (let i = 5; i >= 0; i -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = monthFormatter.format(dt);
    buckets.set(key, {
      monthKey: key,
      label,
      monthLabel: label,
      earnedPaise: 0,
      upcomingPaise: 0,
      earningsPaise: 0,
      bookingsCount: 0,
    });
  }

  for (const bk of revenueBookings) {
    const refDate =
      (bk.completed_at ? new Date(bk.completed_at) : null) ??
      rangeBounds(bk.time_range)?.start ??
      null;
    if (!refDate || Number.isNaN(refDate.getTime())) continue;
    const key = `${refDate.getFullYear()}-${String(refDate.getMonth() + 1).padStart(2, '0')}`;
    const bucket = buckets.get(key);
    if (bucket) {
      if (bk.status === 'completed') {
        bucket.earnedPaise += bk.all_in_price_paise;
      } else {
        bucket.upcomingPaise += bk.all_in_price_paise;
      }
      bucket.earningsPaise += bk.all_in_price_paise;
      bucket.bookingsCount += 1;
    }
  }

  return {
    ...base,
    summary: base,
    fleetUtilizationPercent,
    totalBookedHours: Number(totalBookedHours.toFixed(1)),
    averageBookingValuePaise,
    acceptanceRatePercent,
    machineBreakdown,
    monthlyTrend: Array.from(buckets.values()),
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
