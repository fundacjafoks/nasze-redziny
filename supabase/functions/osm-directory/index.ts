import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function clean(value: unknown, max = 500) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}
function postalFrom(address: string, postal: string) {
  const match = (postal || address).match(/\b\d{2}[- ]?\d{3}\b/);
  return match ? match[0].replace(/[ ]/, "-") : "";
}
function addressFrom(tags: Record<string, string>) {
  const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
  return [street, tags["addr:postcode"], tags["addr:city"] || tags["addr:place"] || tags["addr:suburb"]].filter(Boolean).join(", ");
}
function localCoords(lat: unknown, lon: unknown) {
  const latitude = Number(lat), longitude = Number(lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < 50.55 || latitude > 51.15 || longitude < 18.65 || longitude > 19.75) return null;
  return { latitude, longitude };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "geocode") {
      const address = clean(body.address, 300);
      const postalCode = clean(body.postal_code, 12);
      const city = clean(body.city || body.locality, 120);
      const county = clean(body.county, 120);
      const state = clean(body.state || body.region, 120);
      const country = clean(body.country, 100) || "Polska";
      if (!address && !city && !postalCode) return reply({ error: "Podaj adres, miejscowość lub kod pocztowy." }, 400);

      const fullAddress = [address, postalCode, city, county, state, country].filter(Boolean).join(", ");
      const queries = Array.from(new Set([fullAddress, [address, city, postalCode, country].filter(Boolean).join(", "), [city, postalCode, country].filter(Boolean).join(", ")].filter(Boolean)));
      const validCoords = (lat: unknown, lon: unknown) => {
        const latitude = Number(lat), longitude = Number(lon);
        return Number.isFinite(latitude) && Number.isFinite(longitude) && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180
          ? { latitude, longitude } : null;
      };
      let lastStatus = "";
      for (const query of queries) {
        try {
          const photonUrl = "https://photon.komoot.io/api/?limit=8&lang=pl&q=" + encodeURIComponent(query);
          const response = await fetch(photonUrl, { headers: { "Accept": "application/json", "User-Agent": "NaszeRedziny-FOKS/1.0" } });
          if (!response.ok) { lastStatus = "Photon HTTP " + response.status; continue; }
          const data = await response.json();
          const features = Array.isArray(data?.features) ? data.features : [];
          for (const feature of features) {
            const c = feature?.geometry?.coordinates;
            const coords = Array.isArray(c) ? validCoords(c[1], c[0]) : null;
            if (coords) return reply({ success: true, ...coords, source: "OpenStreetMap / Photon", matched: feature?.properties?.name || query });
          }
        } catch (error) { lastStatus = error instanceof Error ? error.message : "Błąd Photon"; }
      }
      await sleep(1100);
      for (const query of queries) {
        try {
          const params = new URLSearchParams({ format: "jsonv2", limit: "8", addressdetails: "1" });
          if (/^(polska|poland)$/i.test(country)) params.set("countrycodes", "pl");
          if (address) params.set("street", address);
          if (city) params.set("city", city);
          if (postalCode) params.set("postalcode", postalCode);
          if (county) params.set("county", county);
          if (state) params.set("state", state);
          if (country) params.set("country", country);
          if (!address && !city && !postalCode) params.set("q", query);
          const nomUrl = "https://nominatim.openstreetmap.org/search?" + params.toString();
          const response = await fetch(nomUrl, { headers: { "Accept": "application/json", "Accept-Language": "pl", "User-Agent": "NaszeRedziny-FOKS/1.0" } });
          if (!response.ok) { lastStatus = "Nominatim HTTP " + response.status; continue; }
          const rows = await response.json();
          if (!Array.isArray(rows)) continue;
          for (const row of rows) {
            const coords = validCoords(row.lat, row.lon);
            if (coords) return reply({ success: true, ...coords, source: "OpenStreetMap / Nominatim", matched: row.display_name || query });
          }
        } catch (error) { lastStatus = error instanceof Error ? error.message : "Błąd Nominatim"; }
      }
      return reply({ error: "Nie znaleziono współrzędnych dla podanego adresu w Polsce. " + (lastStatus ? "Ostatni komunikat usługi: " + lastStatus : "Sprawdź ulicę, miejscowość i kod pocztowy.") }, 404);
    }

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

    if (action === "search") {
      const kind = String(body.kind || "all");
      if (!["all", "businesses", "fire_service", "institutions"].includes(kind)) return reply({ error: "Nieprawidłowy rodzaj wyszukiwania." }, 400);
      const clauses: string[] = [];
      const around = "around:15000,50.859,19.22";
      if (kind === "all" || kind === "businesses") {
        for (const key of ["shop", "office", "craft", "tourism", "leisure"]) clauses.push(`nwr(${around})["name"]["${key}"];`);
        clauses.push(`nwr(${around})["name"]["amenity"~"restaurant|cafe|fast_food|pharmacy|doctors|clinic|hospital|dentist|veterinary|bank|post_office"];`);
      }
      if (kind === "all" || kind === "fire_service") clauses.push(`nwr(${around})["name"]["amenity"="fire_station"];`);
      if (kind === "all" || kind === "institutions") clauses.push(`nwr(${around})["name"]["amenity"~"school|college|university|community_centre|social_facility|police|library|townhall|clinic|hospital"];`);
      const query = "[out:json][timeout:25];(" + clauses.join("") + ");out center tags 250;";
      // Overpass instances may temporarily reject requests (e.g. HTTP 406/429).
      // Send a standard form-encoded POST and try independent public mirrors.
      const endpoints = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
      ];
      let data: any = null;
      const failures: string[] = [];
      for (const endpoint of endpoints) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 14000);
        try {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
              "Accept": "application/json",
              "User-Agent": "NaszeRedziny-FOKS/1.1 (https://github.com/fundacjafoks/nasze-redziny)",
            },
            body: new URLSearchParams({ data: query }).toString(),
            signal: controller.signal,
          });
          if (!response.ok) {
            failures.push(new URL(endpoint).host + " HTTP " + response.status);
            continue;
          }
          data = await response.json();
          break;
        } catch (error) {
          failures.push(new URL(endpoint).host + " " + (error instanceof Error ? error.message : "błąd połączenia"));
        } finally {
          clearTimeout(timeout);
        }
      }
      if (!data) return reply({
        error: "Nie udało się połączyć z żadnym serwerem OpenStreetMap Overpass. " + failures.join("; ") + ". Spróbuj ponownie za chwilę."
      }, 502);
      const elements = Array.isArray(data?.elements) ? data.elements : [];
      const results = elements.map((item: any) => {
        const tags = item.tags || {};
        const center = item.center || {};
        const coords = localCoords(item.lat ?? center.lat, item.lon ?? center.lon);
        const amenity = tags.amenity || "";
        const fire = amenity === "fire_station";
        const institution = /^(school|college|university|community_centre|social_facility|police|library|townhall|clinic|hospital)$/.test(amenity);
        const osmType = String(item.type || "node"), osmId = String(item.id);
        const address = addressFrom(tags);
        return {
          osm_type: osmType, osm_id: osmId, name: clean(tags.name, 180),
          kind: fire ? "fire_service" : institution ? "institution" : "business",
          category: clean(tags.shop || tags.amenity || tags.office || tags.craft || tags.leisure || tags.tourism, 80),
          address, postal_code: clean(tags["addr:postcode"], 12),
          locality: clean(tags["addr:city"] || tags["addr:place"] || tags["addr:suburb"] || "Gmina Rędziny", 100),
          phone: clean(tags.phone || tags["contact:phone"], 80),
          website: clean(tags.website || tags["contact:website"], 300),
          opening_hours: clean(tags.opening_hours, 180),
          latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null,
          source_url: "https://www.openstreetmap.org/" + osmType + "/" + osmId,
        };
      }).filter((x: any) => x.name && (kind === "all" || (kind === "businesses" && x.kind === "business") || (kind === "fire_service" && x.kind === "fire_service") || (kind === "institutions" && x.kind === "institution")));
      const unique = Array.from(new Map(results.map((x: any) => [x.osm_type + "/" + x.osm_id, x])).values()).slice(0, 250);
      return reply({ success: true, count: unique.length, results: unique, source: "OpenStreetMap Overpass", radius_km: 15 });
    }

    if (action === "queue") {
      const osmType = clean(body.osm_type, 12), osmId = clean(body.osm_id, 30);
      const candidateType = String(body.candidate_type || "");
      if (!["node", "way", "relation"].includes(osmType) || !/^\d+$/.test(osmId)) return reply({ error: "Nieprawidłowy identyfikator obiektu OSM." }, 400);
      if (!["fire_service", "public_institution"].includes(candidateType)) return reply({ error: "Do kolejki tej ścieżki można dodać OSP lub instytucję publiczną." }, 400);
      const name = clean(body.name, 180);
      if (!name) return reply({ error: "Obiekt OSM nie ma nazwy." }, 400);
      const coords = localCoords(body.latitude, body.longitude);
      const sourceUrl = "https://www.openstreetmap.org/" + osmType + "/" + osmId;
      const record = {
        name, candidate_type: candidateType, locality: clean(body.locality, 100) || "Gmina Rędziny",
        address: clean(body.address, 240) || null, postal_code: clean(body.postal_code, 12) || null,
        phone: clean(body.phone, 80) || null, website: clean(body.website, 300) || null,
        opening_hours: clean(body.opening_hours, 180) || null,
        latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null,
        source_label: "OpenStreetMap", source_url: sourceUrl,
        osm_type: osmType, osm_id: osmId, requires_self_submission: false,
        notes: "Dane pobrane z OpenStreetMap. Przed publikacją sprawdź aktualność i poprawność informacji."
      };
      const { data, error } = await service.from("directory_candidates").upsert(record, { onConflict: "osm_type,osm_id" }).select("id,name,verification_status,publication_status").single();
      if (error) return reply({ error: "Nie udało się dodać do kolejki weryfikacji: " + error.message }, 500);
      return reply({ success: true, candidate: data, message: "Dodano do kolejki weryfikacji. Wpis nie jest opublikowany." });
    }

    return reply({ error: "Nieznana operacja." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Wystąpił nieoczekiwany błąd.";
    return reply({ error: message }, 500);
  }
});
