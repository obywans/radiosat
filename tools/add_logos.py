"""Gives a logo to the stations without one, from the directory: it must load as a picture and must not set cookies.

Usage: add_logos.py <radio-browser.json>
"""
import concurrent.futures, glob, http.cookiejar, json, sys, urllib.parse, urllib.request

FOREIGN = "facebook.com fbcdn.net fbsbx.com twimg.com gstatic.com google.com googleusercontent.com googleapis.com ui-avatars.com tunein.com mytuner.mobi onlineradiobox.com mzstatic.com yimg.com bing.com bing.net duckduckgo.com instagram.com cdninstagram.com".split()


def allowed(url):
    try:
        parts = urllib.parse.urlparse(url)
    except ValueError:
        return False
    host = parts.hostname or ""
    return parts.scheme == "https" and not any(host == one or host.endswith("." + one) for one in FOREIGN)


def check(url):
    jar = http.cookiejar.CookieJar(http.cookiejar.DefaultCookiePolicy(strict_domain=False))
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    try:
        with opener.open(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Accept": "image/*"}), timeout=10) as response:
            kind = response.headers.get("Content-Type", "").lower()
            start = response.read(64)
            secure = response.geturl().startswith("https://")
            cookie = bool(response.headers.get_all("Set-Cookie")) or len(jar) > 0
    except Exception:
        return False
    picture = kind.startswith("image/") or start[:4] in (b"\x89PNG", b"RIFF", b"GIF8") or start[:2] == b"\xff\xd8"
    return bool(start) and secure and picture and not cookie


favicons = {one["stationuuid"]: one["favicon"] for one in json.load(open(sys.argv[1]))}
pages = {path: json.load(open(path)) for path in glob.glob("public/data/c/*.json")}
wanted = {favicons.get(row[0], "") for rows in pages.values() for row in rows if not row[3]}
wanted = sorted(url for url in wanted if allowed(url))
print(len(wanted), "logos to try", flush=True)
with concurrent.futures.ThreadPoolExecutor(64) as pool:
    good = {url for url, ok in zip(wanted, pool.map(check, wanted)) if ok}
count = 0
for path, rows in pages.items():
    changed = False
    for row in rows:
        if not row[3] and favicons.get(row[0], "") in good:
            row[3], changed = favicons[row[0]], True
            count += 1
    if changed:
        with open(path, "w") as file:
            json.dump(rows, file, ensure_ascii=False, separators=(",", ":"))
print(len(good), "good logos,", count, "stations with a new logo", flush=True)
