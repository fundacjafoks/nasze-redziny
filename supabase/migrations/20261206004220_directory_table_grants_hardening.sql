-- Remove unnecessary table-level privileges from public roles.
-- RLS controls rows; SQL grants must still restrict the available operations.
REVOKE ALL ON TABLE public.companies, public.company_submissions, public.ngo_entries, public.ngo_submissions
  FROM PUBLIC, anon, authenticated, service_role;

-- Companies: residents read approved records; admins manage through RLS.
GRANT SELECT ON TABLE public.companies TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.companies TO authenticated;
GRANT ALL ON TABLE public.companies TO service_role;

-- Company submissions: residents may only submit; admin visibility is RLS-protected.
GRANT INSERT ON TABLE public.company_submissions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.company_submissions TO authenticated;
GRANT ALL ON TABLE public.company_submissions TO service_role;

-- NGO and institutions: public directory is readable; all changes are admin-controlled.
GRANT SELECT ON TABLE public.ngo_entries TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ngo_entries TO authenticated;
GRANT ALL ON TABLE public.ngo_entries TO service_role;

-- NGO submissions: public may submit, only admins may read/moderate.
GRANT INSERT ON TABLE public.ngo_submissions TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ngo_submissions TO authenticated;
GRANT ALL ON TABLE public.ngo_submissions TO service_role;
