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
    if (action === "list") {
      const { data, error } = await service.from("directory_candidates").select("id,name,candidate_type,locality,address,website,description,phone,email,contact_person,opening_hours,target_section,target_category_id,source_label,source_url,source_checked_at,verification_status,publication_status,requires_self_submission,notes,created_at").order("candidate_type", { ascending: true }).order("name", { ascending: true });
      if (error) return reply({ error: "Nie udało się pobrać kandydatów: " + error.message }, 500);
      const { data: categories, error: categoriesError } = await service.from("categories").select("id,name").order("name", { ascending: true });
      if (categoriesError) return reply({ error: "Nie udało się pobrać kategorii: " + categoriesError.message }, 500);
      return reply({ candidates: data || [], categories: categories || [] });
    }
    if (action === "update") {
      const id = String(body.id || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return reply({ error: "Nieprawidłowy identyfikator wpisu." }, 400);
      const allowed = ["name","candidate_type","locality","address","website","description","phone","email","contact_person","opening_hours","target_section","target_category_id","source_label","source_url","notes","requires_self_submission"];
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