(function(){
'use strict';
var BASE=window.NR_SUPABASE_URL, KEY=window.NR_SUPABASE_KEY, token=null, refreshToken=null, user=null, isOwner=false;
function el(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function headers(extra){return Object.assign({'apikey':KEY,'Content-Type':'application/json'},token?{'Authorization':'Bearer '+token}:{'Authorization':'Bearer '+KEY},extra||{})}
function saveAdminSession(d){token=d.access_token;refreshToken=d.refresh_token;user=d.user;try{localStorage.setItem('nr_admin_session',JSON.stringify({access_token:token,refresh_token:refreshToken,user:user}))}catch(e){}}
function clearAdminSession(){token=null;refreshToken=null;user=null;isOwner=false;try{localStorage.removeItem('nr_admin_session')}catch(e){}}
function refreshAdminAccess(){if(!refreshToken)return Promise.reject(new Error('Sesja wygasła. Zaloguj się ponownie.'));return fetch(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refreshToken})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.msg||d.message||'Nie można odnowić sesji.');saveAdminSession(d);return d})}).catch(function(err){clearAdminSession();throw err})}
function api(path,opts){opts=opts||{};function run(retried){return fetch(BASE+path,Object.assign({},opts,{headers:headers(opts.headers)})).then(function(r){if(r.status===401&&!retried&&refreshToken)return refreshAdminAccess().then(function(){return run(true)});return r.text().then(function(t){var d=t?JSON.parse(t):null;if(!r.ok)throw new Error(d&&d.message||d&&d.msg||d&&d.error||('Błąd API '+r.status));return d})})}return run(false)}
function activateAdminPanel(){el('nrAdminAccess').hidden=false;el('nrAdminLogin').hidden=true;el('nrAdminPanel').hidden=false;var ownerBox=el('nrAdminManagement');if(ownerBox)ownerBox.hidden=!isOwner;if(isOwner)loadAdminUsers();loadAdminCompanies();loadAdminHealth();loadAdminNgo();loadAdminPoiPending();loadScheduleDocuments();loadAdminAnnouncements();loadAdminCorrections();refreshAdmin() }
function restoreAdminSession(){var raw=null;try{raw=localStorage.getItem('nr_admin_session')}catch(e){}if(!raw)return Promise.resolve(false);var saved;try{saved=JSON.parse(raw)}catch(e){clearAdminSession();return Promise.resolve(false)}if(!saved||!saved.access_token||!saved.refresh_token){clearAdminSession();return Promise.resolve(false)}token=saved.access_token;refreshToken=saved.refresh_token;user=saved.user||null;return api('/auth/v1/user').then(function(u){user=u;return api('/rest/v1/rpc/is_app_admin',{method:'POST',body:'{}'})}).then(function(ok){if(ok!==true)throw new Error('Brak uprawnień administratora.');return api('/rest/v1/rpc/is_app_owner',{method:'POST',body:'{}'}).catch(function(){return false})}).then(function(owner){isOwner=owner===true;status('nrAdminStatus','Przywrócono bezpieczną sesję administratora.');activateAdminPanel();return true}).catch(function(){clearAdminSession();return false})}
function status(id,msg,bad){var n=el(id);if(n){n.textContent=msg;n.style.color=bad?'#b42318':''}}
function companyToPoi(x){return {name:x.name,address:x.address,city:x.city||'Rędziny',phone:x.phone,email:x.email,website:x.website,facebook_url:x.facebook_url,lat:x.latitude,lon:x.longitude,category_label:(x.category&&x.category.name)||'Firma / usługa',source:'Katalog Fundacji FOKS',verified:true,logo_url:x.logo_url}}
function healthToPoi(x){return {name:x.name,address:x.address,city:'',phone:x.phone,website:x.website,email:x.email,facebook_url:x.facebook_url,opening_hours:x.opening_hours,lat:x.latitude,lon:x.longitude,type:x.type==='pharmacy'?'pharmacy':x.type==='clinic'?'clinic':x.type,source:'Katalog Fundacji FOKS',verified:true}}
function loadRemote(){return Promise.all([
 api('/rest/v1/companies?select=*,category:categories(name)&status=eq.approved&order=name.asc').catch(function(){return []}),
 api('/rest/v1/health_places?select=*&status=eq.approved&order=name.asc').catch(function(){return []})
]).then(function(a){if(window.nrNavSetData){window.nrNavSetData('firmy',a[0]);window.nrNavSetData('zdrowie',a[1])}var cc=a[0].map(companyToPoi),hh=a[1].map(healthToPoi);if(cc.length)window.BUSINESSES=cc.concat(window.BUSINESSES||[]);if(hh.length)window.HEALTH=hh.concat(window.HEALTH||[]);if(window.renderHealth)window.renderHealth();if(window.renderBusinesses)window.renderBusinesses()})}
window.nrLoadRemote=loadRemote;
function isMinimalHealthType(type){return type==='hydrant'||type==='aed'}
function toggleHealthExtra(form,type){if(!form)return;var minimal=isMinimalHealthType(type);form.querySelectorAll('[data-health-extra="contact"]').forEach(function(n){n.hidden=minimal});form.querySelectorAll('[data-health-extra="hours"]').forEach(function(n){n.hidden=type==='hydrant'})}
function addHealthSubmission(e){
 e.preventDefault();
 var consent=el('nrHealthRodoConsent');if(!consent||!consent.checked){status('nrHealthSubmitStatus','Aby wysłać zgłoszenie, potwierdź zgodę i zapoznaj się z informacją o przetwarzaniu danych.',true);return}
 var latRaw=el('nrHealthLatitude').value.trim(),lonRaw=el('nrHealthLongitude').value.trim();if((latRaw&&!lonRaw)||(!latRaw&&lonRaw)){status('nrHealthSubmitStatus','Jeśli podajesz współrzędne, uzupełnij zarówno szerokość, jak i długość geograficzną.',true);return}var latitude=latRaw?Number(latRaw):null,longitude=lonRaw?Number(lonRaw):null;if((latitude!==null&&(!Number.isFinite(latitude)||Math.abs(latitude)>90))||(longitude!==null&&(!Number.isFinite(longitude)||Math.abs(longitude)>180))){status('nrHealthSubmitStatus','Podane współrzędne są nieprawidłowe.',true);return}var data={place_name:el('nrHealthName').value.trim(),type:el('nrHealthType').value,address:el('nrHealthAddress').value.trim(),latitude:latitude,longitude:longitude,phone:el('nrHealthPhone').value.trim(),email:el('nrHealthEmail').value.trim(),website:el('nrHealthWebsite').value.trim(),opening_hours:el('nrHealthHours').value.trim(),description:el('nrHealthDescription').value.trim(),status:'pending',consent_given:true,consent_form:'health',consent_version:'health-v2',consent_text:'Potwierdzam, że podane informacje są prawdziwe i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia punktu zdrowia lub bezpieczeństwa, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanych informacji o punkcie w aplikacji „Nasze Rędziny”.'};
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
function loadNgo(){api('/rest/v1/ngo_entries?select=*&order=category.asc,name.asc').then(function(rows){return Promise.all(rows.map(function(x){if(x.latitude!=null&&x.longitude!=null||!x.address)return x;return geocodeNgoAddress(x.address).then(function(coords){if(coords){x.latitude=coords.latitude;x.longitude=coords.longitude;api('/rest/v1/ngo_entries?id=eq.'+encodeURIComponent(x.id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(coords)}).catch(function(){});}return x}).catch(function(){return x})}))}).then(function(rows){if(window.nrNavSetData)window.nrNavSetData('ngo',rows);if(window.renderNgo)window.renderNgo(rows.length?rows:null)}).catch(function(err){status('nrNgoSubmitStatus','Nie udało się pobrać aktualnego spisu: '+err.message,true)})}
function addNgoSubmission(e){
 e.preventDefault();
 var consent=el('nrNgoRodoConsent');if(!consent||!consent.checked){status('nrNgoSubmitStatus','Aby wysłać zgłoszenie, potwierdź zgodę i zapoznaj się z informacją o przetwarzaniu danych.',true);return}
 var url=el('nrNgoUrl').value.trim();
 if(!/^https?:\/\//i.test(url)){status('nrNgoSubmitStatus','Podaj prawidłowy link zaczynający się od https:// lub http://.',true);return}
 var data={category:el('nrNgoCategory').value,name:el('nrNgoName').value.trim(),url:url,description:el('nrNgoDescription').value.trim(),address:el('nrNgoAddress').value.trim(),contact_person:el('nrNgoContact').value.trim(),phone:el('nrNgoPhone').value.trim(),email:el('nrNgoEmail').value.trim(),status:'pending',consent_given:true,consent_form:'ngo',consent_version:'ngo-v1',consent_text:'Potwierdzam, że mam prawo przekazać podane informacje i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia organizacji, instytucji lub inicjatywy, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanego wpisu w aplikacji „Nasze Rędziny”.'};
 if(data.name.length<2){status('nrNgoSubmitStatus','Podaj nazwę organizacji lub profilu.',true);return}
 api('/rest/v1/ngo_submissions',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){el('nrNgoSubmissionForm').reset();status('nrNgoSubmitStatus','Dziękujemy! Zgłoszenie zostało wysłane do weryfikacji.')}).catch(function(err){status('nrNgoSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)})
}

function adminEditForm(kind,x,fields){return '<details class="card" style="margin-top:8px"><summary>Edytuj dane</summary><form data-admin-edit="'+kind+'" data-admin-id="'+esc(x.id)+'" style="margin-top:10px">'+fields.map(function(f){var v=x[f[0]]==null?'':String(x[f[0]]);return '<label>'+esc(f[1])+'</label>'+(f[2]?'<textarea name="'+f[0]+'" rows="3">'+esc(v)+'</textarea>':'<input name="'+f[0]+'" value="'+esc(v)+'">')}).join('')+'<button class="btn sm" type="submit">Zapisz poprawki</button></form></details>'}
function loadAdminNgo(){return api('/rest/v1/ngo_entries?select=*&order=category.asc,name.asc').then(function(rows){return rows||[]}).then(function(rows){el('nrAdminNgo').innerHTML=rows.length?rows.map(function(x){var others=rows.filter(function(y){return y.id!==x.id});return '<article class="card"><b>'+esc(x.name)+'</b><p>'+esc(x.category)+' · '+esc(x.url||'')+'</p><p>'+esc(x.address||'Brak adresu')+(x.latitude!=null&&x.longitude!=null?' · lokalizacja na mapie':' · brak współrzędnych')+'</p>'+adminEditForm('ngo',x,[['category','Kategoria'],['name','Nazwa'],['url','Strona WWW'],['facebook_url','Facebook'],['description','Opis',true],['address','Adres'],['contact_person','Osoba kontaktowa'],['phone','Telefon'],['email','Publiczny e-mail'],['latitude','Szerokość geograficzna'],['longitude','Długość geograficzna']])+(others.length?'<div class="card"><label>Scal ten wpis z:</label><select data-ngo-merge-target="'+esc(x.id)+'"><option value="">Wybierz drugi wpis</option>'+others.map(function(y){return '<option value="'+esc(y.id)+'">'+esc(y.name)+' · '+esc(y.category)+'</option>'}).join('')+'</select><button class="btn sm" type="button" data-ngo-merge="'+esc(x.id)+'">Scal wybrany wpis z tym</button></div>':'')+'<button class="btn sm" type="button" data-ngo-delete="'+esc(x.id)+'">Usuń wpis</button></article>'}).join(''):'<p class="meta">Brak wpisów w spisie NGO.</p>';if(window.renderNgo)window.renderNgo(rows)}).catch(function(err){status('nrAdminStatus','Nie można pobrać spisu NGO: '+err.message,true)})}
function mergeNgo(primaryId,duplicateId){if(!duplicateId||primaryId===duplicateId){status('nrAdminStatus','Wybierz inny wpis do scalenia.',true);return}if(!window.confirm('Scalić wybrany wpis z rekordem głównym? Brakujące dane zostaną uzupełnione, a drugi rekord usunięty.'))return;api('/rest/v1/ngo_entries?select=*&id=in.('+encodeURIComponent(primaryId)+','+encodeURIComponent(duplicateId)+')').then(function(rows){var main=rows.find(function(x){return String(x.id)===String(primaryId)}),dup=rows.find(function(x){return String(x.id)===String(duplicateId)});if(!main||!dup)throw new Error('Nie znaleziono obu wpisów. Odśwież listę.');var merged={};['category','name','url','facebook_url','description','address','contact_person','phone','email','latitude','longitude'].forEach(function(k){if((main[k]===null||main[k]===undefined||main[k]==='')&&dup[k]!==null&&dup[k]!==undefined&&dup[k]!=='')merged[k]=dup[k]});return api('/rest/v1/ngo_entries?id=eq.'+encodeURIComponent(primaryId),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(merged)}).then(function(){return api('/rest/v1/ngo_entries?id=eq.'+encodeURIComponent(duplicateId),{method:'DELETE'})})}).then(function(){status('nrAdminStatus','Wpisy NGO scalono.');loadAdminNgo();loadRemote()}).catch(function(err){status('nrAdminStatus','Nie udało się scalić wpisów: '+err.message,true)})}
function geocodeNgoAddress(address){
 if(!address)return Promise.resolve(null);
 var q=address+", Rędziny, Polska";
 return fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q="+encodeURIComponent(q),{headers:{"Accept-Language":"pl"}})
 .then(function(r){if(!r.ok)throw new Error("Geokodowanie niedostępne");return r.json()})
 .then(function(rows){if(!rows||!rows.length)return null;var lat=Number(rows[0].lat),lon=Number(rows[0].lon);return isFinite(lat)&&isFinite(lon)?{latitude:lat,longitude:lon}:null})
 .catch(function(){return null})
}
function decideNgo(id,approved){
 api('/rest/v1/ngo_submissions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=representation'},body:JSON.stringify({status:approved?'approved':'rejected'})})
 .then(function(rows){
  if(!approved)return;
  var s=rows&&rows[0];if(!s)throw new Error('Nie znaleziono zgłoszenia NGO');
  return geocodeNgoAddress(s.address||"").then(function(coords){
   var entry={category:s.category,name:s.name,url:s.url,facebook_url:s.facebook_url||null,description:s.description,address:s.address||null,contact_person:s.contact_person||null,phone:s.phone||null,email:s.email||null,latitude:coords?coords.latitude:null,longitude:coords?coords.longitude:null,logo_url:s.logo_approved_url||null};
   return api('/rest/v1/ngo_entries',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(entry)})
  })
 }).then(function(){status('nrAdminStatus',approved?'Zgłoszenie NGO zatwierdzone i dodane do spisu.':'Zgłoszenie NGO odrzucone.');refreshAdmin();loadAdminNgo()})
 .catch(function(err){status('nrAdminStatus','Błąd zapisu zgłoszenia NGO: '+err.message,true);refreshAdmin()})
}

