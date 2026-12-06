
-- Harden privileged routines by keeping SECURITY DEFINER implementations
-- in a non-exposed schema and leaving only SECURITY INVOKER RPC wrappers
-- in public. This preserves existing client RPC names.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated;

CREATE OR REPLACE FUNCTION private.is_app_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())); $$;
CREATE OR REPLACE FUNCTION private.is_app_owner()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid()) AND role = 'owner'); $$;
CREATE OR REPLACE FUNCTION private.is_foks_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())); $$;

CREATE OR REPLACE FUNCTION private.owner_add_admin(p_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_app_owner() THEN RAISE EXCEPTION 'Tylko główny administrator może zarządzać kontami.'; END IF;
  IF EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = p_user_id) THEN RAISE EXCEPTION 'To konto ma już uprawnienia administratora.'; END IF;
  INSERT INTO public.admin_users(user_id, role) VALUES (p_user_id, 'admin');
END;
$$;
CREATE OR REPLACE FUNCTION private.owner_list_admins()
RETURNS TABLE(user_id uuid, role text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_app_owner() THEN RAISE EXCEPTION 'Tylko główny administrator może zarządzać kontami.'; END IF;
  RETURN QUERY SELECT a.user_id, a.role::text, a.created_at FROM public.admin_users a ORDER BY a.created_at ASC;
END;
$$;
CREATE OR REPLACE FUNCTION private.owner_remove_admin(p_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_app_owner() THEN RAISE EXCEPTION 'Tylko główny administrator może zarządzać kontami.'; END IF;
  IF EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = p_user_id AND role = 'owner') THEN RAISE EXCEPTION 'Nie można odebrać uprawnień głównemu administratorowi.'; END IF;
  DELETE FROM public.admin_users WHERE user_id = p_user_id AND role = 'admin';
  IF NOT FOUND THEN RAISE EXCEPTION 'Nie znaleziono dodatkowego administratora.'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.submit_announcement(
  p_type text, p_category text, p_title text, p_body text,
  p_contact_name text, p_contact_email text,
  p_contact_phone text DEFAULT NULL, p_public_phone text DEFAULT NULL,
  p_consent boolean DEFAULT false, p_event_date date DEFAULT NULL,
  p_event_place text DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE new_id uuid;
BEGIN
  IF p_consent IS DISTINCT FROM true THEN RAISE EXCEPTION 'Zgoda jest wymagana.'; END IF;
  IF p_type NOT IN ('classified','notice') THEN RAISE EXCEPTION 'Nieprawidłowy rodzaj wpisu.'; END IF;
  IF coalesce(length(trim(p_title)),0) NOT BETWEEN 3 AND 120
     OR coalesce(length(trim(p_body)),0) NOT BETWEEN 5 AND 3000
     OR coalesce(length(trim(p_contact_name)),0) NOT BETWEEN 2 AND 120
     OR coalesce(length(trim(p_contact_email)),0) NOT BETWEEN 5 AND 254 THEN RAISE EXCEPTION 'Uzupełnij poprawnie wymagane pola.'; END IF;
  IF p_public_phone IS NOT NULL AND (p_contact_phone IS NULL OR p_public_phone <> p_contact_phone) THEN RAISE EXCEPTION 'Numer telefonu do publikacji musi być podany w formularzu.'; END IF;
  IF p_event_place IS NOT NULL AND length(trim(p_event_place)) > 180 THEN RAISE EXCEPTION 'Miejsce wydarzenia jest zbyt długie.'; END IF;
  INSERT INTO public.announcements(type,category,title,body,contact_name,public_phone,status,created_by_admin,event_date,event_place)
  VALUES (p_type,coalesce(nullif(trim(p_category),''),'Inne'),trim(p_title),trim(p_body),'Mieszkaniec Rędzin',nullif(trim(p_public_phone),''),'pending',false,p_event_date,nullif(trim(p_event_place),'' ))
  RETURNING id INTO new_id;
  INSERT INTO public.announcement_private_contacts(announcement_id,contact_name,contact_email,contact_phone,consent_given,consent_version,consent_text,consent_at)
  VALUES (new_id,trim(p_contact_name),trim(p_contact_email),nullif(trim(p_contact_phone),''),true,'announcements-v2','Wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację FOKS w celu weryfikacji zgłoszenia, kontaktu w jego sprawie oraz ewentualnej publikacji ogłoszenia w aplikacji Nasze Rędziny.',now());
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION private.submit_content_correction(
  p_category text, p_record_id text, p_record_name text,
  p_record_address text, p_correction text, p_contact_email text
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE new_id uuid;
BEGIN
  IF p_category NOT IN ('ngo','company','health','announcement') THEN RAISE EXCEPTION 'Nieprawidłowa kategoria poprawki.'; END IF;
  IF coalesce(length(trim(p_record_name)),0) NOT BETWEEN 1 AND 200
     OR coalesce(length(trim(p_correction)),0) NOT BETWEEN 5 AND 3000
     OR coalesce(length(trim(p_contact_email)),0) NOT BETWEEN 5 AND 254
     OR trim(p_contact_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Uzupełnij poprawnie opis poprawki i adres e-mail.'; END IF;
  INSERT INTO public.content_corrections(category,record_id,record_name,record_address,correction,contact_email)
  VALUES (p_category,nullif(trim(p_record_id),''),trim(p_record_name),nullif(trim(p_record_address),''),trim(p_correction),trim(p_contact_email))
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION private.submit_parish_schedule(
  p_parish_key text, p_event_type text, p_title text, p_schedule_type text,
  p_event_date date, p_end_date date, p_event_time time without time zone,
  p_weekday integer, p_description text, p_source_url text,
  p_submitter_name text, p_submitter_email text, p_consent boolean
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE new_id uuid;
BEGIN
  IF p_consent IS DISTINCT FROM true THEN RAISE EXCEPTION 'Zgoda jest wymagana.'; END IF;
  IF p_parish_key NOT IN ('redziny','rudniki','koscielec','konin') THEN RAISE EXCEPTION 'Nieprawidłowa parafia.'; END IF;
  IF p_event_type NOT IN ('mass','roraty','pasterka','holiday','devotion','way_of_cross','rosary','other') THEN RAISE EXCEPTION 'Nieprawidłowy rodzaj informacji.'; END IF;
  IF coalesce(length(trim(p_title)),0) NOT BETWEEN 2 AND 160 THEN RAISE EXCEPTION 'Podaj prawidłowy tytuł.'; END IF;
  IF p_schedule_type NOT IN ('once','daily','weekly') OR p_event_date IS NULL OR p_event_time IS NULL THEN RAISE EXCEPTION 'Uzupełnij datę, godzinę i rodzaj powtarzania.'; END IF;
  IF p_schedule_type <> 'once' AND (p_end_date IS NULL OR p_end_date < p_event_date) THEN RAISE EXCEPTION 'Podaj prawidłowy zakres dat.'; END IF;
  IF p_schedule_type = 'weekly' AND (p_weekday IS NULL OR p_weekday NOT BETWEEN 0 AND 6) THEN RAISE EXCEPTION 'Wybierz dzień tygodnia.'; END IF;
  IF coalesce(length(trim(p_submitter_name)),0) NOT BETWEEN 2 AND 180 OR coalesce(length(trim(p_submitter_email)),0) NOT BETWEEN 5 AND 254 THEN RAISE EXCEPTION 'Podaj dane kontaktowe do weryfikacji.'; END IF;
  IF p_source_url IS NOT NULL AND p_source_url !~* '^https?://' THEN RAISE EXCEPTION 'Nieprawidłowy adres źródła.'; END IF;
  INSERT INTO public.parish_schedule_submissions(parish_key,event_type,title,schedule_type,event_date,end_date,event_time,weekday,description,source_url,submitter_name,submitter_email,consent_given)
  VALUES(p_parish_key,p_event_type,trim(p_title),p_schedule_type,p_event_date,CASE WHEN p_schedule_type='once' THEN NULL ELSE p_end_date END,p_event_time,CASE WHEN p_schedule_type='weekly' THEN p_weekday::smallint ELSE NULL END,nullif(trim(coalesce(p_description,'')),''),nullif(trim(coalesce(p_source_url,'')),''),trim(p_submitter_name),trim(p_submitter_email),true)
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_app_admin(), private.is_app_owner(), private.is_foks_admin(),
  private.owner_add_admin(uuid), private.owner_list_admins(), private.owner_remove_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.submit_announcement(text,text,text,text,text,text,text,text,boolean,date,text),
  private.submit_content_correction(text,text,text,text,text,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION private.submit_parish_schedule(text,text,text,text,date,date,time,integer,text,text,text,text,boolean) TO anon;

CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT private.is_app_admin(); $$;
CREATE OR REPLACE FUNCTION public.is_app_owner()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT private.is_app_owner(); $$;
CREATE OR REPLACE FUNCTION public.is_foks_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT private.is_foks_admin(); $$;
CREATE OR REPLACE FUNCTION public.owner_add_admin(p_user_id uuid)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT private.owner_add_admin(p_user_id); $$;
CREATE OR REPLACE FUNCTION public.owner_list_admins()
RETURNS TABLE(user_id uuid, role text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT * FROM private.owner_list_admins(); $$;
CREATE OR REPLACE FUNCTION public.owner_remove_admin(p_user_id uuid)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT private.owner_remove_admin(p_user_id); $$;

CREATE OR REPLACE FUNCTION public.submit_announcement(
  p_type text, p_category text, p_title text, p_body text,
  p_contact_name text, p_contact_email text,
  p_contact_phone text DEFAULT NULL, p_public_phone text DEFAULT NULL,
  p_consent boolean DEFAULT false, p_event_date date DEFAULT NULL,
  p_event_place text DEFAULT NULL
)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.submit_announcement($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11); $$;
CREATE OR REPLACE FUNCTION public.submit_content_correction(
  p_category text, p_record_id text, p_record_name text,
  p_record_address text, p_correction text, p_contact_email text
)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.submit_content_correction($1,$2,$3,$4,$5,$6); $$;
CREATE OR REPLACE FUNCTION public.submit_parish_schedule(
  p_parish_key text, p_event_type text, p_title text, p_schedule_type text,
  p_event_date date, p_end_date date, p_event_time time without time zone,
  p_weekday integer, p_description text, p_source_url text,
  p_submitter_name text, p_submitter_email text, p_consent boolean
)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$ SELECT private.submit_parish_schedule($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13); $$;

REVOKE ALL ON FUNCTION public.is_app_admin(), public.is_app_owner(), public.is_foks_admin(),
  public.owner_add_admin(uuid), public.owner_list_admins(), public.owner_remove_admin(uuid),
  public.submit_announcement(text,text,text,text,text,text,text,text,boolean,date,text),
  public.submit_content_correction(text,text,text,text,text,text),
  public.submit_parish_schedule(text,text,text,text,date,date,time,integer,text,text,text,text,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_app_admin(), public.is_app_owner(), public.is_foks_admin(),
  public.owner_add_admin(uuid), public.owner_list_admins(), public.owner_remove_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_announcement(text,text,text,text,text,text,text,text,boolean,date,text),
  public.submit_content_correction(text,text,text,text,text,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_parish_schedule(text,text,text,text,date,date,time,integer,text,text,text,text,boolean) TO anon;

ALTER FUNCTION public.nr_schedule_touch_updated_at() SET search_path = '';
ALTER FUNCTION public.set_updated_at() SET search_path = '';

DROP POLICY IF EXISTS "Admins manage announcements" ON public.announcements;
DROP POLICY IF EXISTS "Public reads approved announcements" ON public.announcements;
CREATE POLICY announcements_public_read ON public.announcements FOR SELECT TO anon USING (status='approved' AND (expires_at IS NULL OR expires_at > now()));
CREATE POLICY announcements_authenticated_read ON public.announcements FOR SELECT TO authenticated USING ((status='approved' AND (expires_at IS NULL OR expires_at > now())) OR public.is_app_admin());
CREATE POLICY announcements_admin_insert ON public.announcements FOR INSERT TO authenticated WITH CHECK (public.is_app_admin());
CREATE POLICY announcements_admin_update ON public.announcements FOR UPDATE TO authenticated USING (public.is_app_admin()) WITH CHECK (public.is_app_admin());
CREATE POLICY announcements_admin_delete ON public.announcements FOR DELETE TO authenticated USING (public.is_app_admin());

DROP POLICY IF EXISTS bus_timetables_admin_all ON public.bus_timetables;
DROP POLICY IF EXISTS bus_timetables_public_published ON public.bus_timetables;
CREATE POLICY bus_timetables_public_read ON public.bus_timetables FOR SELECT TO anon USING (is_published = true);
CREATE POLICY bus_timetables_authenticated_read ON public.bus_timetables FOR SELECT TO authenticated USING (is_published = true OR public.is_app_admin());
CREATE POLICY bus_timetables_admin_insert ON public.bus_timetables FOR INSERT TO authenticated WITH CHECK (public.is_app_admin());
CREATE POLICY bus_timetables_admin_update ON public.bus_timetables FOR UPDATE TO authenticated USING (public.is_app_admin()) WITH CHECK (public.is_app_admin());
CREATE POLICY bus_timetables_admin_delete ON public.bus_timetables FOR DELETE TO authenticated USING (public.is_app_admin());

DROP POLICY IF EXISTS categories_public_read ON public.categories;
DROP POLICY IF EXISTS "FOKS admin manages categories" ON public.categories;
CREATE POLICY categories_admin_insert ON public.categories FOR INSERT TO authenticated WITH CHECK (public.is_foks_admin());
CREATE POLICY categories_admin_update ON public.categories FOR UPDATE TO authenticated USING (public.is_foks_admin()) WITH CHECK (public.is_foks_admin());
CREATE POLICY categories_admin_delete ON public.categories FOR DELETE TO authenticated USING (public.is_foks_admin());

DROP POLICY IF EXISTS company_removals_admin_insert ON public.company_removals;
DROP POLICY IF EXISTS company_removals_admin_read ON public.company_removals;

DROP POLICY IF EXISTS "Admins can manage POI business reviews" ON public.poi_business_reviews;
DROP POLICY IF EXISTS "Public can read approved POI business reviews" ON public.poi_business_reviews;
CREATE POLICY poi_business_reviews_public_read ON public.poi_business_reviews FOR SELECT TO anon USING (status='approved');
CREATE POLICY poi_business_reviews_authenticated_read ON public.poi_business_reviews FOR SELECT TO authenticated USING (status='approved' OR public.is_app_admin());
CREATE POLICY poi_business_reviews_admin_insert ON public.poi_business_reviews FOR INSERT TO authenticated WITH CHECK (public.is_app_admin());
CREATE POLICY poi_business_reviews_admin_update ON public.poi_business_reviews FOR UPDATE TO authenticated USING (public.is_app_admin()) WITH CHECK (public.is_app_admin());
CREATE POLICY poi_business_reviews_admin_delete ON public.poi_business_reviews FOR DELETE TO authenticated USING (public.is_app_admin());

DROP POLICY IF EXISTS waste_schedules_admin_all ON public.waste_schedules;
DROP POLICY IF EXISTS waste_schedules_public_published ON public.waste_schedules;
CREATE POLICY waste_schedules_public_read ON public.waste_schedules FOR SELECT TO anon USING (is_published = true);
CREATE POLICY waste_schedules_authenticated_read ON public.waste_schedules FOR SELECT TO authenticated USING (is_published = true OR public.is_app_admin());
CREATE POLICY waste_schedules_admin_insert ON public.waste_schedules FOR INSERT TO authenticated WITH CHECK (public.is_app_admin());
CREATE POLICY waste_schedules_admin_update ON public.waste_schedules FOR UPDATE TO authenticated USING (public.is_app_admin()) WITH CHECK (public.is_app_admin());
CREATE POLICY waste_schedules_admin_delete ON public.waste_schedules FOR DELETE TO authenticated USING (public.is_app_admin());
