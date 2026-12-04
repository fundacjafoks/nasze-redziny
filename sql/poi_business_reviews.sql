-- Kolejka zatwierdzania nowych firm pobranych z OpenStreetMap.
-- Brak rekordu oznacza oczekiwanie na decyzję administratora.
create table if not exists public.poi_business_reviews (
  osm_id text primary key,
  status text not null check (status in ('approved', 'rejected')),
  reviewed_at timestamptz not null default now()
);

alter table public.poi_business_reviews enable row level security;

drop policy if exists "Public can read approved POI business reviews" on public.poi_business_reviews;
create policy "Public can read approved POI business reviews"
  on public.poi_business_reviews for select
  to anon, authenticated
  using (status = 'approved');

drop policy if exists "Admins can manage POI business reviews" on public.poi_business_reviews;
create policy "Admins can manage POI business reviews"
  on public.poi_business_reviews for all
  to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

grant select on public.poi_business_reviews to anon, authenticated;
grant insert, update, delete on public.poi_business_reviews to authenticated;
