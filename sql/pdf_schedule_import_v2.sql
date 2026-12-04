-- Etap 2: uprawnienie serwisowe do zapisu wyniku ekstrakcji tekstu.
-- Nie zmienia polityk RLS ani dostępu publicznego.
GRANT UPDATE ON public.schedule_documents TO service_role;
