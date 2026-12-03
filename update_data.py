import json
import urllib.request
import urllib.parse

QUERY = '[out:json][timeout:25][bbox:50.82,19.16,50.92,19.28];(nwr["amenity"~"pharmacy|clinic|doctors|dentist|veterinary"];nwr["shop"];nwr["office"];nwr["craft"];nwr["amenity"~"restaurant|cafe|fast_food|car_wash"];nwr["tourism"~"hotel|guest_house|motel"];nwr["amenity"~"bank|atm|post_office|parcel_locker|fuel|kindergarten|school|library|community_centre"];nwr["tourism"="attraction"];nwr["leisure"~"sports_centre|pitch|playground|park"];nwr["highway"="bus_stop"];);out center tags;'

host = "https://overpass-api.de"
path = "/api/" + "interpreter" + "?data="
url = host + path + urllib.parse.quote(QUERY)

req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 NaszeRedziny/1.0"})

with urllib.request.urlopen(req, timeout=30) as response:
    raw_data = json.loads(response.read().decode('utf-8'))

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
        "website": tags.get('website') or tags.get('contact:website', '')
    }

    amenity = tags.get('amenity', '')

    if amenity in ['pharmacy', 'clinic', 'doctors', 'dentist', 'veterinary']:
        poi.update({'category': 'zdrowie', 'allow_discounts': False, 'allow_promotions': False})
        zdrowie_apteki.append(poi)
    elif 'shop' in tags or 'craft' in tags or 'office' in tags or amenity in ['restaurant', 'cafe', 'fast_food', 'car_wash'] or tags.get('tourism') in ['hotel', 'guest_house', 'motel']:
        poi.update({'category': 'biznes', 'allow_discounts': True, 'allow_promotions': True})
        partnerzy_biznes.append(poi)
    else:
        poi.update({'category': 'informator', 'allow_discounts': False, 'allow_promotions': False})
        uzytecznosc_pub.append(poi)

for filename, dataset in [
    ('zdrowie_apteki.json', zdrowie_apteki),
    ('partnerzy_biznes.json', partnerzy_biznes),
    ('informator_gminny.json', uzytecznosc_pub)
]:
    with open(filename, 'w', encoding='utf-8') as out:
        json.dump(dataset, out, ensure_ascii=False, indent=2)

print(f"Gotowe! Zdrowie: {len(zdrowie_apteki)}, Biznes: {len(partnerzy_biznes)}, Informator: {len(uzytecznosc_pub)}")
