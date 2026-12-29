"use strict";
var CACHE_NAME = "nasze-redziny-app-v19";
var CORE_ASSETS = ["./index.html"];
var OPTIONAL_ASSETS = [
  "./supabase-config.js",
  "./supabase-app.js",
  "./directory-modules.js",
  "./news.json",
  "./bip-news.json",
  "./schedule.json",
  "./gzk-2027-timetable.json",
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
