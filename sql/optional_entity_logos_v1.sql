-- Prywatne logo w zgłoszeniach; publikacja dopiero po osobnej akceptacji administratora.
-- Uruchom cały skrypt w Supabase SQL Editor.
begin;

alter table public.company_submissions add column if not exists logo_url text;
alter table public.company_submissions add column if not exists logo_approved_url text;
alter table public.companies add column if not exists logo_url text;
alter table public.ngo_submissions add column if not exists logo_url text;
alter table public.ngo_submissions add column if not exists logo_approved_url text;
alter table public.ngo_entries add column if not exists logo_url text;

-- Bucket publiczny zawiera wyłącznie zaakceptowane logo.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('company-logos','company-logos',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

-- Osobny, prywatny bucket na pliki nadesłane w formularzach.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('entity-logo-submissions','entity-logo-submissions',false,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

drop policy if exists "Public can read entity logos" on storage.objects;
create policy "Public can read approved entity logos" on storage.objects
for select using (bucket_id='company-logos');

drop policy if exists "Anyone can upload entity submission logos" on storage.objects;
drop policy if exists "Public can upload entity submission logos" on storage.objects;
drop policy if exists "Admins can publish entity logos" on storage.objects;
create policy "Admins can publish entity logos" on storage.objects
for insert to authenticated
with check (bucket_id='company-logos' and name like 'approved/%' and public.is_app_admin());

drop policy if exists "Admins can update published entity logos" on storage.objects;
create policy "Admins can update published entity logos" on storage.objects
for update to authenticated
using (bucket_id='company-logos' and name like 'approved/%' and public.is_app_admin())
with check (bucket_id='company-logos' and name like 'approved/%' and public.is_app_admin());

drop policy if exists "Anyone can upload private entity submission logos" on storage.objects;
create policy "Anyone can upload private entity submission logos" on storage.objects
for insert to anon,authenticated
with check (bucket_id='entity-logo-submissions' and name like 'submissions/%' and lower(storage.extension(name)) in ('png','jpg','jpeg','webp'));

drop policy if exists "Admins can read private entity submission logos" on storage.objects;
create policy "Admins can read private entity submission logos" on storage.objects
for select to authenticated
using (bucket_id='entity-logo-submissions' and public.is_app_admin());

notify pgrst,'reload schema';
commit;
