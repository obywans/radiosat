"""Checks the logos of the catalogue: they must load as pictures and must not set cookies.

Usage: check_logos.py <Catalog.sqlite> <results.json>... <out.json>
"""
import concurrent.futures, http.cookiejar, json, sqlite3, sys, urllib.request

database, *results, out = sys.argv[1:]
passed = set()
for path in results:
    passed |= {key for key, value in json.load(open(path)).items() if value == "ok"}
db = sqlite3.connect(f"file:{database}?mode=ro", uri=True)
logos = sorted({logo for id, logo in db.execute("SELECT id, logo FROM stations WHERE logo LIKE 'https://%'") if id in passed})


def check(url):
    jar = http.cookiejar.CookieJar(http.cookiejar.DefaultCookiePolicy(strict_domain=False))
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "image/*"}), timeout=12) as response:
            kind = response.headers.get("Content-Type", "").lower()
            start = response.read(64)
            secure = response.geturl().startswith("https://")
            set_cookie = bool(response.headers.get_all("Set-Cookie")) or len(jar) > 0
    except Exception:
        return url, "no answer"
    if set_cookie:
        return url, "cookie"
    if not secure or not start or not (kind.startswith("image/") or start[:4] in (b"\x89PNG", b"RIFF", b"GIF8") or start[:2] == b"\xff\xd8"):
        return url, "not a picture"
    return url, "ok"


with concurrent.futures.ThreadPoolExecutor(80) as pool:
    states = dict(pool.map(check, logos))
json.dump(sorted(url for url, state in states.items() if state == "ok"), open(out, "w"))
print({state: list(states.values()).count(state) for state in set(states.values())})
