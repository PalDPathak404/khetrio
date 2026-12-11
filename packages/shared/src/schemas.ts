import { z } from 'zod';

export const userRoleSchema = z.enum(['farmer', 'owner', 'coordinator', 'admin']);
export const selfSelectableRoleSchema = z.enum(['farmer', 'owner']);
export const preferredLanguageSchema = z.enum(['en', 'hi', 'mr', 'gu']);

export const equipmentCategorySchema = z.enum([
  'tractor',
  'rotavator',
  'cultivator',
  'plough',
  'seed_drill',
  'sprayer',
  'harvester',
  'thresher',
  'laser_leveler',
  'trailer',
]);

export const equipmentConditionSchema = z.enum(['excellent', 'good', 'fair']);
export const pricingUnitSchema = z.enum(['hourly', 'daily', 'per_acre']);
export const bookingStatusSchema = z.enum([
  'pending',
  'accepted',
  'in_progress',
  'completed',
  'rejected',
  'expired',
  'cancelled_by_farmer',
  'cancelled_by_owner',
  'disputed',
]);

export const profileOnboardingSchema = z.object({
  role: selfSelectableRoleSchema.default('farmer'),
  full_name: z.string().trim().min(2).max(120),
  village: z.string().trim().min(2).max(120),
  taluka: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(120),
  preferred_language: preferredLanguageSchema.default('en'),
  phone_e164: z.string().regex(/^\+[1-9][0-9]{7,14}$/, 'Valid E.164 phone number required'),
  whatsapp_e164: z
    .string()
    .regex(/^\+[1-9][0-9]{7,14}$/, 'Valid E.164 WhatsApp number required')
    .nullable()
    .optional(),
});

export const equipmentCreateSchema = z
  .object({
    category: equipmentCategorySchema,
    title: z.string().trim().min(3).max(120),
    brand_model: z.string().trim().min(2).max(120),
    horsepower: z.number().int().min(5).max(250).nullable().optional(),
    condition: equipmentConditionSchema.default('good'),
    hourly_rate_paise: z.number().int().nonnegative().nullable().optional(),
    daily_rate_paise: z.number().int().nonnegative().nullable().optional(),
    per_acre_rate_paise: z.number().int().nonnegative().nullable().optional(),
    delivery_fee_paise: z.number().int().nonnegative().default(0),
    operator_included: z.boolean().default(true),
    fuel_included: z.boolean().default(true),
    service_radius_km: z.number().positive().max(150).default(15),
    village: z.string().trim().min(2).max(120),
    taluka: z.string().trim().min(2).max(120),
    district: z.string().trim().min(2).max(120),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })
  .refine(
    (v) =>
      (v.hourly_rate_paise ?? 0) > 0 ||
      (v.daily_rate_paise ?? 0) > 0 ||
      (v.per_acre_rate_paise ?? 0) > 0,
    { message: 'At least one positive pricing rate is required' }
  );

export const bookingRequestInputSchema = z
  .object({
    equipment_id: z.string().uuid(),
    idempotency_key: z.string().uuid(),
    start_iso: z.string().datetime({ offset: true }),
    end_iso: z.string().datetime({ offset: true }),
    pricing_unit: pricingUnitSchema,
    quantity: z.number().positive().max(1000),
    delivery_required: z.boolean().default(false),
    work_type: z.string().trim().min(2).max(120),
    plot_village: z.string().trim().min(2).max(120),
    plot_lat: z.number().min(-90).max(90).nullable().optional(),
    plot_lng: z.number().min(-180).max(180).nullable().optional(),
    farmer_notes: z.string().trim().max(500).nullable().optional(),
    farmer_id: z.string().uuid().nullable().optional(),
  })
  .refine((v) => new Date(v.start_iso).getTime() < new Date(v.end_iso).getTime(), {
    message: 'Booking end time must be after start time',
  });

export const bookingTransitionInputSchema = z.object({
  booking_id: z.string().uuid(),
  next_status: bookingStatusSchema,
  reason: z.string().trim().max(500).nullable().optional(),
});

export const reviewCreateSchema = z.object({
  booking_id: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).nullable().optional(),
});

export const reportCreateSchema = z.object({
  target_type: z.enum(['booking', 'equipment']),
  target_id: z.string().uuid(),
  reason: z.string().trim().min(2).max(100),
  details: z.string().trim().max(1000).nullable().optional(),
});

