-- Ujednolicenie publicznych linków Facebook w katalogach Firmy, Zdrowie i Bezpieczeństwo.
-- Kolumny są dodawane idempotentnie; można bezpiecznie uruchomić ponownie.
-- Prywatny submitter_email pozostaje wyłącznie w tabelach zgłoszeń.

ALTER TABLE public.company_submissions
  ADD COLUMN IF NOT EXISTS facebook_url text;

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS facebook_url text;

ALTER TABLE public.health_submissions
  ADD COLUMN IF NOT EXISTS facebook_url text;

ALTER TABLE public.health_places
  ADD COLUMN IF NOT EXISTS facebook_url text;

COMMENT ON COLUMN public.company_submissions.facebook_url IS 'Publiczny link do profilu Facebook firmy; nie jest adresem zgłaszającego.';
COMMENT ON COLUMN public.companies.facebook_url IS 'Publiczny link do profilu Facebook firmy.';
COMMENT ON COLUMN public.health_submissions.facebook_url IS 'Publiczny link do profilu Facebook placówki lub punktu.';
COMMENT ON COLUMN public.health_places.facebook_url IS 'Publiczny link do profilu Facebook placówki lub punktu.';
