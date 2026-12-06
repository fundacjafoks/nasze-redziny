begin;
alter table public.ngo_entries add column if not exists status text not null default 'approved';
alter table public.ngo_entries alter column status set default 'approved';
alter table public.ngo_entries drop constraint if exists ngo_entries_status_check;
alter table public.ngo_entries add constraint ngo_entries_status_check check (status in ('pending','approved','rejected'));
drop policy if exists ngo_public_read on public.ngo_entries;
drop policy if exists ngo_public_read_approved on public.ngo_entries;
drop policy if exists ngo_authenticated_read_approved on public.ngo_entries;
create policy ngo_public_read_approved on public.ngo_entries for select to anon using (status = 'approved');
create policy ngo_authenticated_read_approved on public.ngo_entries for select to authenticated using (status = 'approved' or (select public.is_app_admin()));
create table if not exists public.moderation_events (
 id uuid primary key default gen_random_uuid(),
 source_table text not null,
 source_id text not null,
 section text not null,
 decision text not null check (decision in ('approved','rejected','published','unpublished')),
 actor_user_id uuid,
 decided_at timestamptz not null default now(),
 details jsonb not null default '{}'::jsonb
);
create index if not exists moderation_events_source_idx on public.moderation_events(source_table, source_id, decided_at desc);
create index if not exists moderation_events_decided_at_idx on public.moderation_events(decided_at desc);
alter table public.moderation_events enable row level security;
drop policy if exists moderation_events_admin_read on public.moderation_events;
create policy moderation_events_admin_read on public.moderation_events for select to authenticated using ((select public.is_app_admin()));
create or replace function public.capture_moderation_event()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
 new_row jsonb := to_jsonb(new);
 old_row jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
 source_id text;
 section_name text;
 decision_name text;
 state_value text;
 old_state text;
begin
 source_id := coalesce(new_row->>'id', new_row->>'osm_id');
 if source_id is null then return new; end if;
 if tg_table_name = 'companies' then
  section_name := 'companies'; state_value := new_row->>'status'; old_state := old_row->>'status';
 elsif tg_table_name = 'health_places' then
  section_name := 'health'; state_value := new_row->>'status'; old_state := old_row->>'status';
 elsif tg_table_name = 'ngo_entries' then
  section_name := 'ngo'; state_value := new_row->>'status'; old_state := old_row->>'status';
 elsif tg_table_name in ('company_submissions','health_submissions','ngo_submissions','parish_schedule_submissions') then
  section_name := case tg_table_name when 'company_submissions' then 'companies' when 'health_submissions' then 'health' when 'ngo_submissions' then 'ngo' else 'parish' end;
  state_value := new_row->>'status'; old_state := old_row->>'status';
 elsif tg_table_name = 'poi_business_reviews' then
  section_name := 'companies'; source_id := coalesce(new_row->>'osm_id', source_id); state_value := new_row->>'status'; old_state := old_row->>'status';
 elsif tg_table_name = 'directory_candidates' then
  section_name := coalesce(new_row->>'target_section', new_row->>'candidate_type', 'directory');
  state_value := case when new_row->>'publication_status' = 'published' then 'published' when new_row->>'verification_status' = 'rejected' then 'rejected' else null end;
  old_state := case when old_row->>'publication_status' = 'published' then 'published' when old_row->>'verification_status' = 'rejected' then 'rejected' else null end;
 elsif tg_table_name = 'announcements' then
  section_name := 'announcements'; state_value := new_row->>'status'; old_state := old_row->>'status';
 elsif tg_table_name in ('bus_timetables','waste_schedules') then
  section_name := case when tg_table_name = 'bus_timetables' then 'transport' else 'waste' end;
  state_value := case when (new_row->>'is_published')::boolean then 'published' else 'unpublished' end;
  old_state := case when (old_row->>'is_published')::boolean then 'published' else 'unpublished' end;
 else return new;
 end if;
 if state_value is null then return new; end if;
 if tg_op = 'UPDATE' and state_value is not distinct from old_state then return new; end if;
 decision_name := case when state_value = 'approved' then 'approved' when state_value = 'rejected' then 'rejected' when state_value = 'published' then 'published' when state_value = 'unpublished' then 'unpublished' else null end;
 if decision_name is null then return new; end if;
 insert into public.moderation_events(source_table,source_id,section,decision,actor_user_id,details)
 values(tg_table_name,source_id,section_name,decision_name,auth.uid(),jsonb_build_object('operation',tg_op,'status',state_value));
 return new;
end;
$$;
revoke all on function public.capture_moderation_event() from public, anon, authenticated;
drop trigger if exists moderation_capture_companies on public.companies;
create trigger moderation_capture_companies after insert or update of status on public.companies for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_health_places on public.health_places;
create trigger moderation_capture_health_places after insert or update of status on public.health_places for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_ngo_entries on public.ngo_entries;
create trigger moderation_capture_ngo_entries after insert or update of status on public.ngo_entries for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_company_submissions on public.company_submissions;
create trigger moderation_capture_company_submissions after insert or update of status on public.company_submissions for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_health_submissions on public.health_submissions;
create trigger moderation_capture_health_submissions after insert or update of status on public.health_submissions for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_ngo_submissions on public.ngo_submissions;
create trigger moderation_capture_ngo_submissions after insert or update of status on public.ngo_submissions for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_poi_reviews on public.poi_business_reviews;
create trigger moderation_capture_poi_reviews after insert or update of status on public.poi_business_reviews for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_directory_candidates on public.directory_candidates;
create trigger moderation_capture_directory_candidates after insert or update of verification_status, publication_status on public.directory_candidates for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_announcements on public.announcements;
create trigger moderation_capture_announcements after insert or update of status on public.announcements for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_parish_submissions on public.parish_schedule_submissions;
create trigger moderation_capture_parish_submissions after insert or update of status on public.parish_schedule_submissions for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_bus_timetables on public.bus_timetables;
create trigger moderation_capture_bus_timetables after insert or update of is_published on public.bus_timetables for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_waste_schedules on public.waste_schedules;
create trigger moderation_capture_waste_schedules after insert or update of is_published on public.waste_schedules for each row execute function public.capture_moderation_event();
commit;
