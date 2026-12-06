-- Keep public INSERT policies free of administrator-only function calls.
DROP POLICY IF EXISTS company_submissions_public_insert ON public.company_submissions;
DROP POLICY IF EXISTS ngo_submissions_public_insert ON public.ngo_submissions;

CREATE POLICY company_submissions_public_insert
ON public.company_submissions FOR INSERT TO anon
WITH CHECK (status='pending' AND length(btrim(company_name)) BETWEEN 2 AND 150);

CREATE POLICY company_submissions_admin_insert
ON public.company_submissions FOR INSERT TO authenticated
WITH CHECK (
  (status='pending' AND length(btrim(company_name)) BETWEEN 2 AND 150)
  OR (SELECT public.is_app_admin())
  OR (SELECT public.is_foks_admin())
);

CREATE POLICY ngo_submissions_public_insert
ON public.ngo_submissions FOR INSERT TO anon
WITH CHECK (status='pending' AND length(btrim(name)) BETWEEN 2 AND 180);

CREATE POLICY ngo_submissions_admin_insert
ON public.ngo_submissions FOR INSERT TO authenticated
WITH CHECK ((status='pending' AND length(btrim(name)) BETWEEN 2 AND 180) OR (SELECT public.is_app_admin()));
