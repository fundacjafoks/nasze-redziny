-- Consolidate overlapping RLS policies while preserving public reads,
-- pending-only public submissions, and both administrator authorization paths.

-- Companies
DROP POLICY IF EXISTS "Admin manage companies" ON public.companies;
DROP POLICY IF EXISTS "Admins can delete companies" ON public.companies;
DROP POLICY IF EXISTS "FOKS admin manages companies" ON public.companies;
DROP POLICY IF EXISTS "Public and admins can read companies" ON public.companies;
DROP POLICY IF EXISTS "Public read approved companies" ON public.companies;
DROP POLICY IF EXISTS companies_admin_delete ON public.companies;
DROP POLICY IF EXISTS companies_admin_read_all ON public.companies;

CREATE POLICY companies_public_read_approved
ON public.companies FOR SELECT TO anon
USING (status='approved');

CREATE POLICY companies_authenticated_read
ON public.companies FOR SELECT TO authenticated
USING (status='approved' OR (SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()));

CREATE POLICY companies_admin_insert
ON public.companies FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()));

CREATE POLICY companies_admin_update
ON public.companies FOR UPDATE TO authenticated
USING ((SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()))
WITH CHECK ((SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()));

CREATE POLICY companies_admin_delete
ON public.companies FOR DELETE TO authenticated
USING ((SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()));

-- Company submissions
DROP POLICY IF EXISTS "Admin manage submissions" ON public.company_submissions;
DROP POLICY IF EXISTS "Admins can read submissions" ON public.company_submissions;
DROP POLICY IF EXISTS "Admins can update submissions" ON public.company_submissions;
DROP POLICY IF EXISTS "FOKS admin deletes submissions" ON public.company_submissions;
DROP POLICY IF EXISTS "FOKS admin reads submissions" ON public.company_submissions;
DROP POLICY IF EXISTS "FOKS admin updates submissions" ON public.company_submissions;
DROP POLICY IF EXISTS "Public can submit companies" ON public.company_submissions;
DROP POLICY IF EXISTS "Public submit company" ON public.company_submissions;

CREATE POLICY company_submissions_admin_read
ON public.company_submissions FOR SELECT TO authenticated
USING ((SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()));

CREATE POLICY company_submissions_public_insert
ON public.company_submissions FOR INSERT TO anon, authenticated
WITH CHECK (
  (status='pending' AND length(btrim(company_name)) BETWEEN 2 AND 150)
  OR (SELECT public.is_app_admin())
  OR (SELECT public.is_foks_admin())
);

CREATE POLICY company_submissions_admin_update
ON public.company_submissions FOR UPDATE TO authenticated
USING ((SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()))
WITH CHECK ((SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()));

CREATE POLICY company_submissions_admin_delete
ON public.company_submissions FOR DELETE TO authenticated
USING ((SELECT public.is_app_admin()) OR (SELECT public.is_foks_admin()));

-- Public NGO/institution catalogue
DROP POLICY IF EXISTS ngo_admin_manage ON public.ngo_entries;
DROP POLICY IF EXISTS ngo_public_read ON public.ngo_entries;

CREATE POLICY ngo_public_read
ON public.ngo_entries FOR SELECT TO anon, authenticated
USING (true);

CREATE POLICY ngo_admin_insert
ON public.ngo_entries FOR INSERT TO authenticated
WITH CHECK ((SELECT public.is_app_admin()));

CREATE POLICY ngo_admin_update
ON public.ngo_entries FOR UPDATE TO authenticated
USING ((SELECT public.is_app_admin()))
WITH CHECK ((SELECT public.is_app_admin()));

CREATE POLICY ngo_admin_delete
ON public.ngo_entries FOR DELETE TO authenticated
USING ((SELECT public.is_app_admin()));

-- NGO submissions
DROP POLICY IF EXISTS ngo_admin_manage_submissions ON public.ngo_submissions;
DROP POLICY IF EXISTS ngo_public_submit ON public.ngo_submissions;

CREATE POLICY ngo_submissions_admin_read
ON public.ngo_submissions FOR SELECT TO authenticated
USING ((SELECT public.is_app_admin()));

CREATE POLICY ngo_submissions_public_insert
ON public.ngo_submissions FOR INSERT TO anon, authenticated
WITH CHECK (
  (status='pending' AND length(btrim(name)) BETWEEN 2 AND 180)
  OR (SELECT public.is_app_admin())
);

CREATE POLICY ngo_submissions_admin_update
ON public.ngo_submissions FOR UPDATE TO authenticated
USING ((SELECT public.is_app_admin()))
WITH CHECK ((SELECT public.is_app_admin()));

CREATE POLICY ngo_submissions_admin_delete
ON public.ngo_submissions FOR DELETE TO authenticated
USING ((SELECT public.is_app_admin()));
