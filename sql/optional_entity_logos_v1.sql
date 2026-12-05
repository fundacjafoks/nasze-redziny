-- Opcjonalne logo dla firm oraz NGO i instytucji.
-- Uruchom cały skrypt w Supabase SQL Editor.
begin;
alter table public.company_submissions add column if not exists logo_url text;
alter table public.companies add column if not exists logo_url text;
alter table public.ngo_submissions add column if not exists logo_url text;
alter table public.ngo_entries add column if not exists logo_url text;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('company-logos','company-logos',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];
drop policy if exists "Public can read entity logos" on storage.objects;
create policy "Public can read entity logos" on storage.objects for select using (bucket_id='company-logos');
drop policy if exists "Anyone can upload entity submission logos" on storage.objects;
create policy "Anyone can upload entity submission logos" on storage.objects for insert to anon,authenticated
with check (bucket_id='company-logos' and name like 'submissions/%' and lower(storage.extension(name)) in ('png','jpg','jpeg','webp'));
notify pgrst,'reload schema';
commit;
