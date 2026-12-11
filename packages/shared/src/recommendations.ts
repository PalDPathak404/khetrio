import { computeFairRateComparison } from './fair-rate';
import {
  FARMWORK_OPERATIONS,
  formatPaiseToInr,
  getLowestRatePaise,
  type EquipmentListingItem,
  type FarmWorkOperation,
} from './marketplace';

export interface RecommendationCriteria {
  operation?: FarmWorkOperation | 'all';
  maxHourlyBudgetInr?: number | null;
  preferVerified?: boolean;
}

export interface EquipmentRecommendation {
  item: EquipmentListingItem;
  matchScore: number;
  withinBudget: boolean;
  estimatedThreeHourAllInPaise: number;
  reasons: string[];
}

/**
 * Intelligent deterministic equipment recommendation engine based on farming task,
 * farmer's budget ceiling, distance, verification, availability, and FairRate value.
 */
export function recommendEquipment(
  items: EquipmentListingItem[],
  criteria: RecommendationCriteria = {}
): EquipmentRecommendation[] {
  const { operation = 'all', maxHourlyBudgetInr = null, preferVerified = true } = criteria;
  const opDef =
    operation === 'all' ? null : FARMWORK_OPERATIONS.find((o) => o.id === operation) ?? null;
  const budgetPaise =
    typeof maxHourlyBudgetInr === 'number' && maxHourlyBudgetInr > 0
      ? Math.round(maxHourlyBudgetInr * 100)
      : null;

  const scored = items.map((item): EquipmentRecommendation => {
    let score = 40;
    const reasons: string[] = [];

    const primaryRatePaise =
      item.hourly_rate_paise ?? item.per_acre_rate_paise ?? item.daily_rate_paise ?? getLowestRatePaise(item);
    const estimatedThreeHourAllInPaise =
      (item.hourly_rate_paise ? item.hourly_rate_paise * 3 : primaryRatePaise) +
      (item.delivery_fee_paise ?? 0);

    // 1. Task compatibility
    if (opDef) {
      if (opDef.categories.includes(item.category)) {
        score += 24;
        reasons.push(`Ideal for ${opDef.id}`);
      } else {
        score -= 20;
      }
    }

    // 2. Budget alignment
    let withinBudget = true;
    if (budgetPaise !== null) {
      const rateToCompare = item.hourly_rate_paise ?? primaryRatePaise;
      if (rateToCompare <= budgetPaise) {
        withinBudget = true;
        const savingsRatio = Math.max(0, (budgetPaise - rateToCompare) / budgetPaise);
        score += 22 + Math.round(savingsRatio * 10);
        reasons.push(`Within ₹${maxHourlyBudgetInr}/hr budget`);
      } else {
        withinBudget = false;
        const overRatio = (rateToCompare - budgetPaise) / budgetPaise;
        score -= Math.min(28, Math.round(overRatio * 40));
        reasons.push(
          `${formatPaiseToInr(rateToCompare - budgetPaise)} above budget`
        );
      }
    }

    // 3. Proximity
    if (item.distance_km <= 5) {
      score += 14;
      reasons.push(`Very close (${item.distance_km.toFixed(1)} km)`);
    } else if (item.distance_km <= 15) {
      score += 8;
      reasons.push(`${item.distance_km.toFixed(1)} km away`);
    } else {
      score += Math.max(0, 5 - Math.floor(item.distance_km / 10));
    }

    // 4. Availability for selected slot
    if (item.is_available_for_window === true) {
      score += 10;
    } else if (item.is_available_for_window === false) {
      score -= 18;
    }

    // 5. Verified & FairRate comparison
    if (preferVerified && item.equipment_verified_at) {
      score += 8;
      reasons.push('Verified machine');
    }

    const fair = computeFairRateComparison(item, items);
    if (fair?.badge === 'below_avg') {
      score += 10;
      reasons.push(`${Math.abs(fair.deltaPercent)}% below village median`);
    }

    if (item.operator_included && item.fuel_included) {
      score += 4;
      reasons.push('Operator + fuel included');
    }

    return {
      item,
      matchScore: Math.max(10, Math.min(99, score)),
      withinBudget,
      estimatedThreeHourAllInPaise,
      reasons: reasons.slice(0, 3),
    };
  });

  return scored.sort((a, b) => {
    if (a.withinBudget !== b.withinBudget) return a.withinBudget ? -1 : 1;
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return a.item.distance_km - b.item.distance_km;
  });
}
