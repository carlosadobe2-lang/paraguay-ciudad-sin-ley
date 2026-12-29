#!/usr/bin/env python3
"""Build Asuncion centre GIS data: OSM road centerlines plus building footprints."""
import json
import math
import urllib.request
import urllib.parse
from pathlib import Path

CENTER_LON, CENTER_LAT = -57.6359, -25.2867
LAT_PAD, LON_PAD = 0.0029, 0.00325
OUT = Path("data/asuncion-center.geojson")
SOUTH, NORTH = CENTER_LAT - LAT_PAD, CENTER_LAT + LAT_PAD
WEST, EAST = CENTER_LON - LON_PAD, CENTER_LON + LON_PAD

def request_json(url, data=None):
    req = urllib.request.Request(url, data=data, headers={
        "User-Agent": "ParaguayCiudadSinLey/1.0 (OpenStreetMap GIS build)",
        "Content-Type": "application/x-www-form-urlencoded" if data else "application/json"
    })
    with urllib.request.urlopen(req, timeout=100) as response:
        return json.load(response)

# Overpass road geometry is the source of truth for street alignment.
query = f'[out:json][timeout:90];way["highway"]({SOUTH},{WEST},{NORTH},{EAST});out geom;'
roads = []
errors = []
for endpoint in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
    try:
        payload = request_json(endpoint, urllib.parse.urlencode({"data": query}).encode())
        for element in payload.get("elements", []):
            geometry = element.get("geometry") or []
            if len(geometry) < 2:
                continue
            coords = [[point["lon"], point["lat"]] for point in geometry]
            tags = element.get("tags") or {}
            roads.append({
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": coords},
                "properties": {
                    "kind": tags.get("highway", "residential"),
                    "name": tags.get("name", ""),
                    "lanes": tags.get("lanes", ""),
                    "surface": tags.get("surface", ""),
                    "oneway": tags.get("oneway", "")
                }
            })
        if roads:
            break
    except Exception as exc:
        errors.append(str(exc))

# Existing Paraguay building layer is retained as an optional enrichment.
buildings = []
try:
    source = request_json("https://geodata.paragu-ai.com/data/buildings_asuncion.geojson")
    for feature in source.get("features", []):
        geom = feature.get("geometry") or {}
        typ, coords = geom.get("type"), geom.get("coordinates") or []
        polygons = coords if typ == "MultiPolygon" else [coords] if typ == "Polygon" else []
        if not any(poly and any(WEST <= p[0] <= EAST and SOUTH <= p[1] <= NORTH for p in poly[0]) for poly in polygons):
            continue
        props = feature.get("properties") or {}
        try:
            levels = float(props.get("building:levels") or props.get("levels") or 2)
        except (TypeError, ValueError):
            levels = 2
        try:
            height = float(props.get("height") or levels * 3.1)
        except (TypeError, ValueError):
            height = levels * 3.1
        buildings.append({
            "type": "Feature", "geometry": geom,
            "properties": {"height": max(2.8, min(height, 42.0)),
                           "levels": max(1, min(levels, 14)),
                           "kind": str(props.get("building") or "yes")}
        })
except Exception as exc:
    errors.append("building layer: " + str(exc))

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps({
    "type": "FeatureCollection",
    "properties": {
        "source": "OpenStreetMap contributors / geodata.paragu-ai.com",
        "center": [CENTER_LON, CENTER_LAT],
        "roads_count": len(roads), "buildings_count": len(buildings),
        "warnings": errors
    },
    "features": roads + buildings
}, separators=(",", ":")))
print(f"GIS built: {len(roads)} OSM roads, {len(buildings)} building footprints -> {OUT}")
if not roads:
    print("WARNING: OSM roads unavailable; game will use its procedural road fallback.")
