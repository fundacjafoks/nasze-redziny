-- UWAGA: usuwa WSZYSTKIE wpisy z publicznej listy NGO i Instytucje.
-- Nie usuwa zgłoszeń oczekujących w ngo_submissions.
-- Wykonaj tylko wtedy, gdy chcesz wyczyścić całą tabelę ngo_entries.

begin;

delete from public.ngo_entries;

-- Odśwież schemat API Supabase.
notify pgrst, 'reload schema';

commit;
