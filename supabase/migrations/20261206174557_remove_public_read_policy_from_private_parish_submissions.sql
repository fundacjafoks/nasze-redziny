-- Public timetable consumers use parish_schedule_public, which exposes only public event fields.
-- Never expose the underlying submission table: it contains submitter name and email.
drop policy if exists "Public can read approved parish schedule" on public.parish_schedule_submissions;
