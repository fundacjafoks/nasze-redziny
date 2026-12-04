-- Nasze Rędziny: dokumenty PDF, import rozkładów GZK i harmonogramów odpadów
-- Etap 1: bezpieczna baza danych i archiwum. Import nie publikuje danych automatycznie.

create extension if not exists pgcrypto;

create table if not exists public.schedule_documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('gzk','waste')),
  title text not null,
  source_url text,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null default 'application/pdf',
  file_size bigint,
  sha256 text,
  valid_from date,
  valid_to date,
  status text not null default 'uploaded'
    check (status in ('uploaded','processing','review','published','rejected','failed')),
  discovered_at timestamptz not null default now(),
  uploaded_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  published_by uuid references auth.users(id) on delete set null,
  notes text,
  extracted_text text,
  extracted_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.schedule_import_history (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references public.schedule_documents(id) on delete set null,
  kind text not null check (kind in ('gzk','waste')),
  action text not null,
  status text not null default 'started'
    check (status in ('started','success','warning','failed','approved','rejected')),
  message text,
  details jsonb not null default '{}'::jsonb,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.bus_timetables (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.schedule_documents(id),
  timetable_key text not null,
  stop_name text not null,
  direction text not null,
  valid_from date,
  valid_to date,
  day_type text not null,
  departures jsonb not null default '[]'::jsonb,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  unique(document_id, timetable_key, day_type)
);

create table if not exists public.waste_schedules (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.schedule_documents(id),
  locality text not null,
  street text,
  property_range text,
  waste_type text not null,
  collection_date date not null,
  notes text,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists schedule_documents_kind_status_idx
  on public.schedule_documents(kind, status, discovered_at desc);
create index if not exists schedule_import_history_created_idx
  on public.schedule_import_history(created_at desc);
create index if not exists bus_timetables_published_idx
  on public.bus_timetables(is_published, stop_name);
create index if not exists waste_schedules_published_date_idx
  on public.waste_schedules(is_published, collection_date, locality);

alter table public.schedule_documents enable row level security;
alter table public.schedule_import_history enable row level security;
alter table public.bus_timetables enable row level security;
alter table public.waste_schedules enable row level security;

drop policy if exists "schedule_documents_admin_all" on public.schedule_documents;
create policy "schedule_documents_admin_all" on public.schedule_documents
  for all to authenticated using (public.is_app_admin())
  with check (public.is_app_admin());

drop policy if exists "schedule_import_history_admin_all" on public.schedule_import_history;
create policy "schedule_import_history_admin_all" on public.schedule_import_history
  for all to authenticated using (public.is_app_admin())
  with check (public.is_app_admin());

drop policy if exists "bus_timetables_public_published" on public.bus_timetables;
create policy "bus_timetables_public_published" on public.bus_timetables
  for select to anon, authenticated using (is_published = true);

drop policy if exists "bus_timetables_admin_all" on public.bus_timetables;
create policy "bus_timetables_admin_all" on public.bus_timetables
  for all to authenticated using (public.is_app_admin())
  with check (public.is_app_admin());

drop policy if exists "waste_schedules_public_published" on public.waste_schedules;
create policy "waste_schedules_public_published" on public.waste_schedules
  for select to anon, authenticated using (is_published = true);

drop policy if exists "waste_schedules_admin_all" on public.waste_schedules;
create policy "waste_schedules_admin_all" on public.waste_schedules
  for all to authenticated using (public.is_app_admin())
  with check (public.is_app_admin());

-- Prywatny magazyn PDF. Dostęp do plików wyłącznie dla administratorów.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('schedule-pdfs', 'schedule-pdfs', false, 20971520, array['application/pdf'])
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = array['application/pdf'];

drop policy if exists "schedule_pdf_admin_read" on storage.objects;
create policy "schedule_pdf_admin_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'schedule-pdfs' and public.is_app_admin());

drop policy if exists "schedule_pdf_admin_insert" on storage.objects;
create policy "schedule_pdf_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'schedule-pdfs' and public.is_app_admin());

drop policy if exists "schedule_pdf_admin_update" on storage.objects;
create policy "schedule_pdf_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'schedule-pdfs' and public.is_app_admin())
  with check (bucket_id = 'schedule-pdfs' and public.is_app_admin());

drop policy if exists "schedule_pdf_admin_delete" on storage.objects;
create policy "schedule_pdf_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'schedule-pdfs' and public.is_app_admin());

-- Automatyczne aktualizowanie znacznika modyfikacji.
create or replace function public.nr_schedule_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists schedule_documents_touch_updated_at on public.schedule_documents;
create trigger schedule_documents_touch_updated_at
before update on public.schedule_documents
for each row execute function public.nr_schedule_touch_updated_at();
