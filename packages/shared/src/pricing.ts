import type { PriceBreakdown, PricingUnit } from './types';

export interface CalculateAllInPriceInput {
  pricing_unit: PricingUnit;
  unit_rate_paise: number;
  quantity: number;
  delivery_required: boolean;
  delivery_fee_paise: number;
  operator_included: boolean;
  fuel_included: boolean;
}

/**
 * Deterministic integer-paise All-In Price calculator matching
 * `public.create_booking_request` in PostgreSQL down to the paise.
 */
export function calculateAllInPricePaise(input: CalculateAllInPriceInput): PriceBreakdown {
  if (!Number.isInteger(input.unit_rate_paise) || input.unit_rate_paise <= 0) {
    throw new Error('unit_rate_paise must be a positive integer');
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    throw new Error('quantity must be a positive number');
  }
  if (!Number.isInteger(input.delivery_fee_paise) || input.delivery_fee_paise < 0) {
    throw new Error('delivery_fee_paise must be a non-negative integer');
  }

  const basePaise = Math.round(input.unit_rate_paise * input.quantity);
  const deliveryPaise = input.delivery_required ? input.delivery_fee_paise : 0;
  const allInPricePaise = basePaise + deliveryPaise;

  return {
    pricing_unit: input.pricing_unit,
    unit_rate_paise: input.unit_rate_paise,
    quantity: input.quantity,
    base_paise: basePaise,
    delivery_required: input.delivery_required,
    delivery_fee_paise: deliveryPaise,
    operator_included: input.operator_included,
    fuel_included: input.fuel_included,
    all_in_price_paise: allInPricePaise,
  };
}

