-- Consistent idempotent approval linkage for all public directory modules.
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS source_submission_id uuid;
ALTER TABLE public.ngo_entries
  ADD COLUMN IF NOT EXISTS source_submission_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.companies'::regclass AND conname='companies_source_submission_id_key') THEN
    ALTER TABLE public.companies ADD CONSTRAINT companies_source_submission_id_key UNIQUE(source_submission_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.companies'::regclass AND conname='companies_source_submission_id_fkey') THEN
    ALTER TABLE public.companies ADD CONSTRAINT companies_source_submission_id_fkey FOREIGN KEY(source_submission_id) REFERENCES public.company_submissions(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.ngo_entries'::regclass AND conname='ngo_entries_source_submission_id_key') THEN
    ALTER TABLE public.ngo_entries ADD CONSTRAINT ngo_entries_source_submission_id_key UNIQUE(source_submission_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.ngo_entries'::regclass AND conname='ngo_entries_source_submission_id_fkey') THEN
    ALTER TABLE public.ngo_entries ADD CONSTRAINT ngo_entries_source_submission_id_fkey FOREIGN KEY(source_submission_id) REFERENCES public.ngo_submissions(id) ON DELETE SET NULL;
  END IF;
END $$;

COMMENT ON COLUMN public.companies.source_submission_id IS
  'Źródłowe zgłoszenie firmy; zapobiega duplikatom przy ponawianiu zatwierdzania.';
COMMENT ON COLUMN public.ngo_entries.source_submission_id IS
  'Źródłowe zgłoszenie NGO lub instytucji; zapobiega duplikatom przy ponawianiu zatwierdzania.';

-- Seed the four previously identified parish churches in the municipality.
-- Two exact coordinates are sourced from public place records; the remaining
-- two are geocoded by the app from their verified street addresses.
INSERT INTO public.ngo_entries
  (category,name,url,description,address,phone,latitude,longitude)
SELECT v.category,v.name,v.url,v.description,v.address,v.phone,v.latitude,v.longitude
FROM (VALUES
 ('Miejsca kultu','Parafia św. Otylii w Rędzinach','https://swietaotylia.pl/','Kościół parafialny. Oficjalna strona parafii.','ul. Wolności 117, 42-242 Rędziny, Polska','+48 34 327 90 25',50.857561::double precision,19.210415::double precision),
 ('Miejsca kultu','Parafia Miłosierdzia Bożego w Rudnikach','https://parafiarudniki.pl/','Kościół parafialny. Oficjalna strona parafii.','ul. Częstochowska 7, 42-240 Rudniki, Polska','+48 34 327 95 96',NULL::double precision,NULL::double precision),
 ('Miejsca kultu','Parafia NMP Różańcowej w Kościelcu','https://informacjeparafialne.pl/parafia/nmp_rozancowej/koscielec','Kościół parafialny. Link prowadzi do nieoficjalnej wizytówki informacyjnej; godziny i dane kontaktowe należy potwierdzić w parafii.','ul. Wolności 88, 42-240 Kościelec, Polska','+48 34 327 97 00',NULL::double precision,NULL::double precision),
 ('Miejsca kultu','Parafia Podwyższenia Krzyża Świętego w Koninie','https://parafie.net/parafia-podwyzszenia-krzyza-swietego-konin/','Kościół parafialny. Link prowadzi do zewnętrznej wizytówki informacyjnej; godziny i dane kontaktowe należy potwierdzić w parafii.','ul. Kościelna 4, 42-240 Konin, Polska','+48 34 327 97 33',50.865857::double precision,19.253939::double precision)
) AS v(category,name,url,description,address,phone,latitude,longitude)
WHERE NOT EXISTS (
  SELECT 1 FROM public.ngo_entries n
  WHERE lower(n.name)=lower(v.name)
     OR (lower(n.category)='miejsca kultu' AND lower(n.address)=lower(v.address))
);
