alter table public.companies add column if not exists source_osm_id text;
create unique index if not exists companies_source_osm_id_key on public.companies(source_osm_id) where source_osm_id is not null;
grant select on public.moderation_events to authenticated;
revoke all on public.moderation_events from anon;
comment on table public.moderation_events is 'Centralny, tylko-do-odczytu dla administratorów dziennik decyzji moderacyjnych i publikacji.';
comment on column public.companies.source_osm_id is 'Identyfikator obiektu OpenStreetMap; służy do bezpiecznej deduplikacji importu OSM.';
