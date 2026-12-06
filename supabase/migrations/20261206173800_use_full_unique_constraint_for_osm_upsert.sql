drop index if exists public.companies_source_osm_id_key;
alter table public.companies add constraint companies_source_osm_id_key unique (source_osm_id);
