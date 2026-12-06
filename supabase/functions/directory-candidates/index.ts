import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const publicKey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
    const url = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!token || !publicKey || !url || !serviceKey) return reply({ error: "Brak sesji lub konfiguracji serwera." }, 401);
    const caller = createClient(url, publicKey, { global: { headers: { Authorization: authHeader } }, auth: { autoRefreshToken: false, persistSession: false } });
    const service = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: authData, error: authError } = await caller.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Sesja wygasła. Zaloguj się ponownie." }, 401);
    const { data: isAdmin, error: roleError } = await caller.rpc("is_app_admin");
    if (roleError || isAdmin !== true) return reply({ error: "Operacja dostępna wyłącznie dla zatwierdzonego administratora." }, 403);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    if (action === "krs_lookup") {
      const krs = String(body.krs || "").replace(/[^0-9]/g, "");
      const register = String(body.register || "P");
      if (!/^[0-9]{10}$/.test(krs)) return reply({ error: "Numer KRS musi zawierać dokładnie 10 cyfr." }, 400);
      if (register !== "P" && register !== "S") return reply({ error: "Nieprawidłowy rodzaj rejestru KRS." }, 400);
      const krsUrl = "https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/" + krs + "?rejestr=" + register + "&format=json";
      const krsResponse = await fetch(krsUrl, { headers: { "Accept": "application/json" } });
      if (krsResponse.status === 404) return reply({ error: "Nie znaleziono podmiotu w wybranym rejestrze KRS." }, 404);
      if (!krsResponse.ok) return reply({ error: "Oficjalne API KRS zwróciło błąd HTTP " + krsResponse.status + "." }, 502);
      const krsData = await krsResponse.json().catch(() => null);
      if (!krsData || typeof krsData !== "object") return reply({ error: "API KRS zwróciło nieprawidłową odpowiedź JSON." }, 502);
      return reply({ success: true, krs, register, source: krsUrl, data: krsData });
    }
    if (action === "list") {
      const { data, error } = await service.from("directory_candidates").select("id,name,candidate_type,locality,address,postal_code,latitude,longitude,osm_type,osm_id,website,description,phone,email,contact_person,opening_hours,target_section,target_category_id,source_label,source_url,source_checked_at,verification_status,publication_status,requires_self_submission,notes,created_at").order("candidate_type", { ascending: true }).order("name", { ascending: true });
      if (error) return reply({ error: "Nie udało się pobrać kandydatów: " + error.message }, 500);
      const { data: categories, error: categoriesError } = await service.from("categories").select("id,name").order("name", { ascending: true });
      if (categoriesError) return reply({ error: "Nie udało się pobrać kategorii: " + categoriesError.message }, 500);
      return reply({ candidates: data || [], categories: categories || [] });
    }
    if (action === "update") {
      const id = String(body.id || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return reply({ error: "Nieprawidłowy identyfikator wpisu." }, 400);
      const allowed = ["name","candidate_type","locality","address","postal_code","latitude","longitude","website","description","phone","email","contact_person","opening_hours","target_section","target_category_id","source_label","source_url","notes","requires_self_submission"];
      const patch: Record<string, unknown> = {};
      for (const key of allowed) if (Object.prototype.hasOwnProperty.call(body, key)) patch[key] = body[key] === "" ? null : body[key];
      if (typeof patch.name !== "undefined" && (typeof patch.name !== "string" || !patch.name.trim())) return reply({ error: "Nazwa podmiotu jest wymagana." }, 400);
      if (typeof patch.candidate_type !== "undefined" && !["public_institution","fire_service","ngo","sports_club","community_group"].includes(String(patch.candidate_type))) return reply({ error: "Nieprawidłowy typ podmiotu." }, 400);
      if (typeof patch.target_category_id !== "undefined" && patch.target_category_id !== null) {
        const { data: cat } = await service.from("categories").select("id").eq("id", String(patch.target_category_id)).maybeSingle();
        if (!cat) return reply({ error: "Wybrana kategoria nie istnieje." }, 400);
      }
      patch.updated_at = new Date().toISOString();
      const { data, error } = await service.from("directory_candidates").update(patch).eq("id", id).eq("verification_status", "needs_review").select("id,name,candidate_type,locality,address,website,description,phone,email,contact_person,opening_hours,target_section,target_category_id,source_label,source_url,notes,requires_self_submission").maybeSingle();
      if (error) return reply({ error: "Nie udało się zapisać korekty: " + error.message }, 500);
      if (!data) return reply({ error: "Wpis nie oczekuje już na korektę. Odśwież listę." }, 409);
      return reply({ success: true, candidate: data, message: "Zapisano poprawki administratora." });
    }
    if (action === "publish") {
      const id = String(body.id || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return reply({ error: "Nieprawidłowy identyfikator wpisu." }, 400);
      const { data: candidate, error: candidateError } = await service.from("directory_candidates").select("*").eq("id", id).maybeSingle();
      if (candidateError || !candidate) return reply({ error: "Nie znaleziono kandydata." }, 404);
      if (candidate.verification_status !== "verified") return reply({ error: "Najpierw zweryfikuj wpis. Nie można opublikować niezweryfikowanych danych." }, 409);
      if (candidate.publication_status === "published") return reply({ success: true, message: "Ten wpis został już opublikowany." });
      const normalize = (value: string) => value.toLocaleLowerCase("pl").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
      const sourceDescription = candidate.description?.trim() || ("Informacja na podstawie: " + String(candidate.source_label || "źródło publiczne") + ".");
      const isFireService = candidate.candidate_type === "fire_service" || candidate.target_section === "Zdrowie i bezpieczeństwo";
      let duplicateName = "";
      if (isFireService) {
        const { data: existing, error: existingError } = await service.from("health_places").select("id,name").eq("type", "fire_station").eq("status", "approved");
        if (existingError) return reply({ error: "Nie udało się sprawdzić istniejących jednostek OSP: " + existingError.message }, 500);
        const match = (existing || []).find((row: {name:string}) => normalize(row.name) === normalize(candidate.name));
        if (match) duplicateName = match.name;
        else {
          const { error } = await service.from("health_places").insert({
            name: candidate.name, type: "fire_station", address: candidate.address || candidate.locality || null, postal_code: candidate.postal_code || null,
            latitude: candidate.latitude ?? null, longitude: candidate.longitude ?? null,
            phone: candidate.phone || null, email: candidate.email || null, website: candidate.website || candidate.source_url || null,
            description: sourceDescription, status: "approved"
          });
          if (error) return reply({ error: "Nie udało się opublikować jednostki OSP: " + error.message }, 500);
        }
      } else {
        const category = candidate.candidate_type === "public_institution" ? "Instytucje" :
          candidate.candidate_type === "community_group" ? "Pozostałe profile" : "NGO";
        const { data: existing, error: existingError } = await service.from("ngo_entries").select("id,name");
        if (existingError) return reply({ error: "Nie udało się sprawdzić istniejących wpisów NGO: " + existingError.message }, 500);
        const match = (existing || []).find((row: {name:string}) => normalize(row.name) === normalize(candidate.name));
        if (match) duplicateName = match.name;
        else {
          const { error } = await service.from("ngo_entries").insert({
            category, name: candidate.name, url: candidate.website || candidate.source_url,
            description: sourceDescription, address: candidate.address || candidate.locality || null, postal_code: candidate.postal_code || null,
            latitude: candidate.latitude ?? null, longitude: candidate.longitude ?? null,
            phone: candidate.phone || null, email: candidate.email || null, contact_person: candidate.contact_person || null,
            status: "approved"
          });
          if (error) return reply({ error: "Nie udało się opublikować wpisu w Spisie NGO: " + error.message }, 500);
        }
      }
      const { error: markError } = await service.from("directory_candidates").update({
        publication_status: "published", updated_at: new Date().toISOString()
      }).eq("id", id).eq("verification_status", "verified").eq("publication_status", "not_published");
      if (markError) return reply({ error: "Wpis został dodany, ale nie udało się zapisać statusu publikacji. Odśwież listę i zgłoś ten komunikat administratorowi: " + markError.message }, 500);
      return reply({
        success: true,
        duplicate: !!duplicateName,
        message: duplicateName
          ? "Nie utworzono duplikatu. W katalogu jest już wpis: " + duplicateName + ". Kandydat oznaczony jako obsłużony."
          : (isFireService ? "Jednostka OSP została opublikowana w dziale Zdrowie i bezpieczeństwo." : "Wpis został opublikowany w Spisie NGO Rędziny.")
      });
    }
    if (action === "verify" || action === "reject") {
      const id = String(body.id || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return reply({ error: "Nieprawidłowy identyfikator wpisu." }, 400);
      const { data: current, error: readError } = await service.from("directory_candidates").select("id,verification_status").eq("id", id).maybeSingle();
      if (readError || !current) return reply({ error: "Nie znaleziono wpisu." }, 404);
      if (current.verification_status !== "needs_review") return reply({ error: "Ten wpis został już rozpatrzony. Odśwież listę." }, 409);
      const nextStatus = action === "verify" ? "verified" : "rejected";
      const { data, error } = await service.from("directory_candidates").update({ verification_status: nextStatus, publication_status: "not_published", updated_at: new Date().toISOString() }).eq("id", id).eq("verification_status", "needs_review").select("id,verification_status,publication_status").maybeSingle();
      if (error) return reply({ error: "Nie udało się zapisać decyzji: " + error.message }, 500);
      if (!data) return reply({ error: "Wpis został w międzyczasie zmieniony. Odśwież listę." }, 409);
      return reply({ success: true, candidate: data, message: action === "verify" ? "Weryfikacja zakończona. Wpis nadal nie jest opublikowany." : "Wpis odrzucono. Nie został opublikowany." });
    }
    return reply({ error: "Nieznana operacja." }, 400);
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message : "Wystąpił nieoczekiwany błąd." }, 500);
  }
});