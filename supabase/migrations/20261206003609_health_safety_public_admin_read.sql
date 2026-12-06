-- Keep anon and authenticated SELECT paths separate so public reads do not
-- need to execute an administrator-check function.
DROP POLICY IF EXISTS "Public and admins read health" ON public.health_places;
DROP POLICY IF EXISTS "Public read approved health" ON public.health_places;
DROP POLICY IF EXISTS "Authenticated read health" ON public.health_places;

CREATE POLICY "Public read approved health"
ON public.health_places FOR SELECT TO anon
USING (status = 'approved');

CREATE POLICY "Authenticated read health"
ON public.health_places FOR SELECT TO authenticated
USING (status = 'approved' OR (SELECT public.is_app_admin()));
