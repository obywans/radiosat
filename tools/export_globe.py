"""Writes public/data/globe.json: the Earth at night made of real cities, and where each station is.

Usage: export_globe.py <Catalog.sqlite> <data folder>
Places: GeoNames, CC BY 4.0.
"""
import glob, json, math, sqlite3, sys

database, data = sys.argv[1:]
CELL = 1.3  # degrees: one light, the largest city, for each cell

db = sqlite3.connect(f"file:{database}?mode=ro", uri=True)
places = db.execute("SELECT name, country, latitude, longitude, population FROM places ORDER BY population DESC").fetchall()

cells, sums, cities = {}, {}, {}
for name, country, latitude, longitude, population in places:
    cells.setdefault((round(latitude / CELL), round(longitude * math.cos(math.radians(latitude)) / CELL)), (latitude, longitude, population))
    cities.setdefault((country, name), (latitude, longitude))
    # Weighted centre of the country, on the sphere.
    weight, phi, lam = math.sqrt(population), math.radians(latitude), math.radians(longitude)
    total = sums.setdefault(country, [0, 0, 0])
    total[0] += weight * math.cos(phi) * math.cos(lam)
    total[1] += weight * math.cos(phi) * math.sin(lam)
    total[2] += weight * math.sin(phi)

lights = []
for latitude, longitude, population in cells.values():
    lights += [round(latitude * 10), round(longitude * 10), 3 if population > 1_000_000 else 2 if population > 150_000 else 1]

used, wanted = set(), {}
for path in glob.glob(f"{data}/c/*.json"):
    country = path.rsplit("/", 1)[1].split("-")[0]
    used.add(country)
    for station in json.load(open(path)):
        point = station[6] and cities.get((country, station[6]))
        if point:
            wanted[f"{country}|{station[6]}"] = [round(point[0], 2), round(point[1], 2)]

centres = {}
for country, (x, y, z) in sums.items():
    if country in used:
        centres[country] = [round(math.degrees(math.atan2(z, math.hypot(x, y))), 1), round(math.degrees(math.atan2(y, x)), 1)]

json.dump(dict(lights=lights, countries=centres, cities=wanted), open(f"{data}/globe.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(lights) // 3, "lights,", len(centres), "countries,", len(wanted), "cities; without centre:", sorted(used - set(centres)))
