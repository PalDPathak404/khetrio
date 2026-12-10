-- =============================================================================
-- Khetrio — Public Equipment Discovery Read Policy (Zero-Trust Contact Privacy)
-- =============================================================================
-- Allows unauthenticated guests (anon) to browse active public equipment,
-- equipment photos, availability blocks, and invoke search_nearby_equipment
-- before signing in at the final booking submission step.
--
-- NEVER grants anon access to private_contacts, bookings, profiles, or admin data.
-- =============================================================================

DROP POLICY IF EXISTS equipment_select_active_or_owner ON public.equipment;
CREATE POLICY equipment_select_active_or_owner
  ON public.equipment
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = TRUE
    OR owner_id = auth.uid()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS equipment_images_select_visible ON public.equipment_images;
CREATE POLICY equipment_images_select_visible
  ON public.equipment_images
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = equipment_images.equipment_id
        AND (e.is_active = TRUE OR e.owner_id = auth.uid() OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS availability_blocks_select_visible ON public.availability_blocks;
CREATE POLICY availability_blocks_select_visible
  ON public.availability_blocks
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.equipment e
      WHERE e.id = availability_blocks.equipment_id
        AND (e.is_active = TRUE OR e.owner_id = auth.uid() OR public.is_admin())
    )
  );

GRANT EXECUTE ON FUNCTION public.search_nearby_equipment(
  DOUBLE PRECISION, DOUBLE PRECISION, NUMERIC, public.equipment_category, TSTZRANGE
) TO anon, authenticated;
