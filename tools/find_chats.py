"""Finds the WhatsApp, Telegram or web chat that each station shows on its own website.

Usage: find_chats.py   (writes public/data/chats.json: station id -> address)
"""
import collections, concurrent.futures, glob, html, json, re, socket, sys, urllib.parse, urllib.request

SKIP = "facebook.com instagram.com youtube.com twitter.com x.com tiktok.com wikipedia.org google.com".split()
LINK = re.compile(r"""href\s*=\s*["']([^"'<> ]{6,300})["']""", re.I)
socket.setdefaulttimeout(12)


def host(url):
    try:
        return (urllib.parse.urlparse(url).hostname or "").removeprefix("www.")
    except ValueError:
        return ""


def chat_of(page, base):
    """The best chat link of a page: WhatsApp, then Telegram, then a chat page of the same site."""
    found = {}
    for raw in LINK.findall(page):
        try:
            url = urllib.parse.urljoin(base, html.unescape(raw).strip())
            parts = urllib.parse.urlparse(url)
        except ValueError:
            continue
        name, path, query = host(url), parts.path, urllib.parse.parse_qs(parts.query)
        if name == "wa.me" and re.fullmatch(r"/(\+?\d{8,15}|message/\w+)/?", path):
            found.setdefault(0, f"https://wa.me{path}")
        elif name in ("api.whatsapp.com", "web.whatsapp.com") and re.fullmatch(r"\+?\d[\d ]{7,18}", query.get("phone", [""])[0]):
            found.setdefault(0, "https://wa.me/" + re.sub(r"\D", "", query["phone"][0]))
        elif name == "chat.whatsapp.com" and re.fullmatch(r"/\w{10,}/?", path):
            found.setdefault(1, f"https://chat.whatsapp.com{path}")
        elif name in ("t.me", "telegram.me") and re.fullmatch(r"/(\+|joinchat/)?[\w-]{4,}/?", path) and path.strip("/") not in ("share", "iv", "proxy"):
            found.setdefault(2, f"https://t.me{path}")
        elif name == host(base) and parts.scheme == "https" and re.fullmatch(r"(/[a-z]{2})?/(live-?)?chat(room)?(\.\w+)?/?", path, re.I):
            found.setdefault(3, url)
    return found[min(found)] if found else ""


def visit(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (radio directory)", "Accept": "text/html"}), timeout=12) as answer:
            if "html" not in answer.headers.get("Content-Type", "").lower():
                return ""
            return chat_of(answer.read(600_000).decode("utf-8", "replace"), answer.geturl())
    except Exception:
        return ""


homes = collections.defaultdict(list)
for path in glob.glob("public/data/c/*.json"):
    for row in json.load(open(path)):
        home = row[4]
        if home.startswith("http") and not any(host(home) == one or host(home).endswith("." + one) for one in SKIP):
            homes[home].append(row[0])
print(len(homes), "websites to read", flush=True)
results = {}
with concurrent.futures.ThreadPoolExecutor(64) as pool:
    for number, (home, chat) in enumerate(zip(homes, pool.map(visit, homes)), 1):
        if chat:
            results[home] = chat
        if number % 2000 == 0:
            print(number, "read,", len(results), "with chat", flush=True)
# The same chat on many different sites belongs to a web designer or a hosting company, not to a station.
sites = collections.defaultdict(set)
for home, chat in results.items():
    sites[chat].add(host(home))
chats = {key: chat for home, chat in results.items() if len(sites[chat]) <= 3 for key in homes[home]}
with open("public/data/chats.json", "w") as file:
    json.dump(chats, file, separators=(",", ":"), sort_keys=True)
print("done:", len(chats), "stations with chat", collections.Counter(host(one) if host(one) in ("wa.me", "t.me", "chat.whatsapp.com") else "web" for one in chats.values()), flush=True)
