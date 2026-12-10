-- Migration 0009: Saved equipment bookmarks and booking-driven in-app notifications
-- Note: 0007 and 0008 already exist (slot_conflict_guards, trust_verification_audit).

CREATE TABLE IF NOT EXISTS public.saved_equipment (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  equipment_id uuid NOT NULL REFERENCES public.equipment(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, equipment_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_equipment_user
  ON public.saved_equipment (user_id, created_at DESC);

ALTER TABLE public.saved_equipment ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saved_equipment_select_own ON public.saved_equipment;
CREATE POLICY saved_equipment_select_own
  ON public.saved_equipment FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS saved_equipment_insert_own ON public.saved_equipment;
CREATE POLICY saved_equipment_insert_own
  ON public.saved_equipment FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = equipment_id AND (e.is_active = true OR e.owner_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS saved_equipment_delete_own ON public.saved_equipment;
CREATE POLICY saved_equipment_delete_own
  ON public.saved_equipment FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  body text NOT NULL CHECK (char_length(trim(body)) >= 2),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
  ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Trigger: prevent users from mutating immutable notification fields (only is_read is user-editable)
CREATE OR REPLACE FUNCTION public.guard_notification_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.booking_id IS DISTINCT FROM OLD.booking_id
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.body IS DISTINCT FROM OLD.body THEN
      RAISE EXCEPTION 'NOTIFICATION_FIELDS_IMMUTABLE' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_guard_update ON public.notifications;
CREATE TRIGGER trg_notifications_guard_update
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_notification_update();

-- Trigger: generate counterparty notifications on booking insert and status changes
CREATE OR REPLACE FUNCTION public.notify_booking_counterparty()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_equipment_title text;
  v_recipient uuid;
  v_title text;
  v_body text;
BEGIN
  SELECT title INTO v_equipment_title
  FROM public.equipment
  WHERE id = NEW.equipment_id;

  v_equipment_title := COALESCE(v_equipment_title, NEW.work_type);

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notifications (user_id, booking_id, title, body)
    VALUES (
      NEW.owner_id,
      NEW.id,
      'New booking request (' || NEW.booking_code || ')',
      v_equipment_title || ' requested for ' || NEW.work_type || ' in ' || NEW.plot_village || '.'
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    CASE NEW.status
      WHEN 'accepted' THEN
        v_recipient := NEW.farmer_id;
        v_title := 'Booking accepted (' || NEW.booking_code || ')';
        v_body := v_equipment_title || ' is confirmed. Owner contact and Rental Pass are now unlocked.';
      WHEN 'rejected' THEN
        v_recipient := NEW.farmer_id;
        v_title := 'Booking declined (' || NEW.booking_code || ')';
        v_body := v_equipment_title || ' was declined. View nearby verified rescue alternatives in My Bookings.';
      WHEN 'in_progress' THEN
        v_recipient := NEW.farmer_id;
        v_title := 'Work started (' || NEW.booking_code || ')';
        v_body := v_equipment_title || ' is now marked in progress for ' || NEW.plot_village || '.';
      WHEN 'completed' THEN
        v_recipient := NEW.farmer_id;
        v_title := 'Work completed (' || NEW.booking_code || ')';
        v_body := v_equipment_title || ' work is completed. Share your 1-5 star review to strengthen village trust.';
      WHEN 'cancelled_by_owner' THEN
        v_recipient := NEW.farmer_id;
        v_title := 'Owner cancelled (' || NEW.booking_code || ')';
        v_body := v_equipment_title || ' was cancelled by the owner. Rescue Booking alternatives are ready.';
      WHEN 'cancelled_by_farmer' THEN
        v_recipient := NEW.owner_id;
        v_title := 'Farmer cancelled (' || NEW.booking_code || ')';
        v_body := 'Booking ' || NEW.booking_code || ' for ' || v_equipment_title || ' was cancelled by the farmer.';
      WHEN 'disputed' THEN
        v_recipient := CASE WHEN auth.uid() = NEW.farmer_id THEN NEW.owner_id ELSE NEW.farmer_id END;
        v_title := 'Dispute raised (' || NEW.booking_code || ')';
        v_body := 'A dispute was opened on ' || NEW.booking_code || ' for ' || v_equipment_title || '.';
      ELSE
        RETURN NEW;
    END CASE;

    IF v_recipient IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, booking_id, title, body)
      VALUES (v_recipient, NEW.id, v_title, v_body);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_notify_counterparty ON public.bookings;
CREATE TRIGGER trg_bookings_notify_counterparty
  AFTER INSERT OR UPDATE OF status ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.notify_booking_counterparty();
