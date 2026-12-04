-- Dane kontaktowe osoby zgłaszającej w ujednoliconym formularzu.
-- E-mail zgłaszającego jest prywatny i nie jest kopiowany do danych publikowanego wpisu.
alter table public.company_submissions
  add column if not exists submitter_name text,
  add column if not exists submitter_email text;

alter table public.health_submissions
  add column if not exists submitter_name text,
  add column if not exists submitter_email text;

alter table public.ngo_submissions
  add column if not exists submitter_name text,
  add column if not exists submitter_email text;

comment on column public.company_submissions.submitter_email is 'Prywatny e-mail osoby zgłaszającej; nie publikować w katalogu.';
comment on column public.health_submissions.submitter_email is 'Prywatny e-mail osoby zgłaszającej; nie publikować w katalogu.';
comment on column public.ngo_submissions.submitter_email is 'Prywatny e-mail osoby zgłaszającej; nie publikować w katalogu.';
