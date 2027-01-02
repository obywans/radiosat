"""Removes the stations whose stream has been gone for two checks in a row. Runs each week on GitHub.

Only a clear answer counts: the server says "not found" or "gone", refuses the connection or has no address.
A timeout or a refusal of this network does not count, because the check runs far from the listener.
"""
import concurrent.futures, datetime, glob, json, socket, sys, urllib.error, urllib.request

DATA, STATE = "public/data", "tools/silent.json"


def gone(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=15) as answer:
            answer.read(1)
        return False
    except urllib.error.HTTPError as error:
        return error.code in (404, 410)
    except urllib.error.URLError as error:
        return isinstance(error.reason, (socket.gaierror, ConnectionRefusedError))
    except Exception:
        return False


index = json.load(open(f"{DATA}/index.json"))
size = index["pageSize"]
rows = {code: [row for page in range((len(facts) + size - 1) // size) for row in json.load(open(f"{DATA}/c/{code}-{page}.json"))]
        for code, facts in index["countries"].items()}
streams = [(row[0], row[2]) for all_rows in rows.values() for row in all_rows]
with concurrent.futures.ThreadPoolExecutor(64) as pool:
    failed = {key for (key, _), is_gone in zip(streams, pool.map(gone, [url for _, url in streams])) if is_gone}
try:
    before = set(json.load(open(STATE)))
except FileNotFoundError:
    before = set()
remove = failed & before
print(len(streams), "checked,", len(failed), "gone now,", len(remove), "gone twice")
if len(failed) > len(streams) * 0.08:
    sys.exit("Too many at once: the check itself failed. Nothing changes.")
with open(STATE, "w") as file:
    json.dump(sorted(failed - remove), file)
if not remove:
    sys.exit()
for code, old in rows.items():
    kept = [(row, fact) for row, fact in zip(old, index["countries"][code]) if row[0] not in remove]
    if len(kept) == len(old):
        continue
    for path in glob.glob(f"{DATA}/c/{code}-*.json"):
        open(path, "w").write("[]")
    if not kept:
        del index["countries"][code]
        continue
    index["countries"][code] = [fact for _, fact in kept]
    for start in range(0, len(kept), size):
        with open(f"{DATA}/c/{code}-{start // size}.json", "w") as file:
            json.dump([row for row, _ in kept[start:start + size]], file, ensure_ascii=False, separators=(",", ":"))
home = json.load(open(f"{DATA}/home.json"))
home["count"] = sum(map(len, index["countries"].values()))
home["built"] = datetime.date.today().isoformat()
for shelf in ("europe", "world"):
    home[shelf] = [one for one in home[shelf] if one["id"] not in remove]
for name, data in (("index", index), ("home", home)):
    with open(f"{DATA}/{name}.json", "w") as file:
        json.dump(data, file, ensure_ascii=False, separators=(",", ":"))
