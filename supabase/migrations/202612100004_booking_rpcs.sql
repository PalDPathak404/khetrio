-- Migration 0004: Hardened SECURITY DEFINER booking RPCs and PostGIS radius search

CREATE OR REPLACE FUNCTION public.create_booking_request(
  p_equipment_id uuid,
  p_idempotency_key uuid,
  p_time_range tstzrange,
  p_pricing_unit public.pricing_unit,
  p_quantity numeric,
  p_delivery_required boolean,
  p_work_type text,
  p_plot_village text,
  p_plot_lat double precision DEFAULT NULL,
  p_plot_lng double precision DEFAULT NULL,
  p_farmer_notes text DEFAULT NULL,
  p_farmer_id uuid DEFAULT NULL
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_caller_role public.user_role;
  v_effective_farmer_id uuid;
  v_coordinator_id uuid := NULL;
  v_existing public.bookings;
  v_equipment public.equipment;
  v_unit_rate_paise bigint;
  v_base_paise bigint;
  v_delivery_paise bigint;
  v_all_in_paise bigint;
  v_breakdown jsonb;
  v_plot_location extensions.geography(Point, 4326) := NULL;
  v_booking public.bookings;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '28000';
  END IF;

  SELECT role INTO v_caller_role FROM public.profiles WHERE id = v_caller_id;
  IF v_caller_role IS NULL THEN
    RAISE EXCEPTION 'PROFILE_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF p_farmer_id IS NOT NULL AND p_farmer_id <> v_caller_id THEN
    IF v_caller_role NOT IN ('coordinator', 'admin') THEN
      RAISE EXCEPTION 'UNAUTHORIZED_ASSISTED_BOOKING' USING ERRCODE = '42501';
    END IF;
    v_effective_farmer_id := p_farmer_id;
    v_coordinator_id := v_caller_id;
  ELSE
    v_effective_farmer_id := v_caller_id;
  END IF;

  -- Idempotency check before any insert
  SELECT * INTO v_existing
  FROM public.bookings
  WHERE farmer_id = v_effective_farmer_id
    AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  IF p_time_range IS NULL OR isempty(p_time_range) OR lower(p_time_range) >= upper(p_time_range) THEN
    RAISE EXCEPTION 'INVALID_TIME_RANGE' USING ERRCODE = '22023';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'INVALID_QUANTITY' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_equipment
  FROM public.equipment
  WHERE id = p_equipment_id
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EQUIPMENT_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;

  IF v_equipment.owner_id = v_effective_farmer_id THEN
    RAISE EXCEPTION 'SELF_BOOKING_NOT_ALLOWED' USING ERRCODE = '22023';
  END IF;

  v_unit_rate_paise := CASE p_pricing_unit
    WHEN 'hourly' THEN v_equipment.hourly_rate_paise
    WHEN 'daily' THEN v_equipment.daily_rate_paise
    WHEN 'per_acre' THEN v_equipment.per_acre_rate_paise
  END;

  IF v_unit_rate_paise IS NULL OR v_unit_rate_paise <= 0 THEN
    RAISE EXCEPTION 'PRICING_UNIT_NOT_SUPPORTED' USING ERRCODE = '22023';
  END IF;

  v_base_paise := round(v_unit_rate_paise * p_quantity)::bigint;
  v_delivery_paise := CASE WHEN COALESCE(p_delivery_required, false) THEN v_equipment.delivery_fee_paise ELSE 0 END;
  v_all_in_paise := v_base_paise + v_delivery_paise;

  v_breakdown := jsonb_build_object(
    'pricing_unit', p_pricing_unit,
    'unit_rate_paise', v_unit_rate_paise,
    'quantity', p_quantity,
    'base_paise', v_base_paise,
    'delivery_required', COALESCE(p_delivery_required, false),
    'delivery_fee_paise', v_delivery_paise,
    'operator_included', v_equipment.operator_included,
    'fuel_included', v_equipment.fuel_included,
    'all_in_price_paise', v_all_in_paise
  );

  IF p_plot_lat IS NOT NULL AND p_plot_lng IS NOT NULL THEN
    v_plot_location := extensions.ST_SetSRID(extensions.ST_MakePoint(p_plot_lng, p_plot_lat), 4326)::extensions.geography;
  END IF;

  INSERT INTO public.bookings (
    equipment_id,
    farmer_id,
    owner_id,
    created_by_coordinator_id,
    idempotency_key,
    time_range,
    pricing_unit,
    quantity,
    delivery_required,
    work_type,
    plot_village,
    plot_location,
    farmer_notes,
    all_in_price_paise,
    price_breakdown,
    status,
    expires_at
  )
  VALUES (
    v_equipment.id,
    v_effective_farmer_id,
    v_equipment.owner_id,
    v_coordinator_id,
    p_idempotency_key,
    p_time_range,
    p_pricing_unit,
    p_quantity,
    COALESCE(p_delivery_required, false),
    trim(p_work_type),
    trim(p_plot_village),
    v_plot_location,
    p_farmer_notes,
    v_all_in_paise,
    v_breakdown,
    'pending',
    now() + interval '2 hours'
  )
  RETURNING * INTO v_booking;

  INSERT INTO public.booking_status_history (booking_id, from_status, to_status, changed_by, reason)
  VALUES (v_booking.id, NULL, 'pending', v_caller_id, 'Booking request created');

  RETURN v_booking;
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_booking(p_booking_id uuid)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_booking public.bookings;
  v_equipment public.equipment;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '28000';
  END IF;

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_equipment
  FROM public.equipment
  WHERE id = v_booking.equipment_id
  FOR UPDATE;

  IF v_booking.owner_id <> v_caller_id THEN
    RAISE EXCEPTION 'ONLY_OWNER_CAN_ACCEPT' USING ERRCODE = '42501';
  END IF;

  IF v_booking.status <> 'pending' THEN
    RAISE EXCEPTION 'INVALID_STATE_FOR_ACCEPT: current status is %', v_booking.status
      USING ERRCODE = '22023';
  END IF;

  IF v_booking.expires_at <= now() THEN
    RAISE EXCEPTION 'BOOKING_REQUEST_EXPIRED' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.availability_blocks ab
    WHERE ab.equipment_id = v_booking.equipment_id
      AND ab.time_range && v_booking.time_range
  ) THEN
    RAISE EXCEPTION 'EQUIPMENT_BLOCKED_FOR_WINDOW' USING ERRCODE = '23P01';
  END IF;

  BEGIN
    UPDATE public.bookings
    SET status = 'accepted',
        accepted_at = now()
    WHERE id = v_booking.id
    RETURNING * INTO v_booking;
  EXCEPTION
    WHEN exclusion_violation THEN
      RAISE EXCEPTION 'SLOT_ALREADY_BOOKED' USING ERRCODE = '23P01';
  END;

  INSERT INTO public.booking_status_history (booking_id, from_status, to_status, changed_by, reason)
  VALUES (v_booking.id, 'pending', 'accepted', v_caller_id, 'Owner accepted booking');

  RETURN v_booking;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_booking_status(
  p_booking_id uuid,
  p_next_status public.booking_status,
  p_reason text DEFAULT NULL
)
RETURNS public.bookings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_is_admin boolean;
  v_booking public.bookings;
  v_prev_status public.booking_status;
  v_allowed boolean := false;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE = '28000';
  END IF;

  v_is_admin := public.is_admin();

  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOOKING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  v_prev_status := v_booking.status;

  IF v_prev_status = 'pending' THEN
    IF p_next_status = 'rejected' AND (v_caller_id = v_booking.owner_id OR v_is_admin) THEN
      v_allowed := true;
    ELSIF p_next_status = 'cancelled_by_farmer' AND (v_caller_id = v_booking.farmer_id OR v_caller_id = v_booking.created_by_coordinator_id OR v_is_admin) THEN
      v_allowed := true;
    ELSIF p_next_status = 'expired' AND (v_is_admin OR v_booking.expires_at <= now()) THEN
      v_allowed := true;
    END IF;
  ELSIF v_prev_status = 'accepted' THEN
    IF p_next_status = 'in_progress' AND (v_caller_id = v_booking.owner_id OR v_is_admin) THEN
      v_allowed := true;
    ELSIF p_next_status = 'cancelled_by_farmer' AND (v_caller_id = v_booking.farmer_id OR v_is_admin) THEN
      v_allowed := true;
    ELSIF p_next_status = 'cancelled_by_owner' AND (v_caller_id = v_booking.owner_id OR v_is_admin) THEN
      v_allowed := true;
    END IF;
  ELSIF v_prev_status = 'in_progress' THEN
    IF p_next_status = 'completed' AND (v_caller_id = v_booking.owner_id OR v_caller_id = v_booking.farmer_id OR v_is_admin) THEN
      v_allowed := true;
    ELSIF p_next_status = 'disputed' AND (v_caller_id = v_booking.farmer_id OR v_caller_id = v_booking.owner_id OR v_is_admin) THEN
      v_allowed := true;
    END IF;
  END IF;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION: % -> % by caller %', v_prev_status, p_next_status, v_caller_id
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.bookings
  SET status = p_next_status,
      completed_at = CASE WHEN p_next_status = 'completed' THEN now() ELSE completed_at END,
      cancelled_at = CASE WHEN p_next_status IN ('cancelled_by_farmer', 'cancelled_by_owner', 'rejected') THEN now() ELSE cancelled_at END,
      cancellation_reason = COALESCE(p_reason, cancellation_reason)
  WHERE id = v_booking.id
  RETURNING * INTO v_booking;

  INSERT INTO public.booking_status_history (booking_id, from_status, to_status, changed_by, reason)
  VALUES (v_booking.id, v_prev_status, p_next_status, v_caller_id, p_reason);

  RETURN v_booking;
