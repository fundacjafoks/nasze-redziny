-- Moduł ogłoszeń i komunikatów Fundacji FOKS.
-- Uruchom jednorazowo w Supabase SQL Editor.
-- Prywatne dane kontaktowe są przechowywane w osobnej tabeli bez dostępu publicznego.

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('classified','notice')),
  category text not null default 'Inne' check (char_length(category) between 1 and 80),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 5 and 3000),
  contact_name text not null check (char_length(contact_name) between 2 and 120),
  public_phone text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_by_admin boolean not null default false,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  expires_at timestamptz default (now() + interval '30 days')
);

create table if not exists public.announcement_private_contacts (
  announcement_id uuid primary key references public.announcements(id) on delete cascade,
  contact_name text not null,
  contact_email text not null,
  contact_phone text,
  consent_given boolean not null default true,
  consent_version text not null default 'announcements-v1',
  consent_text text not null default 'Wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację FOKS w celu weryfikacji zgłoszenia, kontaktu w jego sprawie oraz ewentualnej publikacji ogłoszenia w aplikacji Nasze Rędziny.',
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.announcements enable row level security;
alter table public.announcement_private_contacts enable row level security;

drop policy if exists "Public reads approved announcements" on public.announcements;
create policy "Public reads approved announcements"
  on public.announcements for select to anon, authenticated
  using (status = 'approved' and (expires_at is null or expires_at > now()));

drop policy if exists "Admins manage announcements" on public.announcements;
create policy "Admins manage announcements"
  on public.announcements for all to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

drop policy if exists "Admins read private announcement contacts" on public.announcement_private_contacts;
create policy "Admins read private announcement contacts"
  on public.announcement_private_contacts for all to authenticated
  using (public.is_app_admin())
  with check (public.is_app_admin());

revoke all on public.announcements from anon, authenticated;
grant select (id,type,category,title,body,contact_name,public_phone,status,created_at,published_at,expires_at)
  on public.announcements to anon;
grant select on public.announcements to authenticated;
grant insert, update, delete on public.announcements to authenticated;

revoke all on public.announcement_private_contacts from anon, authenticated;
grant select, insert, update, delete on public.announcement_private_contacts to authenticated;

create or replace function public.submit_announcement(
  p_type text,
  p_category text,
  p_title text,
  p_body text,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text default null,
  p_public_phone text default null,
  p_consent boolean default false
) returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_id uuid;
begin
  if p_consent is distinct from true then
    raise exception 'Zgoda jest wymagana.';
  end if;
  if p_type not in ('classified','notice') then
    raise exception 'Nieprawidłowy rodzaj wpisu.';
  end if;
  if coalesce(length(trim(p_title)),0) not between 3 and 120
     or coalesce(length(trim(p_body)),0) not between 5 and 3000
     or coalesce(length(trim(p_contact_name)),0) not between 2 and 120
     or coalesce(length(trim(p_contact_email)),0) not between 5 and 254 then
    raise exception 'Uzupełnij poprawnie wymagane pola.';
  end if;
  if p_public_phone is not null and (p_contact_phone is null or p_public_phone <> p_contact_phone) then
    raise exception 'Numer telefonu do publikacji musi być podany w formularzu.';
  end if;

  insert into public.announcements(type,category,title,body,contact_name,public_phone,status,created_by_admin)
  values (p_type,coalesce(nullif(trim(p_category),''),'Inne'),trim(p_title),trim(p_body),'Mieszkaniec Rędzin',nullif(trim(p_public_phone),''),'pending',false)
  returning id into new_id;

  insert into public.announcement_private_contacts(announcement_id,contact_name,contact_email,contact_phone,consent_given,consent_version,consent_text,consent_at)
  values (new_id,trim(p_contact_name),trim(p_contact_email),nullif(trim(p_contact_phone),''),true,'announcements-v1','Wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację FOKS w celu weryfikacji zgłoszenia, kontaktu w jego sprawie oraz ewentualnej publikacji ogłoszenia w aplikacji Nasze Rędziny.',now());
  return new_id;
end;
$$;

revoke all on function public.submit_announcement(text,text,text,text,text,text,text,text,boolean) from public;
grant execute on function public.submit_announcement(text,text,text,text,text,text,text,text,boolean) to anon, authenticated;

grant usage on schema public to anon, authenticated;
