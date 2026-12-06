drop index if exists public.directory_candidates_osm_object_uidx;
create unique index if not exists directory_candidates_osm_object_uidx
  on public.directory_candidates (osm_type, osm_id);
