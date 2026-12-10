-- Khetrio Gujarat Pilot Seed Data (Rajkot / Gondal / Jasdan belt)
-- Idempotent seed script for local development and demo environments.

BEGIN;

-- 1. Seed demo auth.users (safe synthetic UUIDs & emails; no real credentials)
INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ('11111111-1111-4111-8111-111111111101', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ramesh.farmer@demo.khetrio.in', '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"phone","providers":["phone"]}', '{}', now(), now()),
  ('11111111-1111-4111-8111-111111111102', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'kanji.farmer@demo.khetrio.in',  '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"phone","providers":["phone"]}', '{}', now(), now()),
  ('22222222-2222-4222-8222-222222222201', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'harshad.owner@demo.khetrio.in', '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"phone","providers":["phone"]}', '{}', now(), now()),
  ('22222222-2222-4222-8222-222222222202', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'kishor.owner@demo.khetrio.in',  '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"phone","providers":["phone"]}', '{}', now(), now()),
  ('33333333-3333-4333-8333-333333333301', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bharat.coord@demo.khetrio.in',  '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"phone","providers":["phone"]}', '{}', now(), now()),
  ('44444444-4444-4444-8444-444444444401', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@demo.khetrio.in',         '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
ON CONFLICT (id) DO NOTHING;

-- 2. Profiles (no phone numbers stored here)
INSERT INTO public.profiles (id, role, full_name, village, taluka, district, state, location, preferred_language, phone_verified_at, owner_verified_at, availability_confirmed_at)
VALUES
  ('11111111-1111-4111-8111-111111111101', 'farmer',      'Rameshbhai Patel',   'Ribda',   'Gondal', 'Rajkot', 'Gujarat', extensions.ST_SetSRID(extensions.ST_MakePoint(70.7950, 22.1180), 4326)::extensions.geography, 'gu', now(), NULL,  now()),
  ('11111111-1111-4111-8111-111111111102', 'farmer',      'Kanjibhai Chavda',   'Atkot',   'Jasdan', 'Rajkot', 'Gujarat', extensions.ST_SetSRID(extensions.ST_MakePoint(71.1536, 22.0225), 4326)::extensions.geography, 'gu', now(), NULL,  now()),
  ('22222222-2222-4222-8222-222222222201', 'owner',       'Harshadbhai Jadeja', 'Shapar',  'Kotda Sangani', 'Rajkot', 'Gujarat', extensions.ST_SetSRID(extensions.ST_MakePoint(70.7931, 22.1489), 4326)::extensions.geography, 'gu', now(), now(), now()),
  ('22222222-2222-4222-8222-222222222202', 'owner',       'Kishorbhai Parmar',  'Gondal',  'Gondal', 'Rajkot', 'Gujarat', extensions.ST_SetSRID(extensions.ST_MakePoint(70.7923, 21.9619), 4326)::extensions.geography, 'hi', now(), now(), now()),
  ('33333333-3333-4333-8333-333333333301', 'coordinator', 'Bharatbhai Savaliya','Ribda',   'Gondal', 'Rajkot', 'Gujarat', extensions.ST_SetSRID(extensions.ST_MakePoint(70.7960, 22.1190), 4326)::extensions.geography, 'gu', now(), NULL,  now()),
  ('44444444-4444-4444-8444-444444444401', 'admin',       'Khetrio Admin',      'Rajkot',  'Rajkot', 'Rajkot', 'Gujarat', extensions.ST_SetSRID(extensions.ST_MakePoint(70.8022, 22.3039), 4326)::extensions.geography, 'en', now(), now(), now())
ON CONFLICT (id) DO NOTHING;

-- 3. Private contacts (synthetic demo numbers; gated by RLS)
INSERT INTO public.private_contacts (user_id, phone_e164, whatsapp_e164, upi_id)
VALUES
  ('11111111-1111-4111-8111-111111111101', '+919800000101', '+919800000101', 'ramesh.demo@okaxis'),
  ('11111111-1111-4111-8111-111111111102', '+919800000102', '+919800000102', 'kanji.demo@okicici'),
  ('22222222-2222-4222-8222-222222222201', '+919800000201', '+919800000201', 'harshad.demo@oksbi'),
  ('22222222-2222-4222-8222-222222222202', '+919800000202', '+919800000202', 'kishor.demo@okhdfc'),
  ('33333333-3333-4333-8333-333333333301', '+919800000301', '+919800000301', NULL),
  ('44444444-4444-4444-8444-444444444401', '+919800000401', NULL, NULL)
ON CONFLICT (user_id) DO NOTHING;

-- 4. Equipment listings across categories in Rajkot / Gondal / Jasdan
INSERT INTO public.equipment (
  id, owner_id, category, title, brand_model, horsepower, condition,
  hourly_rate_paise, daily_rate_paise, per_acre_rate_paise, delivery_fee_paise,
  operator_included, fuel_included, service_radius_km, location,
  village, taluka, district, is_active, equipment_verified_at, availability_confirmed_at
)
VALUES
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
    '22222222-2222-4222-8222-222222222201',
    'rotavator',
    'Mahindra 575 DI + 6ft Rotavator',
    'Mahindra 575 DI XP Plus',
    47, 'excellent',
    95000, 680000, 120000, 20000,
    true, true, 20.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(70.7931, 22.1489), 4326)::extensions.geography,
    'Shapar', 'Kotda Sangani', 'Rajkot', true, now(), now()
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
    '22222222-2222-4222-8222-222222222201',
    'seed_drill',
    '9-Tyne Multi-Crop Seed Drill',
    'Shaktiman 9-Row',
    45, 'good',
    85000, 600000, 95000, 15000,
    true, true, 20.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(70.7931, 22.1489), 4326)::extensions.geography,
    'Shapar', 'Kotda Sangani', 'Rajkot', true, now(), now()
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
    '22222222-2222-4222-8222-222222222202',
    'tractor',
    'Swaraj 744 FE Heavy Duty Tractor',
    'Swaraj 744 FE',
    48, 'good',
    80000, 580000, NULL, 25000,
    true, false, 25.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(70.7923, 21.9619), 4326)::extensions.geography,
    'Gondal', 'Gondal', 'Rajkot', true, now(), now()
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa04',
    '22222222-2222-4222-8222-222222222202',
    'sprayer',
    'Tractor-Mounted Boom Sprayer 400L',
    'Aspee 400L Boom',
    35, 'excellent',
    60000, 420000, 45000, 10000,
    true, true, 30.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(71.2040, 22.0367), 4326)::extensions.geography,
    'Jasdan', 'Jasdan', 'Rajkot', true, now(), now()
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa05',
    '22222222-2222-4222-8222-222222222202',
    'harvester',
    'Groundnut Digger & Harvester',
    'Khedut Groundnut Digger',
    50, 'good',
    140000, 950000, 180000, 35000,
    true, true, 35.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(70.7923, 21.9619), 4326)::extensions.geography,
    'Gondal', 'Gondal', 'Rajkot', true, now(), now()
  )
