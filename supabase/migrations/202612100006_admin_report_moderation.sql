-- Restrict report moderation updates to authenticated administrators.
CREATE POLICY reports_update_admin
  ON public.reports FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
