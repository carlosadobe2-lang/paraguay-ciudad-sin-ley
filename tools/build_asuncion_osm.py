#!/usr/bin/env python3
"""Build a compact, reproducible OSM building layer for the playable Asuncion district."""
import json, math, urllib.request
from pathlib import Path

BASE = "https://geodata.paragu-ai.com/data/buildings_asuncion.geojson"
CENTER_LON, CENTER_LAT = -57.6359, -25.2867
LAT_PAD, LON_PAD = 0.00265, 0.00305  # aprox. 295 x 305 m: coincide con el mundo jugable de 650 m
OUT = Path("data/asuncion-center.geojson")

req = urllib.request.Request(BASE, headers={"User-Agent": "ParaguayCiudadSinLey/1.0 (game asset build)"})
with urllib.request.urlopen(req, timeout=120) as response:
    source = json.load(response)

def in_bounds(ring):
    return any(CENTER_LON-LON_PAD <= p[0] <= CENTER_LON+LON_PAD and CENTER_LAT-LAT_PAD <= p[1] <= CENTER_LAT+LAT_PAD for p in ring)

features=[]
for feature in source.get("features", []):
    geom=feature.get("geometry") or {}
    typ=geom.get("type")
    coords=geom.get("coordinates") or []
    polygons = coords if typ == "MultiPolygon" else [coords] if typ == "Polygon" else []
    if not any(poly and in_bounds(poly[0]) for poly in polygons):
        continue
    props=feature.get("properties") or {}
    try: levels=float(props.get("building:levels") or props.get("levels") or 2)
    except (TypeError, ValueError): levels=2
    try: height=float(props.get("height") or levels*3.1)
    except (TypeError, ValueError): height=levels*3.1
    props_out={"height": max(2.8,min(height,42.0)), "levels": max(1,min(levels,14)), "kind": str(props.get("building") or "yes")}
    features.append({"type":"Feature","geometry":geom,"properties":props_out})

OUT.parent.mkdir(parents=True,exist_ok=True)
OUT.write_text(json.dumps({"type":"FeatureCollection","features":features},separators=(",",":")))
print(f"Built {OUT}: {len(features)} OSM building footprints")
if len(features) < 20:
    raise SystemExit("Too few buildings in center bounds; refusing to publish an empty/incorrect district.")
