"""Adds to one country the stations of Radio Browser that sounded in WebKit (tools/validate.sh).

Usage: add_country.py <code> <radio-browser.json> <results.json>
Streams of one station with another quality keep their own entry, with the bitrate in the name.
"""
import collections, json, re, sys

code, source, results = sys.argv[1:]
DATA = "public/data"
CATEGORIES = "news sports pop rock electronic latin flamenco classical jazz oldies urban chill culture religion".split()
ALIASES = {"hits": "pop", "talk": "news", "80s": "oldies", "90s": "oldies", "dance": "electronic", "classic rock": "rock", "indie": "rock"}
VAGUE = {"misc", "radio", "music", "general", "fm", "am", "live", "online", "various", "entertainment"}

norm = lambda name: re.sub(r"\W", "", name.lower())
secure = lambda url: "https:" + url[5:] if url.startswith("http:") else url
passed = {key for key, value in json.load(open(results)).items() if value == "ok"}
index = json.load(open(f"{DATA}/index.json"))
size, places, languages = index["pageSize"], index["places"], index["languages"]


def place(values, value):
    if value not in values:
        values.append(value)
    return values.index(value)


def read(page):
    return json.load(open(f"{DATA}/c/{code}-{page}.json"))


def dump(path, value):
    with open(f"{DATA}/{path}", "w") as file:
        json.dump(value, file, ensure_ascii=False, separators=(",", ":"))


rows = index["countries"][code]
stations = [row for page in range((len(rows) + size - 1) // size) for row in read(page)]
before = len(stations)
for one in sorted(json.load(open(source)), key=lambda s: -s["clickcount"]):
    if one["stationuuid"] not in passed:
        continue
    tags = [tag for tag in one["tags"].lower().split(",") if tag and tag not in VAGUE][:5]
    categories = sum({1 << CATEGORIES.index(ALIASES.get(tag, tag)) for tag in tags if ALIASES.get(tag, tag) in CATEGORIES})
    name = " ".join(one["name"].split())[:80]
    region, language = one["state"].strip(), one["language"].split(",")[0].strip()
    rows.append([name, place(places, region), 0, place(languages, language), " ".join(tags), categories, one["clickcount"]])
    stations.append([one["stationuuid"], name, secure(one["url_resolved"] or one["url"]), "", secure(one["homepage"]), region, "",
                     language, ",".join(tags), categories, one["codec"], one["bitrate"]])

qualities = collections.defaultdict(set)
for station in stations:
    qualities[norm(station[1])].add(station[11])
for row, station in zip(rows, stations):
    if len(qualities[norm(station[1])] - {0}) > 1 and station[11] and "kbps" not in station[1]:
        row[0] = station[1] = f"{station[1]} · {station[11]} kbps"

for start in range(0, len(stations), size):
    dump(f"c/{code}-{start // size}.json", stations[start:start + size])
dump("index.json", index)
home = json.load(open(f"{DATA}/home.json"))
home["count"] += len(stations) - before
dump("home.json", home)
print(before, "->", len(stations))
