-- Store postal codes independently from street address fields.
-- Safe to apply when some columns already exist.
alter table public.companies add column if not exists postal_code text;
alter table public.company_submissions add column if not exists postal_code text;
alter table public.health_places add column if not exists postal_code text;
alter table public.health_submissions add column if not exists postal_code text;
alter table public.ngo_entries add column if not exists postal_code text;
alter table public.ngo_submissions add column if not exists postal_code text;

-- Preserve the original address; only copy an embedded Polish postal code.
update public.companies
set postal_code = regexp_replace((regexp_match(address, '\\m[0-9]{2}-?[0-9]{3}\\M'))[1], '^([0-9]{2})\\s*([0-9]{3})$', '\\1-\\2')
where postal_code is null and address ~ '\\m[0-9]{2}-?[0-9]{3}\\M';

update public.company_submissions
set postal_code = regexp_replace((regexp_match(address, '\\m[0-9]{2}-?[0-9]{3}\\M'))[1], '^([0-9]{2})\\s*([0-9]{3})$', '\\1-\\2')
where postal_code is null and address ~ '\\m[0-9]{2}-?[0-9]{3}\\M';

update public.health_places
set postal_code = regexp_replace((regexp_match(address, '\\m[0-9]{2}-?[0-9]{3}\\M'))[1], '^([0-9]{2})\\s*([0-9]{3})$', '\\1-\\2')
where postal_code is null and address ~ '\\m[0-9]{2}-?[0-9]{3}\\M';

update public.health_submissions
set postal_code = regexp_replace((regexp_match(address, '\\m[0-9]{2}-?[0-9]{3}\\M'))[1], '^([0-9]{2})\\s*([0-9]{3})$', '\\1-\\2')
where postal_code is null and address ~ '\\m[0-9]{2}-?[0-9]{3}\\M';

update public.ngo_entries
set postal_code = regexp_replace((regexp_match(address, '\\m[0-9]{2}-?[0-9]{3}\\M'))[1], '^([0-9]{2})\\s*([0-9]{3})$', '\\1-\\2')
where postal_code is null and address ~ '\\m[0-9]{2}-?[0-9]{3}\\M';

update public.ngo_submissions
set postal_code = regexp_replace((regexp_match(address, '\\m[0-9]{2}-?[0-9]{3}\\M'))[1], '^([0-9]{2})\\s*([0-9]{3})$', '\\1-\\2')
where postal_code is null and address ~ '\\m[0-9]{2}-?[0-9]{3}\\M';
