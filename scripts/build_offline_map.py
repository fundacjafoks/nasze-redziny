#!/usr/bin/env python3
"""Build a compact, locally bundled OSM GeoJSON basemap for Rędziny."""
import json, os, sys, time, urllib.request, urllib.parse
from pathlib import Path

BBOX = (50.82, 19.16, 50.92, 19.28)  # south, west, north, east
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
ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]

def fetch():
    encoded = urllib.parse.urlencode({"data": QUERY})
    for attempt in range(3):
        for endpoint in ENDPOINTS:
            try:
                req = urllib.request.Request(
                    endpoint + "?" + encoded,
                    headers={"User-Agent":"NaszeRedzinyApp/1.0 (https://github.com/fundacjafoks/nasze-redziny; fundacja.foks@gmail.com)",
                             "Accept":"application/json"}
                )
                with urllib.request.urlopen(req, timeout=240) as r:
                    payload = json.load(r)
                    print(f"Downloaded OSM data from {endpoint}", flush=True)
                    return payload
            except Exception as exc:
                print(f"Overpass attempt {attempt+1}, {endpoint}: {exc}", flush=True)
        time.sleep(20 * (attempt + 1))
    raise RuntimeError("All Overpass endpoints failed")

