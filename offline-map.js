(function(){
"use strict";
var CENTER=[19.22,50.86], BOUNDS=[[19.17,50.82],[19.30,50.93]], maps={health:null,business:null,ngo:null}, libPromise=null, dataPromise=null;
function loadMapLibre(){
 if(window.maplibregl)return Promise.resolve(window.maplibregl);
 if(libPromise)return libPromise;
 libPromise=new Promise(function(resolve,reject){
  var css=document.querySelector('link[data-nr-maplibre-css]');
  if(!css){css=document.createElement("link");css.rel="stylesheet";css.href=new URL("maplibre-gl.css",document.baseURI).href;css.setAttribute("data-nr-maplibre-css","1");document.head.appendChild(css)}
  var s=document.createElement("script");s.src=new URL("maplibre-gl.js",document.baseURI).href;
  s.onload=function(){if(window.maplibregl)resolve(window.maplibregl);else reject(new Error("Lokalna biblioteka MapLibre jest uszkodzona"))};
  s.onerror=function(){reject(new Error("Brak lokalnej biblioteki MapLibre — nie można uruchomić mapy offline"))};
  document.head.appendChild(s);
 });return libPromise;
}
function loadBase(){if(dataPromise)return dataPromise;var url=new URL("offline-map.geojson",document.baseURI).href;dataPromise=fetch(url,{method:"HEAD",cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("Dane OSM niedostępne ("+r.status+"): "+url);return url}).catch(function(e){dataPromise=null;throw new Error("Nie można pobrać offline-map.geojson: "+(e&&e.message||e))});return dataPromise}
function esc(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}
function text(v){return String(v==null?"":v).trim()}
function coords(p){var a=Number(p.lat),b=Number(p.lon);return p.lat!=null&&p.lon!=null&&isFinite(a)&&isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180?[b,a]:null}
function markerHtml(kind,p){
 var name=text(p.name),isFoks=kind==="ngo"&&/foks/i.test(name),isAster=kind==="ngo"&&/aster/i.test(name),isOrchestra=kind==="ngo"&&/orkiestra\s*d[eę]ta/i.test(name),isNursery=kind==="ngo"&&/żłobek|zlobek/i.test(name);
 if(isFoks)return '<span style="display:flex;width:54px;height:54px;align-items:center;justify-content:center;border:3px solid #d4a72c;border-radius:50%;background:#fff;box-shadow:0 2px 7px #0008;overflow:hidden"><img src="'+esc(window.LOGO||"icon.jpg")+'" alt="Fundacja FOKS" style="width:100%;height:100%;object-fit:contain"></span>';
 if(isAster)return '<span style="display:flex;width:40px;height:40px;align-items:center;justify-content:center;border:3px solid #7c3aed;border-radius:50%;background:#fff;box-shadow:0 2px 7px #0008"><span style="font-size:27px;color:#7c3aed">✿</span></span>';
 var symbol="🏪",color="#2563eb";
 if(kind==="ngo"){var cat=String(p.category_label||"").toLocaleLowerCase("pl"),isWorship=cat.indexOf("miejsca kultu")>=0||cat.indexOf("parafi")>=0||cat.indexOf("kościo")>=0||cat.indexOf("koscio")>=0;symbol="👥";color="#16834a";if(isWorship){symbol="⛪";color="#7c3aed"}if(isOrchestra){symbol="🎺";color="#0f766e"}if(isNursery){symbol="👶";color="#7c3aed"}}
 if(kind==="health"){var ht=String(p.amenity||p.type||"").toLowerCase(),icons={pharmacy:["💊","#167a52"],clinic:["🏥","#1769aa"],doctor:["🩺","#1769aa"],doctors:["🩺","#1769aa"],dentist:["🦷","#1769aa"],veterinary:["🐾","#8b5a2b"],aed:["❤️","#c62828"],fire_station:["🚒","#c62828"],hydrant:["🚰","#d97706"],first_aid:["🩹","#c62828"]};var it=icons[ht]||["＋","#475569"];symbol=it[0];color=it[1]}
 if(p.logo_url&&/^https?:\/\//i.test(String(p.logo_url))&&kind!=="health"&&!isOrchestra&&!isNursery)return '<span style="display:flex;width:38px;height:38px;border:2px solid #fff;border-radius:50%;background:#fff;box-shadow:0 2px 7px #0008;overflow:hidden"><img src="'+esc(p.logo_url)+'" alt="" style="width:100%;height:100%;object-fit:contain"></span>';
 return '<span style="position:relative;display:block;width:40px;height:50px;filter:drop-shadow(0 2px 3px #0005)"><svg viewBox="0 0 48 60" width="40" height="50" aria-hidden="true"><path d="M24 2C11.85 2 2 11.85 2 24c0 14.5 22 34 22 34s22-19.5 22-34C46 11.85 36.15 2 24 2Z" fill="'+color+'" stroke="#fff" stroke-width="3"/><circle cx="24" cy="23" r="14" fill="#fff" fill-opacity=".18"/></svg><span style="position:absolute;left:0;right:0;top:8px;text-align:center;font-size:18px;line-height:28px">'+symbol+'</span></span>';
}
function popupHtml(kind,p){
 var name=text(p.name)||"Punkt bez nazwy",minimal=kind==="health"&&/^(hydrant|aed)$/i.test(String(p.amenity||p.type||""));
 var content='<strong style="display:block;color:#111827;font-size:15px;font-weight:700;margin:0 0 5px">'+esc(name)+'</strong>'+(p.address?'<div style="color:#263244;margin:2px 0">'+esc(p.address)+'</div>':"")+(p.city?'<div style="color:#263244;margin:2px 0">'+esc(p.city)+'</div>':"")+(!minimal&&p.phone?'<div style="color:#263244;margin:2px 0">Telefon: <a style="color:#075985;font-weight:600;text-decoration:underline" href="tel:'+esc(p.phone)+'">'+esc(p.phone)+'</a></div>':"")+(!minimal&&p.email?'<div style="margin:2px 0">E-mail: <a style="color:#075985;font-weight:600;text-decoration:underline" href="mailto:'+esc(p.email)+'">'+esc(p.email)+'</a></div>':"")+(!minimal&&p.website?'<div style="margin:3px 0"><a style="color:#075985;font-weight:600;text-decoration:underline" href="'+esc(p.website)+'" target="_blank" rel="noopener">Strona internetowa</a></div>':"")+(!minimal&&p.facebook_url?'<div style="margin:3px 0"><a style="color:#075985;font-weight:600;text-decoration:underline" href="'+esc(p.facebook_url)+'" target="_blank" rel="noopener">Facebook</a></div>':"");
 return '<div style="color:#172033!important;background:#fff!important;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;font-weight:500;opacity:1">'+content+'</div>';
}
function styleFor(base){
 return {version:8,sources:{
  local:{type:"geojson",data:base},
  online_osm:{type:"raster",tiles:["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],tileSize:256,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'}
 },layers:[
 {id:"bg",type:"background",paint:{"background-color":"#f2f0e8"}},
 {id:"online-osm-tiles",type:"raster",source:"online_osm",paint:{"raster-opacity":0.92}},
 {id:"green",type:"fill",source:"local",filter:["in",["get","kind"],["literal",["forest","wood","park","grass","grassland","meadow","recreation_ground","farmland","orchard"]]],paint:{"fill-color":"#cfe3c4","fill-opacity":0.9}},
 {id:"water",type:"fill",source:"local",filter:["==",["get","kind"],"water"],paint:{"fill-color":"#a9d6e8","fill-opacity":0.95}},
 {id:"waterline",type:"line",source:"local",filter:["==",["get","kind"],"waterway"],paint:{"line-color":"#83c6e2","line-width":2.5}},
 {id:"buildings",type:"fill",source:"local",filter:["==",["get","kind"],"building"],paint:{"fill-color":"#d9d4c8","fill-outline-color":"#c3bcae","fill-opacity":0.9}},
 {id:"minor-roads",type:"line",source:"local",filter:["in",["get","kind"],["literal",["residential","unclassified","service","living_street","tertiary","track","footway","cycleway","path","steps"]]],paint:{"line-color":"#fff","line-width":["interpolate",["linear"],["zoom"],9,0.5,15,3,18,6]}},
 {id:"major-roads",type:"line",source:"local",filter:["in",["get","kind"],["literal",["primary","secondary","trunk","motorway","road"]]],paint:{"line-color":"#f2c77c","line-width":["interpolate",["linear"],["zoom"],9,1,15,5,18,9]}},
 {id:"road-casing",type:"line",source:"local",filter:["in",["get","kind"],["literal",["primary","secondary","trunk","motorway"]]],paint:{"line-color":"#d2ad71","line-width":["interpolate",["linear"],["zoom"],9,1.5,15,7,18,12],"line-opacity":0.65}}
 ]};
}
function ensureControls(prefix,status,map){
 var id=prefix+"OfflineDownload";if(document.getElementById(id))return;
 var wrap=document.createElement("div");wrap.className="poi-map-controls";wrap.style.marginTop="6px";
 var b=document.createElement("button");b.type="button";b.className="btn sm";b.id=id;b.textContent="Zapisz mapę do offline";
 var info=document.createElement("span");info.className="meta";info.style.fontSize=".82rem";info.textContent="Lokalne dane mapy i publiczne punkty";
 b.addEventListener("click",function(){
  if(!navigator.serviceWorker){status.textContent="Ta przeglądarka nie obsługuje zapisu mapy offline.";return}
  b.disabled=true;b.textContent="Zapisywanie…";
  var handler=function(event){
   if(!event.data||event.data.type!=="OFFLINE_MAP_READY")return;
   navigator.serviceWorker.removeEventListener("message",handler);
   b.disabled=false;
   if(event.data.ok){b.textContent="Mapa zapisana offline";status.textContent="Lokalne dane wektorowe gminy, MapLibre i pliki aplikacji zapisano offline. Podkład rastrowy OSM wymaga internetu."}
   else{b.textContent="Spróbuj ponownie";status.textContent="Nie udało się zapisać wszystkich plików mapy offline: "+(event.data.error||"błąd pamięci podręcznej")}
  };
  navigator.serviceWorker.addEventListener("message",handler);
  navigator.serviceWorker.ready.then(function(reg){
   var ctl=navigator.serviceWorker.controller||reg.active;
   if(!ctl)throw new Error("Service Worker nie jest aktywny");
   ctl.postMessage({type:"CACHE_OFFLINE_MAP"});
  }).catch(function(err){
   navigator.serviceWorker.removeEventListener("message",handler);
   b.disabled=false;b.textContent="Spróbuj ponownie";status.textContent=err.message;
  });
 });
 wrap.appendChild(b);wrap.appendChild(info);status.parentNode.insertBefore(wrap,status);
}
function update(kind,list){
 var prefix=kind==="health"?"healthMap":kind==="business"?"businessMap":"ngoMap",el=document.getElementById(prefix),status=document.getElementById(prefix+"Status");
 if(!el||!status)return;
 var rows=Array.isArray(list)?list.slice():[];
 var signature=JSON.stringify(rows.map(function(p){return [p.id||null,p.name||null,p.address||null,p.city||null,p.lat||null,p.lon||null,p.amenity||p.type||null,p.category_label||null,p.phone||null,p.email||null,p.website||null,p.facebook_url||null,p.logo_url||null,p.verified||false]}));
 var current=maps[kind];
 if(current&&current.signature===signature)return;
 try{if(rows.length)localStorage.setItem("nr-map-pins-v1-"+kind,JSON.stringify(rows))}catch(e){}
 var points=rows.map(function(p){return {p:p,ll:coords(p)}}).filter(function(x){return x.ll});
 status.textContent="Przygotowywanie mapy gminy…";
 Promise.all([loadMapLibre(),loadBase()]).then(function(res){
  var ml=res[0],base=res[1],state=maps[kind];
  if(!state){
   var map=new ml.Map({container:el,style:styleFor(base),center:CENTER,zoom:12.5,minZoom:9,maxZoom:19,attributionControl:false,dragRotate:false,pitchWithRotate:false,renderWorldCopies:false});
   map.addControl(new ml.NavigationControl({showCompass:false}),"top-right");
   map.addControl(new ml.AttributionControl({compact:true,customAttribution:'Dane mapowe © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> — ODbL'}));
   map.invalidateSize=function(){map.resize();return map};
   state=maps[kind]={map:map,markers:[],resizeObserver:null,tiles:{redraw:function(){}}};
   map.on("load",function(){if(map.getSource("local"))map.getSource("local").setData(base);});
   if(window.ResizeObserver){state.resizeObserver=new ResizeObserver(function(){if(el.isConnected)map.resize()});state.resizeObserver.observe(el)}
   var range=document.getElementById(prefix+"Zoom"),out=document.getElementById(prefix+"ZoomValue");
   if(range){range.addEventListener("input",function(){map.setZoom(Number(range.value))});map.on("zoom",function(){range.value=Math.round(map.getZoom());if(out)out.textContent=range.value+"×"})}
   function bind(id,fn){var b=document.getElementById(prefix+id);if(b)b.addEventListener("click",fn)}
   bind("ZoomIn",function(){map.zoomIn()});bind("ZoomOut",function(){map.zoomOut()});
   bind("Reset",function(){if(state.markers.length){var b=new ml.LngLatBounds();state.markers.forEach(function(m){b.extend(m.getLngLat())});map.fitBounds(b,{padding:48,maxZoom:15})}else map.fitBounds(BOUNDS,{padding:20})});
   bind("PanUp",function(){map.panBy([0,-90])});bind("PanDown",function(){map.panBy([0,90])});bind("PanLeft",function(){map.panBy([-90,0])});bind("PanRight",function(){map.panBy([90,0])});
   ensureControls(prefix,status,map);
   map.on("error",function(e){if(e&&e.error)console.warn("MapLibre:",e.error)});
  }
  if(state.signature===signature)return;
  state.signature=signature;
  state.markers.forEach(function(m){m.remove()});state.markers=[];
  points.forEach(function(x){
   var p=x.p,elMarker=document.createElement("div");elMarker.className="nr-maplibre-marker";elMarker.innerHTML=markerHtml(kind,p);
   var off=[0,0],nm=String(p.name||"");
   if(kind==="ngo"&&/(działkowiczów|dzialkowiczow)\s*3/i.test(String(p.address||""))){
    if(/foks/i.test(nm))off=[-34,22];else if(/aster/i.test(nm))off=[34,22];else if(/dar serca/i.test(nm))off=[0,22];else if(/żłobek|zlobek/i.test(nm))off=[-20,-24];else if(/orkiestra\s*d[eę]ta/i.test(nm))off=[20,-24];
   }
   var popup=new ml.Popup({offset:26,maxWidth:"280px"}).setHTML(popupHtml(kind,p));
   var roundMarker=/foks|aster/i.test(nm)&&kind==="ngo";var marker=new ml.Marker({element:elMarker,anchor:roundMarker?"center":"bottom",offset:off}).setLngLat(x.ll).setPopup(popup).addTo(state.map);
   state.markers.push(marker);
  });
  if(points.length){if(points.length===1)state.map.flyTo({center:points[0].ll,zoom:16,duration:0});else{var bounds=new ml.LngLatBounds();points.forEach(function(x){bounds.extend(x.ll)});state.map.fitBounds(bounds,{padding:45,maxZoom:15,duration:0})}status.textContent="Na mapie: "+points.length+" z "+rows.length+" pozycji. Offline: Rędziny i okolica do 25 km; poza tym obszarem podkład OSM wymaga internetu."}
  else{state.map.fitBounds(BOUNDS,{padding:20,duration:0});status.textContent=rows.length===0?"Brak pozycji pasujących do wyszukiwania.":"Wybrane wpisy nie mają współrzędnych GPS i nie są widoczne jako pinezki."}
  state.map.resize();
 }).catch(function(err){console.error(err);status.textContent="Nie udało się uruchomić mapy lokalnej: "+(err&&err.message?err.message:"nieznany błąd")});
}
window.updatePoiMap=update;
window.poiMaps=maps;
if("serviceWorker" in navigator && location.protocol!=="file:"){window.addEventListener("load",function(){navigator.serviceWorker.register("service-worker.js").catch(function(e){console.warn("Service worker:",e)})})}
})();