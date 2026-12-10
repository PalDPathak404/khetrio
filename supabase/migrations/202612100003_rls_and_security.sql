-- Migration 0003: Row-Level Security, contact privacy gate, and privilege escalation guards

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Prevent non-admins from escalating role to coordinator/admin or forging verification timestamps
CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_caller_is_admin boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    -- Allow postgres/service-role migrations & seed scripts outside user JWT context
    RETURN NEW;
  END IF;

  v_caller_is_admin := public.is_admin();

  IF NOT v_caller_is_admin THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      IF NEW.role NOT IN ('farmer', 'owner') THEN
        RAISE EXCEPTION 'PRIVILEGE_ESCALATION: Only admins may assign role %', NEW.role
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF NEW.phone_verified_at IS DISTINCT FROM OLD.phone_verified_at
       OR NEW.owner_verified_at IS DISTINCT FROM OLD.owner_verified_at THEN
      RAISE EXCEPTION 'PRIVILEGE_ESCALATION: Verification timestamps are admin-managed'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_guard_privileged
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileged_fields();

-- Prevent non-admins from forging equipment_verified_at
CREATE OR REPLACE FUNCTION public.guard_equipment_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() AND NEW.equipment_verified_at IS DISTINCT FROM OLD.equipment_verified_at THEN
    RAISE EXCEPTION 'PRIVILEGE_ESCALATION: equipment_verified_at is admin-managed'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_equipment_guard_verification
  BEFORE UPDATE ON public.equipment
  FOR EACH ROW EXECUTE FUNCTION public.guard_equipment_verification();

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.private_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY profiles_select_authenticated
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY profiles_insert_self
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND role IN ('farmer', 'owner')
    AND phone_verified_at IS NULL
    AND owner_verified_at IS NULL
  );

CREATE POLICY profiles_update_self_or_admin
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

-- private_contacts (strictly gated until booking reaches accepted/in_progress/completed)
CREATE POLICY private_contacts_select_gated
  ON public.private_contacts FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.bookings b
      WHERE b.status IN ('accepted', 'in_progress', 'completed')
        AND (
          (b.farmer_id = auth.uid() AND b.owner_id = private_contacts.user_id)
          OR (b.owner_id = auth.uid() AND b.farmer_id = private_contacts.user_id)
        )
    )
  );

CREATE POLICY private_contacts_insert_self
  ON public.private_contacts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY private_contacts_update_self
  ON public.private_contacts FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- equipment
CREATE POLICY equipment_select_active_or_owner
  ON public.equipment FOR SELECT
  TO authenticated
  USING (is_active = true OR owner_id = auth.uid() OR public.is_admin());

CREATE POLICY equipment_insert_owner
  ON public.equipment FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid() AND equipment_verified_at IS NULL);

CREATE POLICY equipment_update_owner_or_admin
  ON public.equipment FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY equipment_delete_owner_or_admin
  ON public.equipment FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin());

-- equipment_images
CREATE POLICY equipment_images_select_visible
  ON public.equipment_images FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = equipment_images.equipment_id
        AND (e.is_active = true OR e.owner_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY equipment_images_manage_owner
  ON public.equipment_images FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = equipment_images.equipment_id
        AND (e.owner_id = auth.uid() OR public.is_admin())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = equipment_images.equipment_id
        AND (e.owner_id = auth.uid() OR public.is_admin())
    )
  );

-- availability_blocks
CREATE POLICY availability_blocks_select_visible
  ON public.availability_blocks FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = availability_blocks.equipment_id
        AND (e.is_active = true OR e.owner_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY availability_blocks_manage_owner
  ON public.availability_blocks FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = availability_blocks.equipment_id
        AND (e.owner_id = auth.uid() OR public.is_admin())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = availability_blocks.equipment_id
        AND (e.owner_id = auth.uid() OR public.is_admin())
    )
  );

-- bookings: read-only for participants/coordinators/admins; all writes via SECURITY DEFINER RPCs
CREATE POLICY bookings_select_participants
  ON public.bookings FOR SELECT
  TO authenticated
  USING (
    farmer_id = auth.uid()
    OR owner_id = auth.uid()
    OR created_by_coordinator_id = auth.uid()
    OR public.is_admin()
  );

-- booking_status_history: read-only for participants/admins
CREATE POLICY booking_history_select_participants
  ON public.booking_status_history FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_status_history.booking_id
        AND (
          b.farmer_id = auth.uid()
          OR b.owner_id = auth.uid()
          OR b.created_by_coordinator_id = auth.uid()
          OR public.is_admin()
        )
    )
  );

-- reviews
CREATE POLICY reviews_select_authenticated
  ON public.reviews FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY reviews_insert_completed_participant
  ON public.reviews FOR INSERT
  TO authenticated
  WITH CHECK (
    reviewer_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = reviews.booking_id
        AND b.status = 'completed'
        AND (
          (b.farmer_id = auth.uid() AND b.owner_id = reviews.reviewee_id)
          OR (b.owner_id = auth.uid() AND b.farmer_id = reviews.reviewee_id)
        )
    )
  );

-- reports
CREATE POLICY reports_select_own_or_admin
  ON public.reports FOR SELECT
  TO authenticated
  USING (reporter_id = auth.uid() OR public.is_admin());

CREATE POLICY reports_insert_authenticated
  ON public.reports FOR INSERT
  TO authenticated
  WITH CHECK (reporter_id = auth.uid());

