#!/usr/bin/env python3
"""Build a compact, locally bundled OSM GeoJSON basemap for Rędziny."""
import json, os, sys, time, urllib.request, urllib.parse
from pathlib import Path

BBOX = (50.82, 19.17, 50.93, 19.30)  # south, west, north, east
QUERY = f"""[out:json][timeout:180];
(
 way["highway"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["building"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["landuse"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["natural"~"water|wood|scrub|grassland"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["waterway"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
 way["leisure"~"park|garden|playground"]({BBOX[0]},{BBOX[1]},{BBOX[2]},{BBOX[3]});
);
out body geom;"""
ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"]

def fetch():
    data = urllib.parse.urlencode({"data": QUERY}).encode()
    for endpoint in ENDPOINTS:
        try:
            req = urllib.request.Request(endpoint, data=data, headers={"User-Agent":"NaszeRedzinyOfflineMap/1.0 contact: fundacja.foks@gmail.com"})
            with urllib.request.urlopen(req, timeout=240) as r:
                return json.load(r)
        except Exception as exc:
            print(f"Overpass {endpoint} failed: {exc}", flush=True)
            time.sleep(3)
    raise RuntimeError("All Overpass endpoints failed")

def feature(way):
    tags = way.get("tags", {})
    geom = way.get("geometry", [])
    coords = [[p["lon"], p["lat"]] for p in geom if "lon" in p and "lat" in p]
    if len(coords) < 2:
        return None
    if "highway" in tags:
        kind = tags["highway"]
    elif "waterway" in tags:
        kind = "waterway"
    elif tags.get("natural") == "water" or "water" in tags or tags.get("landuse") in ("reservoir",):
        kind = "water"
    elif "building" in tags:
        kind = "building"
    elif tags.get("natural") in ("wood", "scrub"):
        kind = "wood"
    elif tags.get("landuse") in ("forest",):
        kind = "forest"
    elif tags.get("leisure") in ("park", "garden", "playground"):
        kind = "park"
    else:
        kind = tags.get("landuse", tags.get("natural", "grass"))
    polygon = coords[0] == coords[-1] and len(coords) >= 4 and kind not in ("waterway",) and "highway" not in tags
    geometry = {"type":"Polygon","coordinates":[coords]} if polygon else {"type":"LineString","coordinates":coords}
    props = {"kind":kind}
    if tags.get("name"): props["name"] = tags["name"]
    return {"type":"Feature","geometry":geometry,"properties":props}

def main():
    raw = fetch()
    features = [f for w in raw.get("elements", []) if w.get("type") == "way" for f in [feature(w)] if f]
    out = {"type":"FeatureCollection","name":"OpenStreetMap — gmina Rędziny","features":features}
    path = Path("offline-map.geojson")
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",",":")) + "\n", encoding="utf-8")
    print(f"Saved {len(features)} OSM features ({path.stat().st_size/1024/1024:.2f} MiB)")
    if len(features) < 100:
        raise SystemExit("OSM extract unexpectedly small; refusing to publish an incomplete map.")

if __name__ == "__main__":
    main()