END;
$$;

CREATE OR REPLACE FUNCTION public.search_nearby_equipment(
  p_lat double precision,
  p_lng double precision,
  p_radius_km numeric DEFAULT 15,
  p_category public.equipment_category DEFAULT NULL,
  p_requested_range tstzrange DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  owner_id uuid,
  category public.equipment_category,
  title text,
  brand_model text,
  horsepower integer,
  condition public.equipment_condition,
  hourly_rate_paise bigint,
  daily_rate_paise bigint,
  per_acre_rate_paise bigint,
  delivery_fee_paise bigint,
  operator_included boolean,
  fuel_included boolean,
  service_radius_km numeric,
  village text,
  taluka text,
  district text,
  equipment_verified_at timestamptz,
  availability_confirmed_at timestamptz,
  distance_km double precision,
  is_available_for_window boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  WITH origin AS (
    SELECT extensions.ST_SetSRID(extensions.ST_MakePoint(p_lng, p_lat), 4326)::extensions.geography AS pt
  )
  SELECT
    e.id,
    e.owner_id,
    e.category,
    e.title,
    e.brand_model,
    e.horsepower,
    e.condition,
    e.hourly_rate_paise,
    e.daily_rate_paise,
    e.per_acre_rate_paise,
    e.delivery_fee_paise,
    e.operator_included,
    e.fuel_included,
    e.service_radius_km,
    e.village,
    e.taluka,
    e.district,
    e.equipment_verified_at,
    e.availability_confirmed_at,
    (extensions.ST_Distance(e.location, o.pt) / 1000.0) AS distance_km,
    CASE
      WHEN p_requested_range IS NULL THEN true
      ELSE (
        NOT EXISTS (
          SELECT 1 FROM public.bookings b
          WHERE b.equipment_id = e.id
            AND b.status IN ('accepted', 'in_progress')
            AND b.time_range && p_requested_range
        )
        AND NOT EXISTS (
          SELECT 1 FROM public.availability_blocks ab
          WHERE ab.equipment_id = e.id
            AND ab.time_range && p_requested_range
        )
      )
    END AS is_available_for_window
  FROM public.equipment e
  CROSS JOIN origin o
  WHERE e.is_active = true
    AND (p_category IS NULL OR e.category = p_category)
    AND extensions.ST_DWithin(e.location, o.pt, (p_radius_km * 1000.0)::double precision)
  ORDER BY is_available_for_window DESC, distance_km ASC;
$$;

REVOKE ALL ON FUNCTION public.create_booking_request(
  uuid, uuid, tstzrange, public.pricing_unit, numeric, boolean, text, text, double precision, double precision, text, uuid
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_booking_request(
  uuid, uuid, tstzrange, public.pricing_unit, numeric, boolean, text, text, double precision, double precision, text, uuid
) TO authenticated;

REVOKE ALL ON FUNCTION public.accept_booking(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_booking(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.transition_booking_status(uuid, public.booking_status, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transition_booking_status(uuid, public.booking_status, text) TO authenticated;

REVOKE ALL ON FUNCTION public.search_nearby_equipment(double precision, double precision, numeric, public.equipment_category, tstzrange) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_nearby_equipment(double precision, double precision, numeric, public.equipment_category, tstzrange) TO authenticated;

