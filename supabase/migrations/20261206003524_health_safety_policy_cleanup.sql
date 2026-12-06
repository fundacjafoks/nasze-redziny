-- Consolidate public and administrator read access to a single SELECT policy.
DROP POLICY IF EXISTS "Admin manage health" ON public.health_places;
DROP POLICY IF EXISTS "Public read approved health" ON public.health_places;
DROP POLICY IF EXISTS "Admins can read health" ON public.health_places;
DROP POLICY IF EXISTS "Admins can insert health" ON public.health_places;
DROP POLICY IF EXISTS "Admins can update health" ON public.health_places;
DROP POLICY IF EXISTS "Admins can delete health" ON public.health_places;

CREATE POLICY "Public and admins read health"
ON public.health_places FOR SELECT TO anon, authenticated
USING (
  status = 'approved'
  OR ((SELECT auth.uid()) IS NOT NULL AND (SELECT public.is_app_admin()))
);

CREATE POLICY "Admins can insert health"
ON public.health_places FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_app_admin()));

CREATE POLICY "Admins can update health"
ON public.health_places FOR UPDATE TO authenticated
USING ((SELECT public.is_app_admin()))
WITH CHECK ((SELECT public.is_app_admin()));

CREATE POLICY "Admins can delete health"
ON public.health_places FOR DELETE TO authenticated
USING ((SELECT public.is_app_admin()));
