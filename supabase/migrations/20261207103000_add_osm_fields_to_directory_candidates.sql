alter table public.directory_candidates
  add column if not exists postal_code text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists osm_type text,
  add column if not exists osm_id text;

create unique index if not exists directory_candidates_osm_object_uidx
  on public.directory_candidates (osm_type, osm_id)
  where osm_type is not null and osm_id is not null;
