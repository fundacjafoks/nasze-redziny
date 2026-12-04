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

# Zachowaj dotychczas opublikowane firmy. Nowe firmy OSM trafiają do kolejki
# i nie są publikowane bez decyzji administratora.
def business_key(item):
    return '|'.join(str(item.get(k, '')).strip().casefold() for k in ('name', 'address', 'city'))

def load_json(filename):
    try:
        with open(filename, encoding='utf-8') as src:
            data = json.load(src)
            return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []

def save_json_atomic(filename, dataset):
    temporary = filename + '.tmp'
    with open(temporary, 'w', encoding='utf-8') as out:
        json.dump(dataset, out, ensure_ascii=False, indent=2)
    import os
    os.replace(temporary, filename)

previous_approved = load_json('partnerzy_biznes.json')
seed_businesses = load_json('partnerzy_biznes_startowe.json')
previous_pending = load_json('partnerzy_biznes_oczekujace.json')

approved = {}
for item in previous_approved + seed_businesses:
    approved[business_key(item)] = item

pending = {business_key(item): item for item in previous_pending}
for item in partnerzy_biznes:
    key = business_key(item)
    if key in approved:
        # Aktualizuj dane istniejącej, już opublikowanej firmy.
        approved[key] = {**approved[key], **{k: v for k, v in item.items() if v not in ('', None)}}
        pending.pop(key, None)
    else:
        # Nowe firmy pozostają ukryte do czasu decyzji administratora.
        pending[key] = item

# Nie kasuj wcześniej opublikowanych wpisów tylko dlatego, że OSM chwilowo ich nie zwrócił.
approved_businesses = list(approved.values())
pending_businesses = list(pending.values())

for filename, dataset in [
    ('zdrowie_apteki.json', zdrowie_apteki),
    ('partnerzy_biznes.json', approved_businesses),
    ('partnerzy_biznes_oczekujace.json', pending_businesses),
    ('informator_gminny.json', uzytecznosc_pub)
]:
    save_json_atomic(filename, dataset)

print(
    f"Gotowe! Zdrowie: {len(zdrowie_apteki)}, "
    f"Firmy opublikowane: {len(approved_businesses)}, "
    f"Firmy oczekujące na zatwierdzenie: {len(pending_businesses)}, "
    f"Informator: {len(uzytecznosc_pub)}"
)
