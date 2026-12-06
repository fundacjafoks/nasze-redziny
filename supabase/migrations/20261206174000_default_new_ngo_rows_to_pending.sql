-- Once every approved NGO publication path explicitly sets status='approved',
-- make all future direct/new NGO catalogue inserts private by default.
alter table public.ngo_entries alter column status set default 'pending';
