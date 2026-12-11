"use strict";
(function () {
  var cfg = window;
  var BASE = String(cfg.NR_SUPABASE_URL || "").replace(/\/$/, "");
  var KEY = String(cfg.NR_SUPABASE_KEY || "");
  var tables = {
    companies: { node: "businessList", search: "businessSearch", filter: "businessType", label: "firm i usług" },
    health: { node: "healthList", search: "healthSearch", filter: "healthType", label: "placówek i punktów" },
    ngo: { node: "ngoList", search: "ngoSearch", filter: "ngoType", label: "organizacji i instytucji" }
  };
  var data = { companies: [], health: [], ngo: [], categories: [] };
  var busy = false, lastLoad = 0, timer = null;

  function el(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function safeUrl(value) {
    var s = String(value || "").trim();
    return /^https?:\/\//i.test(s) ? s : "";
  }
  function actionLink(url, label) {
    var u = safeUrl(url);
    return u ? '<a class="btn sm" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>' : "";
  }
  function mapUrl(row) {
    var query = row.latitude != null && row.longitude != null
      ? row.latitude + "," + row.longitude
      : [row.name, row.address, row.postal_code, row.city, "Polska"].filter(Boolean).join(" ");
    return query ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query) : "";
  }
  function contactActions(row) {
    var out = [];
    if (row.phone) out.push('<a class="btn sm call" href="tel:' + esc(String(row.phone).replace(/[^0-9+*#,;]/g, "")) + '">Zadzwoń</a>');
    if (row.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) out.push('<a class="btn sm" href="mailto:' + esc(row.email) + '">E-mail</a>');
    if (row.website || row.url) out.push(actionLink(row.website || row.url, "Strona WWW"));
    if (row.facebook_url || row.facebook) out.push(actionLink(row.facebook_url || row.facebook, "Facebook"));
    if (mapUrl(row)) out.push(actionLink(mapUrl(row), "Mapa Google"));
    return out.join("");
  }
  function status(node, message, error) {
    var box = el(node);
    if (!box) return;
    box.innerHTML = '<p class="meta" role="status">' + esc(message) + (error ? ' <button class="btn sm" type="button" data-directory-retry>Spróbuj ponownie</button>' : "") + '</p>';
  }
  function rowCard(row, kind) {
    var category = kind === "companies" ? (row.category_name || "Firma / usługa")
      : kind === "health" ? healthLabel(row.type)
      : (row.category || "Organizacja");
    var address = [row.address, row.postal_code, row.city].filter(Boolean).join(", ");
    var description = row.description ? '<p>' + esc(row.description) + '</p>' : "";
    var logo = safeUrl(row.logo_url);
    var image = logo ? '<img src="' + esc(logo) + '" alt="" loading="lazy" referrerpolicy="no-referrer" style="width:54px;height:54px;object-fit:contain;border-radius:10px;float:right;margin:0 0 8px 10px">' : "";
    return '<article class="card directory-entry"><div>' + image + '<h3>' + esc(row.name) + '</h3><p class="meta">' + esc(category) + '</p>' +
      (address ? '<p>' + esc(address) + '</p>' : '<p class="meta">Adres nie został podany.</p>') + description +
      (row.opening_hours ? '<p class="meta">Godziny: ' + esc(row.opening_hours) + '</p>' : "") +
      (row.phone ? '<p class="meta">Telefon: ' + esc(row.phone) + '</p>' : "") +
      '<div class="directory-entry-actions">' + contactActions(row) + '</div></div></article>';
  }
  function healthLabel(type) {
    var labels = { pharmacy: "Apteka", clinic: "Przychodnia", doctor: "Lekarz", doctors: "Lekarze", dentist: "Dentysta", veterinary: "Weterynarz", aed: "AED – defibrylator", fire_station: "OSP i remiza", hydrant: "Hydrant", first_aid: "Pierwsza pomoc", other: "Inne" };
    return labels[type] || "Zdrowie i bezpieczeństwo";
  }
  function matches(row, kind, query, filter) {
    var hay;
    if (kind === "companies") {
      hay = [row.name,row.category_name,row.description,row.address,row.postal_code,row.city,row.phone,row.email,row.website,row.facebook,row.facebook_url].join(" ");
      if (filter !== "all" && String(row.category_name || "").toLocaleLowerCase("pl") !== filter.toLocaleLowerCase("pl")) return false;
    } else if (kind === "health") {
      hay = [row.name,row.type,row.description,row.address,row.postal_code,row.city,row.phone,row.email,row.website,row.opening_hours].join(" ");
      if (filter !== "all" && row.type !== filter) return false;
    } else {
      hay = [row.name,row.category,row.description,row.address,row.postal_code,row.city,row.phone,row.email,row.url,row.facebook_url].join(" ");
      if (filter !== "all") {
        var c = String(row.category || "").toLocaleLowerCase("pl");
        if (filter === "ngo" && !/fundacj|stowarzysz|ngo|klub|organizacj/.test(c)) return false;
        if (filter === "institutions" && !/instytucj|gmina|szko|bibliotek|urząd|urzad|ośrodek|osrodek/.test(c)) return false;
        if (filter === "worship" && !/parafi|kościo|koscio|kaplic|kult/.test(c)) return false;
        if (filter === "other" && /fundacj|stowarzysz|ngo|klub|organizacj|instytucj|gmina|szko|bibliotek|urząd|urzad|ośrodek|osrodek|parafi|kościo|koscio|kaplic|kult/.test(c)) return false;
      }
    }
    return !query || hay.toLocaleLowerCase("pl").indexOf(query) >= 0;
  }
  function render(kind) {
    var conf = tables[kind], box = el(conf.node);
    if (!box) return;
    var q = (el(conf.search) && el(conf.search).value || "").trim().toLocaleLowerCase("pl");
    var f = el(conf.filter) ? el(conf.filter).value : "all";
    var rows = data[kind].filter(function (r) { return matches(r, kind, q, f); });
    box.innerHTML = '<h2>Lista ' + conf.label + ' <span class="meta">(' + rows.length + ')</span></h2>' +
      (rows.length ? rows.map(function (r) { return rowCard(r, kind); }).join("") : '<p class="meta">' +
      (data[kind].length ? 'Brak wpisów pasujących do wyszukiwania. Zmień frazę lub filtr.' : 'Brak zatwierdzonych wpisów w bazie.') + '</p>') +
      '<p class="meta nr-directory-source">Źródło: baza SQL Fundacji FOKS · ' + data[kind].length + ' zatwierdzonych wpisów.</p>';
  }
  function query(table, select) {
    var url = BASE + "/rest/v1/" + table + "?select=" + encodeURIComponent(select) + "&status=eq.approved&order=name.asc&limit=1000";
    return fetch(url, { method: "GET", cache: "no-store", headers: { apikey: KEY, Accept: "application/json" } })
      .then(function (response) {
        if (!response.ok) return response.text().then(function (t) { throw new Error("Supabase " + response.status + ": " + t.slice(0, 220)); });
        return response.json();
      });
  }
  function load() {
    if (busy || !BASE || !KEY) return Promise.resolve();
    busy = true;
    Object.keys(tables).forEach(function (k) { status(tables[k].node, "Łączenie z bazą SQL…"); });
    var categoryPromise = fetch(BASE + "/rest/v1/categories?select=id,name&limit=1000", {
      cache: "no-store", headers: { apikey: KEY, Accept: "application/json" }
    }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    function loadOne(kind, table, fields) {
      return query(table, fields).then(function (rows) {
        rows = rows || [];
        if (kind === "companies") {
          return categoryPromise.then(function (categories) {
            data.categories = categories || [];
            var cats = {};
            data.categories.forEach(function (c) { cats[c.id] = c.name; });
            data.companies = rows.map(function (r) {
              r.category_name = cats[r.category_id] || "Firma / usługa";
              return r;
            });
            render("companies");
          });
        }
        data[kind] = rows;
        render(kind);
      }).catch(function (error) {
        status(tables[kind].node, "Nie udało się pobrać danych tego katalogu z bazy SQL. " + error.message, true);
      });
    }
    return Promise.all([
      loadOne("companies", "companies", "id,name,category_id,description,address,postal_code,city,phone,email,website,facebook,facebook_url,logo_url,latitude,longitude,status"),
      loadOne("health", "health_places", "id,name,type,address,postal_code,city,country,phone,email,website,facebook_url,opening_hours,description,logo_url,latitude,longitude,status"),
      loadOne("ngo", "ngo_entries", "id,name,category,url,description,address,postal_code,city,phone,email,contact_person,logo_url,facebook_url,latitude,longitude,status")
    ]).then(function () {
      lastLoad = Date.now();
      window.dispatchEvent(new CustomEvent("nr-directories-loaded", { detail: {
        companies: data.companies.length, health: data.health.length, ngo: data.ngo.length
      } }));
    }).finally(function () { busy = false; });
  }
  function bind() {
    Object.keys(tables).forEach(function (kind) {
      var c = tables[kind], search = el(c.search), filter = el(c.filter);
      if (search) search.addEventListener("input", function () { render(kind); }, true);
      if (filter) filter.addEventListener("change", function () { render(kind); }, true);
    });
    document.addEventListener("input", function (event) {
      if (event.target && ["businessSearch","healthSearch","ngoSearch"].indexOf(event.target.id) >= 0) { event.stopImmediatePropagation(); render(event.target.id === "businessSearch" ? "companies" : event.target.id === "healthSearch" ? "health" : "ngo"); }
    }, true);
    document.addEventListener("change", function (event) {
      if (event.target && ["businessType","healthType","ngoType"].indexOf(event.target.id) >= 0) { event.stopImmediatePropagation(); render(event.target.id === "businessType" ? "companies" : event.target.id === "healthType" ? "health" : "ngo"); }
    }, true);
    document.addEventListener("click", function (event) {
      if (event.target && event.target.closest("[data-directory-retry]")) load();
    }, true);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && Date.now() - lastLoad > 45000) load();
    });
    window.addEventListener("online", load);
    timer = window.setInterval(function () { if (!document.hidden && Date.now() - lastLoad > 60000) load(); }, 15000);
  }
  window.NRDirectories = { reload: load, render: render, getCounts: function () { return { companies: data.companies.length, health: data.health.length, ngo: data.ngo.length }; } };
  window.NR_DIRECTORY_BRIDGE = function () { /* Stary mechanizm nie steruje nowymi katalogami. */ };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { bind(); load(); });
  else { bind(); load(); }
})();