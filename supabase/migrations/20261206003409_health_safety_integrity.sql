-- Health and safety module integrity fixes
-- Applied to project cipretnzezcjzkmmqvmp as migration 20261206003409.

UPDATE public.health_places SET type = CASE lower(type) WHEN 'doctors' THEN 'doctor' ELSE lower(type) END;
UPDATE public.health_submissions SET type = CASE lower(type) WHEN 'doctors' THEN 'doctor' ELSE lower(type) END;

ALTER TABLE public.health_places DROP CONSTRAINT IF EXISTS health_places_type_check;
ALTER TABLE public.health_places ADD CONSTRAINT health_places_type_check CHECK (type = ANY (ARRAY['pharmacy','clinic','doctor','dentist','veterinary','aed','fire_station','hydrant','first_aid','other']::text[]));
ALTER TABLE public.health_submissions DROP CONSTRAINT IF EXISTS health_submissions_type_check;
ALTER TABLE public.health_submissions ADD CONSTRAINT health_submissions_type_check CHECK (type = ANY (ARRAY['pharmacy','clinic','doctor','dentist','veterinary','aed','fire_station','hydrant','first_aid','other']::text[]));

ALTER TABLE public.health_places ADD COLUMN IF NOT EXISTS source_submission_id uuid;
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.health_places'::regclass AND conname='health_places_source_submission_id_key') THEN
  ALTER TABLE public.health_places ADD CONSTRAINT health_places_source_submission_id_key UNIQUE(source_submission_id);
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.health_places'::regclass AND conname='health_places_source_submission_id_fkey') THEN
  ALTER TABLE public.health_places ADD CONSTRAINT health_places_source_submission_id_fkey FOREIGN KEY(source_submission_id) REFERENCES public.health_submissions(id) ON DELETE SET NULL;
 END IF;
END $$;
COMMENT ON COLUMN public.health_places.source_submission_id IS 'Źródłowe zgłoszenie mieszkańca; zapewnia idempotentne zatwierdzanie.';

DROP POLICY IF EXISTS "FOKS admin manages health" ON public.health_places;
DROP POLICY IF EXISTS health_places_admin_delete ON public.health_places;
DROP POLICY IF EXISTS health_places_admin_read ON public.health_places;

REVOKE ALL ON TABLE public.health_places FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.health_places TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.health_places TO authenticated;
GRANT SELECT, INSERT ON TABLE public.health_places TO service_role;
REVOKE ALL ON TABLE public.health_submissions FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT ON TABLE public.health_submissions TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.health_submissions TO authenticated;
GRANT ALL ON TABLE public.health_submissions TO service_role;
ALTER FUNCTION public.set_submission_consent_audit() SET search_path = '';

UPDATE public.health_places SET status='rejected',updated_at=now() WHERE id='ca0d734e-0dcf-494d-8065-db9c23525bcd' AND name ILIKE '[[]TEST[]]%';
UPDATE public.health_submissions SET status='rejected' WHERE id='d3eac24e-255a-4bdb-ac1b-a9222c390c9f' AND place_name ILIKE '[[]TEST[]]%';
INSERT INTO public.health_places(name,type,address,phone,email,website,facebook_url,opening_hours,description,latitude,longitude,status,source_submission_id,created_at,updated_at)
SELECT s.place_name,CASE WHEN lower(s.type)='doctors' THEN 'doctor' ELSE lower(s.type) END,s.address,NULLIF(s.phone,''),NULLIF(s.email,''),NULLIF(s.website,''),NULLIF(s.facebook_url,''),NULLIF(s.opening_hours,''),NULLIF(s.description,''),s.latitude,s.longitude,'approved',s.id,s.created_at,now()
FROM public.health_submissions s
WHERE s.id='cb2936ed-a4ad-4fee-89d0-bd38175e425c' AND s.status='approved'
ON CONFLICT(source_submission_id) DO NOTHING;
