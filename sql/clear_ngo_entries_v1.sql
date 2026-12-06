-- WYCOFANY SKRYPT.
-- Nie uruchamiać: poprzednia wersja usuwała wszystkie rekordy z public.ngo_entries.
-- Katalog zawiera zatwierdzone wpisy i nie powinien być czyszczony zbiorczo.
-- Do poprawiania lub usuwania pojedynczych wpisów używaj panelu administratora.
DO $$
BEGIN
  RAISE EXCEPTION 'Ten skrypt został wycofany, ponieważ usuwał cały katalog NGO. Nie wykonano żadnych zmian.';
END
$$;
