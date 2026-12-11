-- Pan-India Expansion Seed Migration
-- Adds realistic agricultural machinery owners and verified listings across
-- Maharashtra (Pune/Baramati, Nashik/Niphad, Nagpur/Wardha), Madhya Pradesh (Indore/Dewas),
-- Punjab (Ludhiana/Khanna), Haryana (Karnal), Rajasthan (Jaipur/Chomu),
-- Tamil Nadu (Coimbatore/Pollachi), and Gujarat (Vadodara/Padra).
-- 100% idempotent — safe to run in Supabase SQL Editor at any time.

BEGIN;

-- Update default state for new profiles from 'Gujarat' to 'India'
ALTER TABLE public.profiles ALTER COLUMN state SET DEFAULT 'India';

-- 1. Seed pan-India demo equipment owners (synthetic demo auth.users)
INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  ('22222222-2222-4222-8222-222222222203', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'suresh.pune@demo.khetrio.in',    '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('22222222-2222-4222-8222-222222222204', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rajesh.indore@demo.khetrio.in',  '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('22222222-2222-4222-8222-222222222205', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'gurpreet.punjab@demo.khetrio.in','$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('22222222-2222-4222-8222-222222222206', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'senthil.tn@demo.khetrio.in',     '$2a$10$demohashdemohashdemohashdemohashdemohashdemohashdemo', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
ON CONFLICT (id) DO NOTHING;

-- 2. Owner profiles across India
INSERT INTO public.profiles (
  id, role, full_name, village, taluka, district, state, location,
  preferred_language, phone_verified_at, owner_verified_at, availability_confirmed_at
)
VALUES
  ('22222222-2222-4222-8222-222222222203', 'owner', 'Suresh Deshmukh',  'Baramati', 'Baramati', 'Pune',       'Maharashtra',    extensions.ST_SetSRID(extensions.ST_MakePoint(74.5777, 18.1517), 4326)::extensions.geography, 'en', now(), now(), now()),
  ('22222222-2222-4222-8222-222222222204', 'owner', 'Rajesh Patidar',   'Dewas',    'Dewas',    'Indore',     'Madhya Pradesh', extensions.ST_SetSRID(extensions.ST_MakePoint(76.0534, 22.9676), 4326)::extensions.geography, 'hi', now(), now(), now()),
  ('22222222-2222-4222-8222-222222222205', 'owner', 'Gurpreet Gill',    'Khanna',   'Khanna',   'Ludhiana',   'Punjab',         extensions.ST_SetSRID(extensions.ST_MakePoint(76.2170, 30.7071), 4326)::extensions.geography, 'en', now(), now(), now()),
  ('22222222-2222-4222-8222-222222222206', 'owner', 'Senthil Murugan',  'Pollachi', 'Pollachi', 'Coimbatore', 'Tamil Nadu',     extensions.ST_SetSRID(extensions.ST_MakePoint(77.0087, 10.6589), 4326)::extensions.geography, 'en', now(), now(), now())
ON CONFLICT (id) DO NOTHING;

-- 3. Private contacts for new owners
INSERT INTO public.private_contacts (user_id, phone_e164, whatsapp_e164, upi_id)
VALUES
  ('22222222-2222-4222-8222-222222222203', '+919800000203', '+919800000203', 'suresh.demo@okaxis'),
  ('22222222-2222-4222-8222-222222222204', '+919800000204', '+919800000204', 'rajesh.demo@oksbi'),
  ('22222222-2222-4222-8222-222222222205', '+919800000205', '+919800000205', 'gurpreet.demo@okhdfc'),
  ('22222222-2222-4222-8222-222222222206', '+919800000206', '+919800000206', 'senthil.demo@okicici')
ON CONFLICT (user_id) DO NOTHING;

-- 4. Realistic Pan-India equipment listings
INSERT INTO public.equipment (
  id, owner_id, category, title, brand_model, horsepower, condition,
  hourly_rate_paise, daily_rate_paise, per_acre_rate_paise, delivery_fee_paise,
  operator_included, fuel_included, service_radius_km, location,
  village, taluka, district, is_active, equipment_verified_at, availability_confirmed_at
)
VALUES
  -- Pune / Baramati, Maharashtra
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa06',
    '22222222-2222-4222-8222-222222222203',
    'rotavator',
    'John Deere 5050 D + 7ft Shaktiman Rotavator',
    'John Deere 5050 D',
    50, 'excellent',
    105000, 740000, 130000, 20000,
    true, true, 30.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(74.5777, 18.1517), 4326)::extensions.geography,
    'Baramati', 'Baramati', 'Pune', true, now(), now()
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa15',
    '22222222-2222-4222-8222-222222222203',
    'tractor',
    'Mahindra Arjun Novo 605 DI-i Sugarcane Tractor',
    'Mahindra Arjun Novo 605',
    57, 'excellent',
    98000, 690000, NULL, 22000,
    true, true, 35.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(73.8567, 18.5204), 4326)::extensions.geography,
    'Haveli', 'Haveli', 'Pune', true, now(), now()
  ),
  -- Nashik / Niphad, Maharashtra
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa07',
    '22222222-2222-4222-8222-222222222203',
    'sprayer',
    'Orchard Air-Blast Vineyard Sprayer 600L',
    'Mitra Cyclone 600L',
    35, 'excellent',
    70000, 490000, 65000, 15000,
    true, true, 30.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(74.1069, 20.0757), 4326)::extensions.geography,
    'Niphad', 'Niphad', 'Nashik', true, now(), now()
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa16',
    '22222222-2222-4222-8222-222222222203',
    'cultivator',
    'Compact Vineyard Tractor + 7-Tyne Cultivator',
    'Mahindra Jivo 245 DI 4WD',
    24, 'good',
    65000, 460000, 75000, 12000,
    true, true, 25.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(73.9985, 19.8453), 4326)::extensions.geography,
    'Sinnar', 'Sinnar', 'Nashik', true, now(), now()
  ),
  -- Indore / Dewas, Madhya Pradesh
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa08',
    '22222222-2222-4222-8222-222222222204',
    'seed_drill',
    'Soybean & Wheat Zero-Till Seed Cum Fertilizer Drill',
    'Fieldking 11-Tyne',
    50, 'excellent',
    90000, 620000, 105000, 20000,
    true, true, 35.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(76.0534, 22.9676), 4326)::extensions.geography,
    'Dewas', 'Dewas', 'Indore Belt', true, now(), now()
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa17',
    '22222222-2222-4222-8222-222222222204',
    'harvester',
    'Kartar 4000 Soybean & Wheat Combine Harvester',
    'Kartar 4000 Deluxe',
    101, 'excellent',
    210000, 1480000, 220000, 40000,
    true, true, 45.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(75.8577, 22.7196), 4326)::extensions.geography,
    'Sanwer', 'Indore', 'Indore', true, now(), now()
  ),
  -- Ludhiana / Khanna, Punjab
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa09',
    '22222222-2222-4222-8222-222222222205',
    'harvester',
    'Claas Crop Tiger 40 Multi-Crop Combine Harvester',
    'Claas Crop Tiger 40',
    76, 'excellent',
    220000, 1550000, 240000, 45000,
    true, true, 40.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(76.2170, 30.7071), 4326)::extensions.geography,
    'Khanna', 'Khanna', 'Ludhiana', true, now(), now()
  ),
  -- Karnal, Haryana
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa10',
    '22222222-2222-4222-8222-222222222205',
    'laser_leveler',
    'Precision Laser Land Leveler + 55HP 4WD Tractor',
    'Trimble + New Holland 3630',
    55, 'excellent',
    115000, 820000, 150000, 25000,
    true, true, 35.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(76.9905, 29.6857), 4326)::extensions.geography,
    'Karnal', 'Karnal', 'Karnal', true, now(), now()
  ),
  -- Nagpur / Wardha, Maharashtra
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa11',
    '22222222-2222-4222-8222-222222222204',
    'plough',
    'Hydraulic Reversible 2-MB Plough + Sonalika DI 750',
    'Sonalika DI 750 III + Lemken',
    55, 'good',
    98000, 700000, 135000, 20000,
    true, true, 30.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(78.6022, 20.7453), 4326)::extensions.geography,
    'Wardha', 'Wardha', 'Nagpur Belt', true, now(), now()
  ),
  -- Jaipur / Chomu, Rajasthan
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa12',
    '22222222-2222-4222-8222-222222222205',
    'thresher',
    'High-Output Mustard & Wheat Multi-Crop Thresher',
    'Vishwakarma Tokri Thresher',
    45, 'good',
    85000, 590000, 110000, 18000,
    true, false, 30.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(75.7210, 27.1670), 4326)::extensions.geography,
    'Chomu', 'Chomu', 'Jaipur', true, now(), now()
  ),
  -- Coimbatore / Pollachi, Tamil Nadu
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa13',
    '22222222-2222-4222-8222-222222222206',
    'tractor',
    'Kubota MU4501 4WD Coconut & Paddy Farm Tractor',
    'Kubota MU4501 4WD',
    45, 'excellent',
    88000, 620000, NULL, 15000,
    true, true, 30.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(77.0087, 10.6589), 4326)::extensions.geography,
    'Pollachi', 'Pollachi', 'Coimbatore', true, now(), now()
  ),
  -- Vadodara / Padra, Gujarat
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa14',
    '22222222-2222-4222-8222-222222222201',
    'cultivator',
    'Heavy 9-Tyne Spring Loaded Cultivator + Massey 241',
    'Massey Ferguson 241 DI',
    42, 'good',
    72000, 510000, 85000, 12000,
    true, true, 25.00,
    extensions.ST_SetSRID(extensions.ST_MakePoint(73.0853, 22.2389), 4326)::extensions.geography,
    'Padra', 'Padra', 'Vadodara', true, now(), now()
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
