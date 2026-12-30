"""Writes the static catalogue of the app: only stations that sounded in WebKit through https.

Usage: export_catalog.py <Catalog.sqlite> <curated_spain.json> <out folder> <good_logos.json> <results.json>...
The database comes from the native project (Tools/build_catalog.sh); the results, from tools/validate.sh and tools/check_logos.py.
"""
import collections, datetime, json, os, shutil, sqlite3, sys

PAGE = 100
CATEGORIES = "news sports pop rock electronic latin flamenco classical jazz oldies urban chill culture religion".split()
VAGUE = {"misc", "radio", "music", "general", "fm", "am", "live", "online", "español", "spanish", "hd", "various", "entretenimiento", "entertainment"}
ALIASES = {"hits": "pop", "talk": "news", "80s": "oldies", "90s": "oldies", "dance": "electronic", "classic rock": "rock", "indie": "rock", "copla": "flamenco"}
EUROPE = set("AD AL AT AX BA BE BG BY CH CY CZ DE DK EE FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK".split())
database, curated, out, logos, *results = sys.argv[1:]
good_logos = set(json.load(open(logos)))

# Stations that stopped after the validation.
excluded = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "excluded.json")))

passed = set()
for path in results:
    passed |= {key for key, value in json.load(open(path)).items() if value == "ok"}


def secure(url):
    return "https:" + url[5:] if url.startswith("http:") else url


db = sqlite3.connect(f"file:{database}?mode=ro", uri=True)
db.row_factory = sqlite3.Row
stations = {}
for row in db.execute("SELECT * FROM stations ORDER BY popularity DESC, name"):
    if row["id"] in passed and row["id"] not in excluded and row["country"]:
        tags = [tag for tag in row["tags"].split(",") if tag and tag not in VAGUE]
        stations[row["id"]] = dict(
            id=row["id"], name=" ".join(row["name"].split())[:80], url=secure(row["url"]), logo=row["logo"] if row["logo"] in good_logos else "",
            home=row["homepage"], country=row["country"], region=row["region"], city=row["city"], language=row["language"], tags=tags[:5],
            categories=row["categories"], codec=row["codec"], bitrate=row["bitrate"], popularity=row["popularity"], featured=row["featured"])

networks = []
for network in json.load(open(curated))["networks"]:
    # Some networks have no record in the directory.
    network["id"] = network["id"] or "network-" + "-".join(network["name"].lower().split())
    base = stations.get(network["id"])
    if "cur:" + network["name"] in passed:
        row = db.execute("SELECT * FROM stations WHERE id = ?", (network["id"],)).fetchone()
        base = base or dict(id=network["id"], logo=row["logo"] if row and row["logo"] in good_logos else "", country="ES", region=network["region"], city="", language="spanish", tags=[],
                            categories=sum({1 << CATEGORIES.index(ALIASES.get(one, one)) for one in network["categories"] if ALIASES.get(one, one) in CATEGORIES}), popularity=row["popularity"] if row else 100, codec="", bitrate=0)
        base.update(name=network["name"], url=secure(network["stream"]), home=network["homepage"], logo=network.get("logo") or base["logo"])
        stations[base["id"]] = base
    if base:
        networks.append(base)
    else:
        print("without secure address:", network["name"])

groups = collections.defaultdict(list)
for station in sorted(stations.values(), key=lambda s: -s["popularity"]):
    groups[station["country"]].append(station)

shutil.rmtree(out, ignore_errors=True)
os.makedirs(f"{out}/c")


def dump(path, value):
    with open(f"{out}/{path}", "w") as file:
        json.dump(value, file, ensure_ascii=False, separators=(",", ":"))


places, languages = {"": 0}, {"": 0}
index = {}
for country, group in sorted(groups.items()):
    index[country] = [[s["name"], places.setdefault(s["region"], len(places)), places.setdefault(s["city"], len(places)),
                       languages.setdefault(s["language"], len(languages)), " ".join(s["tags"]), s["categories"], s["popularity"]] for s in group]
    for start in range(0, len(group), PAGE):
        dump(f"c/{country}-{start // PAGE}.json", [[s["id"], s["name"], s["url"], s["logo"], s["home"], s["region"], s["city"], s["language"],
                                                    ",".join(s["tags"]), s["categories"], s["codec"], s["bitrate"]] for s in group[start:start + PAGE]])
dump("index.json", dict(pageSize=PAGE, places=list(places), languages=list(languages), countries=index))


def shelf(countries, each, limit):
    chosen = [s for c in countries for s in groups[c][:each]]
    return sorted(chosen, key=lambda s: -s["popularity"])[:limit]


def full(items):
    return [{key: value for key, value in s.items() if key not in ("popularity", "featured")} for s in items]


dump("home.json", dict(built=datetime.date.today().isoformat(), count=len(stations), networks=full(networks),
                       europe=full(shelf([c for c in groups if c in EUROPE], 2, 24)), world=full(shelf([c for c in groups if c not in EUROPE and c != "ES"], 1, 24))))
print(len(stations), "stations,", len(groups), "countries,", len(groups["ES"]), "in Spain,", len(networks), "networks")
