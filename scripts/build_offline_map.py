#!/usr/bin/env python3
"""Build a real local OSM basemap extract for the Rędziny municipality."""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

SOUTH, WEST, NORTH, EAST = 50.82, 19.16, 50.92, 19.28
QUERY = f"""[out:json][timeout:180];
(
  way["highway"]({SOUTH},{WEST},{NORTH},{EAST});
  way["building"]({SOUTH},{WEST},{NORTH},{EAST});
  way["landuse"]({SOUTH},{WEST},{NORTH},{EAST});
  way["natural"~"water|wood|scrub|grassland"]({SOUTH},{WEST},{NORTH},{EAST});
  way["waterway"]({SOUTH},{WEST},{NORTH},{EAST});
  way["leisure"~"park|garden|playground"]({SOUTH},{WEST},{NORTH},{EAST});
);
out body geom;"""
ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]

def fetch_osm():
    payload = urllib.parse.urlencode({"data": QUERY}).encode("utf-8")
    last_error = None
    for attempt in range(3):
        for endpoint in ENDPOINTS:
            try:
                request = urllib.request.Request(
                    endpoint,
                    data=payload,
                    headers={
                        "User-Agent": "NaszeRedzinyOfflineMap/1.0 (https://github.com/fundacjafoks/nasze-redziny)",
                        "Accept": "application/json",
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                )
                with urllib.request.urlopen(request, timeout=240) as response:
                    data = json.load(response)
                if not isinstance(data.get("elements"), list):
                    raise RuntimeError("Overpass zwrócił nieprawidłową odpowiedź")
                print(f"OSM: pobrano {len(data['elements'])} obiektów z {endpoint}", flush=True)
                return data
            except Exception as exc:
                last_error = exc
                print(f"Próba {attempt + 1}, {endpoint}: {exc}", flush=True)
        time.sleep(15 * (attempt + 1))
    raise RuntimeError(f"Nie udało się pobrać danych OSM: {last_error}")

def make_feature(way):
    tags = way.get("tags", {})
    points = way.get("geometry", [])
    coordinates = [[p["lon"], p["lat"]] for p in points if "lon" in p and "lat" in p]
    if len(coordinates) < 2:
        return None

    if "highway" in tags:
        kind = tags["highway"]
    elif "waterway" in tags:
        kind = "waterway"
    elif tags.get("natural") == "water" or "water" in tags or tags.get("landuse") == "reservoir":
        kind = "water"
    elif "building" in tags:
        kind = "building"
    elif tags.get("natural") in ("wood", "scrub"):
        kind = "wood"
    elif tags.get("landuse") == "forest":
        kind = "forest"
    elif tags.get("leisure") in ("park", "garden", "playground"):
        kind = "park"
    else:
        kind = tags.get("landuse", tags.get("natural", "grass"))

    is_area = (
        coordinates[0] == coordinates[-1]
        and len(coordinates) >= 4
        and "highway" not in tags
        and "waterway" not in tags
    )
    geometry = (
        {"type": "Polygon", "coordinates": [coordinates]}
        if is_area else
        {"type": "LineString", "coordinates": coordinates}
    )
    properties = {"kind": kind}
    if tags.get("name"):
        properties["name"] = tags["name"]
    return {
        "type": "Feature",
        "id": way.get("id"),
        "geometry": geometry,
        "properties": properties,
    }

def main():
    source = fetch_osm()
    features = [
        feature
        for item in source["elements"]
        if item.get("type") == "way"
        for feature in [make_feature(item)]
        if feature is not None
    ]
    if len(features) < 100:
        raise RuntimeError(
            f"Za mało danych OSM ({len(features)} obiektów). Nie publikuję pustej mapy."
        )

    result = {
        "type": "FeatureCollection",
        "name": "OpenStreetMap — gmina Rędziny",
        "bbox": [WEST, SOUTH, EAST, NORTH],
        "features": features,
    }
    destination = Path("offline-map.geojson")
    temporary = destination.with_suffix(".geojson.tmp")
    temporary.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    if temporary.stat().st_size < 10_000:
        temporary.unlink(missing_ok=True)
        raise RuntimeError("Plik mapy jest podejrzanie mały — przerwano publikację.")
    temporary.replace(destination)
    print(
        f"Zapisano {len(features)} obiektów OSM, "
        f"{destination.stat().st_size / 1024 / 1024:.2f} MiB",
        flush=True,
    )

if __name__ == "__main__":
    main()
