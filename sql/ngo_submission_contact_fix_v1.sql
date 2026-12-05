-- Naprawa brakujących pól kontaktowych w zgłoszeniach NGO/Instytucji.
-- Bezpieczne do ponownego uruchomienia: ADD COLUMN IF NOT EXISTS.
ALTER TABLE public.ngo_submissions
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS facebook_url text;

ALTER TABLE public.ngo_entries
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS contact_person text,
  ADD COLUMN IF NOT EXISTS facebook_url text;

-- Odśwież cache schematu PostgREST, aby API od razu widziało nowe kolumny.
NOTIFY pgrst, 'reload schema';
