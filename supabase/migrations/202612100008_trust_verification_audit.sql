-- Auditable admin decisions back owner/listing verification indicators.
CREATE TABLE public.trust_verifications (
  id uuid PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  equipment_id uuid REFERENCES public.equipment(id) ON DELETE CASCADE,
  verification_type text NOT NULL CHECK (verification_type IN ('owner_profile', 'equipment_listing')),
  evidence_summary text NOT NULL CHECK (char_length(trim(evidence_summary)) >= 10),
  status text NOT NULL CHECK (status IN ('approved', 'rejected')),
  reviewer_note text NOT NULL CHECK (char_length(trim(reviewer_note)) >= 10),
  reviewed_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trust_verifications_target_matches CHECK (
    (verification_type = 'owner_profile' AND equipment_id IS NULL)
    OR (verification_type = 'equipment_listing' AND equipment_id IS NOT NULL)
  )
);

CREATE INDEX trust_verifications_user_idx ON public.trust_verifications (user_id, reviewed_at DESC);
CREATE INDEX trust_verifications_equipment_idx ON public.trust_verifications (equipment_id, reviewed_at DESC)
  WHERE equipment_id IS NOT NULL;

ALTER TABLE public.trust_verifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY trust_verifications_select_admin
  ON public.trust_verifications FOR SELECT TO authenticated
  USING (public.is_admin());
CREATE POLICY trust_verifications_insert_admin
  ON public.trust_verifications FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    AND reviewed_by = auth.uid()
    AND reviewed_at <= now()
    AND (
      (verification_type = 'owner_profile' AND EXISTS (
        SELECT 1 FROM public.profiles p WHERE p.id = user_id AND p.role = 'owner'
      ))
      OR (verification_type = 'equipment_listing' AND EXISTS (
        SELECT 1 FROM public.equipment e WHERE e.id = equipment_id AND e.owner_id = user_id
      ))
    )
  );
CREATE OR REPLACE FUNCTION public.apply_trust_verification_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.status = 'approved' THEN
    IF NEW.verification_type = 'owner_profile' THEN
      UPDATE public.profiles SET owner_verified_at = NEW.reviewed_at WHERE id = NEW.user_id;
    ELSE
      UPDATE public.equipment SET equipment_verified_at = NEW.reviewed_at WHERE id = NEW.equipment_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_apply_trust_verification_decision
  AFTER INSERT ON public.trust_verifications
  FOR EACH ROW EXECUTE FUNCTION public.apply_trust_verification_decision();

CREATE OR REPLACE FUNCTION public.guard_profile_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;

  IF NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role AND NEW.role NOT IN ('farmer', 'owner') THEN
      RAISE EXCEPTION 'PRIVILEGE_ESCALATION: Only admins may assign role %', NEW.role USING ERRCODE = '42501';
    END IF;
    IF NEW.phone_verified_at IS DISTINCT FROM OLD.phone_verified_at
       OR NEW.owner_verified_at IS DISTINCT FROM OLD.owner_verified_at THEN
      RAISE EXCEPTION 'PRIVILEGE_ESCALATION: Verification timestamps are admin-managed' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.owner_verified_at IS DISTINCT FROM OLD.owner_verified_at
        AND NEW.owner_verified_at IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM public.trust_verifications v
          WHERE v.user_id = NEW.id AND v.verification_type = 'owner_profile' AND v.status = 'approved'
        ) THEN
    RAISE EXCEPTION 'VERIFICATION_RECORD_REQUIRED: Owner approval must have an approved trust_verifications record' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_equipment_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF NOT public.is_admin() AND NEW.equipment_verified_at IS DISTINCT FROM OLD.equipment_verified_at THEN
    RAISE EXCEPTION 'PRIVILEGE_ESCALATION: equipment_verified_at is admin-managed' USING ERRCODE = '42501';
  END IF;
  IF public.is_admin()
     AND NEW.equipment_verified_at IS DISTINCT FROM OLD.equipment_verified_at
     AND NEW.equipment_verified_at IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.trust_verifications v
       WHERE v.equipment_id = NEW.id AND v.verification_type = 'equipment_listing' AND v.status = 'approved'
     ) THEN
    RAISE EXCEPTION 'VERIFICATION_RECORD_REQUIRED: Equipment approval must have an approved trust_verifications record' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
