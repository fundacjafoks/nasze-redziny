-- Naprawa uprawnień SQL dla archiwum PDF GZK i odpadów.
-- RLS nadal ogranicza operacje administratora przez public.is_app_admin().
grant select, insert, update, delete on table public.schedule_documents to authenticated;
grant select, insert, update, delete on table public.schedule_import_history to authenticated;

-- Opublikowane harmonogramy są czytelne publicznie; zapisy nadal ogranicza RLS.
grant select on table public.bus_timetables to anon, authenticated;
grant insert, update, delete on table public.bus_timetables to authenticated;

grant select on table public.waste_schedules to anon, authenticated;
grant insert, update, delete on table public.waste_schedules to authenticated;
