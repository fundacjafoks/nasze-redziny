-- Rozszerzenie publicznych danych kontaktowych i lokalizacji NGO/Instytucji.
ALTER TABLE public.ngo_submissions
  ADD COLUMN IF NOT EXISTS phone text;

ALTER TABLE public.ngo_entries
  ADD COLUMN IF NOT EXISTS contact_person text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS email text;

-- Odzyskaj dane kontaktowe z zatwierdzonych zgłoszeń, które wcześniej
-- nie były kopiowane do publicznego wpisu.
UPDATE public.ngo_entries AS e
SET
  contact_person = COALESCE(NULLIF(e.contact_person, ''), s.contact_person),
  email = COALESCE(NULLIF(e.email, ''), s.email),
  phone = COALESCE(NULLIF(e.phone, ''), s.phone)
FROM public.ngo_submissions AS s
WHERE s.status = 'approved'
  AND lower(trim(s.name)) = lower(trim(e.name))
  AND (
    (e.contact_person IS NULL AND s.contact_person IS NOT NULL) OR
    (e.email IS NULL AND s.email IS NOT NULL) OR
    (e.phone IS NULL AND s.phone IS NOT NULL)
  );
