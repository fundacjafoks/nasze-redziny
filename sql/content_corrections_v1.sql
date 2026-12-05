-- Zgłaszanie poprawek do opublikowanych treści w Naszych Rędzinach.
-- Zgłoszenia są prywatne i widoczne wyłącznie dla administratorów.
create table if not exists public.content_corrections (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('ngo','company','health','announcement')),
  record_id text,
  record_name text not null check (char_length(record_name) between 1 and 200),
  record_address text,
  correction text not null check (char_length(correction) between 5 and 3000),
  contact_email text not null check (char_length(contact_email) between 5 and 254),
  status text not null default 'pending' check (status in ('pending','reviewed','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  admin_note text
);
alter table public.content_corrections enable row level security;
drop policy if exists "Admins manage content corrections" on public.content_corrections;
create policy "Admins manage content corrections"
  on public.content_corrections for all to authenticated
  using (public.is_app_admin()) with check (public.is_app_admin());
revoke all on public.content_corrections from anon, authenticated;
grant select, update on public.content_corrections to authenticated;
create or replace function public.submit_content_correction(
  p_category text, p_record_id text, p_record_name text,
  p_record_address text, p_correction text, p_contact_email text
) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare new_id uuid;
begin
  if p_category not in ('ngo','company','health','announcement') then
    raise exception 'Nieprawidłowa kategoria poprawki.';
  end if;
  if coalesce(length(trim(p_record_name)),0) not between 1 and 200
     or coalesce(length(trim(p_correction)),0) not between 5 and 3000
     or coalesce(length(trim(p_contact_email)),0) not between 5 and 254
     or trim(p_contact_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Uzupełnij poprawnie opis poprawki i adres e-mail.';
  end if;
  insert into public.content_corrections(category,record_id,record_name,record_address,correction,contact_email)
  values (p_category,nullif(trim(p_record_id),''),trim(p_record_name),nullif(trim(p_record_address),''),trim(p_correction),trim(p_contact_email))
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.submit_content_correction(text,text,text,text,text,text) from public;
grant execute on function public.submit_content_correction(text,text,text,text,text,text) to anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Odśwież schemat widziany przez Supabase REST API.
NOTIFY pgrst, 'reload schema';
