-- Ujednolicenie publicznych danych kontaktowych NGO i Instytucji.
-- Adres submitter_email pozostaje prywatny i nie jest kopiowany do wpisów publicznych.
ALTER TABLE public.ngo_submissions
  ADD COLUMN IF NOT EXISTS facebook_url text;

ALTER TABLE public.ngo_entries
  ADD COLUMN IF NOT EXISTS facebook_url text;

-- Odzyskaj link do Facebooka z zatwierdzonych zgłoszeń, jeśli wpis publiczny
-- został wcześniej utworzony bez tego pola.
UPDATE public.ngo_entries AS e
SET facebook_url = s.facebook_url
FROM public.ngo_submissions AS s
WHERE s.status = 'approved'
  AND lower(trim(s.name)) = lower(trim(e.name))
  AND NULLIF(trim(s.facebook_url), '') IS NOT NULL
  AND NULLIF(trim(e.facebook_url), '') IS NULL;
