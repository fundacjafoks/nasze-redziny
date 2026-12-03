import json
import time
import urllib.request
import urllib.parse

QUERY = '[out:json][timeout:120][bbox:50.82,19.16,50.92,19.28];(nwr["amenity"~"pharmacy|clinic|doctors|dentist|veterinary"];nwr["shop"];nwr["office"];nwr["craft"];nwr["amenity"~"restaurant|cafe|fast_food|car_wash"];nwr["tourism"~"hotel|guest_house|motel"];nwr["amenity"~"bank|atm|post_office|parcel_locker|fuel|kindergarten|school|library|community_centre"];nwr["tourism"="attraction"];nwr["leisure"~"sports_centre|pitch|playground|park|bowling_alley"];nwr["highway"="bus_stop"];);out center tags;'

p_api = "/api/" + "interpreter" + "?data="
hosts = [
    "https://overpass-api.de",
    "https://overpass.private.coffee"
]

headers = {
    "User-Agent": "NaszeRedzinyApp/1.0 (https://github.com; fundacja.foks@gmail.com)",
    "Accept": "application/json, text/plain, */*"
}

raw_data = None
encoded_q = urllib.parse.quote(QUERY)

for attempt in range(3):
    for h in hosts:
        try:
            url = h + p_api + encoded_q
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=180) as response:
                raw_data = json.loads(response.read().decode('utf-8'))
                print("Pobrano z:", h)
                break
        except Exception as e:
            print("Błąd dla", h, ":", e)
    if raw_data:
        break
    time.sleep(20 * (attempt + 1))

if not raw_data:
    raise RuntimeError("Nie udało się pobrać danych z Overpass API.")

GMINA_REDZINY = {'rędziny', 'rudniki', 'kościelec', 'konin', 'marianka rędzińska', 'karolina', 'madalin'}
zdrowie_apteki, partnerzy_biznes, uzytecznosc_pub = [], [], []

for el in raw_data.get('elements', []):
    tags = el.get('tags', {})
    lat = el.get('lat') or el.get('center', {}).get('lat')
    lon = el.get('lon') or el.get('center', {}).get('lon')
    
    city = tags.get('addr:city', '').strip().lower()
    if city and city not in GMINA_REDZINY:
        continue

    poi = {
        "osm_id": el.get('id'),
        "name": tags.get('name', 'Punkt bez nazwy'),
        "lat": lat,
        "lon": lon,
        "address": f"{tags.get('addr:street', '')} {tags.get('addr:housenumber', '')}".strip(),
        "city": tags.get('addr:city', 'Rędziny'),
        "phone": tags.get('phone') or tags.get('contact:phone', ''),
        "opening_hours": tags.get('opening_hours', ''),
        "website": tags.get('website') or tags.get('contact:website', ''),
        "amenity": tags.get('amenity', ''),
        "shop": tags.get('shop', ''),
        "office": tags.get('office', ''),
        "craft": tags.get('craft', ''),
        "tourism": tags.get('tourism', ''),
        "leisure": tags.get('leisure', '')
    }

    amenity = tags.get('amenity', '')

    if amenity in ['pharmacy', 'clinic', 'doctors', 'dentist', 'veterinary']:
        poi.update({'category': 'zdrowie', 'allow_discounts': False, 'allow_promotions': False})
        zdrowie_apteki.append(poi)
    elif 'shop' in tags or 'craft' in tags or 'office' in tags or amenity in ['restaurant', 'cafe', 'fast_food', 'car_wash'] or tags.get('tourism') in ['hotel', 'guest_house', 'motel'] or tags.get('leisure') == 'bowling_alley':
        poi.update({'category': 'biznes', 'allow_discounts': True, 'allow_promotions': True})
        partnerzy_biznes.append(poi)
    else:
        poi.update({'category': 'informator', 'allow_discounts': False, 'allow_promotions': False})
        uzytecznosc_pub.append(poi)

# Zachowaj startową listę lokalnych firm i połącz ją z danymi OSM.
try:
    with open('partnerzy_biznes_startowe.json', encoding='utf-8') as src:
        seed_businesses = json.load(src)
except (OSError, ValueError):
    seed_businesses = []
merged_businesses = {}
for item in seed_businesses + partnerzy_biznes:
    key = '|'.join(str(item.get(k, '')).strip().lower() for k in ('name', 'address', 'city'))
    if key not in merged_businesses:
        merged_businesses[key] = item
    else:
        # Dane OSM uzupełniają rekord startowy, nie kasując ręcznie podanych kontaktów.
        merged_businesses[key] = {**merged_businesses[key], **{k: v for k, v in item.items() if v not in ('', None)}}
partnerzy_biznes = list(merged_businesses.values())

for filename, dataset in [
    ('zdrowie_apteki.json', zdrowie_apteki),
    ('partnerzy_biznes.json', partnerzy_biznes),
    ('informator_gminny.json', uzytecznosc_pub)
]:
    with open(filename, 'w', encoding='utf-8') as out:
        json.dump(dataset, out, ensure_ascii=False, indent=2)

print(f"Gotowe! Zdrowie: {len(zdrowie_apteki)}, Biznes: {len(partnerzy_biznes)}, Informator: {len(uzytecznosc_pub)}")
