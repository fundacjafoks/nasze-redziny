"use strict";
var CACHE_NAME = "nasze-redziny-app-v18";
var CORE_ASSETS = ["./index.html"];
var OPTIONAL_ASSETS = [
  "./supabase-config.js",
  "./supabase-app.js",
  "./directory-modules.js",
  "./news.json",
  "./bip-news.json",
  "./schedule.json",
  "./gzk-2027.json",
  "./gzk-2027/1.-Czestochowa-Pilsudskiego (1).pdf",
  "./gzk-2027/1.-KAROLINA (1).pdf",
  "./gzk-2027/10-.-RUDNIKI-NOWE-III (1).pdf",
  "./gzk-2027/10.-Redziny-Wolnosci-Gorka (1).pdf",
  "./gzk-2027/11.-RUDNIKI-MOST (1).pdf",
  "./gzk-2027/11.-Redziny-Urzad-Gminy (1).pdf",
  "./gzk-2027/12.-RUDNIKI-KSIEGARNIA.pdf",
  "./gzk-2027/12.-Redziny-Kosciol (1).pdf",
  "./gzk-2027/13.-RUDNIKI-LIPOWKA.pdf",
  "./gzk-2027/13.-Redziny-Okupnicka (1).pdf",
  "./gzk-2027/14.-OSIEDLE (1).pdf",
  "./gzk-2027/14.-Redziny-Osiedle (1).pdf",
  "./gzk-2027/15.-OKUPNICKA (1).pdf",
  "./gzk-2027/15.-Rudniki-Lipowka.pdf",
  "./gzk-2027/16.-REDZINY-KOSCIOL.pdf",
  "./gzk-2027/16.-Rudniki-Ksiegarnia (1).pdf",
  "./gzk-2027/17.-Rudniki-Most (1).pdf",
  "./gzk-2027/17.-URZAD-GMINY (1).pdf",
  "./gzk-2027/18.-Rudniki-Nowe-III (1).pdf",
  "./gzk-2027/18.-WOLNOSCI-GORKA (1).pdf",
  "./gzk-2027/19.-Rudniki-Nowe-II (1).pdf",
  "./gzk-2027/19.-TENISOWA (1).pdf",
  "./gzk-2027/2.-Czestochowa-Stary-Rynek (1).pdf",
  "./gzk-2027/2.-KAROLINA-I (1).pdf",
  "./gzk-2027/20.-Rudniki-Nowe-I (1).pdf",
  "./gzk-2027/20.-WYCZERPY-GORNE (1).pdf",
  "./gzk-2027/21.-Koscielec-Wiatrakowa (1).pdf",
  "./gzk-2027/21.-WYCZERPY-DOLNE (1).pdf",
  "./gzk-2027/22.-HUBERMANA (1).pdf",
  "./gzk-2027/22.-Koscielec-Straz (1).pdf",
  "./gzk-2027/23.-DICKENSA (1).pdf",
  "./gzk-2027/23.-Koscielec-Przychodnia.pdf",
  "./gzk-2027/24.-CMENTARNA (1).pdf",
  "./gzk-2027/24.-Koscielec-Cmentarz-Kierunek-Karolina.pdf",
  "./gzk-2027/25.-III-KRZYZY (1).pdf",
  "./gzk-2027/25.-Koscielec-Madalinska.pdf",
  "./gzk-2027/26.-Karolina-I.pdf",
  "./gzk-2027/26.-PL.-DASZYNSKIEGO (1).pdf",
  "./gzk-2027/27.-KONIN-SZKOLNA.pdf",
  "./gzk-2027/27.-Rudniki-Cementownia.pdf",
  "./gzk-2027/28.-Konin-Straz.pdf",
  "./gzk-2027/28.-SLONECZNA.pdf",
  "./gzk-2027/29.-Konin-Wapienna.pdf",
  "./gzk-2027/29.-SPACEROWA.pdf",
  "./gzk-2027/3.-Czestochowa-Rondo-III-Krzyzy (1).pdf",
  "./gzk-2027/3.-KOSCIELEC-MADALINSKA.pdf",
  "./gzk-2027/30.-LESNA.pdf",
  "./gzk-2027/30.-Latosowka-Lesna.pdf",
  "./gzk-2027/31.-KONIN-WAPIENNA.pdf",
  "./gzk-2027/31.-Latosowka-Spacerowa.pdf",
  "./gzk-2027/32.-KONIN-STRAZ.pdf",
  "./gzk-2027/32.-Latosowka-Sloneczna.pdf",
  "./gzk-2027/33.-CEMENTOWNIA.pdf",
  "./gzk-2027/33.-Konin-Szkolna.pdf",
  "./gzk-2027/34.-MARIANKA.pdf",
  "./gzk-2027/34.-Redziny-Mstowska-II.pdf",
  "./gzk-2027/35.-MARIANKA-I.pdf",
  "./gzk-2027/35.-Redziny-Mstowska-I.pdf",
  "./gzk-2027/36.-MARIANKA-II.pdf",
  "./gzk-2027/36.-Redziny-Dzialkowiczow.pdf",
  "./gzk-2027/37.-MARIANKA-BLOKI.pdf",
  "./gzk-2027/37.-Redziny-Osiedle-ul.-Wesola.pdf",
  "./gzk-2027/38.-REDZINY-PRZEJAZD.pdf",
  "./gzk-2027/38.-Redziny-Wesola.pdf",
  "./gzk-2027/39.-REDZINY-KOSCIUSZKI.pdf",
  "./gzk-2027/39.-Redziny-Kosciuszki (1).pdf",
  "./gzk-2027/4.-Czestochowa-Cmentarna (1).pdf",
  "./gzk-2027/4.-KOSCIELEC-CMENTARZ.pdf",
  "./gzk-2027/40.-REDZINY-WESOLA.pdf",
  "./gzk-2027/40.-Redziny-Przejazd.pdf",
  "./gzk-2027/41.-Marianka-Bloki.pdf",
  "./gzk-2027/41.-OSIEDLE-UL.WESOLA.pdf",
  "./gzk-2027/42.-Marianka-II.pdf",
  "./gzk-2027/42.-REDZINY-DZIALKOWICZOW.pdf",
  "./gzk-2027/43.-Marianka-I.pdf",
  "./gzk-2027/43.-REDZINY-MSTOWSKA-I.pdf",
  "./gzk-2027/44.-REDZINY-MSTOWSKA-II.pdf",
  "./gzk-2027/5.-Czestochowa-Dickensa (1).pdf",
  "./gzk-2027/5.-KOSCIELEC-PRZYCHODNIA.pdf",
  "./gzk-2027/6.-Czestochowa-Hubermana (1).pdf",
  "./gzk-2027/6.-KOSCIELEC-STRAZ.pdf",
  "./gzk-2027/7.-Czestochowa-Wyczerpy-Dolne (1).pdf",
  "./gzk-2027/7.-KOSCIELEC-WIATRAKOWA.pdf",
  "./gzk-2027/8.-Czestochowa-Wyczerpy-Gorne (1).pdf",
  "./gzk-2027/8.-RUDNIKI-NOWE-I (1).pdf",
  "./gzk-2027/9.-RUDNIKI-NOWE-II (1).pdf",
  "./gzk-2027/9.-Redziny-Strefa (1).pdf",
  "./informator_gminny.json",
  "./icon.jpg",
  "./splash.jpg",
  "./senior.html",
  "./senior.css",
  "./senior.js",
  "./standardy.html",
  "./standardy.css",
  "./standardy.js",
  "./standardy-tresc.js"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(CORE_ASSETS).then(function () {
          return Promise.all(OPTIONAL_ASSETS.map(function (url) {
            return cache.add(url).catch(function () { return null; });
          }));
        });
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys
        .filter(function (key) {
          return (key.indexOf("nasze-redziny-app-") === 0 ||
                  key.indexOf("nasze-redziny-offline-") === 0) &&
                 key !== CACHE_NAME;
        })
        .map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  var isNavigation = request.mode === "navigate";
  var isAppScript = request.destination === "script" &&
    (url.pathname.endsWith("/supabase-app.js") ||
     url.pathname.endsWith("/supabase-config.js") ||
     url.pathname.endsWith("/directory-modules.js"));

  if (isNavigation || isAppScript) {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response.ok) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, copy);
          });
        }
        return response;
      }).catch(function () {
        return caches.open(CACHE_NAME).then(function (cache) {
          return cache.match(request, { ignoreSearch: true })
            .then(function (cached) {
              if (cached) return cached;
              if (isNavigation) return cache.match("./index.html");
              return new Response("Offline — skrypt aplikacji nie jest dostępny.", {
                status: 503,
                headers: { "Content-Type": "text/plain; charset=utf-8" }
              });
            });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(request).then(function (cached) {
        if (cached) return cached;
        return fetch(request).then(function (response) {
          if (response.ok) cache.put(request, response.clone());
          return response;
        }).catch(function () {
          return new Response("Offline — zasób nie został zapisany na urządzeniu.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        });
      });
    })
  );
});