function deleteNgo(id){if(!window.confirm('Czy na pewno chcesz usunąć ten wpis ze spisu NGO?'))return;api('/rest/v1/ngo_entries?id=eq.'+encodeURIComponent(id),{method:'DELETE'}).then(function(){status('nrAdminStatus','Wpis został usunięty ze spisu NGO.');loadAdminNgo()}).catch(function(err){status('nrAdminStatus','Nie udało się usunąć wpisu NGO: '+err.message,true)})}
function addSubmission(e){e.preventDefault();var consent=el('nrRodoConsent');if(!consent||!consent.checked){status('nrSubmitStatus','Aby wysłać zgłoszenie, zaakceptuj zasady katalogu i informację o przetwarzaniu danych.',true);return}var data={company_name:el('nrCompanyName').value.trim(),contact_person:el('nrContact').value.trim(),phone:el('nrPhone').value.trim(),email:el('nrEmail').value.trim(),address:el('nrAddress').value.trim(),category_name:el('nrCategory').value,description:el('nrDescription').value.trim(),website:el('nrWebsite').value.trim(),status:'pending',consent_given:true,consent_form:'company',consent_version:'company-v1',consent_text:'Akceptuję zasady katalogu, potwierdzam powiązanie podmiotu z gminą Rędziny i wyrażam zgodę na przetwarzanie podanych danych osobowych przez Fundację „FOKS” w celu weryfikacji i publikacji wpisu w aplikacji.'};if(data.company_name.length<2){status('nrSubmitStatus','Podaj nazwę firmy.',true);return}api('/rest/v1/company_submissions',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){el('nrSubmissionForm').reset();status('nrSubmitStatus','Dziękujemy! Zgłoszenie zostało wysłane do weryfikacji.')}).catch(function(err){status('nrSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)})}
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
  data={company_name:el('nrUCompanyName').value.trim(),contact_person:el('nrUCompanyContact').value.trim(),phone:el('nrUCompanyPhone').value.trim(),email:el('nrUCompanyEmail').value.trim(),address:el('nrUCompanyAddress').value.trim(),category_name:el('nrUCompanyType').value,description:el('nrUCompanyDescription').value.trim(),website:el('nrUCompanyWebsite').value.trim(),facebook_url:el('nrUCompanyFacebook').value.trim(),status:'pending'};
  if(data.company_name.length<2){status('nrUnifiedSubmitStatus','Podaj nazwę firmy.',true);return}
  endpoint='/rest/v1/company_submissions';form='company';version='company-v1';consentText='Akceptuję zasady katalogu, potwierdzam powiązanie podmiotu z gminą Rędziny i wyrażam zgodę na przetwarzanie podanych danych osobowych przez Fundację „FOKS” w celu weryfikacji i publikacji wpisu w aplikacji.';
  message='Zgłoszenie firmy wysłano do weryfikacji.';
 }else if(category==='health'){
  var latRaw=el('nrUHealthLat').value.trim(),lonRaw=el('nrUHealthLon').value.trim();
  if((latRaw&&!lonRaw)||(!latRaw&&lonRaw)){status('nrUnifiedSubmitStatus','Jeśli podajesz współrzędne, uzupełnij zarówno szerokość, jak i długość geograficzną.',true);return}
  var latitude=latRaw?Number(latRaw):null,longitude=lonRaw?Number(lonRaw):null;
  if((latitude!==null&&(!Number.isFinite(latitude)||Math.abs(latitude)>90))||(longitude!==null&&(!Number.isFinite(longitude)||Math.abs(longitude)>180))){status('nrUnifiedSubmitStatus','Podane współrzędne są nieprawidłowe.',true);return}
  data={place_name:el('nrUHealthName').value.trim(),type:el('nrUHealthType').value,address:el('nrUHealthAddress').value.trim(),latitude:latitude,longitude:longitude,phone:el('nrUHealthPhone').value.trim(),email:el('nrUHealthEmail').value.trim(),website:el('nrUHealthWebsite').value.trim(),facebook_url:el('nrUHealthFacebook').value.trim(),opening_hours:el('nrUHealthHours').value.trim(),description:el('nrUHealthDescription').value.trim(),status:'pending'};
  if(isMinimalHealthType(data.type)){data.phone=null;data.email=null;data.website=null;data.facebook_url=null;data.description=null;if(data.type==='hydrant')data.opening_hours=null}
  if(data.place_name.length<2||data.address.length<3){status('nrUnifiedSubmitStatus','Podaj nazwę punktu i dokładną lokalizację.',true);return}
  endpoint='/rest/v1/health_submissions';form='health';version='health-v2';consentText='Potwierdzam, że podane informacje są prawdziwe i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia punktu zdrowia lub bezpieczeństwa, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanych informacji o punkcie w aplikacji „Nasze Rędziny”.';
  message='Zgłoszenie punktu zdrowia lub bezpieczeństwa wysłano do weryfikacji.';
 }else{
  var url=el('nrUNgoUrl').value.trim(),facebook=el('nrUNgoFacebook').value.trim();
  if((url&&!/^https?:\/\//i.test(url))||(facebook&&!/^https?:\/\//i.test(facebook))){status('nrUnifiedSubmitStatus','Link do strony i Facebooka musi zaczynać się od https:// lub http://.',true);return}
  if(!url&&!facebook){status('nrUnifiedSubmitStatus','Podaj przynajmniej stronę internetową lub link do Facebooka.',true);return}
  data={category:el('nrUNgoCategory').value,name:el('nrUNgoName').value.trim(),url:url||facebook,facebook_url:facebook||null,description:el('nrUNgoDescription').value.trim(),address:el('nrUNgoAddress').value.trim(),contact_person:el('nrUNgoContact').value.trim(),phone:el('nrUNgoPhone').value.trim(),email:el('nrUNgoEmail').value.trim(),status:'pending'};
  if(data.name.length<2){status('nrUnifiedSubmitStatus','Podaj nazwę organizacji lub profilu.',true);return}
  endpoint='/rest/v1/ngo_submissions';form='ngo';version='ngo-v1';consentText='Potwierdzam, że mam prawo przekazać podane informacje i wyrażam zgodę na przetwarzanie moich danych kontaktowych przez Fundację „FOKS” w celu weryfikacji zgłoszenia organizacji, instytucji lub inicjatywy, kontaktu w sprawie zgłoszenia oraz przygotowania i publikacji zweryfikowanego wpisu w aplikacji „Nasze Rędziny”.';
  message='Zgłoszenie organizacji lub instytucji wysłano do weryfikacji.';
 }
 data.submitter_name=submitter;data.submitter_email=contactEmail;data.consent_given=true;data.consent_form=form;data.consent_version=version;data.consent_text=consentText;
 var logoInput=category==='company'?el('nrULogoFile'):category==='ngo'?el('nrUNgoLogoFile'):null;
 var logoFile=logoInput&&logoInput.files&&logoInput.files[0];
 status('nrUnifiedSubmitStatus','Wysyłanie zgłoszenia…');
 uploadOptionalLogo(logoFile,category).then(function(url){if(url)data.logo_url=url;return api(endpoint,{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)})}).then(function(){el('nrUnifiedSubmissionForm').reset();el('nrUnifiedCategory').value=category;updateUnifiedFields();status('nrUnifiedSubmitStatus','Dziękujemy! '+message)}).catch(function(err){status('nrUnifiedSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)});
}
function adminManagementRequest(data){return api('/functions/v1/manage-admins',{method:'POST',body:JSON.stringify(data)})}
function loadAdminUsers(){if(!isOwner)return Promise.resolve();var box=el('nrAdminUsers');if(!box)return Promise.resolve();box.innerHTML='<p class="meta">Wczytywanie administratorów…</p>';return adminManagementRequest({action:'list'}).then(function(result){var users=result.users||[];box.innerHTML=users.map(function(x){return '<article class="card"><b>'+esc(x.email)+'</b><p class="meta">'+(x.role==='owner'?'Główny administrator':'Administrator dodatkowy')+' · '+(x.confirmed?'konto potwierdzone':'oczekuje na potwierdzenie e-maila')+'</p>'+(x.role==='admin'?'<button class="btn sm" type="button" data-admin-reset="'+esc(x.user_id)+'">Wyślij link do ustawienia/resetowania hasła</button> <button class="btn sm" type="button" data-admin-remove="'+esc(x.user_id)+'">Odbierz uprawnienia</button>':'')+'</article>'}).join('')||'<p class="meta">Brak dodatkowych administratorów.</p>'}).catch(function(err){box.innerHTML='<p class="meta">Nie udało się pobrać listy: '+esc(err.message)+'</p>'})}
function inviteAdmin(e){e.preventDefault();if(!isOwner)return;var email=el('nrAdminInviteEmail').value.trim();status('nrAdminManagementStatus','Wysyłanie zaproszenia…');adminManagementRequest({action:'invite',email:email}).then(function(result){el('nrAdminInviteForm').reset();status('nrAdminManagementStatus',result.message||'Zaproszenie wysłane.');loadAdminUsers()}).catch(function(err){status('nrAdminManagementStatus','Nie udało się dodać administratora: '+err.message,true)})}
function removeAdmin(id){if(!isOwner||!id)return;if(!window.confirm('Czy na pewno odebrać temu kontu uprawnienia administratora?'))return;adminManagementRequest({action:'remove',user_id:id}).then(function(result){status('nrAdminManagementStatus',result.message||'Uprawnienia odebrane.');loadAdminUsers()}).catch(function(err){status('nrAdminManagementStatus','Nie udało się odebrać uprawnień: '+err.message,true)})}
function resetAdminPassword(id){if(!isOwner||!id)return;if(!window.confirm('Wysłać temu administratorowi e-mail z linkiem do ustawienia lub zmiany hasła?'))return;status('nrAdminManagementStatus','Wysyłanie linku do ustawienia/resetowania hasła…');adminManagementRequest({action:'reset_password',user_id:id}).then(function(result){status('nrAdminManagementStatus',result.message||'Wysłano link do ustawienia/resetowania hasła.')}).catch(function(err){status('nrAdminManagementStatus','Nie udało się wysłać linku: '+err.message,true)})}
function processAuthCallback(){
 var raw=(location.hash||'').replace(/^#/,'');if(!raw)return false;
 var p=new URLSearchParams(raw),type=p.get('type')||'';
 var access=p.get('access_token'),refresh=p.get('refresh_token');
 if(p.get('error')){el('nrAdminAccess').hidden=false;el('nrAdminLogin').hidden=false;status('nrAdminStatus','Link logowania nie jest już ważny. Wyślij nowy link do ustawienia hasła.',true);return true}
 if(!access||!refresh||['invite','recovery','signup','magiclink'].indexOf(type)<0)return false;
 saveAdminSession({access_token:access,refresh_token:refresh,user:null});
 try{history.replaceState(null,document.title,location.pathname+location.search)}catch(e){}
 el('nrAdminAccess').hidden=false;el('nrAdminLogin').hidden=true;
 var setup=el('nrAdminPasswordSetup');if(setup)setup.hidden=false;
 status('nrAdminStatus',type==='invite'?'Zaproszenie potwierdzone. Ustaw teraz własne hasło.':'Ustaw nowe hasło do konta administratora.');
 api('/auth/v1/user').then(function(u){user=u}).catch(function(err){clearAdminSession();if(setup)setup.hidden=true;el('nrAdminLogin').hidden=false;status('nrAdminStatus','Link jest nieważny lub wygasł. Wyślij nowy link do ustawienia hasła. '+err.message,true)});
 return true;
}
function requestPasswordSetup(){
 var email=el('nrAdminEmail').value.trim();if(!email){status('nrAdminStatus','Najpierw wpisz adres e-mail administratora.',true);return}
 var redirect=location.origin+location.pathname;
 fetch(BASE+'/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({email:email})}).then(function(r){return r.text().then(function(t){var d={};try{d=t?JSON.parse(t):{}}catch(e){}if(!r.ok)throw new Error(d.msg||d.message||'Nie udało się wysłać wiadomości.');return d})}).then(function(){status('nrAdminStatus','Jeśli konto istnieje, Supabase wyśle wiadomość z linkiem do ustawienia hasła. Sprawdź też folder SPAM.')}).catch(function(err){status('nrAdminStatus','Nie udało się wysłać linku: '+err.message,true)});
}
function setInitialPassword(e){
 e.preventDefault();var pw=el('nrAdminNewPassword').value,pw2=el('nrAdminNewPasswordConfirm').value;
 if(!token){status('nrAdminStatus','Sesja z zaproszenia wygasła. Wyślij nowy link do ustawienia hasła.',true);return}
 if(pw.length<8){status('nrAdminStatus','Hasło musi mieć co najmniej 8 znaków.',true);return}
 if(pw!==pw2){status('nrAdminStatus','Wpisane hasła nie są identyczne.',true);return}
 status('nrAdminStatus','Zapisywanie hasła…');
 api('/auth/v1/user',{method:'PUT',body:JSON.stringify({password:pw})}).then(function(u){user=u;return api('/rest/v1/rpc/is_app_admin',{method:'POST',body:'{}'})}).then(function(ok){if(ok!==true)throw new Error('Konto nie ma przypisanych uprawnień administratora. Skontaktuj się z głównym administratorem.');return api('/rest/v1/rpc/is_app_owner',{method:'POST',body:'{}'}).catch(function(){return false})}).then(function(owner){isOwner=owner===true;el('nrAdminPasswordSetup').hidden=true;el('nrAdminNewPassword').value='';el('nrAdminNewPasswordConfirm').value='';status('nrAdminStatus','Hasło zostało ustawione. Zalogowano jako '+(isOwner?'główny administrator.':'administrator.'));activateAdminPanel()}).catch(function(err){status('nrAdminStatus','Nie udało się ustawić hasła: '+err.message,true)});
}
function login(e){e.preventDefault();status('nrAdminStatus','Logowanie…');fetch(BASE+'/auth/v1/token?grant_type=password',{method:'POST',headers:{'apikey':KEY,'Content-Type':'application/json'},body:JSON.stringify({email:el('nrAdminEmail').value.trim(),password:el('nrAdminPassword').value})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.msg||d.message||'Nieprawidłowy e-mail lub hasło');return d})}).then(function(d){saveAdminSession(d);return api('/rest/v1/rpc/is_app_admin',{method:'POST',body:'{}'})}).then(function(ok){if(ok!==true)throw new Error('To konto nie ma uprawnień administratora.');return api('/rest/v1/rpc/is_app_owner',{method:'POST',body:'{}'}).catch(function(){return false})}).then(function(owner){isOwner=owner===true;status('nrAdminStatus',isOwner?'Zalogowano jako główny administrator.':'Zalogowano jako administrator.');activateAdminPanel()}).catch(function(err){clearAdminSession();status('nrAdminStatus',err.message,true)})}
function loadAdminCompanies(){
 return Promise.all([
  fetch('partnerzy_biznes.json?'+Date.now()).then(function(r){if(!r.ok)throw new Error('Nie można pobrać katalogu firm');return r.json()}),
  api('/rest/v1/company_removals?select=osm_id'),
  fetch('partnerzy_biznes_oczekujace.json?'+Date.now()).then(function(r){if(!r.ok)throw new Error('Nie można pobrać kolejki firm OSM');return r.json()}),
  api('/rest/v1/poi_business_reviews?select=osm_id,status')
 ]).then(function(a){
  var removed={};(a[1]||[]).forEach(function(x){removed[String(x.osm_id)]=true});
  var approved={};(a[3]||[]).forEach(function(x){if(x.status==='approved')approved[String(x.osm_id)]=true});
  var approvedOsm=(a[2]||[]).filter(function(x){return approved[String(x.osm_id)]});
  var seeds=(a[0]||[]).concat(approvedOsm).filter(function(x){return !removed[String(x.osm_id)]});
  var box=el('nrAdminCompanies');
  box.innerHTML=seeds.map(function(x){return '<article class="card"><b>'+esc(x.name)+'</b><p>'+esc(x.address||'')+' · '+esc(x.city||'')+'</p><button class="btn sm" type="button" data-seed-delete="'+esc(x.osm_id)+'">Usuń firmę</button></article>'}).join('');
  return api('/rest/v1/companies?select=*,category:categories(name)&order=name.asc').then(function(rows){
   box.innerHTML+=(rows||[]).map(function(x){return '<article class="card"><b>'+esc(x.name)+'</b><p>'+esc(x.address||'')+' · '+esc(x.phone||'')+'</p><p>'+esc((x.category&&x.category.name)||'Firma / usługa')+'</p>'+adminEditForm('company',x,[['name','Nazwa'],['address','Adres'],['city','Miejscowość'],['phone','Telefon'],['email','Publiczny e-mail'],['website','Strona WWW'],['facebook_url','Facebook'],['description','Opis',true]])+'<button class="btn sm" type="button" data-company-delete="'+esc(x.id)+'">Usuń firmę</button></article>'}).join('');
   if(!box.innerHTML)box.innerHTML='<p class="meta">Brak firm w katalogu.</p>';
  });
 }).catch(function(err){status('nrAdminStatus','Nie można pobrać firm: '+err.message,true)})
}
function loadAdminPoiPending(){
 return Promise.all([
  fetch('partnerzy_biznes_oczekujace.json?'+Date.now()).then(function(r){if(!r.ok)throw new Error('Nie można pobrać kolejki firm OSM');return r.json()}),
  api('/rest/v1/poi_business_reviews?select=osm_id,status')
 ]).then(function(a){
  var decisions={};(a[1]||[]).forEach(function(x){decisions[String(x.osm_id)]=x.status});
  var pending=(a[0]||[]).filter(function(x){return !decisions[String(x.osm_id)]});
  var box=el('nrPoiBusinessPending');
  box.innerHTML=pending.length?pending.map(function(x){return '<article class="card"><b>'+esc(x.name)+'</b><p>'+esc(x.address||'')+' · '+esc(x.city||'Rędziny')+'</p><p>'+esc(x.phone||'')+' '+esc(x.website||'')+'</p><button class="btn sm" type="button" data-poi-approve="'+esc(x.osm_id)+'">Zatwierdź</button> <button class="btn sm" type="button" data-poi-reject="'+esc(x.osm_id)+'">Odrzuć</button></article>'}).join(''):'<p class="meta">Brak nowych firm OSM do zatwierdzenia.</p>';
 }).catch(function(err){status('nrAdminStatus','Nie można pobrać firm oczekujących z OSM: '+err.message,true)})
}
function decidePoiBusiness(osmId,approved){
 var message=approved?'zatwierdzona i opublikowana':'odrzucona';
 api('/rest/v1/poi_business_reviews?on_conflict=osm_id',{method:'POST',headers:{'Prefer':'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({osm_id:String(osmId),status:approved?'approved':'rejected'})})
 .then(function(){status('nrAdminStatus','Firma OSM została '+message+'.');loadAdminPoiPending();if(window.nrReloadPoi)window.nrReloadPoi()})
 .catch(function(err){status('nrAdminStatus','Nie udało się zapisać decyzji: '+err.message,true)})
}
function loadAdminHealth(){
 return Promise.all([
  fetch('zdrowie_apteki.json?'+Date.now()).then(function(r){if(!r.ok)throw new Error('Nie można pobrać katalogu zdrowia');return r.json()}),
  fetch('apteki_zweryfikowane.json?'+Date.now()).then(function(r){return r.ok?r.json():[]}).catch(function(){return []}),
  api('/rest/v1/health_removals?select=osm_id')
 ]).then(function(a){
  var removed={};(a[2]||[]).forEach(function(x){removed[x.osm_id]=true});
  var seeds=(a[0]||[]).concat(a[1]||[]).filter(function(x){return x.osm_id&&!removed[x.osm_id]});
  var box=el('nrAdminHealthPlaces');
  box.innerHTML=seeds.map(function(x){return '<article class="card"><b>'+esc(x.name)+'</b><p>'+esc(x.address||'')+' · '+esc(x.city||'')+'</p><button class="btn sm" type="button" data-health-seed-delete="'+esc(x.osm_id)+'">Usuń placówkę</button></article>'}).join('');
  return api('/rest/v1/health_places?select=*&order=name.asc').then(function(rows){
   box.innerHTML+=(rows||[]).map(function(x){return '<article class="card"><b>'+esc(x.name)+'</b><p>'+esc(x.address||'')+' · '+esc(x.phone||'')+'</p>'+adminEditForm('health',x,[['name','Nazwa'],['type','Rodzaj'],['address','Adres'],['phone','Telefon'],['email','Publiczny e-mail'],['website','Strona WWW'],['facebook_url','Facebook'],['opening_hours','Godziny otwarcia'],['latitude','Szerokość geograficzna'],['longitude','Długość geograficzna']])+'<button class="btn sm" type="button" data-health-place-delete="'+esc(x.id)+'">Usuń placówkę</button></article>'}).join('');
   if(!box.innerHTML)box.innerHTML='<p class="meta">Brak placówek w katalogu.</p>';
  });
 }).catch(function(err){status('nrAdminStatus','Nie można pobrać placówek zdrowia: '+err.message,true)})
}
function deleteSeedHealth(osmId){
 if(!window.confirm('Czy na pewno chcesz usunąć tę placówkę zdrowia z katalogu?'))return;
 api('/rest/v1/health_removals',{method:'POST',headers:{'Prefer':'return=minimal,resolution=ignore-duplicates'},body:JSON.stringify({osm_id:osmId})})
 .then(function(){status('nrAdminStatus','Placówka została usunięta z katalogu.');loadAdminHealth();loadRemote()})
 .catch(function(err){status('nrAdminStatus','Nie udało się usunąć placówki: '+err.message,true)})
}
function deleteHealthPlace(id){
 if(!window.confirm('Czy na pewno chcesz trwale usunąć tę placówkę zdrowia?'))return;
 api('/rest/v1/health_places?id=eq.'+encodeURIComponent(id),{method:'DELETE'}).then(function(){status('nrAdminStatus','Placówka została usunięta z katalogu.');loadAdminHealth();loadRemote()}).catch(function(err){status('nrAdminStatus','Nie udało się usunąć placówki: '+err.message,true)})
}
function deleteSeedCompany(osmId){
 if(!window.confirm('Czy na pewno chcesz usunąć tę firmę z katalogu?'))return;
 api('/rest/v1/company_removals',{method:'POST',headers:{'Prefer':'return=minimal,resolution=ignore-duplicates'},body:JSON.stringify({osm_id:osmId})})
 .then(function(){status('nrAdminStatus','Firma została usunięta z katalogu.');loadAdminCompanies();loadRemote();if(window.nrReloadPoi)window.nrReloadPoi()})
 .catch(function(err){status('nrAdminStatus','Nie udało się usunąć firmy: '+err.message,true)})
}
function deleteCompany(id){if(!window.confirm('Czy na pewno chcesz trwale usunąć tę firmę z katalogu?'))return;api('/rest/v1/companies?id=eq.'+encodeURIComponent(id),{method:'DELETE'}).then(function(){status('nrAdminStatus','Firma została usunięta z katalogu.');loadAdminCompanies();loadRemote()}).catch(function(err){status('nrAdminStatus','Nie udało się usunąć firmy: '+err.message,true)})}

// Ogłoszenia i komunikaty — oddzielny moduł z moderacją.
var ANN_FILTER='all', ANN_ROWS=[];
function openCorrectionForm(category,name,address,id){var f=el('nrCorrectionForm');if(!f)return;el('nrCorrectionCategory').value=category;el('nrCorrectionRecordId').value=id||'';el('nrCorrectionRecordName').value=name||'';el('nrCorrectionRecordAddress').value=address||'';el('nrCorrectionTarget').textContent=(name||'Wskazany wpis')+(address?' · '+address:'');el('nrCorrectionDetails').value='';el('nrCorrectionEmail').value='';el('nrCorrectionStatus').textContent='';f.hidden=false;f.scrollIntoView({behavior:'smooth',block:'center'})}
function submitCorrection(e){e.preventDefault();var a={p_category:el('nrCorrectionCategory').value,p_record_id:el('nrCorrectionRecordId').value||null,p_record_name:el('nrCorrectionRecordName').value.trim(),p_record_address:el('nrCorrectionRecordAddress').value.trim()||null,p_correction:el('nrCorrectionDetails').value.trim(),p_contact_email:el('nrCorrectionEmail').value.trim()};status('nrCorrectionStatus','Wysyłanie poprawki…');api('/rest/v1/rpc/submit_content_correction',{method:'POST',body:JSON.stringify(a)}).then(function(){el('nrCorrectionSubmitForm').reset();status('nrCorrectionStatus','Dziękujemy! Poprawka trafiła do weryfikacji Fundacji FOKS.')}).catch(function(err){status('nrCorrectionStatus','Nie udało się wysłać poprawki: '+err.message,true)})}
function loadAdminCorrections(){return api('/rest/v1/content_corrections?select=*&order=created_at.desc&limit=200').then(function(rows){var b=el('nrAdminCorrections');if(!b)return;b.innerHTML=rows.length?rows.map(function(x){return '<article class="card"><p class="meta">'+esc(x.category)+' · '+esc(x.status)+' · '+esc(new Date(x.created_at).toLocaleString('pl-PL'))+'</p><b>'+esc(x.record_name)+'</b><p>'+esc(x.record_address||'')+'</p><p>'+esc(x.correction)+'</p><p>Kontakt: <a href="mailto:'+esc(x.contact_email)+'">'+esc(x.contact_email)+'</a></p><button class="btn sm" type="button" data-correction-status="'+esc(x.id)+'" data-status="reviewed">Oznacz jako sprawdzone</button> <button class="btn sm" type="button" data-correction-status="'+esc(x.id)+'" data-status="rejected">Odrzuć</button></article>'}).join(''):'<p class="meta">Brak zgłoszonych poprawek.</p>'}).catch(function(err){status('nrAdminStatus','Nie można pobrać poprawek: '+err.message,true)})}
function renderAnnouncements(){
 var box=el('nrAnnouncementsList');if(!box)return;
 var now=Date.now();
 var rows=ANN_ROWS.filter(function(x){return (!x.expires_at||new Date(x.expires_at).getTime()>now)&&(ANN_FILTER==='all'||x.type===ANN_FILTER)});
 box.innerHTML=rows.length?rows.map(function(x){
  return '<article class="card"><p class="meta">'+esc(x.type==='notice'?'Komunikat':'Ogłoszenie mieszkańca')+' · '+esc(x.category||'Inne')+'</p><h2>'+esc(x.title)+'</h2><p>'+esc(x.body).replace(/\n/g,'<br>')+'</p><p class="meta">Dodano: '+esc(new Date(x.created_at).toLocaleDateString('pl-PL'))+' · '+esc(x.contact_name||'')+(x.public_phone?'<br>Telefon: '+esc(x.public_phone):'')+'</p><button class="correction-mini" type="button" title="Zgłoś poprawkę" aria-label="Zgłoś poprawkę" data-correction-open="announcement" data-record-name="'+esc(x.title)+'" data-record-id="'+esc(x.id)+'">✎</button></article>'
 }).join(''):'<p class="meta">Brak opublikowanych wpisów w tej kategorii.</p>';
}
function loadAnnouncements(){
 var box=el('nrAnnouncementsList');if(box)box.innerHTML='<p class="meta">Wczytywanie ogłoszeń…</p>';
 return api('/rest/v1/announcements?select=id,type,category,title,body,contact_name,public_phone,created_at,expires_at&status=eq.approved&order=created_at.desc&limit=100').then(function(rows){
  ANN_ROWS=rows||[];if(window.nrNavSetData)window.nrNavSetData('ogloszenia',ANN_ROWS);renderAnnouncements();
 }).catch(function(err){if(box)box.innerHTML='<p class="meta">Nie udało się wczytać ogłoszeń. Moduł może oczekiwać na aktywację w bazie danych.</p>';});
}
function submitAnnouncement(e){
 e.preventDefault();
 var phone=el('nrAnnPhone').value.trim(),showPhone=el('nrAnnShowPhone').checked;
 if(!el('nrAnnConsent').checked){status('nrAnnSubmitStatus','Zaznacz zgodę, aby wysłać zgłoszenie.',true);return}
 if(showPhone&&!phone){status('nrAnnSubmitStatus','Aby opublikować telefon, wpisz jego numer.',true);return}
 var args={p_type:el('nrAnnType').value,p_category:el('nrAnnCategory').value.trim(),p_title:el('nrAnnTitle').value.trim(),p_body:el('nrAnnBody').value.trim(),p_contact_name:el('nrAnnContactName').value.trim(),p_contact_email:el('nrAnnEmail').value.trim(),p_contact_phone:phone||null,p_public_phone:showPhone?phone:null,p_consent:true};
 status('nrAnnSubmitStatus','Wysyłanie zgłoszenia…');
 api('/rest/v1/rpc/submit_announcement',{method:'POST',body:JSON.stringify(args)}).then(function(){el('nrAnnouncementForm').reset();status('nrAnnSubmitStatus','Dziękujemy! Ogłoszenie trafiło do weryfikacji. Nie będzie widoczne przed zatwierdzeniem.')}).catch(function(err){status('nrAnnSubmitStatus','Nie udało się wysłać zgłoszenia: '+err.message,true)});
}
function loadAdminAnnouncements(){
 return Promise.all([
  api('/rest/v1/announcements?select=*&order=created_at.desc&limit=200'),
  api('/rest/v1/announcement_private_contacts?select=announcement_id,contact_email,contact_phone,contact_name')
 ]).then(function(a){
  var contacts={};(a[1]||[]).forEach(function(c){contacts[c.announcement_id]=c});
  var rows=a[0]||[],box=el('nrAdminAnnouncements');if(!box)return;
  box.innerHTML=rows.length?rows.map(function(x){var c=contacts[x.id]||{};return '<article class="card"><p class="meta">'+esc(x.type==='notice'?'Komunikat':'Ogłoszenie mieszkańca')+' · '+esc(x.category||'')+' · Status: '+esc(x.status||'—')+'</p><b>'+esc(x.title)+'</b><p>'+esc(x.body)+'</p><p><strong>Kontakt:</strong> '+esc(c.contact_name||x.contact_name||'—')+' · '+esc(c.contact_email||'—')+' · '+esc(c.contact_phone||'—')+'</p>'+adminEditForm('announcement',x,[['type','Rodzaj (classified / notice)'],['category','Kategoria'],['title','Tytuł'],['body','Treść',true],['expires_at','Ważne do (YYYY-MM-DD lub pełna data)'],['status','Status (pending / approved / rejected)']])+(x.status==='pending'?'<button class="btn sm" type="button" data-ann-approve="'+esc(x.id)+'">Zatwierdź i opublikuj</button> <button class="btn sm" type="button" data-ann-reject="'+esc(x.id)+'">Odrzuć</button>':'')+' <button class="btn sm" type="button" data-ann-delete="'+esc(x.id)+'">Usuń</button></article>'}).join(''):'<p class="meta">Brak ogłoszeń i komunikatów.</p>';
 }).catch(function(err){var box=el('nrAdminAnnouncements');if(box)box.innerHTML='<p class="meta">Nie można pobrać ogłoszeń: '+esc(err.message)+'</p>'});
}
function saveAdminEdit(form){var kind=form.getAttribute('data-admin-edit'),id=form.getAttribute('data-admin-id'),data={},allowed={ngo:['category','name','url','facebook_url','description','address','contact_person','phone','email','latitude','longitude'],company:['name','address','city','phone','email','website','facebook_url','description'],health:['name','type','address','phone','email','website','facebook_url','opening_hours','latitude','longitude'],announcement:['type','category','title','body','expires_at','status']};(allowed[kind]||[]).forEach(function(k){var input=form.elements.namedItem(k);if(input){var v=input.value.trim();if(k==='latitude'||k==='longitude'){data[k]=v===''?null:Number(v)}else{data[k]=v===''?null:v}}});if(kind==='announcement'&&data.expires_at&&/^\\d{4}-\\d{2}-\\d{2}$/.test(data.expires_at))data.expires_at=data.expires_at+'T23:59:59';var table={ngo:'ngo_entries',company:'companies',health:'health_places',announcement:'announcements'}[kind];if(!table)return;api('/rest/v1/'+table+'?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){status('nrAdminStatus','Zmiany zapisano.');if(kind==='ngo')loadAdminNgo();if(kind==='company')loadAdminCompanies();if(kind==='health')loadAdminHealth();if(kind==='announcement'){loadAdminAnnouncements();loadAnnouncements()}}).catch(function(err){status('nrAdminStatus','Nie udało się zapisać zmian: '+err.message,true)})}
function decideAnnouncement(id,state){
 api('/rest/v1/announcements?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({status:state,published_at:state==='approved'?new Date().toISOString():null})}).then(function(){status('nrAdminStatus',state==='approved'?'Ogłoszenie zatwierdzone i opublikowane.':'Ogłoszenie odrzucone.');loadAdminAnnouncements();loadAnnouncements()}).catch(function(err){status('nrAdminStatus','Nie udało się zapisać decyzji: '+err.message,true)});
}
function deleteAnnouncement(id){
 if(!window.confirm('Czy na pewno trwale usunąć ten wpis?'))return;
 api('/rest/v1/announcements?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{'Prefer':'return=representation'}}).then(function(rows){
  if(!Array.isArray(rows)||rows.length===0)throw new Error('Baza nie potwierdziła usunięcia. Wpis może już nie istnieć albo konto nie ma uprawnień administratora.');
  status('nrAdminStatus','Wpis został trwale usunięty.');
  return Promise.all([loadAdminAnnouncements(),loadAnnouncements()]);
 }).catch(function(err){status('nrAdminStatus','Nie udało się potwierdzić usunięcia: '+err.message,true);loadAdminAnnouncements();loadAnnouncements()});
}
function createAdminAnnouncement(e){
 e.preventDefault();
 var expiry=el('nrAdminAnnExpiry').value;
 var data={type:'notice',contact_name:'Fundacja FOKS',category:el('nrAdminAnnCategory').value.trim()||'Komunikat',title:el('nrAdminAnnTitle').value.trim(),body:el('nrAdminAnnBody').value.trim(),status:'approved',published_at:new Date().toISOString(),expires_at:expiry?expiry+'T23:59:59':null,created_by_admin:true};
 api('/rest/v1/announcements',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify(data)}).then(function(){el('nrAdminAnnouncementForm').reset();el('nrAdminAnnCategory').value='Komunikat Fundacji FOKS';status('nrAdminAnnStatus','Komunikat został opublikowany.');loadAnnouncements()}).catch(function(err){status('nrAdminAnnStatus','Nie udało się opublikować komunikatu: '+err.message,true)});
}

function refreshAdmin(){
 return Promise.all([
  api('/rest/v1/company_submissions?select=*&status=eq.pending&order=created_at.desc'),
  api('/rest/v1/health_submissions?select=*&status=eq.pending&order=created_at.desc'),
  api('/rest/v1/ngo_submissions?select=*&status=eq.pending&order=created_at.desc')
 ]).then(function(all){
  var rows=all[0], health=all[1], ngo=all[2];
  el('nrPending').innerHTML=rows.length?rows.map(function(x){return '<article class="card"><b>'+esc(x.company_name)+'</b><p><strong>Zgłaszający:</strong> '+esc(x.submitter_name||'—')+' · <strong>Prywatny e-mail:</strong> '+esc(x.submitter_email||'—')+'</p><p>'+esc(x.address||'')+' · '+esc(x.phone||'')+'</p><p>'+esc(x.email||'')+'</p><p>'+esc(x.description||'')+'</p>'+(x.logo_url?'<p class="meta">Logo przesłane — oczekuje na osobną akceptację.</p><button class="btn sm" data-logo-preview="company|'+esc(x.id)+'">Podgląd logo</button> <button class="btn sm" data-logo-approve="company|'+esc(x.id)+'">Zatwierdź logo</button>':'')+'<button class="btn sm" data-approve="'+esc(x.id)+'">Zatwierdź zgłoszenie</button> <button class="btn sm" data-reject="'+esc(x.id)+'">Odrzuć</button></article>'}).join(''):'<p class="meta">Brak oczekujących zgłoszeń firm.</p>';
  el('nrHealthPending').innerHTML=health.length?health.map(function(x){var minimal=isMinimalHealthType(x.type),label=({pharmacy:'Apteka',clinic:'Przychodnia',doctors:'Gabinet lekarski',dentist:'Gabinet stomatologiczny',veterinary:'Gabinet weterynaryjny',aed:'AED – defibrylator',fire_station:'OSP / remiza',hydrant:'Hydrant',first_aid:'Punkt pierwszej pomocy'})[x.type]||x.type;return '<article class="card"><b>'+esc(x.place_name)+'</b><p>'+esc(label)+'</p><p>'+esc(x.address||'')+'</p>'+(minimal?(x.type==='aed'&&x.opening_hours?'<p>Dostępność: '+esc(x.opening_hours)+'</p>':''):'<p><strong>Zgłaszający:</strong> '+esc(x.submitter_name||'—')+' · <strong>Prywatny e-mail:</strong> '+esc(x.submitter_email||'—')+'</p><p>'+esc(x.phone||'')+' '+esc(x.email||'')+'</p><p>'+esc(x.opening_hours||'')+'</p><p>'+esc(x.description||'')+'</p>')+'<button class="btn sm" data-health-approve="'+esc(x.id)+'">Zatwierdź punkt</button> <button class="btn sm" data-health-reject="'+esc(x.id)+'">Odrzuć</button></article>'}).join(''):'<p class="meta">Brak oczekujących zgłoszeń punktów zdrowia i bezpieczeństwa.</p>';
  el('nrNgoPending').innerHTML=ngo.length?ngo.map(function(x){return '<article class="card"><b>'+esc(x.name)+'</b><p><strong>Zgłaszający:</strong> '+esc(x.submitter_name||'—')+' · <strong>Prywatny e-mail:</strong> '+esc(x.submitter_email||'—')+'</p><p>'+esc(x.category)+' · '+esc(x.url)+'</p><p>'+esc(x.address||'Brak adresu')+'</p><p>'+esc(x.description||'')+'</p><p>'+esc(x.contact_person||'')+' · '+esc(x.email||'')+'</p>'+(x.logo_url?'<p class="meta">Logo przesłane — oczekuje na osobną akceptację.</p><button class="btn sm" data-logo-preview="ngo|'+esc(x.id)+'">Podgląd logo</button> <button class="btn sm" data-logo-approve="ngo|'+esc(x.id)+'">Zatwierdź logo</button>':'')+'<button class="btn sm" data-ngo-approve="'+esc(x.id)+'">Zatwierdź zgłoszenie</button> <button class="btn sm" data-ngo-reject="'+esc(x.id)+'">Odrzuć</button></article>'}).join(''):'<p class="meta">Brak oczekujących zgłoszeń NGO.</p>';
 }).catch(function(err){status('nrAdminStatus','Nie można pobrać zgłoszeń: '+err.message,true)})
}
function previewSubmissionLogo(kind,id){
 var table=kind==='company'?'company_submissions':'ngo_submissions';
 api('/rest/v1/'+table+'?select=id,logo_url&id=eq.'+encodeURIComponent(id)).then(function(rows){
  var x=rows&&rows[0];if(!x||!x.logo_url)throw new Error('Logo nie jest dostępne.');
  var path=String(x.logo_url).replace(/^\/+|\/+$/g,'');
  if(path.indexOf('submissions/'+kind+'/')!==0||path.indexOf('..')!==-1)throw new Error('Nieprawidłowa ścieżka logo.');
  return fetch(BASE+'/storage/v1/object/sign/entity-logo-submissions/'+path,{method:'POST',headers:{'apikey':KEY,'Authorization':'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:300})}).then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.message||d.error||'Nie udało się przygotować podglądu logo.');return d.signedURL||d.signedUrl})})
 }).then(function(url){if(!url)throw new Error('Brak adresu podglądu.');window.open(/^https?:\/\//i.test(url)?url:BASE+url,'_blank','noopener')}).catch(function(err){status('nrAdminStatus','Nie można wyświetlić logo: '+err.message,true)})
}
function approveSubmissionLogo(kind,id){
 var table=kind==='company'?'company_submissions':'ngo_submissions';
 api('/rest/v1/'+table+'?select=id,logo_url,logo_approved_url&id=eq.'+encodeURIComponent(id)).then(function(rows){
  var s=rows&&rows[0];if(!s||!s.logo_url)throw new Error('Nie znaleziono oczekującego logo.');
  var path=String(s.logo_url).replace(/^\/+|\/+$/g,'');
  if(path.indexOf('submissions/'+kind+'/')!==0||path.indexOf('..')!==-1)throw new Error('Nieprawidłowa ścieżka prywatnego logo.');
  return fetch(BASE+'/storage/v1/object/entity-logo-submissions/'+path,{headers:{'apikey':KEY,'Authorization':'Bearer '+token}}).then(function(r){if(!r.ok)throw new Error('Nie udało się odczytać prywatnego logo.');return r.blob()}).then(function(blob){
   var ext=(path.split('.').pop()||'jpg').toLowerCase();if(['png','jpg','jpeg','webp'].indexOf(ext)<0)throw new Error('Nieobsługiwany format logo.');
   var publicPath='approved/'+kind+'/'+id+'.'+ext;
   return fetch(BASE+'/storage/v1/object/company-logos/'+publicPath,{method:'POST',headers:{'apikey':KEY,'Authorization':'Bearer '+token,'Content-Type':blob.type||'image/jpeg','x-upsert':'true'},body:blob}).then(function(r){return r.text().then(function(t){var d={};try{d=t?JSON.parse(t):{}}catch(e){}if(!r.ok)throw new Error(d.message||d.error||'Nie udało się opublikować logo.');return BASE+'/storage/v1/object/public/company-logos/'+publicPath})})
  }).then(function(url){return api('/rest/v1/'+table+'?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({logo_approved_url:url})})})
 }).then(function(){status('nrAdminStatus','Logo zaakceptowano. Zostanie dołączone do wpisu po jego zatwierdzeniu.');refreshAdmin()}).catch(function(err){status('nrAdminStatus','Nie udało się zaakceptować logo: '+err.message,true)})
}
function decide(id,approved){api('/rest/v1/company_submissions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=representation'},body:JSON.stringify({status:approved?'approved':'rejected'})}).then(function(rows){if(!approved){refreshAdmin();return}var s=rows&&rows[0];if(!s)throw new Error('Nie znaleziono zgłoszenia');return api('/rest/v1/categories?select=id&name=eq.'+encodeURIComponent(s.category_name||'Inne')).then(function(cats){var cat=cats[0];if(!cat)return api('/rest/v1/categories',{method:'POST',headers:{'Prefer':'return=representation'},body:JSON.stringify({name:s.category_name||'Inne'})}).then(function(x){return x[0].id});return cat.id}).then(function(cid){return api('/rest/v1/companies',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify({name:s.company_name,category_id:cid,description:s.description,address:s.address,city:'Rędziny',phone:s.phone,email:s.email,website:s.website,facebook_url:s.facebook_url,logo_url:s.logo_approved_url||null,status:'approved'})})})}).then(function(){status('nrAdminStatus','Zapisano decyzję.');refreshAdmin();loadRemote()}).catch(function(err){status('nrAdminStatus','Błąd zapisu: '+err.message,true)})}
function decideHealth(id,approved){
 api('/rest/v1/health_submissions?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{'Prefer':'return=representation'},body:JSON.stringify({status:approved?'approved':'rejected'})}).then(function(rows){
  if(!approved){status('nrAdminStatus','Zgłoszenie placówki odrzucone.');return}
  var s=rows&&rows[0];if(!s)throw new Error('Nie znaleziono zgłoszenia placówki');
  return api('/rest/v1/health_places',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify({name:s.place_name,type:s.type,address:s.address,latitude:s.latitude,longitude:s.longitude,phone:s.phone,email:s.email,website:s.website,facebook_url:s.facebook_url,opening_hours:s.opening_hours,status:'approved'})}).then(function(){status('nrAdminStatus','Punkt został zatwierdzony i dodany do działu Zdrowie i bezpieczeństwo.')})
 }).then(function(){refreshAdmin();loadRemote()}).catch(function(err){status('nrAdminStatus','Błąd zapisu placówki: '+err.message,true);refreshAdmin()})
}
function loadScheduleDocuments(){
 return api('/rest/v1/schedule_documents?select=id,kind,title,file_name,source_url,status,valid_from,valid_to,discovered_at,notes,extracted_text,extracted_data&order=discovered_at.desc&limit=100')
 .then(function(rows){
  var box=el('nrScheduleDocuments');if(!box)return;
  box.innerHTML=rows.length?rows.map(function(x){
   var kind=x.kind==='gzk'?'GZK Rędziny':'Odpady';
   var extracted=x.extracted_text||'';
   var meta=x.extracted_data||{};
   var preview=extracted?'<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">Podgląd odczytanego tekstu ('+esc(meta.char_count||extracted.length)+' znaków)</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:420px;overflow:auto;padding:12px;background:var(--bg);border-radius:10px;font: .82rem/1.45 ui-monospace,monospace">'+esc(extracted)+'</pre></details>':(x.status==='failed'?'<p class="meta"><strong>Wymagany OCR lub ponowna analiza.</strong></p>':'');
   return '<article class="card"><b>'+esc(x.title)+'</b><p>'+esc(kind)+' · '+esc(x.file_name)+'</p><p>Status: <strong>'+esc(x.status)+'</strong> · '+esc(x.discovered_at?new Date(x.discovered_at).toLocaleString('pl-PL'):'')+'</p>'+(x.source_url?'<p><a href="'+esc(x.source_url)+'" target="_blank" rel="noopener">Źródło dokumentu</a></p>':'')+(x.notes?'<p>'+esc(x.notes)+'</p>':'')+preview+'</article>';
  }).join(''):'<p class="meta">Brak dokumentów. Dodaj pierwszy PDF powyżej.</p>';
 }).catch(function(err){status('nrScheduleStatus','Nie można pobrać archiwum: '+err.message,true)})
}
function uploadSchedulePdf(){
 var file=el('nrSchedulePdf')&&el('nrSchedulePdf').files[0],kind=el('nrScheduleKind').value;
 if(!file){status('nrScheduleStatus','Wybierz plik PDF.',true);return}
 if(!/\.pdf$/i.test(file.name)|| (file.type&&file.type!=='application/pdf')){status('nrScheduleStatus','Można dodać wyłącznie dokument PDF.',true);return}
 if(file.size>20*1024*1024){status('nrScheduleStatus','Plik przekracza limit 20 MB.',true);return}
 var title=el('nrScheduleTitle').value.trim()||file.name.replace(/\.pdf$/i,'');
 var source=el('nrScheduleSource').value.trim();
 if(source&&!/^https:\/\//i.test(source)){status('nrScheduleStatus','Adres źródła musi zaczynać się od https://.',true);return}
 status('nrScheduleStatus','Przesyłanie dokumentu…');
 var safeName=file.name.replace(/[^a-zA-Z0-9._-]+/g,'_').slice(-120);
 var path=kind+'/'+new Date().toISOString().slice(0,10)+'/'+Date.now()+'_'+safeName;
 fetch(BASE+'/storage/v1/object/schedule-pdfs/'+path,{method:'POST',headers:{'apikey':KEY,'Authorization':'Bearer '+token,'Content-Type':'application/pdf','x-upsert':'false'},body:file})
 .then(function(r){return r.text().then(function(t){var d=t?JSON.parse(t):{};if(!r.ok)throw new Error(d.message||d.error||'Błąd wysyłania PDF ('+r.status+')');return d})})
 .then(function(){
  return api('/rest/v1/schedule_documents',{method:'POST',headers:{'Prefer':'return=representation'},body:JSON.stringify({kind:kind,title:title,source_url:source||null,storage_path:path,file_name:file.name,mime_type:'application/pdf',file_size:file.size,status:'uploaded',uploaded_by:user&&user.id||null})});
 }).then(function(rows){
  var doc=rows&&rows[0];if(!doc)throw new Error('Plik wysłano, ale nie udało się zapisać metadanych dokumentu.');
  return api('/rest/v1/schedule_import_history',{method:'POST',headers:{'Prefer':'return=minimal'},body:JSON.stringify({document_id:doc.id,kind:kind,action:'manual_upload',status:'success',message:'Dokument PDF dodany do prywatnego archiwum.',actor_id:user&&user.id||null,details:{file_name:file.name,file_size:file.size}})});
 }).then(function(){
  el('nrSchedulePdf').value='';el('nrScheduleTitle').value='';el('nrScheduleSource').value='';
  status('nrScheduleStatus','PDF zapisany w archiwum. Czeka na odczyt i weryfikację — nie został jeszcze opublikowany.');
  loadScheduleDocuments();
 }).catch(function(err){status('nrScheduleStatus','Nie udało się dodać PDF: '+err.message,true)})
}
function logout(){clearAdminSession();el('nrAdminLogin').hidden=true;el('nrAdminPanel').hidden=true;el('nrAdminAccess').hidden=true;el('nrAdminPassword').value='';status('nrAdminStatus','Wylogowano.')}
document.addEventListener('DOMContentLoaded',function(){if(!BASE||!KEY)return;el('nrUnifiedSubmissionForm')&&el('nrUnifiedSubmissionForm').addEventListener('submit',addUnifiedSubmission);el('nrAnnouncementForm')&&el('nrAnnouncementForm').addEventListener('submit',submitAnnouncement);el('nrAdminAnnouncementForm')&&el('nrAdminAnnouncementForm').addEventListener('submit',createAdminAnnouncement);document.querySelectorAll('[data-ann-filter]').forEach(function(b){b.addEventListener('click',function(){ANN_FILTER=b.getAttribute('data-ann-filter');renderAnnouncements()})});loadAnnouncements();el('nrUnifiedCategory')&&el('nrUnifiedCategory').addEventListener('change',updateUnifiedFields);if(el('nrUnifiedSubmissionForm')){var uhType=el('nrUHealthType');if(uhType){toggleHealthExtra(el('nrUnifiedHealth'),uhType.value);uhType.addEventListener('change',function(){toggleHealthExtra(el('nrUnifiedHealth'),uhType.value)})}var hType=el('nrHealthType');if(hType){toggleHealthExtra(el('nrHealthSubmissionForm'),hType.value);hType.addEventListener('change',function(){toggleHealthExtra(el('nrHealthSubmissionForm'),hType.value)})}updateUnifiedFields();['nrSubmissionForm','nrHealthSubmissionForm','nrNgoSubmissionForm'].forEach(function(id){var f=el(id);if(f&&f.closest('.card'))f.closest('.card').hidden=true})}el('nrSubmissionForm')&&el('nrSubmissionForm').addEventListener('submit',addSubmission);el('nrHealthSubmissionForm')&&el('nrHealthSubmissionForm').addEventListener('submit',addHealthSubmission);el('nrNgoSubmissionForm')&&el('nrNgoSubmissionForm').addEventListener('submit',addNgoSubmission);var logoClicks=0,logoClickTimer=null;document.querySelectorAll('img[data-logo]').forEach(function(secretLogo){secretLogo.addEventListener('click',function(){logoClicks++;if(logoClickTimer)clearTimeout(logoClickTimer);if(logoClicks>=3){logoClicks=0;var box=el('nrAdminAccess');box.hidden=false;el('nrAdminLogin').hidden=false;status('nrAdminStatus','Panel administratora — zaloguj się.');box.scrollIntoView({behavior:'smooth',block:'center'});return}logoClickTimer=setTimeout(function(){logoClicks=0},2000)})});el('nrAdminLogin')&&el('nrAdminLogin').addEventListener('submit',login);el('nrAdminInviteForm')&&el('nrAdminInviteForm').addEventListener('submit',inviteAdmin);el('nrAdminUsers')&&el('nrAdminUsers').addEventListener('click',function(e){var reset=e.target.closest('[data-admin-reset]');if(reset){resetAdminPassword(reset.getAttribute('data-admin-reset'));return}var b=e.target.closest('[data-admin-remove]');if(b)removeAdmin(b.getAttribute('data-admin-remove'))});if(!processAuthCallback())restoreAdminSession();el('nrAdminPasswordSetup')&&el('nrAdminPasswordSetup').addEventListener('submit',setInitialPassword);el('nrAdminSetPasswordLink')&&el('nrAdminSetPasswordLink').addEventListener('click',requestPasswordSetup);el('nrAdminLogout')&&el('nrAdminLogout').addEventListener('click',logout);el('nrAdminClose')&&el('nrAdminClose').addEventListener('click',logout);el('nrScheduleUpload')&&el('nrScheduleUpload').addEventListener('click',uploadSchedulePdf);el('nrScheduleRefresh')&&el('nrScheduleRefresh').addEventListener('click',loadScheduleDocuments);el('nrRefreshPending')&&el('nrRefreshPending').addEventListener('click',function(){refreshAdmin();loadAdminNgo();loadAdminPoiPending();loadAdminAnnouncements();loadAdminCorrections()});el('nrCorrectionSubmitForm')&&el('nrCorrectionSubmitForm').addEventListener('submit',submitCorrection);el('nrCorrectionCancel')&&el('nrCorrectionCancel').addEventListener('click',function(){el('nrCorrectionForm').hidden=true});document.addEventListener('click',function(e){var c=e.target.closest('[data-correction-open]');if(c){openCorrectionForm(c.getAttribute('data-correction-open'),c.getAttribute('data-record-name'),c.getAttribute('data-record-address'),c.getAttribute('data-record-id'))}var cs=e.target.closest('[data-correction-status]');if(cs){api('/rest/v1/content_corrections?id=eq.'+encodeURIComponent(cs.getAttribute('data-correction-status')),{method:'PATCH',headers:{'Prefer':'return=minimal'},body:JSON.stringify({status:cs.getAttribute('data-status'),reviewed_at:new Date().toISOString()})}).then(loadAdminCorrections).catch(function(err){status('nrAdminStatus','Nie udało się zmienić statusu poprawki: '+err.message,true)})}});loadNgo();document.addEventListener('submit',function(e){var f=e.target.closest('form[data-admin-edit]');if(f){e.preventDefault();saveAdminEdit(f)}});document.addEventListener('click',function(e){var mg=e.target.closest('[data-ngo-merge]');if(mg){var sel=document.querySelector('[data-ngo-merge-target="'+mg.getAttribute('data-ngo-merge')+'"]');mergeNgo(mg.getAttribute('data-ngo-merge'),sel&&sel.value)}var lprev=e.target.closest('[data-logo-preview]');if(lprev){var lpp=lprev.getAttribute('data-logo-preview').split('|');previewSubmissionLogo(lpp[0],lpp[1])}var la=e.target.closest('[data-logo-approve]');if(la){var lp=la.getAttribute('data-logo-approve').split('|');approveSubmissionLogo(lp[0],lp[1])}var a=e.target.closest('[data-approve]'),r=e.target.closest('[data-reject]');if(a)decide(a.getAttribute('data-approve'),true);if(r)decide(r.getAttribute('data-reject'),false);var ppa=e.target.closest('[data-poi-approve]'),ppr=e.target.closest('[data-poi-reject]');if(ppa)decidePoiBusiness(ppa.getAttribute('data-poi-approve'),true);if(ppr)decidePoiBusiness(ppr.getAttribute('data-poi-reject'),false);var sd=e.target.closest('[data-seed-delete]');if(sd)deleteSeedCompany(sd.getAttribute('data-seed-delete'));var cd=e.target.closest('[data-company-delete]');if(cd)deleteCompany(cd.getAttribute('data-company-delete'));var hsd=e.target.closest('[data-health-seed-delete]');if(hsd)deleteSeedHealth(hsd.getAttribute('data-health-seed-delete'));var hpd=e.target.closest('[data-health-place-delete]');if(hpd)deleteHealthPlace(hpd.getAttribute('data-health-place-delete'));var ha=e.target.closest('[data-health-approve]'),hr=e.target.closest('[data-health-reject]');if(ha)decideHealth(ha.getAttribute('data-health-approve'),true);if(hr)decideHealth(hr.getAttribute('data-health-reject'),false);var aa=e.target.closest('[data-ann-approve]'),ar=e.target.closest('[data-ann-reject]'),ad=e.target.closest('[data-ann-delete]');if(aa)decideAnnouncement(aa.getAttribute('data-ann-approve'),'approved');if(ar)decideAnnouncement(ar.getAttribute('data-ann-reject'),'rejected');if(ad)deleteAnnouncement(ad.getAttribute('data-ann-delete'));var na=e.target.closest('[data-ngo-approve]'),nr=e.target.closest('[data-ngo-reject]'),nd=e.target.closest('[data-ngo-delete]');if(na)decideNgo(na.getAttribute('data-ngo-approve'),true);if(nr)decideNgo(nr.getAttribute('data-ngo-reject'),false);if(nd)deleteNgo(nd.getAttribute('data-ngo-delete'))})});
})();
