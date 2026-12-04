-- Rozszerzenie formularza zdrowia o zgłoszenia punktów bezpieczeństwa.
-- Uruchom jednorazowo w Supabase SQL Editor przed testowaniem nowych zgłoszeń.

alter table public.health_submissions
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

alter table public.health_places
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

create or replace function public.set_submission_consent_audit()
returns trigger
language plpgsql
as $$
declare
  expected_form text;
  expected_version text;
  expected_text text;
begin
  expected_form := case tg_table_name
    when 'company_submissions' then 'company'
    when 'health_submissions' then 'health'
    when 'ngo_submissions' then 'ngo'
    else null
  end;

  expected_version := case tg_table_name
    when 'company_submissions' then 'company-v1'
    when 'health_submissions' then 'health-v2'
    when 'ngo_submissions' then 'ngo-v1'
    else null
  end;

  expected_text := case tg_table_name
    when 'company_submissions' then 'Akceptuję zasady katalogu, potwierdzam powiązanie podmiotu z gminą Rędziny i wyrażam zgodę na przetwarzanie podanych danych osobowych przez Fundację „FOKS” w celu weryfikacji i publikacji wpisu w aplikacji.'
    when 'health_submissions' then 'Potwierdzam, że podane informacje są prawdziwe i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia punktu zdrowia lub bezpieczeństwa, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanych informacji o punkcie w aplikacji „Nasze Rędziny”.'
    when 'ngo_submissions' then 'Potwierdzam, że mam prawo przekazać podane informacje i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia organizacji, instytucji lub inicjatywy, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanego wpisu w aplikacji „Nasze Rędziny”.'
    else null
  end;

  if new.consent_given is distinct from true then
    raise exception 'Consent confirmation is required for new submissions';
  end if;
  if new.consent_form is distinct from expected_form then
    raise exception 'Invalid consent form identifier';
  end if;
  if new.consent_version is distinct from expected_version
     or new.consent_text is distinct from expected_text then
    raise exception 'Consent version or text does not match the published form';
  end if;

  new.consent_at := now();
  return new;
end;
$$;
