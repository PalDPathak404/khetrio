-- Migration 0002: Core relational & PostGIS tables, indexes, and exclusion constraints

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'farmer',
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  village text,
  taluka text,
  district text,
  state text NOT NULL DEFAULT 'Gujarat',
  location extensions.geography(Point, 4326),
  preferred_language public.preferred_lang NOT NULL DEFAULT 'gu',
  phone_verified_at timestamptz,
  owner_verified_at timestamptz,
  availability_confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_location ON public.profiles USING gist (location);
CREATE INDEX idx_profiles_role ON public.profiles (role);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Strictly separated contact details; never stored on profiles
CREATE TABLE public.private_contacts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp_e164 text CHECK (whatsapp_e164 IS NULL OR whatsapp_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  upi_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_private_contacts_updated_at
  BEFORE UPDATE ON public.private_contacts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.equipment (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category public.equipment_category NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 3),
  brand_model text NOT NULL CHECK (char_length(trim(brand_model)) >= 2),
  horsepower integer CHECK (horsepower IS NULL OR horsepower BETWEEN 5 AND 250),
  condition public.equipment_condition NOT NULL DEFAULT 'good',
  hourly_rate_paise bigint CHECK (hourly_rate_paise IS NULL OR hourly_rate_paise >= 0),
  daily_rate_paise bigint CHECK (daily_rate_paise IS NULL OR daily_rate_paise >= 0),
  per_acre_rate_paise bigint CHECK (per_acre_rate_paise IS NULL OR per_acre_rate_paise >= 0),
  delivery_fee_paise bigint NOT NULL DEFAULT 0 CHECK (delivery_fee_paise >= 0),
  operator_included boolean NOT NULL DEFAULT true,
  fuel_included boolean NOT NULL DEFAULT true,
  service_radius_km numeric(5,2) NOT NULL DEFAULT 15.00 CHECK (service_radius_km > 0 AND service_radius_km <= 150),
  location extensions.geography(Point, 4326) NOT NULL,
  village text NOT NULL,
  taluka text NOT NULL,
  district text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  equipment_verified_at timestamptz,
  availability_confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT equipment_has_positive_rate CHECK (
    COALESCE(hourly_rate_paise, 0) > 0
    OR COALESCE(daily_rate_paise, 0) > 0
    OR COALESCE(per_acre_rate_paise, 0) > 0
  )
);

CREATE INDEX idx_equipment_location ON public.equipment USING gist (location);
CREATE INDEX idx_equipment_owner ON public.equipment (owner_id);
CREATE INDEX idx_equipment_category_active ON public.equipment (category, is_active);

CREATE TRIGGER trg_equipment_updated_at
  BEFORE UPDATE ON public.equipment
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.equipment_images (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_equipment_images_equipment ON public.equipment_images (equipment_id, sort_order);

CREATE TABLE public.availability_blocks (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  time_range tstzrange NOT NULL CHECK (lower(time_range) < upper(time_range)),
  reason public.block_reason NOT NULL DEFAULT 'maintenance',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_availability_blocks_gist ON public.availability_blocks USING gist (equipment_id, time_range);

CREATE SEQUENCE public.booking_code_seq START 100001;

CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  booking_code text NOT NULL UNIQUE DEFAULT ('KHT-' || nextval('public.booking_code_seq')::text),
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE RESTRICT,
  farmer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_by_coordinator_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  idempotency_key uuid NOT NULL,
  time_range tstzrange NOT NULL CHECK (lower(time_range) < upper(time_range)),
  pricing_unit public.pricing_unit NOT NULL,
  quantity numeric(10,2) NOT NULL CHECK (quantity > 0),
  delivery_required boolean NOT NULL DEFAULT false,
  work_type text NOT NULL CHECK (char_length(trim(work_type)) >= 2),
  plot_village text NOT NULL,
  plot_location extensions.geography(Point, 4326),
  farmer_notes text,
  all_in_price_paise bigint NOT NULL CHECK (all_in_price_paise >= 0),
  price_breakdown jsonb NOT NULL,
  settlement_status public.settlement_status NOT NULL DEFAULT 'unpaid',
  status public.booking_status NOT NULL DEFAULT 'pending',
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bookings_farmer_idempotency_unique UNIQUE (farmer_id, idempotency_key),
  CONSTRAINT bookings_no_overlapping_active EXCLUDE USING gist (
    equipment_id WITH =,
    time_range WITH &&
  ) WHERE (status IN ('accepted', 'in_progress'))
);

CREATE INDEX idx_bookings_farmer ON public.bookings (farmer_id, created_at DESC);
CREATE INDEX idx_bookings_owner ON public.bookings (owner_id, status, created_at DESC);
CREATE INDEX idx_bookings_equipment ON public.bookings (equipment_id, status);

CREATE TRIGGER trg_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.booking_status_history (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  from_status public.booking_status,
  to_status public.booking_status NOT NULL,
  changed_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_booking_history_booking ON public.booking_status_history (booking_id, created_at ASC);

CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reviewee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  condition_rating smallint CHECK (condition_rating IS NULL OR condition_rating BETWEEN 1 AND 5),
  on_time boolean,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reviews_one_per_party_per_booking UNIQUE (booking_id, reviewer_id),
  CONSTRAINT reviews_no_self_review CHECK (reviewer_id <> reviewee_id)
);

CREATE INDEX idx_reviews_reviewee ON public.reviews (reviewee_id, created_at DESC);

CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  equipment_id uuid REFERENCES public.equipment(id) ON DELETE SET NULL,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason_code text NOT NULL CHECK (char_length(trim(reason_code)) >= 2),
  details text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_has_target CHECK (booking_id IS NOT NULL OR equipment_id IS NOT NULL)
);

CREATE INDEX idx_reports_status ON public.reports (status, created_at DESC);

