"""Finds the official picture of each curated network on the broadcaster's own site.

Usage: find_logos.py <curated_spain.json>
It overwrites "logo": look at the result, because some sites publish the icon of another brand (RAC1, Radio Euskadi).
Accepts only pictures of 96 points or more that load through https and set no cookies. Writes them in the same file as "logo".
"""
import concurrent.futures, http.cookiejar, json, re, struct, sys, urllib.parse, urllib.request

AGENT = {"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/27.3 Mobile/15E148 Safari/604.1"}


def get(url, limit):
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    with opener.open(urllib.request.Request(url, headers=AGENT), timeout=15) as answer:
        return answer.read(limit), answer.geturl(), bool(answer.headers.get_all("Set-Cookie")) or len(jar) > 0


def size(data):
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        at = 2
        while at < len(data) - 9:
            if data[at] != 0xFF:
                return 0, 0
            if data[at + 1] in (0xC0, 0xC1, 0xC2):
                height, width = struct.unpack(">HH", data[at + 5:at + 9])
                return width, height
            at += 2 + struct.unpack(">H", data[at + 2:at + 4])[0]
    return 0, 0


def find(network):
    home, found = network["homepage"], []
    try:
        page, base, _ = get(home, 600_000)
        for tag in re.findall(r"<link[^>]+>", page.decode("utf-8", "replace"), re.I):
            rel, link = re.search(r"rel=[\"']?([^\"'>]+)", tag, re.I), re.search(r"href=[\"']?([^\"' >]+)", tag, re.I)
            if rel and link and "icon" in rel[1].lower():
                found.append(urllib.parse.urljoin(base, link[1].replace("&amp;", "&")))
    except Exception as error:
        print(network["name"], "page:", error)
        base = home
    found += [urllib.parse.urljoin(base, path) for path in ("/apple-touch-icon.png", "/apple-touch-icon-precomposed.png")]
    good = []
    for url in dict.fromkeys(found):
        try:
            data, final, cookie = get(url, 300_000)
            width, height = size(data)
            if not cookie and url.startswith("https://") and final.startswith("https://") and min(width, height) >= 96 and max(width, height) <= 1.3 * min(width, height):
                good.append((min(width, 512), url, width))
        except Exception:
            pass
    return network["name"], max(good, default=None)


path = sys.argv[1]
document = json.load(open(path))
with concurrent.futures.ThreadPoolExecutor(12) as pool:
    results = dict(pool.map(find, document["networks"]))
for network in document["networks"]:
    if results[network["name"]]:
        network["logo"] = results[network["name"]][1]
    print(network["name"], "|", results[network["name"]])
json.dump(document, open(path, "w"), ensure_ascii=False, indent=1)
