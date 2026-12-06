"use strict";
var CACHE_NAME="nasze-redziny-offline-v6";
var CORE_ASSETS=[
 "./index.html",
 "./offline-map.js",
 "./maplibre-gl.js",
 "./maplibre-gl.css"
];
var MAP_DATA_ASSET="./offline-map.geojson";
var OPTIONAL_ASSETS=[
 "./supabase-config.js",
 "./supabase-app.js",
 "./news.json",
 "./schedule.json",
 "./gzk-data.json",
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
self.addEventListener("install",function(event){
 event.waitUntil(
  caches.open(CACHE_NAME)
   .then(function(cache){
    return cache.addAll(CORE_ASSETS).then(function(){
     return Promise.all(OPTIONAL_ASSETS.map(function(url){return cache.add(url).catch(function(){return null})}));
    });
   })
   .then(function(){return self.skipWaiting()})
 );
});
self.addEventListener("activate",function(event){
 event.waitUntil(
  caches.keys().then(function(keys){
   return Promise.all(keys.filter(function(key){return key.indexOf("nasze-redziny-offline-")===0&&key!==CACHE_NAME}).map(function(key){return caches.delete(key)}));
  }).then(function(){return self.clients.claim()})
 );
});
self.addEventListener("message",function(event){
 if(!event.data||event.data.type!=="CACHE_OFFLINE_MAP")return;
 event.waitUntil(
  caches.open(CACHE_NAME).then(function(cache){
   return cache.addAll(CORE_ASSETS.concat([MAP_DATA_ASSET])).then(function(){
    return Promise.all(OPTIONAL_ASSETS.map(function(url){return cache.add(url).catch(function(){return null})}));
   });
  }).then(function(){
   if(event.source)event.source.postMessage({type:"OFFLINE_MAP_READY",ok:true});
  }).catch(function(error){
   if(event.source)event.source.postMessage({type:"OFFLINE_MAP_READY",ok:false,error:String(error&&error.message||error)});
  })
 );
});
self.addEventListener("fetch",function(event){
 var request=event.request;
 if(request.method!=="GET")return;
 var url=new URL(request.url);
 if(url.origin!==self.location.origin)return;
 event.respondWith(
  caches.match(request).then(function(cached){
   if(cached)return cached;
   return fetch(request).then(function(response){
    if(response.ok){
     var copy=response.clone();
     caches.open(CACHE_NAME).then(function(cache){cache.put(request,copy)});
    }
    return response;
   }).catch(function(){
    if(request.mode==="navigate")return caches.match("./index.html");
    return new Response("Offline — zasób nie został zapisany na urządzeniu.",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}});
   });
  })
 );
});
