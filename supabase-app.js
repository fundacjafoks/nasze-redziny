(function(){
'use strict';
var BASE=window.NR_SUPABASE_URL, KEY=window.NR_SUPABASE_KEY, token=null, refreshToken=null, user=null, isOwner=false;
function el(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function headers(extra){var h=Object.assign({'apikey':KEY,'Content-Type':'application/json'},extra||{});if(token)h.Authorization='Bearer '+token;else delete h.Authorization;return h}
function saveAdminSession(d){token=d.access_token;refreshToken=d.refresh_token;user=d.user;try{localStorage.setItem('nr_admin_session',JSON.stringify({access_token:token,refresh_token:refreshToken,user:user}))}catch(e){}}
function clearAdminSession(){token=null;refreshToken=null;user=null;isOwner=false;try{localStorage.removeItem('nr_admin_session')}catch(e){}}
function refreshAdminAccess(){if(!refreshToken)return Promise.reject(new Error('Sesja wygasła. Zaloguj się ponownie.'));return fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refreshToken})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.msg||d.message||'Nie można odnowić sesji.');saveAdminSession(d);return d})}).catch(function(err){clearAdminSession();throw err})}
function api(path,opts){opts=opts||{};function run(retried){return fetch(BASE+path,Object.assign({},opts,{headers:headers(opts.headers)})).then(function(r){if(r.status===401&&!retried&&refreshToken)return refreshAdminAccess().then(function(){return run(true)});return r.text().then(function(t){var d=t?JSON.parse(t):null;if(!r.ok)throw new Error(d&&d.message||d&&d.msg||d&&d.error||('Błąd API '+r.status));return d})})}return run(false)}
var nrDashboardTimer=null;
function countPendingRows(table){
 return api('/rest/v1/'+table+'?select=id&status=eq.pending&limit=1000').then(function(rows){return Array.isArray(rows)?rows.length:0});
}
function setDashboardCount(id,value){
 var node=el(id);if(node)node.textContent=value===null?'—':String(value);
}
function refreshAdminDashboard(){
 var jobs=[
  countPendingRows('company_submissions'),
  countPendingRows('health_submissions'),
  countPendingRows('ngo_submissions'),
  countPendingRows('content_corrections')
 ];
 if(isOwner)jobs.push(adminManagementRequest({action:'list_pending'}).then(function(r){return (r.invites||[]).filter(function(x){return x.status==='pending'}).length}));
 return Promise.all(jobs.map(function(p){return p.catch(function(){return null})})).then(function(v){
  setDashboardCount('nrDashCompanies',v[0]);
  setDashboardCount('nrDashHealth',v[1]);
  setDashboardCount('nrDashNgo',v[2]);
  setDashboardCount('nrDashCorrections',v[3]);
  if(isOwner)setDashboardCount('nrDashAdmins',v[4]);
  var total=v.slice(0,3).every(function(x){return x!==null})?v[0]+v[1]+v[2]:null;
  setDashboardCount('nrDashTotal',total);
  var stamp=el('nrDashboardUpdated');if(stamp)stamp.textContent='Ostatnia aktualizacja: '+new Date().toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'});
  directoryCandidatesRequest({action:'list'}).then(function(r){setDashboardCount('nrDashDirectoryCandidates',(r.candidates||[]).filter(function(x){return x.verification_status==='needs_review'}).length)}).catch(function(){setDashboardCount('nrDashDirectoryCandidates',null)});
  var alert=el('nrDashboardAlert');
  if(alert){var n=total===null?null:total;if(n===null){alert.textContent='Nie udało się odczytać wszystkich liczników.';alert.hidden=false}else if(n>0){alert.textContent='Masz '+n+' oczekujących zgłoszeń. Przejdź do weryfikacji.';alert.hidden=false}else{alert.textContent='Brak nowych zgłoszeń oczekujących na weryfikację.';alert.hidden=false}}
  return v;
 });
}