ON CONFLICT (id) DO NOTHING;

-- 5. Admin review records for the synthetic demo fixtures only.
-- These decisions are explicit demo data and do not claim real-world identity checks.
INSERT INTO public.trust_verifications (
  user_id, equipment_id, verification_type, evidence_summary, status,
  reviewer_note, reviewed_by, reviewed_at
)
SELECT target.user_id, target.equipment_id, target.verification_type,
       'Synthetic demo fixture; no external identity or physical inspection is represented.',
       'approved', 'Seeded approval for the demo journey only.',
       '44444444-4444-4444-8444-444444444401', now()
FROM (VALUES
  ('22222222-2222-4222-8222-222222222201'::uuid, NULL::uuid, 'owner_profile'::text),
  ('22222222-2222-4222-8222-222222222202'::uuid, NULL::uuid, 'owner_profile'::text),
  ('22222222-2222-4222-8222-222222222201'::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01'::uuid, 'equipment_listing'::text),
  ('22222222-2222-4222-8222-222222222201'::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02'::uuid, 'equipment_listing'::text),
  ('22222222-2222-4222-8222-222222222202'::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03'::uuid, 'equipment_listing'::text),
  ('22222222-2222-4222-8222-222222222201'::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa04'::uuid, 'equipment_listing'::text),
  ('22222222-2222-4222-8222-222222222202'::uuid, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa05'::uuid, 'equipment_listing'::text)
) AS target(user_id, equipment_id, verification_type)
WHERE NOT EXISTS (
  SELECT 1 FROM public.trust_verifications existing
  WHERE existing.user_id = target.user_id
    AND existing.equipment_id IS NOT DISTINCT FROM target.equipment_id
    AND existing.verification_type = target.verification_type
    AND existing.status = 'approved'
);

-- 5. Sample availability block (routine blade service)
INSERT INTO public.availability_blocks (id, equipment_id, time_range, reason, notes)
VALUES (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
  tstzrange('2026-12-20 06:00:00+05:30', '2026-12-20 12:00:00+05:30', '[)'),
  'maintenance',
  'Routine rotavator blade sharpening'
)
ON CONFLICT (id) DO NOTHING;

-- 6. Sample bookings in distinct states (completed, accepted, pending)
INSERT INTO public.bookings (
  id, booking_code, equipment_id, farmer_id, owner_id, idempotency_key,
  time_range, pricing_unit, quantity, delivery_required, work_type, plot_village,
  all_in_price_paise, price_breakdown, settlement_status, status, expires_at, accepted_at, completed_at
)
VALUES
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccc01',
    'KHT-100001',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
    '11111111-1111-4111-8111-111111111101',
    '22222222-2222-4222-8222-222222222201',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
    tstzrange('2026-12-05 08:00:00+05:30', '2026-12-05 11:00:00+05:30', '[)'),
    'hourly', 3.00, true, 'Cotton stubble rotavation', 'Ribda',
    305000,
    '{"pricing_unit":"hourly","unit_rate_paise":95000,"quantity":3,"base_paise":285000,"delivery_required":true,"delivery_fee_paise":20000,"operator_included":true,"fuel_included":true,"all_in_price_paise":305000}'::jsonb,
    'cash_settled', 'completed', '2026-12-04 20:00:00+05:30', '2026-12-04 18:15:00+05:30', '2026-12-05 11:10:00+05:30'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccc02',
    'KHT-100002',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03',
    '11111111-1111-4111-8111-111111111102',
    '22222222-2222-4222-8222-222222222202',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd02',
    tstzrange('2026-12-15 07:00:00+05:30', '2026-12-15 11:00:00+05:30', '[)'),
    'hourly', 4.00, true, 'Winter wheat haulage', 'Atkot',
    345000,
    '{"pricing_unit":"hourly","unit_rate_paise":80000,"quantity":4,"base_paise":320000,"delivery_required":true,"delivery_fee_paise":25000,"operator_included":true,"fuel_included":false,"all_in_price_paise":345000}'::jsonb,
    'unpaid', 'accepted', '2026-12-14 20:00:00+05:30', now(), NULL
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccc03',
    'KHT-100003',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02',
    '11111111-1111-4111-8111-111111111101',
    '22222222-2222-4222-8222-222222222201',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd03',
    tstzrange('2026-12-18 09:00:00+05:30', '2026-12-18 12:00:00+05:30', '[)'),
    'per_acre', 2.50, false, 'Cumin sowing', 'Ribda',
    237500,
    '{"pricing_unit":"per_acre","unit_rate_paise":95000,"quantity":2.5,"base_paise":237500,"delivery_required":false,"delivery_fee_paise":0,"operator_included":true,"fuel_included":true,"all_in_price_paise":237500}'::jsonb,
    'unpaid', 'pending', now() + interval '2 hours', NULL, NULL
  )
ON CONFLICT (id) DO NOTHING;

-- 7. Advance booking_code_seq past seeded KHT-* codes
SELECT setval(
  'public.booking_code_seq',
  GREATEST(
    100000,
    COALESCE(
      (
        SELECT MAX((regexp_match(booking_code, '^KHT-([0-9]+)$'))[1]::bigint)
        FROM public.bookings
      ),
      100000
    )
  ),
  true
);

COMMIT;

