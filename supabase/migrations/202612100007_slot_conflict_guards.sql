-- Keep farmer requests and owner blackouts clear of already locked equipment slots.
-- The equipment row lock serializes request/block creation with booking acceptance.
ALTER TABLE public.bookings
  DROP CONSTRAINT IF EXISTS bookings_no_overlapping_active;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_no_overlapping_active
  EXCLUDE USING gist (equipment_id WITH =, time_range WITH &&)
  WHERE (status IN ('accepted', 'in_progress', 'disputed'));

CREATE OR REPLACE FUNCTION public.guard_booking_slot_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF lower(NEW.time_range) <= now() THEN
    RAISE EXCEPTION 'BOOKING_START_MUST_BE_FUTURE' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.equipment WHERE id = NEW.equipment_id FOR UPDATE;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.equipment_id = NEW.equipment_id
      AND b.status IN ('accepted', 'in_progress', 'disputed')
      AND b.time_range && NEW.time_range
  ) THEN
    RAISE EXCEPTION 'SLOT_ALREADY_BOOKED' USING ERRCODE = '23P01';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.availability_blocks ab
    WHERE ab.equipment_id = NEW.equipment_id
      AND ab.time_range && NEW.time_range
  ) THEN
    RAISE EXCEPTION 'EQUIPMENT_BLOCKED_FOR_WINDOW' USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_bookings_guard_slot_before_insert
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.guard_booking_slot_before_insert();

CREATE OR REPLACE FUNCTION public.guard_availability_block_against_bookings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM 1 FROM public.equipment WHERE id = NEW.equipment_id FOR UPDATE;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
    WHERE b.equipment_id = NEW.equipment_id
      AND b.status IN ('accepted', 'in_progress', 'disputed')
      AND b.time_range && NEW.time_range
  ) THEN
    RAISE EXCEPTION 'AVAILABILITY_BLOCK_CONFLICTS_WITH_BOOKING' USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_availability_blocks_guard_booking_overlap
  BEFORE INSERT OR UPDATE OF equipment_id, time_range ON public.availability_blocks
  FOR EACH ROW EXECUTE FUNCTION public.guard_availability_block_against_bookings();

-- Search must report disputed slots as unavailable too. Keep the installed RPC body
-- and its grants intact while updating the active-state predicate.
DO $$
DECLARE
  v_definition text;
  v_updated_definition text;
BEGIN
  v_definition := pg_get_functiondef(
    'public.search_nearby_equipment(double precision, double precision, numeric, public.equipment_category, tstzrange)'::regprocedure
  );
  v_updated_definition := replace(
    v_definition,
    'b.status IN (''accepted'', ''in_progress'')',
    'b.status IN (''accepted'', ''in_progress'', ''disputed'')'
  );
  IF v_updated_definition = v_definition THEN
    RAISE EXCEPTION 'Could not update search_nearby_equipment active status predicate';
  END IF;
  EXECUTE v_updated_definition;
END;
$$;