function activateAdminPanel(){el('nrAdminAccess').hidden=false;el('nrAdminLogin').hidden=true;el('nrAdminPanel').hidden=false;var ownerBox=el('nrAdminManagement');if(ownerBox)ownerBox.hidden=!isOwner;var adminCount=el('nrDashAdminCard');if(adminCount)adminCount.hidden=!isOwner;var adminLink=el('nrDashboardAdminLink');if(adminLink)adminLink.hidden=!isOwner;if(isOwner){loadAdminUsers();}loadAdminParishSchedule();loadAdminCompanies();loadAdminHealth();loadAdminNgo();if(typeof loadAdminPoiPending==='function')loadAdminPoiPending();if(typeof loadAdminDirectoryCandidates==='function')loadAdminDirectoryCandidates();if(typeof loadScheduleDocuments==='function')loadScheduleDocuments();if(typeof loadAdminAnnouncements==='function')loadAdminAnnouncements();if(typeof loadAdminCorrections==='function')loadAdminCorrections();if(typeof refreshAdmin==='function')refreshAdmin();refreshAdminDashboard();if(nrDashboardTimer)window.clearInterval(nrDashboardTimer);nrDashboardTimer=window.setInterval(function(){if(token)refreshAdminDashboard()},30000);setTimeout(function(){var panel=el('nrAdminPanel'),access=el('nrAdminAccess');if(panel&&access&&!access.hidden){panel.style.scrollMarginTop='100px';panel.scrollIntoView({behavior:'smooth',block:'start'});}},180) }
function restoreAdminSession(){var raw=null;try{raw=localStorage.getItem('nr_admin_session')}catch(e){}if(!raw)return Promise.resolve(false);var saved;try{saved=JSON.parse(raw)}catch(e){clearAdminSession();return Promise.resolve(false)}if(!saved||!saved.access_token||!saved.refresh_token){clearAdminSession();return Promise.resolve(false)}token=saved.access_token;refreshToken=saved.refresh_token;user=saved.user||null;return api('/auth/v1/user').then(function(u){user=u;return api('/rest/v1/rpc/is_app_admin',{method:'POST',body:'{}'})}).then(function(ok){if(ok!==true)throw new Error('Brak uprawnień administratora.');return api('/rest/v1/rpc/is_app_owner',{method:'POST',body:'{}'}).catch(function(){return false})}).then(function(owner){isOwner=owner===true;status('nrAdminStatus','Przywrócono bezpieczną sesję administratora.');activateAdminPanel();return true}).catch(function(){clearAdminSession();return false})}
function status(id,msg,bad){var n=el(id);if(n){n.textContent=msg;n.style.color=bad?'#b42318':''}}
function openCorrectionForm(category,recordName,recordAddress,recordId){
 var box=el('nrCorrectionForm'),form=el('nrCorrectionSubmitForm');
 if(!box||!form){return}
 form.reset();
 el('nrCorrectionCategory').value=String(category||'');
 el('nrCorrectionRecordId').value=String(recordId||'');
 el('nrCorrectionRecordName').value=String(recordName||'');
 el('nrCorrectionRecordAddress').value=String(recordAddress||'');
 var target=el('nrCorrectionTarget');
 if(target)target.textContent='Zgłoszenie dotyczy: '+String(recordName||'wpis')+(recordAddress?' — '+String(recordAddress):'');
 status('nrCorrectionStatus','');
 box.hidden=false;
 box.scrollIntoView({behavior:'smooth',block:'center'});
 var details=el('nrCorrectionDetails');if(details)setTimeout(function(){details.focus({preventScroll:true})},250);
}
function submitCorrection(e){
 e.preventDefault();
 var form=el('nrCorrectionSubmitForm'),button=form&&form.querySelector('button[type="submit"]');
 var payload={
  p_category:el('nrCorrectionCategory').value,
  p_record_id:el('nrCorrectionRecordId').value||null,
  p_record_name:el('nrCorrectionRecordName').value.trim(),
  p_record_address:el('nrCorrectionRecordAddress').value.trim()||null,
  p_correction:el('nrCorrectionDetails').value.trim(),
  p_contact_email:el('nrCorrectionEmail').value.trim()
 };
 if(button){button.disabled=true;button.textContent='Wysyłanie…'}
 status('nrCorrectionStatus','Wysyłanie zgłoszenia do administratora…');
 api('/rest/v1/rpc/submit_content_correction',{method:'POST',body:JSON.stringify(payload)})
 .then(function(){
  form.reset();
  status('nrCorrectionStatus','Dziękujemy! Poprawka została przekazana administratorowi do weryfikacji.');
 })
 .catch(function(err){status('nrCorrectionStatus','Nie udało się wysłać poprawki: '+err.message,true)})
 .finally(function(){if(button){button.disabled=false;button.textContent='Wyślij poprawkę'}});
}
function companyToPoi(x){return {name:x.name,address:x.address,city:x.city||null,phone:x.phone,email:x.email,website:x.website,facebook_url:x.facebook_url,lat:x.latitude,lon:x.longitude,category_label:(x.category&&x.category.name)||x.category_name||'Firma / usługa',source:'Katalog Fundacji FOKS',verified:true,logo_url:x.logo_url}}
function normalizeHealthType(value){var raw=String(value||'').trim().toLowerCase();if(raw==='doctors')raw='doctor';return ['pharmacy','clinic','doctor','dentist','veterinary','aed','fire_station','hydrant','first_aid','other'].indexOf(raw)>=0?raw:null}
function healthToPoi(x){var type=normalizeHealthType(x.type)||'other';return {name:x.name,address:x.address,city:x.city||'',phone:x.phone,website:x.website,email:x.email,facebook_url:x.facebook_url,opening_hours:x.opening_hours,lat:x.latitude,lon:x.longitude,type:type,amenity:type,source:'Katalog Fundacji FOKS',verified:true}}
function readCachedHealthPlaces(){try{var rows=JSON.parse(localStorage.getItem('nr-health-places-cache-v2')||'[]');return Array.isArray(rows)?rows:[]}catch(e){return []}}
function writeCachedHealthPlaces(rows){try{localStorage.setItem('nr-health-places-cache-v2',JSON.stringify(rows||[]))}catch(e){}}
function readCachedCompanies(){try{var rows=JSON.parse(localStorage.getItem('nr-companies-cache-v1')||'[]');return Array.isArray(rows)?rows:[]}catch(e){return []}}
function writeCachedCompanies(rows){try{localStorage.setItem('nr-companies-cache-v1',JSON.stringify(rows||[]))}catch(e){}}
window.NR_DIRECTORY_STATUS=window.NR_DIRECTORY_STATUS||{};
function setDirectoryStatus(key,message){window.NR_DIRECTORY_STATUS[key]=message||'';if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE(key,null,message)}
function mergeCachedCoordinates(rows,cached){var byId={};(cached||[]).forEach(function(x){if(x&&x.id!=null)byId[String(x.id)]=x});return (rows||[]).map(function(x){var old=x&&x.id!=null?byId[String(x.id)]:null;if(old){if(x.latitude==null&&old.latitude!=null)x.latitude=old.latitude;if(x.longitude==null&&old.longitude!=null)x.longitude=old.longitude}return x})}
function loadRemote(){
 // Pokaż zapisane dane od razu, zanim zakończą się żądania sieciowe.
 var cachedCompanies=readCachedCompanies();
 var cachedHealth=readCachedHealthPlaces().filter(function(x){return !/^\s*\[TEST FOKS\]/i.test(String(x.name||''))});
 setDirectoryStatus('companies','Pobieranie aktualnych danych firm…');
 setDirectoryStatus('health','Pobieranie aktualnych danych placówek…');
 if(window.nrNavSetData){window.nrNavSetData('firmy',cachedCompanies);window.nrNavSetData('zdrowie',cachedHealth)}
 window.BUSINESSES=cachedCompanies.map(companyToPoi);if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('companies',window.BUSINESSES);
 window.HEALTH=cachedHealth.map(healthToPoi);if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('health',window.HEALTH);
 if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('health',window.HEALTH);
 if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('companies',window.BUSINESSES);

 function enrichCoordinates(rows,geocoder,cacheWriter,target,mapper,renderer){
  var pending=rows.filter(function(x){return (x.latitude==null||x.longitude==null)&&(x.address||x.city||x.postal_code)});
  if(!pending.length)return Promise.resolve(rows);
  return Promise.all(pending.map(function(x){
   return geocoder(x.address,x.postal_code,x.city,x.country).then(function(coords){
    if(coords){x.latitude=coords.latitude;x.longitude=coords.longitude}
   }).catch(function(err){console.warn('Nie udało się ustalić współrzędnych wpisu:',err)})
  })).then(function(){
   cacheWriter(rows);
   window[target]=rows.map(mapper);
   if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE(target==='BUSINESSES'?'companies':'health',window[target]);
   return rows;
  });
 }

 // Każdy katalog publikuje świeże dane niezależnie od pozostałych.
 var companiesJob=api('/rest/v1/companies?select=*,category:categories(name)&status=eq.approved&order=name.asc').then(function(rows){
  rows=Array.isArray(rows)?rows:[];
  rows=mergeCachedCoordinates(rows,cachedCompanies);
  writeCachedCompanies(rows);
  if(window.nrNavSetData)window.nrNavSetData('firmy',rows);
  window.BUSINESSES=rows.map(companyToPoi);if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('companies',window.BUSINESSES);
  setDirectoryStatus('companies','');
  if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('companies',window.BUSINESSES);
  return enrichCoordinates(rows,geocodeNgoAddress,writeCachedCompanies,'BUSINESSES',companyToPoi,null);
 }).catch(function(err){
  console.error('Nie udało się pobrać katalogu firm z Supabase:',err);
  setDirectoryStatus('companies',cachedCompanies.length?'Nie udało się odświeżyć katalogu. Wyświetlam ostatnio zapisane dane.':'Nie udało się pobrać katalogu firm: '+err.message);
  return cachedCompanies;
 });

 var healthJob=api('/rest/v1/health_places?select=*&status=eq.approved&order=name.asc').then(function(rows){
  rows=Array.isArray(rows)?rows:[];
  rows=rows.filter(function(x){return !/^\s*\[TEST FOKS\]/i.test(String(x.name||''))});
  rows=mergeCachedCoordinates(rows,cachedHealth);
  writeCachedHealthPlaces(rows);
  if(window.nrNavSetData)window.nrNavSetData('zdrowie',rows);
  window.HEALTH=rows.map(healthToPoi);if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('health',window.HEALTH);
  setDirectoryStatus('health','');
  if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('health',window.HEALTH);
  return enrichCoordinates(rows,geocodeHealthAddress,writeCachedHealthPlaces,'HEALTH',healthToPoi,null);
 }).catch(function(err){
  console.error('Nie udało się pobrać katalogu zdrowia i bezpieczeństwa z Supabase:',err);
  setDirectoryStatus('health',cachedHealth.length?'Nie udało się odświeżyć katalogu. Wyświetlam ostatnio zapisane dane.':'Nie udało się pobrać katalogu zdrowia i bezpieczeństwa: '+err.message);
  return cachedHealth;
 });

 return Promise.all([companiesJob,healthJob]);
}
window.nrLoadRemote=loadRemote;
function isMinimalHealthType(type){return type==='hydrant'||type==='aed'}
function geocodeHealthAddress(address,postalCode,city,country){return nrGeocodeQueued(address,postalCode,city,country)}
function toggleHealthExtra(form,type){if(!form)return;var minimal=isMinimalHealthType(type);form.querySelectorAll('[data-health-extra="contact"]').forEach(function(n){n.hidden=minimal});form.querySelectorAll('[data-health-extra="hours"]').forEach(function(n){n.hidden=type==='hydrant'})}
function addHealthSubmission(e){
 e.preventDefault();
 var consent=el('nrHealthRodoConsent');if(!consent||!consent.checked){status('nrHealthSubmitStatus','Aby wysłać zgłoszenie, potwierdź zgodę i zapoznaj się z informacją o przetwarzaniu danych.',true);return}
 var latRaw=el('nrHealthLatitude').value.trim(),lonRaw=el('nrHealthLongitude').value.trim();if((latRaw&&!lonRaw)||(!latRaw&&lonRaw)){status('nrHealthSubmitStatus','Jeśli podajesz współrzędne, uzupełnij zarówno szerokość, jak i długość geograficzną.',true);return}var latitude=latRaw?Number(latRaw):null,longitude=lonRaw?Number(lonRaw):null;if((latitude!==null&&(!Number.isFinite(latitude)||Math.abs(latitude)>90))||(longitude!==null&&(!Number.isFinite(longitude)||Math.abs(longitude)>180))){status('nrHealthSubmitStatus','Podane współrzędne są nieprawidłowe.',true);return}var data={place_name:el('nrHealthName').value.trim(),type:normalizeHealthType(el('nrHealthType').value),address:el('nrHealthAddress').value.trim(),city:el('nrHealthCity').value.trim(),postal_code:el('nrHealthPostalCode').value.trim(),country:el('nrHealthCountry').value.trim()||'Polska',latitude:latitude,longitude:longitude,phone:el('nrHealthPhone').value.trim(),email:el('nrHealthEmail').value.trim(),website:el('nrHealthWebsite').value.trim(),opening_hours:el('nrHealthHours').value.trim(),description:el('nrHealthDescription').value.trim(),status:'pending',consent_given:true,consent_form:'health',consent_version:'health-v2',consent_text:'Potwierdzam, że podane informacje są prawdziwe i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia punktu zdrowia lub bezpieczeństwa, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanych informacji o punkcie w aplikacji „Nasze Rędziny”.'};
 if(!data.type){status('nrHealthSubmitStatus','Nieprawidłowy rodzaj punktu zdrowia lub bezpieczeństwa.',true);return}
 if(isMinimalHealthType(data.type)){data.phone=null;data.email=null;data.website=null;data.description=null;if(data.type==='hydrant')data.opening_hours=null}
 if(data.place_name.length<2||data.address.length<3){status('nrHealthSubmitStatus','Podaj nazwę punktu i dokładną lokalizację.',true);return}
 api('/rest/v1/health_submissions',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){el('nrHealthSubmissionForm').reset();status('nrHealthSubmitStatus','Dziękujemy! Zgłoszenie placówki zostało wysłane do weryfikacji.')}).catch(function(err){status('nrHealthSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)})
}
var NGO_SEEDS=[
 {category:'NGO',name:'Fundacja FOKS (Facebook)',url:'https://www.facebook.com/FundacjaFoks/',description:'Profil Fundacji FOKS na Facebooku.'},
 {category:'NGO',name:'Fundacja FOKS (spis.ngo.pl)',url:'https://spis.ngo.pl/550835-fundacja-oswiatowo-kulturalno-sportowa-foks',description:'Wpis Fundacji FOKS w spis.ngo.pl.'},
 {category:'NGO',name:'Stowarzyszenie',url:'https://www.facebook.com/share/1A2NhM7tzr/',description:''},
 {category:'Instytucje',name:'Wójt Gminy Rędziny',url:'https://www.facebook.com/share/14weSdLyuxY/',description:''},
 {category:'Instytucje',name:'Szkoła',url:'https://www.facebook.com/share/1AB3wQ1qoJ/',description:''}
];
function readCachedNgoEntries(){try{var rows=JSON.parse(localStorage.getItem('nr-ngo-entries-cache-v1')||'[]');return Array.isArray(rows)?rows:[]}catch(e){return []}}
function writeCachedNgoEntries(rows){try{localStorage.setItem('nr-ngo-entries-cache-v1',JSON.stringify(rows||[]))}catch(e){}}
function publishNgoRows(rows){rows=Array.isArray(rows)?rows:[];writeCachedNgoEntries(rows);if(window.nrNavSetData)window.nrNavSetData('ngo',rows);if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('ngo',rows)}
function loadNgo(){
 // Najpierw pokazujemy ostatni zatwierdzony spis z pamięci urządzenia,
 // aby lista NGO nie czekała na sieć ani geokodowanie.
 var cached=readCachedNgoEntries().filter(function(x){return x&&x.status==='approved'});
 setDirectoryStatus('ngo','Pobieranie aktualnego spisu NGO i instytucji…');
 if(cached.length){if(window.nrNavSetData)window.nrNavSetData('ngo',cached);if(window.NR_DIRECTORY_BRIDGE)window.NR_DIRECTORY_BRIDGE('ngo',cached)}
 return api('/rest/v1/ngo_entries?select=*&status=eq.approved&order=category.asc,name.asc').then(function(rows){
  rows=Array.isArray(rows)?rows.filter(function(x){return x&&x.status==='approved'}):[];
  rows=mergeCachedCoordinates(rows,cached);
  // Publikacja następuje natychmiast po pobraniu z Supabase.
  publishNgoRows(rows);
  setDirectoryStatus('ngo','');
  // Brakujące współrzędne uzupełniamy w tle; nie blokujemy listy ani pinezek,
  // które już mają zapisane współrzędne.
  var pending=rows.filter(function(x){return (x.latitude==null||x.longitude==null)&&(x.address||x.city||x.postal_code)});
  if(!pending.length)return rows;
  return Promise.all(pending.map(function(x){
   return geocodeNgoAddress(x.address,x.postal_code,x.city,x.country).then(function(coords){
    if(coords){x.latitude=coords.latitude;x.longitude=coords.longitude}
   }).catch(function(err){console.warn('Nie udało się ustalić współrzędnych NGO:',err)})
  })).then(function(){
   publishNgoRows(rows);
   return rows;
  });
 }).catch(function(err){
  if(cached.length){console.warn('Nie udało się odświeżyć spisu NGO; wyświetlam ostatni zapisany spis:',err);setDirectoryStatus('ngo','Nie udało się odświeżyć spisu. Wyświetlam ostatnio zapisane dane.')}
  else setDirectoryStatus('ngo','Nie udało się pobrać spisu NGO i instytucji: '+err.message);
 });
}
function addNgoSubmission(e){
 e.preventDefault();
 var consent=el('nrNgoRodoConsent');if(!consent||!consent.checked){status('nrNgoSubmitStatus','Aby wysłać zgłoszenie, potwierdź zgodę i zapoznaj się z informacją o przetwarzaniu danych.',true);return}
 var url=el('nrNgoUrl').value.trim();
 if(!/^https?:\/\//i.test(url)){status('nrNgoSubmitStatus','Podaj prawidłowy link zaczynający się od https:// lub http://.',true);return}
 var data={category:el('nrNgoCategory').value,name:el('nrNgoName').value.trim(),url:url,description:el('nrNgoDescription').value.trim(),address:el('nrNgoAddress').value.trim(),city:el('nrNgoCity').value.trim(),postal_code:el('nrNgoPostalCode').value.trim(),country:el('nrNgoCountry').value.trim()||'Polska',contact_person:el('nrNgoContact').value.trim(),phone:el('nrNgoPhone').value.trim(),email:el('nrNgoEmail').value.trim(),status:'pending',consent_given:true,consent_form:'ngo',consent_version:'ngo-v1',consent_text:'Potwierdzam, że mam prawo przekazać podane informacje i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia organizacji, instytucji lub inicjatywy, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanego wpisu w aplikacji „Nasze Rędziny”.'};
 if(data.name.length<2){status('nrNgoSubmitStatus','Podaj nazwę organizacji lub profilu.',true);return}
 api('/rest/v1/ngo_submissions',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){el('nrNgoSubmissionForm').reset();status('nrNgoSubmitStatus','Dziękujemy! Zgłoszenie zostało wysłane do weryfikacji.')}).catch(function(err){status('nrNgoSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)})
}

function adminEditForm(kind,x,fields){return '<details class="card" style="margin-top:8px"><summary>Edytuj dane</summary><form data-admin-edit="'+kind+'" data-admin-id="'+esc(x.id)+'" style="margin-top:10px">'+fields.map(function(f){var v=x[f[0]]==null?'':String(x[f[0]]);return '<label>'+esc(f[1])+'</label>'+(f[2]?'<textarea name="'+f[0]+'" rows="3">'+esc(v)+'</textarea>':'<input name="'+f[0]+'" value="'+esc(v)+'">')}).join('')+'<button class="btn sm" type="submit">Zapisz poprawki</button></form></details>'}

function pendingSubmissionCard(kind,x){
 var fields=kind==='company'?[['company_name','Nazwa firmy'],['contact_person','Osoba kontaktowa'],['phone','Telefon'],['email','E-mail'],['address','Adres'],['category_name','Kategoria'],['description','Opis'],['website','Strona WWW'],['facebook_url','Facebook']]:kind==='health'?[['place_name','Nazwa punktu'],['type','Rodzaj'],['address','Adres / lokalizacja'],['phone','Telefon'],['email','E-mail'],['website','Strona WWW'],['facebook_url','Facebook'],['opening_hours','Godziny'],['description','Opis'],['latitude','Szerokość'],['longitude','Długość']]:[['name','Nazwa'],['category','Kategoria'],['url','Strona WWW'],['facebook_url','Facebook'],['description','Opis'],['address','Adres'],['contact_person','Osoba kontaktowa'],['phone','Telefon'],['email','E-mail'],['latitude','Szerokość'],['longitude','Długość']];
 var submitter=[x.submitter_name,x.submitter_email].filter(Boolean).join(' · ');return '<article class="card" style="margin:10px 0"><b>'+esc(kind==='company'?x.company_name:kind==='health'?x.place_name:x.name)+'</b><p class="meta">Zgłoszono: '+esc(x.created_at||'')+' · Oczekuje na decyzję'+(submitter?' · Zgłaszający: '+esc(submitter):'')+'</p><form data-pending-edit="'+kind+'" data-pending-id="'+esc(x.id)+'">'+fields.map(function(f){var v=x[f[0]]==null?'':String(x[f[0]]);return '<label>'+esc(f[1])+(f[0]==='description'?'<textarea name="'+f[0]+'" rows="3">'+esc(v)+'</textarea>':'<input name="'+f[0]+'" value="'+esc(v)+'">')+'</label>'}).join('')+'<button class="btn sm" type="submit">Zapisz poprawki</button></form><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn sm" type="button" data-pending-approve="'+kind+'|'+esc(x.id)+'">Zatwierdź i opublikuj</button><button class="btn sm" type="button" data-pending-reject="'+kind+'|'+esc(x.id)+'">Odrzuć</button></div></article>';
}
function refreshAdmin(){
 var jobs=[['company_submissions','nrPending','company'],['health_submissions','nrHealthPending','health'],['ngo_submissions','nrNgoPending','ngo']];
 return Promise.all(jobs.map(function(j){var box=el(j[1]);if(!box)return Promise.resolve();box.innerHTML='<p class="meta">Wczytywanie zgłoszeń…</p>';return api('/rest/v1/'+j[0]+'?select=*&status=eq.pending&order=created_at.desc&limit=200').then(function(rows){rows=rows||[];box.innerHTML=rows.length?rows.map(function(x){return pendingSubmissionCard(j[2],x)}).join(''):'<p class="meta">Brak oczekujących zgłoszeń.</p>'}).catch(function(err){box.innerHTML='<p class="meta">Nie udało się pobrać zgłoszeń: '+esc(err.message)+'</p>';status('nrAdminStatus','Błąd odczytu '+j[0]+': '+err.message,true)})}));
}
function savePendingSubmission(form){
 var kind=form.getAttribute('data-pending-edit'),id=form.getAttribute('data-pending-id'),table=kind==='company'?'company_submissions':kind==='health'?'health_submissions':kind==='ngo'?'ngo_submissions':null;
 if(!table||!id)return;
 var data={};Array.prototype.forEach.call(form.elements,function(f){if(!f.name)return;var v=f.value.trim();if(f.name==='latitude'||f.name==='longitude')data[f.name]=v===''?null:Number(v);else data[f.name]=v||null});
 if(kind==='health'&&data.type){data.type=normalizeHealthType(data.type);if(!data.type){status('nrAdminStatus','Nieprawidłowy rodzaj punktu zdrowia lub bezpieczeństwa.',true);return;}}
 status('nrAdminStatus','Zapisywanie poprawek zgłoszenia…');
 api('/rest/v1/'+table+'?id=eq.'+encodeURIComponent(id)+'&status=eq.pending',{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){status('nrAdminStatus','Poprawki zgłoszenia zapisane.');refreshAdmin();refreshAdminDashboard()}).catch(function(err){status('nrAdminStatus','Nie udało się zapisać poprawek: '+err.message,true)});
}
function decidePendingSubmission(kind,id,approved){
 var table=kind==='company'?'company_submissions':kind==='health'?'health_submissions':kind==='ngo'?'ngo_submissions':null;
 if(!table||!id)return;
 if(!window.confirm(approved?'Zatwierdzić zgłoszenie i opublikować wpis w odpowiednim dziale?':'Odrzucić zgłoszenie?'))return;
 status('nrAdminStatus','Przetwarzanie zgłoszenia…');
 api('/rest/v1/'+table+'?id=eq.'+encodeURIComponent(id)+'&status=eq.pending').then(function(rows){
  var x=rows&&rows[0];if(!x)throw new Error('Zgłoszenie nie istnieje lub zostało już rozpatrzone.');
  if(!approved)return api('/rest/v1/'+table+'?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({status:'rejected'})});
  var insert;
  if(kind==='company'){
   // Geokodowanie jest opcjonalne: brak odpowiedzi geokodera nie może blokować publikacji firmy.
   return Promise.all([
    api('/rest/v1/categories?select=id,name&name=eq.'+encodeURIComponent(x.category_name||'Inne')),
    geocodeNgoAddress(x.address||'',x.postal_code,x.city,x.country).catch(function(err){console.warn('Geokodowanie firmy pominięte:',err);return null})
   ]).then(function(result){var cats=result[0],coords=result[1];
    insert={name:x.company_name,category_id:cats&&cats[0]?cats[0].id:null,description:x.description||null,address:x.address||null,city:x.city||'Rędziny',country:x.country||'Polska',phone:x.phone||null,email:x.email||null,website:x.website||null,facebook:x.facebook_url||x.facebook||null,facebook_url:x.facebook_url||x.facebook||null,logo_url:x.logo_approved_url||x.logo_url||null,status:'approved',latitude:coords?coords.latitude:null,longitude:coords?coords.longitude:null,source_submission_id:id};
    return api('/rest/v1/companies?on_conflict=source_submission_id',{method:'POST',headers:{'Prefer':'resolution=merge-duplicates,return=representation'},body:JSON.stringify(insert)});
   }).then(function(saved){
    if(!Array.isArray(saved)||!saved.length)throw new Error('Nie potwierdzono zapisu firmy w katalogu. Zgłoszenie pozostało do ponownego rozpatrzenia.');
    return api('/rest/v1/company_submissions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({status:'approved'})});
   });
  }
  if(kind==='health'){
   var typ=normalizeHealthType(x.type);if(!typ)throw new Error('Nieprawidłowy rodzaj punktu zdrowia lub bezpieczeństwa.');
   var locationPromise=x.latitude!=null&&x.longitude!=null?Promise.resolve({latitude:x.latitude,longitude:x.longitude}):geocodeHealthAddress(x.address,x.postal_code,x.city,x.country);
   return locationPromise.then(function(coords){
    insert={name:x.place_name,type:typ,address:x.address||null,city:x.city||null,country:x.country||'Polska',postal_code:x.postal_code||null,phone:x.phone||null,email:x.email||null,website:x.website||null,facebook_url:x.facebook_url||null,opening_hours:x.opening_hours||null,description:x.description||null,latitude:coords?coords.latitude:x.latitude,longitude:coords?coords.longitude:x.longitude,status:'approved',source_submission_id:id};
    return api('/rest/v1/health_places?on_conflict=source_submission_id',{method:'POST',headers:{'Prefer':'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(insert)});
   }).then(function(){return api('/rest/v1/health_submissions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({status:'approved'})})});
  }
  return geocodeNgoAddress(x.address||'',x.postal_code,x.city,x.country).then(function(coords){
   insert={category:x.category,name:x.name,url:x.url||null,facebook_url:x.facebook_url||null,description:x.description||null,address:x.address||null,city:x.city||null,country:x.country||'Polska',postal_code:x.postal_code||null,contact_person:x.contact_person||null,phone:x.phone||null,email:x.email||null,latitude:coords?coords.latitude:x.latitude,longitude:coords?coords.longitude:x.longitude,logo_url:x.logo_approved_url||null,status:'approved',source_submission_id:id};
   return api('/rest/v1/ngo_entries?on_conflict=source_submission_id',{method:'POST',headers:{'Prefer':'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify(insert)});
  }).then(function(){return api('/rest/v1/ngo_submissions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({status:'approved'})})});
 }).then(function(){status('nrAdminStatus',approved?'Zgłoszenie zatwierdzone i dodane do katalogu.':'Zgłoszenie odrzucone.');refreshAdmin();refreshAdminDashboard();if(kind==='company')loadAdminCompanies();if(kind==='health')loadAdminHealth();if(kind==='ngo')loadAdminNgo();loadRemote()}).catch(function(err){status('nrAdminStatus','Nie udało się rozpatrzyć zgłoszenia: '+err.message,true);refreshAdmin();refreshAdminDashboard()});
}
function loadAdminCompanies(){
 var box=el('nrAdminCompanies');if(!box)return Promise.resolve();
 box.innerHTML='<p class="meta">Wczytywanie firm…</p>';
 return api('/rest/v1/companies?select=*,category:categories(name)&order=name.asc').then(function(rows){
  rows=rows||[];
  box.innerHTML=rows.length?rows.map(function(x){
   return '<article class="card"><b>'+esc(x.name||'Bez nazwy')+'</b><p class="meta">'+esc((x.category&&x.category.name)||x.category_name||'Firma')+' · '+esc(x.address||'Brak adresu')+(x.latitude!=null&&x.longitude!=null?' · lokalizacja na mapie':' · brak współrzędnych')+'</p>'+((x.latitude==null||x.longitude==null)&&x.address?'<button class="btn sm" type="button" data-company-geocode="'+esc(x.id)+'" data-company-address="'+esc(x.address||'')+'">Ustal współrzędne z adresu</button> ':'')+adminEditForm('company',x,[['name','Nazwa'],['address','Adres'],['phone','Telefon'],['email','E-mail'],['website','Strona WWW'],['facebook_url','Facebook'],['description','Opis',true],['latitude','Szerokość geograficzna'],['longitude','Długość geograficzna']])+'</article>';
  }).join(''):'<p class="meta">Brak firm w katalogu.</p>';
 }).catch(function(err){box.innerHTML='<p class="meta">Nie udało się pobrać firm: '+esc(err.message)+'</p>';});
}
function loadAdminHealth(){
 var box=el('nrAdminHealthPlaces');if(!box)return Promise.resolve();
 box.innerHTML='<p class="meta">Wczytywanie placówek…</p>';
 return api('/rest/v1/health_places?select=*&order=name.asc').then(function(rows){
  rows=rows||[];
  box.innerHTML=rows.length?rows.map(function(x){
   return '<article class="card"><b>'+esc(x.name||'Bez nazwy')+'</b><p class="meta">'+esc(x.type||'')+' · '+esc(x.address||'Brak adresu')+' · status: '+esc(x.status||'nieznany')+(x.latitude!=null&&x.longitude!=null?' · GPS OK':' · brak współrzędnych GPS')+'</p>'+(x.status==='approved'&&(x.latitude==null||x.longitude==null)?'<button class="btn sm" type="button" data-health-geocode="'+esc(x.id)+'" data-health-address="'+esc(x.address||'')+'" data-health-postal="'+esc(x.postal_code||'')+'" data-health-city="'+esc(x.city||'')+'" data-health-country="'+esc(x.country||'Polska')+'">Ustal współrzędne z adresu</button> ':'')+adminEditForm('health',x,[['name','Nazwa'],['type','Typ'],['address','Adres'],['city','Miejscowość'],['postal_code','Kod pocztowy'],['country','Kraj'],['phone','Telefon'],['email','E-mail'],['website','Strona WWW'],['facebook_url','Facebook'],['opening_hours','Godziny otwarcia'],['description','Opis',true],['latitude','Szerokość geograficzna'],['longitude','Długość geograficzna']])+'</article>';
  }).join(''):'<p class="meta">Brak placówek w katalogu.</p>';
 }).catch(function(err){box.innerHTML='<p class="meta">Nie udało się pobrać placówek: '+esc(err.message)+'</p>';});
}
function saveAdminEdit(form){
 var kind=form.getAttribute('data-admin-edit'),id=form.getAttribute('data-admin-id');
 var endpoint=kind==='company'?'/rest/v1/companies?id=eq.':kind==='health'?'/rest/v1/health_places?id=eq.':kind==='ngo'?'/rest/v1/ngo_entries?id=eq.':null;
 if(!endpoint||!id){status('nrAdminStatus','Nieprawidłowy formularz edycji.',true);return;}
 var data={};
 Array.prototype.forEach.call(form.elements,function(field){
  if(!field.name)return;
  var value=field.value.trim();
  if(field.name==='latitude'||field.name==='longitude')data[field.name]=value===''?null:Number(value);
  else data[field.name]=value||null;
 });
 if(kind==='health'&&data.type){data.type=normalizeHealthType(data.type);if(!data.type){status('nrAdminStatus','Nieprawidłowy rodzaj punktu zdrowia lub bezpieczeństwa.',true);return;}}
 status('nrAdminStatus','Zapisywanie zmian…');
 api(endpoint+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){
  status('nrAdminStatus','Zapisano zmiany.');
  if(kind==='company')loadAdminCompanies();else if(kind==='health')loadAdminHealth();else loadAdminNgo();
  if(window.NRDirectories)window.NRDirectories.reload();
 }).catch(function(err){status('nrAdminStatus','Nie udało się zapisać zmian: '+err.message,true);});
}
function loadAdminNgo(){return api('/rest/v1/ngo_entries?select=*&order=category.asc,name.asc').then(function(rows){return rows||[]}).then(function(rows){el('nrAdminNgo').innerHTML=rows.length?rows.map(function(x){var others=rows.filter(function(y){return y.id!==x.id});return '<article class="card"><b>'+esc(x.name)+'</b><p>'+esc(x.category)+' · '+esc(x.url||'')+'</p><p>'+esc(x.address||'Brak adresu')+(x.latitude!=null&&x.longitude!=null?' · lokalizacja na mapie':' · brak współrzędnych')+'</p>'+(x.latitude==null||x.longitude==null?'<button class="btn sm" type="button" data-ngo-geocode="'+esc(x.id)+'" data-ngo-address="'+esc(x.address||'')+'" data-ngo-postal="'+esc(x.postal_code||'')+'" data-ngo-city="'+esc(x.city||'')+'" data-ngo-country="'+esc(x.country||'Polska')+'">Ustal współrzędne z adresu</button> ':'')+adminEditForm('ngo',x,[['category','Kategoria'],['name','Nazwa'],['url','Strona WWW'],['facebook_url','Facebook'],['description','Opis',true],['address','Adres'],['city','Miejscowość'],['postal_code','Kod pocztowy'],['country','Kraj'],['contact_person','Osoba kontaktowa'],['phone','Telefon'],['email','Publiczny e-mail'],['latitude','Szerokość geograficzna'],['longitude','Długość geograficzna']])+(others.length?'<div class="card"><label>Scal ten wpis z:</label><select data-ngo-merge-target="'+esc(x.id)+'"><option value="">Wybierz drugi wpis</option>'+others.map(function(y){return '<option value="'+esc(y.id)+'">'+esc(y.name)+' · '+esc(y.category)+'</option>'}).join('')+'</select><button class="btn sm" type="button" data-ngo-merge="'+esc(x.id)+'">Scal wybrany wpis z tym</button></div>':'')+'<button class="btn sm" type="button" data-ngo-delete="'+esc(x.id)+'">Usuń wpis</button></article>'}).join(''):'<p class="meta">Brak wpisów w spisie NGO.</p>'}).catch(function(err){status('nrAdminStatus','Nie można pobrać spisu NGO: '+err.message,true)})}
function mergeNgo(primaryId,duplicateId){if(!duplicateId||primaryId===duplicateId){status('nrAdminStatus','Wybierz inny wpis do scalenia.',true);return}if(!window.confirm('Scalić wybrany wpis z rekordem głównym? Brakujące dane zostaną uzupełnione, a drugi rekord usunięty.'))return;api('/rest/v1/ngo_entries?select=*&id=in.('+encodeURIComponent(primaryId)+','+encodeURIComponent(duplicateId)+')').then(function(rows){var main=rows.find(function(x){return String(x.id)===String(primaryId)}),dup=rows.find(function(x){return String(x.id)===String(duplicateId)});if(!main||!dup)throw new Error('Nie znaleziono obu wpisów. Odśwież listę.');var merged={};['category','name','url','facebook_url','description','address','city','postal_code','country','contact_person','phone','email','latitude','longitude'].forEach(function(k){if((main[k]===null||main[k]===undefined||main[k]==='')&&dup[k]!==null&&dup[k]!==undefined&&dup[k]!=='')merged[k]=dup[k]});return api('/rest/v1/ngo_entries?id=eq.'+encodeURIComponent(primaryId),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(merged)}).then(function(){return api('/rest/v1/ngo_entries?id=eq.'+encodeURIComponent(duplicateId),{method:'DELETE'})})}).then(function(){status('nrAdminStatus','Wpisy NGO scalono.');loadAdminNgo();loadRemote()}).catch(function(err){status('nrAdminStatus','Nie udało się scalić wpisów: '+err.message,true)})}
var nrNgoGeocodeQueue=Promise.resolve();
function nrGeocodePostalCode(address){var m=String(address||"").match(/\\b\\d{2}-\\d{3}\\b/);return m?m[0]:""}
function nrGeocodeQueued(address,postalCode,city,country){
 var payload={action:"geocode",address:String(address||"").trim(),postal_code:String(postalCode||"").trim(),city:String(city||"").trim(),country:String(country||"Polska").trim()};
 if(!payload.address&&!payload.city&&!payload.postal_code)return Promise.resolve(null);
 // Jedna kolejka ogranicza równoczesne zapytania do usług geokodowania OSM.
 var request=function(){return new Promise(function(resolve){setTimeout(resolve,1100)}).then(function(){return api("/functions/v1/osm-directory",{method:"POST",body:JSON.stringify(payload)})})};
 var queued=nrNgoGeocodeQueue.then(request,request);
 nrNgoGeocodeQueue=queued.then(function(){},function(){});
 return queued.then(function(r){
  if(r&&r.success===true&&Number.isFinite(Number(r.latitude))&&Number.isFinite(Number(r.longitude)))return {latitude:Number(r.latitude),longitude:Number(r.longitude)};
  if(r&&Array.isArray(r.candidates)&&r.candidates.length){var c=r.candidates[0];if(c&&Number.isFinite(Number(c.latitude))&&Number.isFinite(Number(c.longitude)))return {latitude:Number(c.latitude),longitude:Number(c.longitude)}}
  return null;
 }).catch(function(e){console.warn("Geokodowanie adresu nie powiodło się:",e);return null});
}
function geocodeNgoAddress(address,postalCode,city,country){return nrGeocodeQueued(address,postalCode,city,country)}

function decideNgo(id,approved){decidePendingSubmission("ngo",id,approved)}

function deleteNgo(id){if(!window.confirm('Czy na pewno chcesz usunąć ten wpis ze spisu NGO?'))return;api('/rest/v1/ngo_entries?id=eq.'+encodeURIComponent(id),{method:'DELETE'}).then(function(){status('nrAdminStatus','Wpis został usunięty ze spisu NGO.');loadAdminNgo()}).catch(function(err){status('nrAdminStatus','Nie udało się usunąć wpisu NGO: '+err.message,true)})}
function addSubmission(e){e.preventDefault();var consent=el('nrRodoConsent');if(!consent||!consent.checked){status('nrSubmitStatus','Aby wysłać zgłoszenie, zaakceptuj zasady katalogu i informację o przetwarzaniu danych.',true);return}var data={company_name:el('nrCompanyName').value.trim(),contact_person:el('nrContact').value.trim(),phone:el('nrPhone').value.trim(),email:el('nrEmail').value.trim(),address:el('nrAddress').value.trim(),city:el('nrCity').value.trim(),postal_code:el('nrPostalCode').value.trim(),country:el('nrCountry').value.trim()||'Polska',category_name:el('nrCategory').value,description:el('nrDescription').value.trim(),website:el('nrWebsite').value.trim(),status:'pending',consent_given:true,consent_form:'company',consent_version:'company-v1',consent_text:'Akceptuję zasady katalogu, potwierdzam powiązanie podmiotu z gminą Rędziny i wyrażam zgodę na przetwarzanie podanych danych osobowych przez Fundację „FOKS” w celu weryfikacji i publikacji wpisu w aplikacji.'};if(data.company_name.length<2){status('nrSubmitStatus','Podaj nazwę firmy.',true);return}api('/rest/v1/company_submissions',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){el('nrSubmissionForm').reset();status('nrSubmitStatus','Dziękujemy! Zgłoszenie zostało wysłane do weryfikacji.')}).catch(function(err){status('nrSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)})}
function uploadOptionalLogo(file,kind){
 if(!file)return Promise.resolve(null);
 var types={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"};
 if(!types[file.type])return Promise.reject(new Error("Logo musi być plikiem JPG, PNG lub WebP."));
 if(file.size>2*1024*1024)return Promise.reject(new Error("Logo nie może przekraczać 2 MB."));
 var path="submissions/"+kind+"/"+Date.now()+"_"+Math.random().toString(36).slice(2,10)+"."+types[file.type];
 return fetch(BASE+"/storage/v1/object/entity-logo-submissions/"+path,{method:"POST",headers:{"apikey":KEY,"Authorization":"Bearer "+KEY,"Content-Type":file.type},body:file}).then(function(r){return r.text().then(function(t){var d={};try{d=t?JSON.parse(t):{}}catch(e){}if(!r.ok)throw new Error(d.message||d.error||"Nie udało się przesłać logo ("+r.status+").");return path})});
}
function updateUnifiedFields(){
 var category=el('nrUnifiedCategory').value;
 ['Company','Health','Ngo'].forEach(function(n){var box=el('nrUnified'+n);if(box)box.hidden=category!==n.toLowerCase()});
 var required={company:['nrUCompanyName'],health:['nrUHealthName','nrUHealthAddress'],ngo:['nrUNgoName']};
 document.querySelectorAll('#nrUnifiedSubmissionForm [data-unified-fields] input,#nrUnifiedSubmissionForm [data-unified-fields] select').forEach(function(x){x.required=false});
 (required[category]||[]).forEach(function(id){el(id).required=true});
}
function addUnifiedSubmission(e){
 e.preventDefault();
 var category=el('nrUnifiedCategory').value, submitter=el('nrSubmitterName').value.trim(), contactEmail=el('nrSubmitterEmail').value.trim();
 if(submitter.length<2||!contactEmail){status('nrUnifiedSubmitStatus','Podaj nazwę osoby lub podmiotu zgłaszającego oraz e-mail do kontaktu.',true);return}
 var consent=el('nrUnifiedConsent');if(!consent||!consent.checked){status('nrUnifiedSubmitStatus','Aby wysłać zgłoszenie, zaznacz wymaganą zgodę.',true);return}
 var data={},endpoint='',message='',form='',version='',consentText='';
 if(category==='company'){
  data={company_name:el('nrUCompanyName').value.trim(),contact_person:el('nrUCompanyContact').value.trim(),phone:el('nrUCompanyPhone').value.trim(),email:el('nrUCompanyEmail').value.trim(),address:el('nrUCompanyAddress').value.trim(),city:el('nrUCompanyCity').value.trim(),postal_code:el('nrUCompanyPostalCode').value.trim(),country:el('nrUCompanyCountry').value.trim()||'Polska',category_name:el('nrUCompanyType').value,description:el('nrUCompanyDescription').value.trim(),website:el('nrUCompanyWebsite').value.trim(),facebook_url:el('nrUCompanyFacebook').value.trim(),status:'pending'};
  if(data.company_name.length<2){status('nrUnifiedSubmitStatus','Podaj nazwę firmy.',true);return}
  endpoint='/rest/v1/company_submissions';form='company';version='company-v1';consentText='Akceptuję zasady katalogu, potwierdzam powiązanie podmiotu z gminą Rędziny i wyrażam zgodę na przetwarzanie podanych danych osobowych przez Fundację „FOKS” w celu weryfikacji i publikacji wpisu w aplikacji.';
  message='Zgłoszenie firmy wysłano do weryfikacji.';
 }else if(category==='health'){
  var latRaw=el('nrUHealthLat').value.trim(),lonRaw=el('nrUHealthLon').value.trim();
  if((latRaw&&!lonRaw)||(!latRaw&&lonRaw)){status('nrUnifiedSubmitStatus','Jeśli podajesz współrzędne, uzupełnij zarówno szerokość, jak i długość geograficzną.',true);return}
  var latitude=latRaw?Number(latRaw):null,longitude=lonRaw?Number(lonRaw):null;
  if((latitude!==null&&(!Number.isFinite(latitude)||Math.abs(latitude)>90))||(longitude!==null&&(!Number.isFinite(longitude)||Math.abs(longitude)>180))){status('nrUnifiedSubmitStatus','Podane współrzędne są nieprawidłowe.',true);return}
  data={place_name:el('nrUHealthName').value.trim(),type:normalizeHealthType(el('nrUHealthType').value),address:el('nrUHealthAddress').value.trim(),city:el('nrUHealthCity').value.trim(),postal_code:el('nrUHealthPostalCode').value.trim(),country:el('nrUHealthCountry').value.trim()||'Polska',latitude:latitude,longitude:longitude,phone:el('nrUHealthPhone').value.trim(),email:el('nrUHealthEmail').value.trim(),website:el('nrUHealthWebsite').value.trim(),facebook_url:el('nrUHealthFacebook').value.trim(),opening_hours:el('nrUHealthHours').value.trim(),description:el('nrUHealthDescription').value.trim(),status:'pending'};
  if(!data.type){status('nrUnifiedSubmitStatus','Nieprawidłowy rodzaj punktu zdrowia lub bezpieczeństwa.',true);return}
  if(isMinimalHealthType(data.type)){data.phone=null;data.email=null;data.website=null;data.facebook_url=null;data.description=null;if(data.type==='hydrant')data.opening_hours=null}
  if(data.place_name.length<2||data.address.length<3){status('nrUnifiedSubmitStatus','Podaj nazwę punktu i dokładną lokalizację.',true);return}
  endpoint='/rest/v1/health_submissions';form='health';version='health-v2';consentText='Potwierdzam, że podane informacje są prawdziwe i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia punktu zdrowia lub bezpieczeństwa, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanych informacji o punkcie w aplikacji „Nasze Rędziny”.';
  message='Zgłoszenie punktu zdrowia lub bezpieczeństwa wysłano do weryfikacji.';
 }else{
  var url=el('nrUNgoUrl').value.trim(),facebook=el('nrUNgoFacebook').value.trim();
  if((url&&!/^https?:\/\//i.test(url))||(facebook&&!/^https?:\/\//i.test(facebook))){status('nrUnifiedSubmitStatus','Link do strony i Facebooka musi zaczynać się od https:// lub http://.',true);return}
  if(!url&&!facebook){status('nrUnifiedSubmitStatus','Podaj przynajmniej stronę internetową lub link do Facebooka.',true);return}
  data={category:el('nrUNgoCategory').value,name:el('nrUNgoName').value.trim(),url:url||facebook,facebook_url:facebook||null,description:el('nrUNgoDescription').value.trim(),address:el('nrUNgoAddress').value.trim(),city:el('nrUNgoCity').value.trim(),postal_code:el('nrUNgoPostalCode').value.trim(),country:el('nrUNgoCountry').value.trim()||'Polska',contact_person:el('nrUNgoContact').value.trim(),phone:el('nrUNgoPhone').value.trim(),email:el('nrUNgoEmail').value.trim(),status:'pending'};
  if(data.name.length<2){status('nrUnifiedSubmitStatus','Podaj nazwę organizacji lub profilu.',true);return}
  endpoint='/rest/v1/ngo_submissions';form='ngo';version='ngo-v1';consentText='Potwierdzam, że mam prawo przekazać podane informacje i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia organizacji, instytucji lub inicjatywy, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanego wpisu w aplikacji „Nasze Rędziny”.';
  message='Zgłoszenie organizacji lub instytucji wysłano do weryfikacji.';
 }
 data.submitter_name=submitter;data.submitter_email=contactEmail;data.consent_given=true;data.consent_form=form;data.consent_version=version;data.consent_text=consentText;
 var logoInput=category==='company'?el('nrULogoFile'):category==='ngo'?el('nrUNgoLogoFile'):null;
 var logoFile=logoInput&&logoInput.files&&logoInput.files[0],healthGeocodeMissing=false;
 status('nrUnifiedSubmitStatus','Wysyłanie zgłoszenia…');
 var geocodeStep=category==='health'&&data.latitude==null?geocodeHealthAddress(data.address,data.postal_code,data.city,data.country).then(function(coords){if(coords){data.latitude=coords.latitude;data.longitude=coords.longitude}else healthGeocodeMissing=true}):Promise.resolve();
 geocodeStep.then(function(){return uploadOptionalLogo(logoFile,category)}).then(function(url){if(url)data.logo_url=url;return api(endpoint,{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)})}).then(function(){el('nrUnifiedSubmissionForm').reset();el('nrUnifiedCategory').value=category;updateUnifiedFields();status('nrUnifiedSubmitStatus','Dziękujemy! '+message+(healthGeocodeMissing?' Adresu nie udało się automatycznie umieścić na mapie; administrator może uzupełnić współrzędne.':''))}).catch(function(err){status('nrUnifiedSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)});
}
function directoryCandidatesRequest(data){return api('/functions/v1/directory-candidates',{method:'POST',body:JSON.stringify(data)})}

function loadAdminPoiPending(){
 var box=el('nrPoiBusinessPending');if(!box)return Promise.resolve();
 box.innerHTML='<p class="meta">Wczytywanie nowych firm z OpenStreetMap…</p>';
 return Promise.all([
  fetch('partnerzy_biznes_oczekujace.json?v='+Date.now()).then(function(r){if(!r.ok)throw new Error('Nie można pobrać listy kandydatów OSM.');return r.json()}),
  api('/rest/v1/poi_business_reviews?select=osm_id,status')
 ]).then(function(a){
  var candidates=Array.isArray(a[0])?a[0]:[], reviewed={};
  (Array.isArray(a[1])?a[1]:[]).forEach(function(x){reviewed[String(x.osm_id)]=x.status});
  var pending=candidates.filter(function(x){return x&&x.osm_id!=null&&!reviewed[String(x.osm_id)]});
  box.innerHTML=pending.length?pending.map(function(x){
   var name=x.name||'Firma bez nazwy',address=[x.address,x.city].filter(Boolean).join(', ');
   return '<article class="card" style="margin:8px 0"><b>'+esc(name)+'</b><p class="meta">'+esc(address||'Brak adresu')+'</p><p class="meta">Źródło: OpenStreetMap · ID: '+esc(x.osm_id)+'</p>'+(x.website?'<p><a href="'+esc(x.website)+'" target="_blank" rel="noopener">Strona internetowa</a></p>':'')+'<button class="btn sm" type="button" data-poi-approve="'+esc(x.osm_id)+'">Zatwierdź</button> <button class="btn sm" type="button" data-poi-reject="'+esc(x.osm_id)+'">Odrzuć</button></article>';
  }).join(''):'<p class="meta">Brak nowych firm z OpenStreetMap oczekujących na decyzję.</p>';
 }).catch(function(err){box.innerHTML='<p class="meta">Nie udało się pobrać kandydatów OSM: '+esc(err.message)+'</p>';});
}
function decidePoiBusiness(osmId,approved){
 if(!osmId)return;
 var action=approved?'zatwierdzić':'odrzucić';
 if(!window.confirm('Czy na pewno chcesz '+action+' tę firmę z OpenStreetMap?'))return;
 api('/rest/v1/poi_business_reviews?on_conflict=osm_id',{method:'POST',headers:{'Prefer':'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({osm_id:String(osmId),status:approved?'approved':'rejected',reviewed_at:new Date().toISOString()})})
 .then(function(){status('nrAdminStatus',approved?'Firma została zatwierdzona.':'Firma została odrzucona.');loadAdminPoiPending();if(typeof window.nrReloadPoi==='function')window.nrReloadPoi()})
 .catch(function(err){status('nrAdminStatus','Nie udało się zapisać decyzji: '+err.message,true)});
}

function loadAdminDirectoryCandidates(){
 var box=el('nrDirectoryCandidatesPending');if(!box)return Promise.resolve();
 box.innerHTML='<p class="meta">Wczytywanie kandydatów…</p>';
 return directoryCandidatesRequest({action:'list'}).then(function(r){
  var rows=r.candidates||[],pending=rows.filter(function(x){return x.verification_status==='needs_review'}),ready=rows.filter(function(x){return x.verification_status==='verified'&&x.publication_status==='not_published'}),cats=r.categories||[];
  setDashboardCount('nrDashDirectoryCandidates',pending.length);
  var kinds={public_institution:'Instytucja publiczna',fire_service:'OSP',ngo:'NGO / stowarzyszenie',sports_club:'Klub sportowy',community_group:'KGW / grupa lokalna'};
  var opts=function(value,items){return items.map(function(it){return '<option value="'+esc(it[0])+'" '+(value===it[0]?'selected':'')+'>'+esc(it[1])+'</option>'}).join('')};
  var catOptions=function(x){return '<option value="">— wybierz kategorię —</option>'+cats.map(function(c){return '<option value="'+esc(c.id)+'" '+(x.target_category_id===c.id?'selected':'')+'>'+esc(c.name)+'</option>'}).join('')};
  var pendingHtml=pending.length?pending.map(function(x){
   return '<article class="card"><form data-directory-edit="'+esc(x.id)+'"><b>Korekta wpisu przed weryfikacją</b>'+
   '<label>Nazwa<input name="name" required value="'+esc(x.name||'')+'"></label>'+
   '<label>Typ podmiotu<select name="candidate_type">'+opts(x.candidate_type,[['public_institution','Instytucja publiczna'],['fire_service','OSP'],['ngo','NGO / stowarzyszenie'],['sports_club','Klub sportowy'],['community_group','KGW / grupa lokalna']])+'</select></label>'+
   '<label>Docelowy dział / sekcja<input name="target_section" value="'+esc(x.target_section||'')+'" placeholder="np. Spis NGO Rędziny, Zdrowie i bezpieczeństwo"></label>'+
   '<label>Kategoria katalogu<select name="target_category_id">'+catOptions(x)+'</select></label>'+
   '<label>Miejscowość<input name="locality" value="'+esc(x.locality||'')+'"></label>'+
   '<label>Adres<input name="address" value="'+esc(x.address||'')+'"></label>'+
   '<label>Opis<textarea name="description" rows="2">'+esc(x.description||'')+'</textarea></label>'+
   '<label>Telefon<input name="phone" value="'+esc(x.phone||'')+'"></label>'+
   '<label>E-mail<input name="email" type="email" value="'+esc(x.email||'')+'"></label>'+
   '<label>Strona WWW<input name="website" value="'+esc(x.website||'')+'"></label>'+
   '<label>Osoba / komórka kontaktowa<input name="contact_person" value="'+esc(x.contact_person||'')+'"></label>'+
   '<label>Godziny otwarcia<input name="opening_hours" value="'+esc(x.opening_hours||'')+'"></label>'+
   '<label>Źródło — nazwa<input name="source_label" required value="'+esc(x.source_label||'')+'"></label>'+
   '<label>Źródło — adres URL<input name="source_url" required value="'+esc(x.source_url||'')+'"></label>'+
   '<label>Uwagi administratora<textarea name="notes" rows="2">'+esc(x.notes||'')+'</textarea></label>'+
   '<label><input type="checkbox" name="requires_self_submission" '+(x.requires_self_submission?'checked':'')+'> Wymagane samodzielne zgłoszenie podmiotu</label>'+
   '<button class="btn sm" type="submit">Zapisz wszystkie poprawki</button></form>'+
   '<p class="meta">Źródło: '+esc(x.source_label||'')+' · <a href="'+esc(x.source_url||'#')+'" target="_blank" rel="noopener">Otwórz źródło</a></p>'+
   '<button class="btn sm" type="button" data-directory-verify="'+esc(x.id)+'">Potwierdź weryfikację</button> <button class="btn sm" type="button" data-directory-reject="'+esc(x.id)+'">Odrzuć</button></article>';
  }).join(''):'<p class="meta">Brak wpisów oczekujących na weryfikację.</p>';
  var readyHtml=ready.length?ready.map(function(x){
   var target=x.candidate_type==='fire_service'?'Zdrowie i bezpieczeństwo':'Spis NGO Rędziny';
   return '<article class="card"><b>'+esc(x.name)+'</b><p class="meta">'+esc(kinds[x.candidate_type]||x.candidate_type)+' · '+esc(x.locality||x.address||'Brak lokalizacji')+'</p>'+
    '<p class="meta">Zweryfikowano · docelowo: '+esc(target)+'</p>'+
    (x.address?'<p>'+esc(x.address)+'</p>':'')+(x.description?'<p>'+esc(x.description)+'</p>':'')+
    '<p class="meta">Źródło: '+esc(x.source_label||'')+' · <a href="'+esc(x.source_url||'#')+'" target="_blank" rel="noopener">Otwórz źródło</a></p>'+
    '<button class="btn sm" type="button" data-directory-publish="'+esc(x.id)+'">Opublikuj wpis</button></article>';
  }).join(''):'<p class="meta">Brak zweryfikowanych wpisów oczekujących na publikację.</p>';
  box.innerHTML='<h4>Do sprawdzenia ('+pending.length+')</h4>'+pendingHtml+
   '<h4 style="margin-top:22px">Zweryfikowane — gotowe do publikacji ('+ready.length+')</h4>'+
   '<p class="meta">Publikacja następuje dopiero po kliknięciu. OSP trafią do działu Zdrowie i bezpieczeństwo, a pozostałe podmioty do Spisu NGO. System sprawdza duplikaty.</p>'+readyHtml;
 }).catch(function(err){box.innerHTML='<p class="meta">Nie udało się pobrać kandydatów: '+esc(err.message)+'</p>';setDashboardCount('nrDashDirectoryCandidates',null)});
}
function decideDirectoryCandidate(id,action){
 if(!id||!['verify','reject'].includes(action))return;
 var label=action==='verify'?'potwierdzić weryfikację':'odrzucić';
 if(!window.confirm('Czy na pewno chcesz '+label+' tego kandydata?'+(action==='verify'?' Weryfikacja nie oznacza jeszcze publikacji wpisu.':'')))return;
 status('nrAdminStatus',action==='verify'?'Zapisywanie potwierdzenia weryfikacji…':'Odrzucanie kandydata…');
 directoryCandidatesRequest({action:action,id:id}).then(function(r){
  status('nrAdminStatus',r.message||(action==='verify'?'Kandydat został zweryfikowany.':'Kandydat został odrzucony.'));
  return loadAdminDirectoryCandidates();
 }).catch(function(err){
  status('nrAdminStatus','Nie udało się '+(action==='verify'?'potwierdzić weryfikacji':'odrzucić kandydata')+': '+err.message,true);
 });
}
function publishDirectoryCandidate(id){
 if(!id)return;
 if(!window.confirm('Opublikować ten zweryfikowany wpis w odpowiednim dziale aplikacji? System sprawdzi, czy taki podmiot już istnieje.'))return;
 status('nrAdminStatus','Publikowanie zweryfikowanego wpisu…');
 directoryCandidatesRequest({action:'publish',id:id}).then(function(r){
  status('nrAdminStatus',r.message||'Zakończono publikację.');
  return loadAdminDirectoryCandidates();
 }).then(function(){
  if(window.NRDirectories)window.NRDirectories.reload();
  if(typeof loadRemote==='function')if(window.NRDirectories)window.NRDirectories.reload();
 }).catch(function(err){status('nrAdminStatus','Nie udało się opublikować wpisu: '+err.message,true)});
}
function saveDirectoryCandidateEdit(form){
 var id=form.getAttribute('data-directory-edit'),fd=new FormData(form),payload={action:'update',id:id};
 ['name','candidate_type','locality','address','website','description','phone','email','contact_person','opening_hours','target_section','target_category_id','source_label','source_url','notes'].forEach(function(k){payload[k]=String(fd.get(k)||'').trim()});
 payload.requires_self_submission=fd.has('requires_self_submission');
 status('nrAdminStatus','Zapisywanie korekt wpisu…');
 directoryCandidatesRequest(payload).then(function(r){status('nrAdminStatus',r.message||'Zapisano poprawki.');loadAdminDirectoryCandidates()}).catch(function(e){status('nrAdminStatus','Nie udało się zapisać korekt: '+e.message,true)});
}

function submitParishSchedule(e) {
 e.preventDefault();
 var schedule=el('nrParishScheduleType').value,start=el('nrParishEventDate').value,end=el('nrParishEndDate').value||null;
 if(schedule!=='once'&&!end){status('nrParishScheduleStatus','Dla terminu cyklicznego podaj datę zakończenia.',true);return;}
 if(end&&end<start){status('nrParishScheduleStatus','Data zakończenia nie może być wcześniejsza.',true);return;}
 var source=el('nrParishEventSource').value.trim();
 if(source&&source.indexOf('http://')!==0&&source.indexOf('https://')!==0){status('nrParishScheduleStatus','Nieprawidłowy link źródłowy.',true);return;}
 var payload={
  p_parish_key:el('nrParishKey').value,p_event_type:el('nrParishEventType').value,p_title:el('nrParishEventTitle').value.trim(),
  p_schedule_type:schedule,p_event_date:start,p_end_date:schedule==='once'?null:end,p_event_time:el('nrParishEventTime').value,
  p_weekday:schedule==='weekly'?Number(el('nrParishWeekday').value):null,p_description:el('nrParishEventDescription').value.trim()||null,
  p_source_url:source||null,p_submitter_name:el('nrParishSubmitterName').value.trim(),p_submitter_email:el('nrParishSubmitterEmail').value.trim(),
  p_consent:el('nrParishConsent').checked
 };
 status('nrParishScheduleStatus','Wysyłanie do weryfikacji…');
 api('/rest/v1/rpc/submit_parish_schedule',{method:'POST',body:JSON.stringify(payload)})
 .then(function(){el('nrParishScheduleForm').reset();toggleParishWeekday();status('nrParishScheduleStatus','Dziękujemy! Zgłoszenie czeka na sprawdzenie administratora.')})
 .catch(function(err){status('nrParishScheduleStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)});
}
function toggleParishWeekday(){var t=el('nrParishScheduleType'),w=el('nrParishWeekdayWrap');if(t&&w)w.hidden=t.value!=='weekly';}
function parishScheduleCard(x,admin){
 var parish={redziny:'Rędziny – św. Otylia',rudniki:'Rudniki – Miłosierdzia Bożego',koscielec:'Kościelec – NMP Różańcowej',konin:'Konin – Podwyższenia Krzyża Świętego'}[x.parish_key]||x.parish_key;
 var date=x.event_date?new Date(x.event_date+'T12:00:00').toLocaleDateString('pl-PL'):'',end=x.end_date?new Date(x.end_date+'T12:00:00').toLocaleDateString('pl-PL'):'',state=x.status==='pending'?'Oczekuje':x.status==='approved'?'Opublikowane':'Odrzucone';
 var html='<article class="card"><p class="meta">'+esc(parish)+' · '+esc(state)+'</p>';
 if(admin){html+='<form data-parish-edit="'+esc(x.id)+'"><label>Tytuł<input name="title" value="'+esc(x.title)+'" maxlength="160" required></label><label>Powtarzanie<select name="schedule_type"><option value="once"'+(x.schedule_type==='once'?' selected':'')+'>Jednorazowo</option><option value="daily"'+(x.schedule_type==='daily'?' selected':'')+'>Codziennie</option><option value="weekly"'+(x.schedule_type==='weekly'?' selected':'')+'>Co tydzień</option></select></label><label>Data rozpoczęcia<input name="event_date" type="date" value="'+esc(x.event_date)+'" required></label><label>Data zakończenia<input name="end_date" type="date" value="'+esc(x.end_date||'')+'"></label><label>Godzina<input name="event_time" type="time" value="'+esc(String(x.event_time||'').slice(0,5))+'" required></label><label>Dzień tygodnia (0=niedziela)<input name="weekday" type="number" min="0" max="6" value="'+(x.weekday==null?'':esc(x.weekday))+'"></label><label>Opis<textarea name="description" rows="2">'+esc(x.description||'')+'</textarea></label><label>Źródło URL<input name="source_url" value="'+esc(x.source_url||'')+'"></label><button class="btn sm" type="submit">Zapisz poprawki</button></form><p class="meta">Zgłaszający: '+esc(x.submitter_name)+' · '+esc(x.submitter_email)+'</p><button class="btn sm" type="button" data-parish-approve="'+esc(x.id)+'">Zatwierdź / opublikuj</button> <button class="btn sm" type="button" data-parish-reject="'+esc(x.id)+'">Odrzuć</button> <button class="btn sm" type="button" data-parish-delete="'+esc(x.id)+'">Usuń</button>';}
 else{html+='<b>'+esc(x.title)+'</b><p>'+esc(date)+(end?' – '+esc(end):'')+' · '+esc(String(x.event_time||'').slice(0,5))+'</p>'+(x.description?'<p>'+esc(x.description)+'</p>':'')+(x.source_url?'<p class="meta">Źródło: <a href="'+esc(x.source_url)+'" target="_blank" rel="noopener">otwórz</a></p>':'');}
 return html+'</article>';
}

function overrideHomeMassWithParishEvents(){
 var base=window.nrRenderHomeMass;if(!base||base._nrParishWrapped)return;
 var wrapped=function(){base();var sel=el('homeParishSelect'),value=sel&&sel.value,info=el('homeMassInfo'),badge=el('homeMassCountdown');if(!value||!info||!badge)return;var now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate()),regular=typeof nrNextMass==='function'?nrNextMass(value,now):null,regularStamp=regular?regular.date.getTime()+Number(regular.time.slice(0,2))*3600000+Number(regular.time.slice(3,5))*60000:Infinity,best=null;(window.NR_PARISH_EVENTS||[]).filter(function(x){return x.parish_key===value&&['mass','roraty','pasterka','holiday'].indexOf(x.event_type)>=0}).forEach(function(x){var start=new Date(x.event_date+'T00:00:00'),end=new Date((x.end_date||x.event_date)+'T00:00:00');for(var d=new Date(Math.max(start.getTime(),today.getTime()));d<=end;d.setDate(d.getDate()+1)){if(x.schedule_type==='once'&&d.toDateString()!==start.toDateString())continue;if(x.schedule_type==='weekly'&&d.getDay()!==Number(x.weekday))continue;var hm=String(x.event_time||'').slice(0,5).split(':'),mins=Number(hm[0])*60+Number(hm[1]);if(d.toDateString()===today.toDateString()&&mins<now.getHours()*60+now.getMinutes())continue;var stamp=d.getTime()+mins*60000;if(!best||stamp<best.stamp)best={stamp:stamp,date:new Date(d),mins:mins,time:hm.join(':'),title:x.title};break}});if(!best||best.stamp>=regularStamp)return;var offset=Math.round((new Date(best.date.getFullYear(),best.date.getMonth(),best.date.getDate())-today)/86400000),when=offset===0?'Dzisiaj':offset===1?'Jutro':['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'][best.date.getDay()],dateLabel=best.date.toLocaleDateString('pl-PL',{day:'numeric',month:'long'}),diff=offset*1440+best.mins-(now.getHours()*60+now.getMinutes());info.innerHTML='<div style="font-size:1.45rem;font-weight:800">'+best.time+'</div><strong>'+esc(NR_PARISHES[value])+'</strong><div><b>'+esc(best.title)+'</b></div><div class="meta">Najbliższy termin: '+when+', '+dateLabel+'</div>';badge.classList.remove('off');badge.textContent=offset===0?(diff<=0?'Teraz':'Za '+(diff<60?diff+' min':Math.floor(diff/60)+' godz. '+(diff%60)+' min')):when};
 wrapped._nrParishWrapped=true;window.nrRenderHomeMass=wrapped;
}

function loadParishSchedule(){
 return api('/rest/v1/parish_schedule_public?select=id,parish_key,event_type,title,schedule_type,event_date,end_date,event_time,weekday,description,source_url,created_at&order=event_date.asc')
 .then(function(rows){rows=Array.isArray(rows)?rows:[];window.NR_PARISH_EVENTS=rows;if(window.nrNavSetData)window.nrNavSetData('start',rows);overrideHomeMassWithParishEvents();renderParishSchedulePage();if(typeof window.nrRenderHomeMass==='function')window.nrRenderHomeMass();})
 .catch(function(){var box=el('massParishEvents');if(box)box.innerHTML='<p class="meta">Nie udało się pobrać aktualizacji parafialnych.</p>';});
}
function renderParishSchedulePage(){
 var box=el('massParishEvents'),sel=el('massParishSelect');if(!box)return;
 var parish=sel&&sel.value;if(!parish){box.innerHTML='<p class="meta">Wybierz parafię, aby zobaczyć zatwierdzone terminy specjalne.</p>';return;}
 var today=new Date().toISOString().slice(0,10);
 var rows=(window.NR_PARISH_EVENTS||[]).filter(function(x){return x.parish_key===parish&&(x.end_date||x.event_date)>=today;});
 box.innerHTML=rows.length?rows.map(function(x){return parishScheduleCard(x,false);}).join(''):'<p class="meta">Brak dodatkowych zatwierdzonych terminów. Obowiązuje podstawowy rozkład parafii.</p>';
}
function loadAdminParishSchedule(){
 var box=el('nrAdminParishSchedule');if(!box||!token)return Promise.resolve();
 return api('/rest/v1/parish_schedule_submissions?select=*&order=created_at.desc&limit=200')
 .then(function(rows){box.innerHTML=rows&&rows.length?rows.map(function(x){return parishScheduleCard(x,true);}).join(''):'<p class="meta">Brak zgłoszeń parafialnych.</p>';})
 .catch(function(err){box.innerHTML='<p class="meta">Nie udało się pobrać zgłoszeń: '+esc(err.message)+'</p>';});
}
function saveParishScheduleEdit(form){var id=form.getAttribute('data-parish-edit'),fd=new FormData(form),data={};['title','schedule_type','event_date','end_date','event_time','description','source_url'].forEach(function(k){var v=String(fd.get(k)||'').trim();data[k]=v||null});var w=String(fd.get('weekday')||'').trim();data.weekday=data.schedule_type==='weekly'?(w===''?null:Number(w)):null;if(data.schedule_type!=='once'&&!data.end_date){status('nrAdminStatus','Dla terminu cyklicznego ustaw datę zakończenia.',true);return}if(data.end_date&&data.end_date<data.event_date){status('nrAdminStatus','Data zakończenia nie może być wcześniejsza.',true);return}api('/rest/v1/parish_schedule_submissions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){status('nrAdminStatus','Poprawki zapisane.');loadAdminParishSchedule();loadParishSchedule()}).catch(function(err){status('nrAdminStatus','Nie udało się zapisać poprawek: '+err.message,true)})}
function decideParishSchedule(id,decision){
 if(!token||!id)return;
 var state=decision==='approve'?'approved':'rejected';
 if(!window.confirm(decision==='approve'?'Opublikować tę informację parafialną?':'Odrzucić zgłoszenie parafialne?'))return;
 api('/rest/v1/parish_schedule_submissions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({status:state,reviewed_at:new Date().toISOString()})})
 .then(function(){status('nrAdminStatus','Zmieniono status informacji parafialnej.');loadAdminParishSchedule();loadParishSchedule();})
 .catch(function(err){status('nrAdminStatus','Nie udało się rozpatrzyć zgłoszenia: '+err.message,true);});
}
function deleteParishSchedule(id){
 if(!token||!id||!window.confirm('Usunąć tę informację parafialną?'))return;
 api('/rest/v1/parish_schedule_submissions?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{'Prefer':'return=minimal'}})
 .then(function(){loadAdminParishSchedule();loadParishSchedule();status('nrAdminStatus','Informacja usunięta.');})
 .catch(function(err){status('nrAdminStatus','Nie udało się usunąć informacji: '+err.message,true);});
}

var ANN_FILTER='all';
function signedAnnouncementPhoto(path){
 var safePath=String(path||'').split('/').map(encodeURIComponent).join('/');
 return fetch(BASE+'/storage/v1/object/sign/announcement-photos/'+safePath,{method:'POST',headers:headers(),body:JSON.stringify({expiresIn:3600})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.message||'Nie udało się otworzyć zdjęcia.');var u=d.signedURL||'';if((u.indexOf('https://')===0||u.indexOf('http://')===0))return u;if(u.indexOf('/storage/v1/')===0)return BASE+u;if(u.charAt(0)==='/')return BASE+'/storage/v1'+u;return BASE+'/storage/v1/'+u;})});
}
function renderAnnouncements(){
 var box=el('nrAnnouncementsList');if(!box)return;
 var query='/rest/v1/announcements?select=id,type,category,title,body,contact_name,public_phone,status,created_at,published_at,expires_at,event_date,event_place,announcement_photos(storage_path,slot)&status=eq.approved&or=(expires_at.is.null,expires_at.gt.'+encodeURIComponent(new Date().toISOString())+')&order=created_at.desc';
 api(query).then(function(rows){
  rows=Array.isArray(rows)?rows:[];
  if(window.nrNavSetData)window.nrNavSetData('ogloszenia',rows);
  if(ANN_FILTER!=='all')rows=rows.filter(function(x){return x.type===ANN_FILTER});
  var paths=[];rows.forEach(function(x){(x.announcement_photos||[]).forEach(function(p){paths.push(p.storage_path)})});
  return Promise.all(paths.map(function(p){return signedAnnouncementPhoto(p).then(function(url){return {path:p,url:url}}).catch(function(){return {path:p,url:''}})})).then(function(signed){
   var urls={};signed.forEach(function(x){urls[x.path]=x.url});
   box.innerHTML=rows.length?rows.map(function(x){
    var date=x.event_date?'<p class="meta">Data wydarzenia: '+esc(new Date(x.event_date+'T12:00:00').toLocaleDateString('pl-PL'))+'</p>':'';
    var place=x.event_place?'<p class="meta">Miejsce: '+esc(x.event_place)+'</p>':'';
    var phone=x.public_phone?'<p>Kontakt: <a href="tel:'+esc(x.public_phone.replace(/[^+\\d]/g,''))+'">'+esc(x.public_phone)+'</a></p>':'';
    var photos=(x.announcement_photos||[]).map(function(p){return urls[p.storage_path]?'<img src="'+esc(urls[p.storage_path])+'" alt="Zdjęcie do ogłoszenia: '+esc(x.title)+'" loading="lazy" style="display:block;width:100%;max-width:560px;max-height:360px;object-fit:contain;border-radius:12px;margin:10px 0">':''}).join('');
    return '<article class="card"><p class="meta">'+esc(x.category||'Ogłoszenie')+'</p><h3>'+esc(x.title)+'</h3>'+photos+'<p>'+esc(x.body).replace(/\\n/g,'<br>')+'</p>'+date+place+phone+'</article>';
   }).join(''):'<p class="meta">Brak opublikowanych wpisów w tej kategorii.</p>';
  });
 }).catch(function(err){box.innerHTML='<p class="meta">Nie udało się wczytać ogłoszeń: '+esc(err.message)+'</p>'});
}
function loadAnnouncements(){renderAnnouncements()}
function compressAnnouncementPhoto(file){
 return new Promise(function(resolve,reject){
  if(['image/jpeg','image/png','image/webp'].indexOf(file.type)===-1){reject(new Error('Dozwolone są zdjęcia JPG, PNG i WebP.'));return}
  if(file.size>12*1024*1024){reject(new Error('Plik źródłowy jest za duży (maks. 12 MB).'));return}
  var reader=new FileReader();
  reader.onerror=function(){reject(new Error('Nie udało się odczytać zdjęcia.'))};
  reader.onload=function(){
   var img=new Image();
   img.onerror=function(){reject(new Error('Nie udało się otworzyć zdjęcia.'))};
   img.onload=function(){
    var scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
    var width=Math.max(1,Math.round(img.naturalWidth*scale)),height=Math.max(1,Math.round(img.naturalHeight*scale));
    function encode(w,h,quality){
     var canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
     var ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
     canvas.toBlob(function(blob){
      if(!blob){reject(new Error('Przeglądarka nie może skompresować zdjęcia.'));return}
      if(blob.size<=2*1024*1024){resolve(blob);return}
      if(quality>0.60){encode(w,h,quality-0.12);return}
      if(Math.max(w,h)>800){var factor=800/Math.max(w,h);encode(Math.max(1,Math.round(w*factor)),Math.max(1,Math.round(h*factor)),0.72);return}
      reject(new Error('Nie udało się zmniejszyć zdjęcia do 2 MB.'));
     },'image/jpeg',quality);
    }
    encode(width,height,0.82);
   };
   img.src=reader.result;
  };
  reader.readAsDataURL(file);
 });
}
function uploadAnnouncementPhotos(announcementId,files){
 var tasks=Array.prototype.slice.call(files||[]).slice(0,3);
 return tasks.reduce(function(chain,file,index){
  return chain.then(function(){
   return compressAnnouncementPhoto(file).then(function(blob){
    var slot=index+1,path='pending/'+announcementId+'/'+slot+'.jpg';
    return fetch(BASE+'/storage/v1/object/announcement-photos/'+path.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers:headers({'Content-Type':'image/jpeg','x-upsert':'false'}),body:blob}).then(function(r){return r.text().then(function(t){var d={};try{d=t?JSON.parse(t):{}}catch(e){}if(!r.ok)throw new Error(d.message||'Nie udało się przesłać zdjęcia (HTTP '+r.status+').')})})
    .then(function(){return api('/rest/v1/announcement_photos',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify({announcement_id:announcementId,slot:slot,storage_path:path})})});
   });
  });
 },Promise.resolve());
}
function submitAnnouncement(e){
 e.preventDefault();
 var form=el('nrAnnouncementForm'),phoneInput=el('nrAnnPhone'),phone=phoneInput.value.trim(),show=el('nrAnnShowPhone').checked,photoInput=el('nrAnnPhotos'),files=photoInput?photoInput.files:[];
 phoneInput.required=false;phoneInput.removeAttribute('required');
 if(files.length>3){status('nrAnnSubmitStatus','Możesz dodać maksymalnie 3 zdjęcia.',true);return}
 for(var fi=0;fi<files.length;fi++){if(['image/jpeg','image/png','image/webp'].indexOf(files[fi].type)===-1||files[fi].size>12*1024*1024){status('nrAnnSubmitStatus','Każde zdjęcie musi być w formacie JPG, PNG lub WebP i mieć maksymalnie 12 MB przed kompresją.',true);return}}
 var publicPhone=(show&&phone)?phone:null;
 var data={p_type:el('nrAnnType').value,p_category:el('nrAnnCategory').value,p_title:el('nrAnnTitle').value.trim(),p_body:el('nrAnnBody').value.trim(),p_contact_name:el('nrAnnContactName').value.trim(),p_contact_email:el('nrAnnEmail').value.trim(),p_contact_phone:phone||null,p_public_phone:publicPhone,p_consent:el('nrAnnConsent').checked,p_event_date:el('nrAnnEventDate').value||null,p_event_place:el('nrAnnEventPlace').value.trim()||null};
 status('nrAnnSubmitStatus','Wysyłanie zgłoszenia do weryfikacji…');
 api('/rest/v1/rpc/submit_announcement',{method:'POST',body:JSON.stringify(data)}).then(function(result){
  var announcementId=typeof result==='string'?result:(Array.isArray(result)?result[0]:result&&result.id);
  if(!files.length){form.reset();status('nrAnnSubmitStatus','Dziękujemy! Zgłoszenie trafiło do weryfikacji Fundacji FOKS. Nie jest jeszcze publiczne.');return}
  if(!announcementId){form.reset();status('nrAnnSubmitStatus','Ogłoszenie zapisano, ale nie udało się powiązać zdjęć. Skontaktuj się z Fundacją FOKS.',true);return}
  status('nrAnnSubmitStatus','Ogłoszenie zapisano. Trwa przesyłanie zdjęć…');
  return uploadAnnouncementPhotos(announcementId,files).then(function(){
   form.reset();status('nrAnnSubmitStatus','Dziękujemy! Ogłoszenie wraz ze zdjęciami trafiło do weryfikacji Fundacji FOKS. Nie jest jeszcze publiczne.');
  }).catch(function(err){
   form.reset();status('nrAnnSubmitStatus','Ogłoszenie zapisano do weryfikacji, ale nie wszystkie zdjęcia udało się dodać: '+err.message,true);
  });
 }).catch(function(err){status('nrAnnSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)});
}
function loadAdminAnnouncements(){
 var box=el('nrAdminAnnouncements');if(!box||!token)return Promise.resolve();
 box.innerHTML='<p class="meta">Wczytywanie ogłoszeń…</p>';
 return Promise.all([
  api('/rest/v1/announcements?select=*&order=created_at.desc&limit=200'),
  api('/rest/v1/announcement_private_contacts?select=announcement_id,contact_name,contact_email,contact_phone')
 ]).then(function(result){
  var contacts={};(result[1]||[]).forEach(function(c){contacts[c.announcement_id]=c});
  var rows=result[0]||[];
  box.innerHTML=rows.length?rows.map(function(x){
   var c=contacts[x.id]||{};
   var state=x.status==='pending'?'Oczekuje':x.status==='approved'?'Opublikowane':'Odrzucone';
   var expiry=x.expires_at?new Date(x.expires_at).toLocaleDateString('pl-PL'):'bez terminu';
   return '<article class="card"><p class="meta">'+esc(x.type==='notice'?'Propozycja komunikatu':'Ogłoszenie mieszkańca')+' · '+esc(x.category)+' · '+esc(state)+'</p><h4>'+esc(x.title)+'</h4><p>'+esc(x.body).replace(/\\n/g,'<br>')+'</p>'+(x.event_date?'<p class="meta">Data wydarzenia: '+esc(new Date(x.event_date+'T12:00:00').toLocaleDateString('pl-PL'))+'</p>':'')+(x.event_place?'<p class="meta">Miejsce: '+esc(x.event_place)+'</p>':'')+'<p class="meta">Kontakt prywatny: '+esc(c.contact_name||'—')+' · '+esc(c.contact_email||'—')+(c.contact_phone?' · '+esc(c.contact_phone):'')+'<br>Wygaśnięcie: '+esc(expiry)+'</p>'+(x.public_phone?'<p>Telefon publiczny: '+esc(x.public_phone)+'</p>':'')+'<div class="grid">'+(x.status!=='approved'?'<button class="btn sm" type="button" data-ann-approve="'+esc(x.id)+'">Zatwierdź i opublikuj</button>':'<button class="btn sm" type="button" data-ann-reject="'+esc(x.id)+'">Wstrzymaj publikację</button>')+(x.status!=='rejected'?'<button class="btn sm" type="button" data-ann-reject="'+esc(x.id)+'">Odrzuć / wstrzymaj</button>':'')+'<button class="btn sm" type="button" data-ann-delete="'+esc(x.id)+'">Usuń</button></div></article>';
  }).join(''):'<p class="meta">Brak zgłoszonych ogłoszeń i komunikatów.</p>';
 }).catch(function(err){box.innerHTML='<p class="meta">Nie udało się pobrać ogłoszeń: '+esc(err.message)+'</p>'});
}
function decideAnnouncement(id,next){
 if(!id||!token)return;
 var patch={status:next};if(next==='approved')patch.published_at=new Date().toISOString();
 api('/rest/v1/announcements?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(patch)}).then(function(){loadAdminAnnouncements();renderAnnouncements();status('nrAdminStatus',next==='approved'?'Ogłoszenie zostało opublikowane.':'Publikacja została wstrzymana.')}).catch(function(err){status('nrAdminStatus','Nie udało się zmienić statusu ogłoszenia: '+err.message,true)});
}
function deleteAnnouncement(id){
 if(!id||!token||!window.confirm('Usunąć to ogłoszenie wraz z prywatnymi danymi kontaktowymi?'))return;
 api('/rest/v1/announcements?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{'Prefer':'return=minimal'}}).then(function(){loadAdminAnnouncements();renderAnnouncements();status('nrAdminStatus','Ogłoszenie zostało usunięte.')}).catch(function(err){status('nrAdminStatus','Nie udało się usunąć ogłoszenia: '+err.message,true)});
}
function createAdminAnnouncement(e){
 e.preventDefault();if(!token)return;
 var expiry=el('nrAdminAnnExpiry').value,eventDate=el('nrAdminAnnEventDate').value,eventPlace=el('nrAdminAnnEventPlace').value.trim();
 var payload={type:'notice',category:el('nrAdminAnnCategory').value.trim()||'Komunikat Fundacji FOKS',title:el('nrAdminAnnTitle').value.trim(),body:el('nrAdminAnnBody').value.trim(),contact_name:'Fundacja FOKS',status:'approved',created_by_admin:true,published_at:new Date().toISOString(),expires_at:expiry?expiry+'T23:59:59Z':null,event_date:eventDate||null,event_place:eventPlace||null};
 api('/rest/v1/announcements',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(payload)}).then(function(){el('nrAdminAnnouncementForm').reset();status('nrAdminAnnStatus','Komunikat został opublikowany.');loadAdminAnnouncements();renderAnnouncements()}).catch(function(err){status('nrAdminAnnStatus','Nie udało się opublikować komunikatu: '+err.message,true)});
}
function adminManagementRequest(data){return api('/functions/v1/manage-admins',{method:'POST',body:JSON.stringify(data)})}
function loadAdminUsers(){if(!isOwner)return Promise.resolve();var box=el('nrAdminUsers');if(!box)return Promise.resolve();box.innerHTML='<p class="meta">Wczytywanie administratorów…</p>';return adminManagementRequest({action:'list'}).then(function(r){var users=r.users||[];box.innerHTML=users.map(function(u){return '<article class="card"><b>'+esc(u.email)+'</b><p class="meta">'+(u.role==='owner'?'Główny administrator':'Administrator zatwierdzony')+'</p>'+(u.role==='admin'?'<button class="btn sm" type="button" data-admin-remove="'+esc(u.user_id)+'">Odbierz uprawnienia</button>':'')+'</article>'}).join('')||'<p class="meta">Brak dodatkowych administratorów.</p>'}).catch(function(e){box.innerHTML='<p class="meta">Nie udało się pobrać listy: '+esc(e.message)+'</p>'})}
function createAdmin(e){
 e.preventDefault();if(!isOwner)return;
 var email=el('nrAdminCreateEmail').value.trim(),password=el('nrAdminCreatePassword').value;
 if(password.length<10){status('nrAdminManagementStatus','Hasło musi mieć co najmniej 10 znaków.',true);return}
 status('nrAdminManagementStatus','Tworzenie konta administratora…');
 adminManagementRequest({action:'create',email:email,password:password}).then(function(r){
  el('nrAdminCreateForm').reset();
  status('nrAdminManagementStatus',r.message||'Konto administratora utworzone.');
  loadAdminUsers();
 }).catch(function(err){status('nrAdminManagementStatus','Nie udało się utworzyć administratora: '+err.message,true)});
}
function removeAdmin(id){if(!isOwner||!id)return;if(!window.confirm('Czy na pewno odebrać temu kontu uprawnienia administratora?'))return;adminManagementRequest({action:'remove',user_id:id}).then(function(result){status('nrAdminManagementStatus',result.message||'Uprawnienia odebrane.');loadAdminUsers()}).catch(function(err){status('nrAdminManagementStatus','Nie udało się odebrać uprawnień: '+err.message,true)})}


function login(e){if(e&&e.preventDefault)e.preventDefault();status('nrAdminStatus','Logowanie administratora…');if(!BASE||!KEY){status('nrAdminStatus','Brak konfiguracji połączenia z Supabase. Odśwież stronę i spróbuj ponownie.',true);return}var emailNode=el('nrAdminEmail'),passwordNode=el('nrAdminPassword');if(!emailNode||!passwordNode){status('nrAdminStatus','Nie znaleziono pól logowania. Odśwież stronę.',true);return}var email=emailNode.value.trim(),password=passwordNode.value;if(!email||!password){status('nrAdminStatus','Wpisz adres e-mail i hasło.',true);return}fetch(BASE+'/auth/v1/token?grant_type=password',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({email:email,password:password})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error_description||d.msg||d.message||'Nieprawidłowy e-mail lub hasło.');return d})}).then(function(d){saveAdminSession(d);return api('/rest/v1/rpc/is_app_admin',{method:'POST',body:'{}'}).then(function(ok){if(ok!==true){return api('/functions/v1/admin-onboarding',{method:'POST',body:JSON.stringify({action:'claim'})}).then(function(r){clearAdminSession();status('nrAdminStatus',r.message||'Konto oczekuje na zatwierdzenie przez głównego administratora.');return false}).catch(function(err){clearAdminSession();throw new Error('Logowanie poprawne, ale konto nie ma zatwierdzonych uprawnień administratora. '+err.message)})}return api('/rest/v1/rpc/is_app_owner',{method:'POST',body:'{}'}).catch(function(){return false}).then(function(owner){isOwner=owner===true;el('nrAdminPassword').value='';status('nrAdminStatus',isOwner?'Zalogowano jako główny administrator.':'Zalogowano jako administrator.');activateAdminPanel();return true})})}).catch(function(err){clearAdminSession();status('nrAdminStatus',err.message||'Nie udało się zalogować.',true)})}
function logout(){if(nrDashboardTimer){window.clearInterval(nrDashboardTimer);nrDashboardTimer=null;}clearAdminSession();el('nrAdminLogin').hidden=true;el('nrAdminPanel').hidden=true;el('nrAdminAccess').hidden=true;el('nrAdminPassword').value='';status('nrAdminStatus','Wylogowano.')}
document.addEventListener('DOMContentLoaded',function(){try{localStorage.removeItem("nr_admin_session")}catch(e){}if(!BASE||!KEY){status('nrAdminStatus','Brak konfiguracji Supabase — logowanie jest chwilowo niedostępne.',true);return;}el('nrUnifiedSubmissionForm')&&el('nrUnifiedSubmissionForm').addEventListener('submit',addUnifiedSubmission);el('nrAnnouncementForm')&&typeof submitAnnouncement==='function'&&el('nrAnnouncementForm').addEventListener('submit',submitAnnouncement);document.querySelectorAll('[data-ann-filter]').forEach(function(b){b.addEventListener('click',function(){ANN_FILTER=b.getAttribute('data-ann-filter');renderAnnouncements()})});var openAnnForm=el('nrOpenAnnouncementForm'),closeAnnForm=el('nrCloseAnnouncementForm'),annFormCard=el('nrAnnouncementFormCard');if(openAnnForm&&annFormCard)openAnnForm.addEventListener('click',function(){annFormCard.style.display='block';annFormCard.scrollIntoView({behavior:'smooth',block:'start'});var first=el('nrAnnType');if(first)first.focus({preventScroll:true})});if(closeAnnForm&&annFormCard)closeAnnForm.addEventListener('click',function(){annFormCard.style.display='none';if(openAnnForm)openAnnForm.focus()});if(typeof loadAnnouncements==='function')loadAnnouncements();if(el('nrParishScheduleForm')){el('nrParishScheduleForm').addEventListener('submit',submitParishSchedule);el('nrParishScheduleType').addEventListener('change',toggleParishWeekday);toggleParishWeekday();}if(el('massParishSelect'))el('massParishSelect').addEventListener('change',renderParishSchedulePage);loadParishSchedule();el('nrUnifiedCategory')&&el('nrUnifiedCategory').addEventListener('change',updateUnifiedFields);if(el('nrUnifiedSubmissionForm')){var uhType=el('nrUHealthType');if(uhType){toggleHealthExtra(el('nrUnifiedHealth'),uhType.value);uhType.addEventListener('change',function(){toggleHealthExtra(el('nrUnifiedHealth'),uhType.value)})}var hType=el('nrHealthType');if(hType){toggleHealthExtra(el('nrHealthSubmissionForm'),hType.value);hType.addEventListener('change',function(){toggleHealthExtra(el('nrHealthSubmissionForm'),hType.value)})}updateUnifiedFields();['nrSubmissionForm','nrHealthSubmissionForm','nrNgoSubmissionForm'].forEach(function(id){var f=el(id);if(f&&f.closest('.card'))f.closest('.card').hidden=true})}el('nrSubmissionForm')&&el('nrSubmissionForm').addEventListener('submit',addSubmission);el('nrHealthSubmissionForm')&&el('nrHealthSubmissionForm').addEventListener('submit',addHealthSubmission);el('nrNgoSubmissionForm')&&el('nrNgoSubmissionForm').addEventListener('submit',addNgoSubmission);el('nrCorrectionSubmitForm')&&typeof submitCorrection==='function'&&el('nrCorrectionSubmitForm').addEventListener('submit',submitCorrection);el('nrCorrectionCancel')&&el('nrCorrectionCancel').addEventListener('click',function(){el('nrCorrectionForm').hidden=true});document.addEventListener('click',function(e){var ppa=e.target.closest('[data-parish-approve]'),ppr=e.target.closest('[data-parish-reject]'),ppd=e.target.closest('[data-parish-delete]');if(ppa)decideParishSchedule(ppa.getAttribute('data-parish-approve'),'approve');if(ppr)decideParishSchedule(ppr.getAttribute('data-parish-reject'),'reject');if(ppd)deleteParishSchedule(ppd.getAttribute('data-parish-delete'));var hg=e.target.closest('[data-health-geocode]');if(hg){var hid=hg.getAttribute('data-health-geocode'),haddr=hg.getAttribute('data-health-address');hg.disabled=true;hg.textContent='Ustalanie lokalizacji…';geocodeHealthAddress(haddr,hg.getAttribute('data-health-postal'),hg.getAttribute('data-health-city'),hg.getAttribute('data-health-country')).then(function(coords){if(!coords)throw new Error('Nie udało się ustalić współrzędnych z tego adresu. Wprowadź je ręcznie w edycji wpisu.');return api('/rest/v1/health_places?id=eq.'+encodeURIComponent(hid),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(coords)})}).then(function(){status('nrAdminStatus','Współrzędne zapisano. Punkt pojawi się na mapie.');loadAdminHealth();loadRemote()}).catch(function(err){hg.disabled=false;hg.textContent='Ustal współrzędne z adresu';status('nrAdminStatus',err.message,true)})}var ng=e.target.closest('[data-ngo-geocode]');if(ng){var ngid=ng.getAttribute('data-ngo-geocode'),ngaddr=ng.getAttribute('data-ngo-address');ng.disabled=true;ng.textContent='Ustalanie lokalizacji…';geocodeNgoAddress(ngaddr,ng.getAttribute('data-ngo-postal'),ng.getAttribute('data-ngo-city'),ng.getAttribute('data-ngo-country')).then(function(coords){if(!coords)throw new Error('Nie udało się ustalić współrzędnych z tego adresu. Wprowadź je ręcznie w edycji wpisu.');return api('/rest/v1/ngo_entries?id=eq.'+encodeURIComponent(ngid),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(coords)})}).then(function(){status('nrAdminStatus','Współrzędne zapisano. Punkt pojawi się na mapie.');loadAdminNgo();if(window.NRDirectories)window.NRDirectories.reload()}).catch(function(err){ng.disabled=false;ng.textContent='Ustal współrzędne z adresu';status('nrAdminStatus',err.message,true)})}var cg=e.target.closest('[data-company-geocode]');if(cg){var cgid=cg.getAttribute('data-company-geocode'),cgaddr=cg.getAttribute('data-company-address');cg.disabled=true;cg.textContent='Ustalanie lokalizacji…';geocodeNgoAddress(cgaddr).then(function(coords){if(!coords)throw new Error('Nie udało się ustalić współrzędnych z tego adresu. Wprowadź je ręcznie w edycji wpisu.');return api('/rest/v1/companies?id=eq.'+encodeURIComponent(cgid),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(coords)})}).then(function(){status('nrAdminStatus','Współrzędne zapisano. Punkt pojawi się na mapie.');loadAdminCompanies();loadRemote()}).catch(function(err){cg.disabled=false;cg.textContent='Ustal współrzędne z adresu';status('nrAdminStatus',err.message,true)})}var pa=e.target.closest('[data-pending-approve]'),pr=e.target.closest('[data-pending-reject]');if(pa||pr){var z=(pa||pr).getAttribute(pa?'data-pending-approve':'data-pending-reject').split('|');decidePendingSubmission(z[0],z[1],!!pa)}var c=e.target.closest('[data-correction-open]');if(c){typeof openCorrectionForm==='function'&&openCorrectionForm(c.getAttribute('data-correction-open'),c.getAttribute('data-record-name'),c.getAttribute('data-record-address'),c.getAttribute('data-record-id'))}var cs=e.target.closest('[data-correction-status]');if(cs){api('/rest/v1/content_corrections?id=eq.'+encodeURIComponent(cs.getAttribute('data-correction-status')),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({status:cs.getAttribute('data-status'),reviewed_at:new Date().toISOString()})}).then(loadAdminCorrections).catch(function(err){status('nrAdminStatus','Nie udało się zmienić statusu poprawki: '+err.message,true)})}});document.addEventListener('submit',function(e){var ps=e.target.closest('form[data-parish-edit]');if(ps){e.preventDefault();saveParishScheduleEdit(ps);return;}var p=e.target.closest('form[data-pending-edit]');if(p){e.preventDefault();savePendingSubmission(p);return;}var f=e.target.closest('form[data-admin-edit]');if(f){e.preventDefault();saveAdminEdit(f)}});document.addEventListener('submit',function(e){var f=e.target.closest('form[data-directory-edit]');if(f){e.preventDefault();saveDirectoryCandidateEdit(f)}});document.addEventListener('click',function(e){var mg=e.target.closest('[data-ngo-merge]');if(mg){var sel=document.querySelector('[data-ngo-merge-target="'+mg.getAttribute('data-ngo-merge')+'"]');mergeNgo(mg.getAttribute('data-ngo-merge'),sel&&sel.value)}var lprev=e.target.closest('[data-logo-preview]');if(lprev){var lpp=lprev.getAttribute('data-logo-preview').split('|');typeof previewSubmissionLogo==='function'&&previewSubmissionLogo(lpp[0],lpp[1])}var la=e.target.closest('[data-logo-approve]');if(la){var lp=la.getAttribute('data-logo-approve').split('|');typeof approveSubmissionLogo==='function'&&approveSubmissionLogo(lp[0],lp[1])}var dv=e.target.closest('[data-directory-verify]'),dr=e.target.closest('[data-directory-reject]');if(dv)decideDirectoryCandidate(dv.getAttribute('data-directory-verify'),'verify');if(dr)decideDirectoryCandidate(dr.getAttribute('data-directory-reject'),'reject');var dp=e.target.closest('[data-directory-publish]');if(dp)publishDirectoryCandidate(dp.getAttribute('data-directory-publish'));var a=e.target.closest('[data-approve]'),r=e.target.closest('[data-reject]');if(a)decide(a.getAttribute('data-approve'),true);if(r)decide(r.getAttribute('data-reject'),false);var ppa=e.target.closest('[data-poi-approve]'),ppr=e.target.closest('[data-poi-reject]');if(ppa)decidePoiBusiness(ppa.getAttribute('data-poi-approve'),true);if(ppr)decidePoiBusiness(ppr.getAttribute('data-poi-reject'),false);var sd=e.target.closest('[data-seed-delete]');if(sd&&typeof deleteSeedCompany==='function')deleteSeedCompany(sd.getAttribute('data-seed-delete'));var cd=e.target.closest('[data-company-delete]');if(cd&&typeof deleteCompany==='function')deleteCompany(cd.getAttribute('data-company-delete'));var hsd=e.target.closest('[data-health-seed-delete]');if(hsd&&typeof deleteSeedHealth==='function')deleteSeedHealth(hsd.getAttribute('data-health-seed-delete'));var hpd=e.target.closest('[data-health-place-delete]');if(hpd&&typeof deleteHealthPlace==='function')deleteHealthPlace(hpd.getAttribute('data-health-place-delete'));var ha=e.target.closest('[data-health-approve]'),hr=e.target.closest('[data-health-reject]');if(ha&&typeof decideHealth==='function')decideHealth(ha.getAttribute('data-health-approve'),true);if(hr&&typeof decideHealth==='function')decideHealth(hr.getAttribute('data-health-reject'),false);var aa=e.target.closest('[data-ann-approve]'),ar=e.target.closest('[data-ann-reject]'),ad=e.target.closest('[data-ann-delete]');if(aa&&typeof decideAnnouncement==='function')decideAnnouncement(aa.getAttribute('data-ann-approve'),'approved');if(ar&&typeof decideAnnouncement==='function')decideAnnouncement(ar.getAttribute('data-ann-reject'),'rejected');if(ad&&typeof deleteAnnouncement==='function')deleteAnnouncement(ad.getAttribute('data-ann-delete'));var na=e.target.closest('[data-ngo-approve]'),nr=e.target.closest('[data-ngo-reject]'),nd=e.target.closest('[data-ngo-delete]');if(na)decideNgo(na.getAttribute('data-ngo-approve'),true);if(nr)decideNgo(nr.getAttribute('data-ngo-reject'),false);if(nd)deleteNgo(nd.getAttribute('data-ngo-delete'))})});
})();
