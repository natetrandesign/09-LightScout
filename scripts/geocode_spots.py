#!/usr/bin/env python3
"""Geocode named spots from the portrait location guide. Skips unnamed clusters."""

import json
import subprocess
import time
import urllib.parse

QUERIES = [
    ("santana-row", "Santana Row", "San Jose", "Architectural streets, warm light.", "Santana Row, San Jose, California"),
    ("rose-garden", "Municipal Rose Garden", "San Jose", "Roses peak late April through June.", "Municipal Rose Garden, San Jose, California"),
    ("flamingo", "Flamingo Motel", "San Jose", "Retro motel, vintage color.", "Flamingo Motel, San Jose, California"),
    ("friendship-garden", "Japanese Friendship Garden", "San Jose", "Koi pond, pagoda, manicured garden.", "Japanese Friendship Garden, San Jose"),
    ("palm-haven", "Palm Haven Park", "San Jose", "Park.", "Palm Haven Park, San Jose, California"),
    ("mayfair", "Mayfair Park", "San Jose", "Skatepark in the park. Concrete, graphic.", "Mayfair Park, San Jose, California"),
    ("communications-hill", "Communications Hill", "San Jose", "Hilltop, city views.", "Communications Hill, San Jose, California"),
    ("alviso", "Alviso Marina", "Alviso", "Flat, open water, golden light.", "Alviso Marina County Park, San Jose, California"),
    ("mary-ave", "Mary Avenue Bridge", "Sunnyvale", "Pedestrian bridge, leading lines.", "Mary Avenue Bridge, Sunnyvale, California"),
    ("sunnyvale-central", "Central Park", "Sunnyvale", "City park, at the community center on Remington.", "Sunnyvale Community Center, East Remington Drive, Sunnyvale, California"),
    ("baylands", "Sunnyvale Baylands", "Sunnyvale", "Bay wetlands.", "Sunnyvale Baylands Park, California"),
    ("ullistac", "Ulistac Natural Area", "Santa Clara", "Wetlands.", "Ulistac Natural Area, Santa Clara, California"),
    ("hakone", "Hakone Gardens", "Saratoga", "Manicured garden and architecture.", "Hakone Gardens, Saratoga, California"),
    ("montalvo", "Villa Montalvo", "Saratoga", "Villa and sculpture garden.", "Villa Montalvo, Saratoga, California"),
    ("vasona", "Vasona Lake", "Los Gatos", "Lake, trees, open lawn.", "Vasona Lake County Park, Los Gatos, California"),
    ("almaden-lake", "Almaden Lake", "San Jose", "Lake.", "Almaden Lake Park, San Jose, California"),
    ("almaden-winery", "Almaden Winery Park", "San Jose", "Historic park.", "Almaden Winery Park, San Jose, California"),
    ("guadalupe", "Guadalupe Oak Grove", "San Jose", "Oaks and dappled shade.", "Guadalupe Oak Grove Park, San Jose, California"),
    ("hellyer", "Hellyer County Park", "San Jose", "River trail.", "Hellyer County Park, San Jose, California"),
    ("montgomery", "Montgomery Hill", "San Jose", "Hilltop views.", "Montgomery Hill Park, San Jose, California"),
    ("la-colina", "La Colina Park", "San Jose", "Park.", "La Colina Park, San Jose, California"),
    ("arastradero", "Arastradero Preserve", "Palo Alto", "Open trails.", "Pearson-Arastradero Preserve, Palo Alto, California"),
    ("windy-hill", "Windy Hill", "Portola Valley", "Open hills.", "Windy Hill Open Space Preserve, California"),
    ("higuera", "José Higuera Adobe", "Milpitas", "Historic park.", "Higuera Adobe Park, Milpitas, California"),
    ("sierra-vista", "Sierra Vista", "San Jose", "High ground, open west.", "Sierra Vista Open Space Preserve, San Jose, California"),
    ("coyote-hills", "Coyote Hills", "Fremont", "Flat bay wetlands.", "Coyote Hills Regional Park, Fremont, California"),
    ("don-edwards", "Don Edwards Refuge", "Fremont", "Flat open water.", "Don Edwards San Francisco Bay National Wildlife Refuge, California"),
    ("ardenwood", "Ardenwood Farm", "Fremont", "Pastoral fields.", "Ardenwood Historic Farm, Fremont, California"),
    ("lake-elizabeth", "Lake Elizabeth", "Fremont", "City lake.", "Lake Elizabeth, Fremont, California"),
    ("niles", "Niles Canyon Railway", "Fremont", "Canyon and tracks. Pin is the Pleasanton end.", "Niles Canyon Railway, Sunol, California"),
    ("chabot", "Lake Chabot", "Castro Valley", "Lake and marina.", "Lake Chabot Marina, Castro Valley, California"),
    ("merritt", "Lake Merritt", "Oakland", "City lake.", "Lake Merritt, Oakland, California"),
    ("oakland-temple", "Oakland Temple", "Oakland", "Landmark architecture.", "Oakland California Temple, California"),
    ("shinn", "Shinn Park", "Fremont", "Historic arboretum.", "Shinn Historical Park, Fremont, California"),
    ("heather-farm", "Heather Farm", "Walnut Creek", "Botanical garden.", "Heather Farm Park, Walnut Creek, California"),
    ("shoreline", "Shoreline Lake", "Mountain View", "Open water by the bay.", "Shoreline Park, Mountain View, California"),
    ("rodin", "Rodin Sculpture Garden", "Stanford", "Campus sculpture garden.", "Rodin Sculpture Garden, Stanford, California"),
    ("gamble", "Gamble Garden", "Palo Alto", "Formal garden.", "Elizabeth F. Gamble Garden, Palo Alto, California"),
    ("allied-arts", "Allied Arts Guild", "Menlo Park", "Courtyard and architecture.", "Allied Arts Guild, Menlo Park, California"),
    ("bedwell", "Bedwell Bayfront", "Menlo Park", "Bay wetlands.", "Bedwell Bayfront Park, Menlo Park, California"),
    ("filoli", "Filoli", "Woodside", "Formal garden and estate.", "Filoli, Woodside, California"),
    ("redwood-grove", "Redwood Grove", "Los Altos", "Small redwood grove.", "Redwood Grove Nature Preserve, Los Altos, California"),
    ("leo-ryan", "Leo J. Ryan Park", "Foster City", "Bay waterfront.", "Leo J Ryan Memorial Park, Foster City, California"),
    ("san-mateo-central", "Central Park", "San Mateo", "Park and garden.", "San Mateo Central Park, San Mateo, California"),
    ("martins", "Martins Beach", "Half Moon Bay", "Rocky beach.", "Martins Beach, California"),
    ("san-gregorio", "San Gregorio Beach", "San Gregorio", "State beach.", "San Gregorio State Beach, California"),
    ("pescadero", "Pescadero Beach", "Pescadero", "State beach.", "Pescadero State Beach, California"),
    ("pigeon-point", "Pigeon Point", "Pescadero", "Lighthouse on the coast.", "Pigeon Point Lighthouse, California"),
    ("big-basin", "Big Basin", "Boulder Creek", "Old-growth redwoods.", "Big Basin Redwoods State Park, California"),
    ("dutch-windmill", "Dutch Windmill", "San Francisco", "Golden Gate Park.", "Dutch Windmill, San Francisco, California"),
    ("fort-funston", "Fort Funston", "San Francisco", "Coastal bluffs and dunes.", "Fort Funston, San Francisco, California"),
    ("mori", "Mori Point", "Pacifica", "Coastal bluff.", "Mori Point, Pacifica, California"),
    ("battery-spencer", "Battery Spencer", "Marin Headlands", "Overlook toward the bridge.", "Battery Spencer"),
    ("battery-mendell", "Battery Mendell", "Marin Headlands", "Historic battery.", "Battery Mendell, Marin County, California"),
    ("pinole", "Point Pinole", "Richmond", "Bay shoreline.", "Point Pinole Regional Shoreline, California"),
    ("civic-center", "Marin Civic Center", "San Rafael", "Frank Lloyd Wright.", "Marin County Civic Center, San Rafael, California"),
    ("point-reyes", "Point Reyes", "Point Reyes", "Open coast.", "Point Reyes Lighthouse, California"),
    ("shark-fin", "Shark Fin Cove", "Davenport", "Coastal rock cove.", "Shark Fin Cove, Davenport, California"),
    ("marina-beach", "Marina State Beach", "Marina", "Beach and dunes.", "Marina State Beach, California"),
    ("lovers-point", "Lovers Point", "Pacific Grove", "Rocks and ocean.", "Lovers Point, Pacific Grove, California"),
    ("bowdoin", "Bowdoin St", "Palo Alto", "Foliage street.", "Bowdoin Street, Palo Alto, California"),
    ("pitman", "Pitman Ave", "Palo Alto", "Foliage street.", "Pitman Avenue, Palo Alto, California"),
    ("greenwood", "Greenwood Ave", "Palo Alto", "Foliage street.", "Greenwood Avenue, Palo Alto, California"),
    ("louis", "Louis Rd", "Palo Alto", "Foliage street.", "Louis Road, Palo Alto, California"),
    ("middlefield", "Middlefield Rd", "Palo Alto", "Foliage street.", "Middlefield Road, Palo Alto, California"),
    ("state-st", "State St", "Los Altos", "Foliage street.", "State Street, Los Altos, California"),
    ("gretel", "Gretel Ln", "Mountain View", "Foliage street.", "Gretel Lane, Mountain View, California"),
    ("politzer", "Politzer Dr", "Menlo Park", "Foliage street.", "Politzer Drive, Menlo Park, California"),
    ("cotton", "Cotton St", "Menlo Park", "Foliage street.", "Cotton Street, Menlo Park, California"),
    ("hillview", "Hillview Dr", "Menlo Park", "Foliage street.", "Hillview Drive, Menlo Park, California"),
    ("virginia", "Virginia Ave", "Redwood City", "Foliage street.", "Virginia Avenue, Redwood City, California"),
    ("canada", "Cañada Rd", "Woodside", "Foliage street, Filoli.", "Canada Road, Woodside, California"),
    ("yolo", "Yolo Bypass", "Davis", "Wetland ponds, open west sky.", "Yolo Bypass Wildlife Area, Davis, California"),
    ("sugar-mill", "Old Sugar Mill", "Clarksburg", "Brick refinery and farmland.", "Old Sugar Mill, Clarksburg, California"),
    ("sutters", "Sutter's Landing", "Sacramento", "River mural and skatepark.", "Sutter's Landing Regional Park, Sacramento, California"),
    ("folsom", "Folsom Powerhouse", "Folsom", "Arch bridge and powerhouse.", "Folsom Powerhouse State Historic Park, California"),
    ("ucd-arboretum", "UC Davis Arboretum", "Davis", "Pin is Shields Grove, inside the arboretum.", "Shields Grove Arboretum, Davis, California"),
    ("wpa", "WPA Rock Garden", "Sacramento", "Stone arches and a pond.", "WPA Rock Garden, Sacramento, California"),
]

