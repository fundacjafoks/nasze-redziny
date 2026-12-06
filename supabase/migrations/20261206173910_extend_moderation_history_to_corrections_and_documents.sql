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
 elsif tg_table_name = 'content_corrections' then
  section_name := 'corrections'; state_value := new_row->>'status'; old_state := old_row->>'status';
 elsif tg_table_name = 'schedule_documents' then
  section_name := 'documents'; state_value := new_row->>'status'; old_state := old_row->>'status';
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
drop trigger if exists moderation_capture_content_corrections on public.content_corrections;
create trigger moderation_capture_content_corrections after insert or update of status on public.content_corrections for each row execute function public.capture_moderation_event();
drop trigger if exists moderation_capture_schedule_documents on public.schedule_documents;
create trigger moderation_capture_schedule_documents after insert or update of status on public.schedule_documents for each row execute function public.capture_moderation_event();
