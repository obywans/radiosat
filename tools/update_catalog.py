"""Renews the catalogue of some countries from Radio Browser. Only streams that sound in WebKit enter.

Usage: update_catalog.py candidates <radio-browser.json> <group> <work folder>
       tools/validate.sh <probe> <work folder>/candidates.json <work folder>/results.json
       update_catalog.py apply <radio-browser.json> <group> <work folder>
A station already in the catalogue leaves only if its server does not answer, not if it refuses this network.
Of one station with several streams, only the one with the highest quality stays.
"""
import collections, concurrent.futures, datetime, glob, json, os, re, sys, urllib.error, urllib.parse, urllib.request

GROUPS = {
    "europe": "AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM UA VA XK",
    "asia-africa": "AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE "
                   "AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW",
}
CATEGORIES = "news sports pop rock electronic latin flamenco classical jazz oldies urban chill culture religion".split()
ALIASES = {"hits": "pop", "talk": "news", "80s": "oldies", "90s": "oldies", "dance": "electronic", "classic rock": "rock", "indie": "rock", "copla": "flamenco"}
VAGUE = {"misc", "radio", "music", "general", "fm", "am", "live", "online", "español", "spanish", "hd", "various", "entretenimiento", "entertainment"}
DATA = "public/data"

step, source, group, work = sys.argv[1:]
countries = GROUPS[group].split()
norm = lambda name: re.sub(r"\W", "", name.lower())
secure = lambda url: "https:" + url[5:] if url.startswith("http:") else url
index = json.load(open(f"{DATA}/index.json"))
size = index["pageSize"]
excluded = json.load(open("tools/excluded.json"))


def stations(code):
    count = len(index["countries"].get(code, []))
    return [row for page in range((count + size - 1) // size) for row in json.load(open(f"{DATA}/c/{code}-{page}.json"))]


def new_stations():
    """Directory entries that the catalogue does not have, most listened first."""
    have = {code: stations(code) for code in countries}
    ids = {row[0] for rows in have.values() for row in rows}
    urls = {row[2].rstrip("/") for rows in have.values() for row in rows}
    seen = {(code, norm(row[1].split(" · ")[0]), row[11]) for code, rows in have.items() for row in rows}
    for one in sorted(json.load(open(source)), key=lambda s: -s["clickcount"]):
        code, url = one["countrycode"], secure(one["url_resolved"] or one["url"])
        key = (code, norm(one["name"]), one["bitrate"])
        if code not in have or not url.startswith("https://") or not key[1] or key in seen:
            continue
        if url.rstrip("/") in urls or one["stationuuid"] in ids or one["stationuuid"] in excluded:
            continue
        urls.add(url.rstrip("/"))
        seen.add(key)
        yield one, url


if step == "candidates":
    items = [{"id": row[0], "url": row[2]} for code in countries for row in stations(code)]
    old = len(items)
    items += [{"id": one["stationuuid"], "url": url} for one, url in new_stations()]
    os.makedirs(work, exist_ok=True)
    json.dump(items, open(f"{work}/candidates.json", "w"))
    print(old, "in the catalogue,", len(items) - old, "new to try")
    sys.exit()

results = json.load(open(f"{work}/results.json"))


def gone(url):
    """True when there is no server or no stream. A refusal to this network (401, 403, 451) is not that."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=15) as answer:
            return not answer.read(1)
    except urllib.error.HTTPError as error:
        return error.code not in (401, 403, 429, 451)
    except Exception:
        return True


silent = [row for code in countries for row in stations(code) if results.get(row[0]) != "ok"]
with concurrent.futures.ThreadPoolExecutor(32) as pool:
    dead = {row[0] for row, is_gone in zip(silent, pool.map(gone, [row[2] for row in silent])) if is_gone}

places, languages = index["places"], index["languages"]
numbers = [{value: position for position, value in enumerate(values)} for values in (places, languages)]


def number(kind, value):
    values = (places, languages)[kind]
    if value not in numbers[kind]:
        numbers[kind][value] = len(values)
        values.append(value)
    return numbers[kind][value]


added = collections.defaultdict(list)
for one, url in new_stations():
    if results.get(one["stationuuid"]) == "ok":
        tags = [tag for tag in one["tags"].lower().split(",") if tag and tag not in VAGUE][:5]
        categories = sum({1 << CATEGORIES.index(ALIASES.get(tag, tag)) for tag in tags if ALIASES.get(tag, tag) in CATEGORIES})
        region, language = one["state"].strip()[:60], one["language"].split(",")[0].strip()
        row = [one["stationuuid"], " ".join(one["name"].split())[:80], url, "", secure(one["homepage"]), region, "", language,
               ",".join(tags), categories, one["codec"], one["bitrate"]]
        added[one["countrycode"]].append((row, one["clickcount"]))

def best_quality(kept):
    """One entry for each station: its highest bitrate up to 320, which mobile networks can carry."""
    best = {}
    for position, (row, fact) in enumerate(kept):
        key = (norm(row[1].split(" · ")[0]), urllib.parse.urlparse(row[4]).netloc.removeprefix("www."))
        score = row[11] if row[11] <= 320 else 1
        if key not in best or score > best[key][0]:
            best[key] = (score, position, row, fact)
    for _, _, row, fact in best.values():
        row[1] = fact[0] = re.sub(r" · \d+ kbps$", "", row[1])
    return [(row, fact) for _, _, row, fact in sorted(best.values(), key=lambda entry: entry[1])]


total_new = total_dead = total_lower = 0
for code in countries:
    old = stations(code)
    facts = index["countries"].get(code, [])
    kept = [(row, fact) for row, fact in zip(old, facts) if row[0] not in dead]
    total_dead += len(old) - len(kept)
    total_new += len(added[code])
    for row, popularity in added[code]:
        kept.append((row, [row[1], number(0, row[5]), 0, number(1, row[7]), row[8].replace(",", " "), row[9], popularity]))
    count = len(kept)
    kept = best_quality(kept)
    total_lower += count - len(kept)
    for path in glob.glob(f"{DATA}/c/{code}-*.json"):
        os.remove(path)
    if not kept:
        index["countries"].pop(code, None)
        continue
    index["countries"][code] = [fact for _, fact in kept]
    for start in range(0, len(kept), size):
        with open(f"{DATA}/c/{code}-{start // size}.json", "w") as file:
            json.dump([row for row, _ in kept[start:start + size]], file, ensure_ascii=False, separators=(",", ":"))

with open(f"{DATA}/index.json", "w") as file:
    json.dump(index, file, ensure_ascii=False, separators=(",", ":"))
home = json.load(open(f"{DATA}/home.json"))
home["count"] = sum(map(len, index["countries"].values()))
home["built"] = datetime.date.today().isoformat()
for shelf in ("europe", "world"):
    home[shelf] = [one for one in home[shelf] if one["id"] not in dead]
with open(f"{DATA}/home.json", "w") as file:
    json.dump(home, file, ensure_ascii=False, separators=(",", ":"))
print("added", total_new, "removed", total_dead, "lower quality", total_lower, "silent but kept", len(silent) - total_dead, "total", home["count"])
