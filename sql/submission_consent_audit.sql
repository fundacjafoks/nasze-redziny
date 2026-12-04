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
begin
  expected_form := case tg_table_name
    when 'company_submissions' then 'company'
    when 'health_submissions' then 'health'
    when 'ngo_submissions' then 'ngo'
    else null
  end;

  if new.consent_given is distinct from true then
    raise exception 'Consent confirmation is required for new submissions';
  end if;
  if new.consent_form is distinct from expected_form then
    raise exception 'Invalid consent form identifier';
  end if;
  if nullif(btrim(new.consent_version), '') is null
     or nullif(btrim(new.consent_text), '') is null then
    raise exception 'Consent version and text are required';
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
