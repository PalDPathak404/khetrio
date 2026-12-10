import type { Equipment, EquipmentCategory, PricingUnit } from './types';
import type { EquipmentListingItem } from './marketplace';

export type FairRateBadge = 'below_avg' | 'at_market' | 'above_avg';

export interface FairRateComparison {
  badge: FairRateBadge;
  pricingUnit: PricingUnit;
  equipmentRatePaise: number;
  peerMedianPaise: number;
  deltaPercent: number;
  peerCount: number;
  districtScope: string;
  disclaimer: string;
}

type RateBearingEquipment = Pick<
  Equipment | EquipmentListingItem,
  | 'id'
  | 'category'
  | 'district'
  | 'hourly_rate_paise'
  | 'daily_rate_paise'
  | 'per_acre_rate_paise'
>;

/**
 * Regional Gujarat indicative medians (in paise/hour) used strictly as a transparent
 * fallback when fewer than 2 regional peer listings exist in the active catalog.
 */
const REGIONAL_HOURLY_BENCHMARK_PAISE: Readonly<Record<EquipmentCategory, number>> = {
  tractor: 85000,
  rotavator: 100000,
  cultivator: 75000,
  plough: 85000,
  seed_drill: 90000,
  sprayer: 65000,
  harvester: 145000,
  thresher: 120000,
  laser_leveler: 130000,
  trailer: 70000,
};

function selectPrimaryRate(
  item: Pick<RateBearingEquipment, 'hourly_rate_paise' | 'per_acre_rate_paise' | 'daily_rate_paise'>
): { unit: PricingUnit; ratePaise: number } | null {
  if (item.hourly_rate_paise !== null && item.hourly_rate_paise > 0) {
    return { unit: 'hourly', ratePaise: item.hourly_rate_paise };
  }
  if (item.per_acre_rate_paise !== null && item.per_acre_rate_paise > 0) {
    return { unit: 'per_acre', ratePaise: item.per_acre_rate_paise };
  }
  if (item.daily_rate_paise !== null && item.daily_rate_paise > 0) {
    return { unit: 'daily', ratePaise: item.daily_rate_paise };
  }
  return null;
}

function readRateForUnit(
  item: Pick<RateBearingEquipment, 'hourly_rate_paise' | 'per_acre_rate_paise' | 'daily_rate_paise'>,
  unit: PricingUnit
): number | null {
  const val =
    unit === 'hourly'
      ? item.hourly_rate_paise
      : unit === 'per_acre'
        ? item.per_acre_rate_paise
        : item.daily_rate_paise;
  return val !== null && val > 0 ? val : null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid]!;
  }
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}

/**
 * Compares an equipment listing's owner-set rate against regional peers in the same
 * category and district (falling back to same-category catalog peers or regional reference).
 */
export function computeFairRateComparison(
  equipment: RateBearingEquipment,
  catalog: readonly RateBearingEquipment[]
): FairRateComparison | null {
  const primary = selectPrimaryRate(equipment);
  if (!primary) return null;

  const sameDistrictPeers = catalog
    .filter(
      (peer) =>
        peer.id !== equipment.id &&
        peer.category === equipment.category &&
        peer.district.toLowerCase() === equipment.district.toLowerCase()
    )
    .map((peer) => readRateForUnit(peer, primary.unit))
    .filter((rate): rate is number => rate !== null);

  const sameCategoryPeers =
    sameDistrictPeers.length >= 2
      ? sameDistrictPeers
      : catalog
          .filter((peer) => peer.id !== equipment.id && peer.category === equipment.category)
          .map((peer) => readRateForUnit(peer, primary.unit))
          .filter((rate): rate is number => rate !== null);

  let peerMedianPaise: number;
  let peerCount: number;
  let districtScope: string;
  let disclaimer: string;

  if (sameCategoryPeers.length >= 2) {
    peerMedianPaise = median(sameCategoryPeers);
    peerCount = sameCategoryPeers.length;
    districtScope =
      sameDistrictPeers.length >= 2 ? `${equipment.district} district` : 'Gujarat catalog';
    disclaimer = `Indicative comparison against ${peerCount} peer listings in ${districtScope}. Owners set their own rates.`;
  } else {
    const fallbackHourly = REGIONAL_HOURLY_BENCHMARK_PAISE[equipment.category];
    peerMedianPaise =
      primary.unit === 'hourly'
        ? fallbackHourly
        : primary.unit === 'daily'
          ? fallbackHourly * 7
          : Math.round(fallbackHourly * 1.15);
    peerCount = sameCategoryPeers.length;
    districtScope = `${equipment.district} regional reference`;
    disclaimer = `Indicative ${equipment.district} seasonal reference (${peerCount} active peer listing${peerCount === 1 ? '' : 's'}). Owners set their own rates.`;
  }

  const deltaPercent = Math.round(
    ((primary.ratePaise - peerMedianPaise) / Math.max(1, peerMedianPaise)) * 100
  );

  let badge: FairRateBadge = 'at_market';
  if (deltaPercent <= -5) {
    badge = 'below_avg';
  } else if (deltaPercent >= 8) {
    badge = 'above_avg';
  }

  return {
    badge,
    pricingUnit: primary.unit,
    equipmentRatePaise: primary.ratePaise,
    peerMedianPaise,
    deltaPercent,
    peerCount,
    districtScope,
    disclaimer,
  };
}