def fetch(query):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode({
        "format": "json",
        "limit": 1,
        "addressdetails": 1,
        "q": query,
    })
    raw = subprocess.check_output(
        ["curl", "-sS", "-A", "LightScout/0.1 (personal photography scout)", url],
        timeout=25,
    )
    data = json.loads(raw.decode() or "[]")
    if data:
        hit = data[0]
        address = hit.get("address") or {}
        state = address.get("state", "")
        if address.get("country_code") == "us" and "California" in state:
            return float(hit["lat"]), float(hit["lon"])
    photon_url = "https://photon.komoot.io/api/?" + urllib.parse.urlencode({
        "limit": 5,
        "lat": 37.4,
        "lon": -122.0,
        "q": query,
    })
    raw = subprocess.check_output(
        ["curl", "-sS", "-A", "LightScout/0.1 (personal photography scout)", photon_url],
        timeout=25,
    )
    features = json.loads(raw.decode() or "{}").get("features") or []
    for feature in features:
        props = feature.get("properties") or {}
        if props.get("state") != "California":
            continue
        lon, lat = feature["geometry"]["coordinates"]
        return float(lat), float(lon)
    return None

spots = []
misses = []
for item in QUERIES:
    sid, name, area, note, query = item
    try:
        found = fetch(query)
    except Exception as error:
        found = None
        misses.append(f"{name}: {error}")
    if not found:
        misses.append(name)
    else:
        lat, lon = found
        spots.append({
            "id": sid,
            "name": name,
            "area": area,
            "note": note,
            "lat": round(lat, 6),
            "lon": round(lon, 6),
        })
        print(f"ok {name} {lat:.5f},{lon:.5f}", flush=True)
    time.sleep(1.1)

out = "export const SPOTS = " + json.dumps(spots, indent=2) + ";\n"
path = "/Users/natha/Developer/light-scout/src/spots.js"
with open(path, "w") as handle:
    handle.write(out)
print(f"WROTE {len(spots)} MISSES {len(misses)}")
print("MISSES", ", ".join(misses))
