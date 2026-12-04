-- Rejestr zgód dla nowych zgłoszeń: firmy, zdrowie, NGO.
-- Uruchom jednorazowo w Supabase SQL Editor.
-- Istniejące zgłoszenia pozostają bez zmian (consent_given = false).

alter table public.company_submissions
  add column if not exists consent_given boolean not null default false,
  add column if not exists consent_form text,
  add column if not exists consent_version text,
  add column if not exists consent_text text,
  add column if not exists consent_at timestamptz;

alter table public.health_submissions
  add column if not exists consent_given boolean not null default false,
  add column if not exists consent_form text,
  add column if not exists consent_version text,
  add column if not exists consent_text text,
  add column if not exists consent_at timestamptz;

alter table public.ngo_submissions
  add column if not exists consent_given boolean not null default false,
  add column if not exists consent_form text,
  add column if not exists consent_version text,
  add column if not exists consent_text text,
  add column if not exists consent_at timestamptz;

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
    when 'health_submissions' then 'health-v1'
    when 'ngo_submissions' then 'ngo-v1'
    else null
  end;
  expected_text := case tg_table_name
    when 'company_submissions' then 'Akceptuję zasady katalogu, potwierdzam powiązanie podmiotu z gminą Rędziny i wyrażam zgodę na przetwarzanie podanych danych osobowych przez Fundację „FOKS” w celu weryfikacji i publikacji wpisu w aplikacji.'
    when 'health_submissions' then 'Potwierdzam, że podane informacje są prawdziwe i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia placówki, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanych informacji o placówce w aplikacji „Nasze Rędziny”.'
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

  -- Timestamp nadawany przez bazę, nie przez przeglądarkę.
  new.consent_at := now();
  return new;
end;
$$;

drop trigger if exists company_submission_consent_audit on public.company_submissions;
create trigger company_submission_consent_audit
before insert on public.company_submissions
for each row execute function public.set_submission_consent_audit();

drop trigger if exists health_submission_consent_audit on public.health_submissions;
create trigger health_submission_consent_audit
before insert on public.health_submissions
for each row execute function public.set_submission_consent_audit();

drop trigger if exists ngo_submission_consent_audit on public.ngo_submissions;
create trigger ngo_submission_consent_audit
before insert on public.ngo_submissions
for each row execute function public.set_submission_consent_audit();
