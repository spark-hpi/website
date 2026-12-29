#!/usr/bin/env python3
"""The test site: a release of the website plus a comment layer for people with the password. Standard library only.

  TEST_PASSWORD=... DELETE_ON=2027-02-28 python3 server.py            serve SITE (default ./site) on HOST:PORT (127.0.0.1:4750)
  python3 server.py list | delete ID | wipe                           what is stored, and removing it

With BASE=/test everything answers below that path only, as on https://spark-hpi.de/test/.

SITE holds our pages (version A) and in b/ Nicola's (version B, version_b.py).

Stored per comment: the text, the place (page, element, point in it, window width), whether it is completed, and if given a name, one
picture and the values set in Tune. No addresses, no times, no browser. Everyone with the password can change, move, complete and
delete every comment. Visitors' addresses are only counted in memory for the limits. From DELETE_ON on, all comments are gone and no
new ones are taken. Comment text is shown by layer.js as text only, never as HTML."""
import base64, datetime, hashlib, hmac, http.server, json, math, os, pathlib, re, socket, sqlite3, sys, threading, time

HERE = pathlib.Path(__file__).resolve().parent
SITE = pathlib.Path(os.environ.get("SITE", HERE / "site")).resolve(); DB = os.environ.get("DB", str(HERE / "comments.db"))
BASE = os.environ.get("BASE", "").rstrip("/")                                  # "" or "/test"
TEXT_MAX, NAME_MAX, ALL_MAX = 1000, 40, 2000
PICTURE_MAX, PICTURES_MAX = 1_500_000, 300_000_000                              # bytes: one picture, all together
BODY_MAX = PICTURE_MAX * 4 // 3 + 16 * 1024                                     # deploy/spark.caddy lets 3 MB through
LIMITS = {"add": [(10, 600), (60, 86400)], "change": [(60, 600), (400, 86400)], "all": [(300, 3600)], "wrong": [(10, 600)]}   # (how many, in seconds)
KINDS = {b"\xff\xd8\xff": "image/jpeg", b"\x89PNG\r\n\x1a\n": "image/png", b"RIFF": "image/webp"}   # by their first bytes, whatever the sender calls them
lock = threading.Lock(); taken = {}; large = threading.Semaphore(6)             # large bodies at a time, the container has 128 MB

def database():
    db = sqlite3.connect(DB, check_same_thread=False)
    db.execute("PRAGMA secure_delete = ON")                                  # deleted text does not stay in the file
    db.execute("CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, name TEXT NOT NULL, place TEXT NOT NULL)")
    have = {r[1] for r in db.execute("PRAGMA table_info(comments)")}              # a database from before 29.12.2026 gets the new columns, its comments stay
    if "done" not in have: db.execute("ALTER TABLE comments ADD COLUMN done INTEGER NOT NULL DEFAULT 0")
    if "tune" not in have: db.execute("ALTER TABLE comments ADD COLUMN tune TEXT")
    db.execute("CREATE TABLE IF NOT EXISTS pictures (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, mark TEXT NOT NULL, data BLOB NOT NULL)")   # id of its comment
    db.commit(); return db

def remove(db, which="", *values):
    """Comments with their pictures; all without a condition. Returns how many."""
    db.execute("DELETE FROM pictures" + which, values); return db.execute("DELETE FROM comments" + which, values).rowcount

def expired(db):
    """After the delete date nothing is kept."""
    if not expired_now(): return False
    with lock, db: remove(db)
    return True

def expired_now(): return datetime.date.today() >= DELETE_ON

def full(kind, who, note=True):
    """True if `who` has used up a limit; with note, count this try."""
    now = time.time()
    with lock:
        if len(taken) > 5000: taken.clear()
        seen = [t for t in taken.get((kind, who), []) if t > now - max(p for _, p in LIMITS[kind])]
        over = any(sum(t > now - p for t in seen) >= n for n, p in LIMITS[kind])
        if note and not over: seen.append(now)
        taken[(kind, who)] = seen
    return over

def words(v, most, lines=True):
    if not isinstance(v, str): raise ValueError("not text")
    v = re.sub(r"[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]", "", v.replace("\r\n", "\n")).strip()
    if not lines: v = " ".join(v.split())
    if len(v) > most: raise ValueError("too long")
    return v

def number(v, low, high):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v): raise ValueError("not a number")
    return round(min(high, max(low, v)), 4)

def place_of(d):
    """Only these fields, each checked; anything else a visitor sends is dropped."""
    page = words(d["page"], 200, False)
    if not re.fullmatch(r"/(?:[a-z0-9\-]+/)*", page) or not (SITE / page.lstrip("/") / "index.html").is_file(): raise ValueError("no such page")
    p = dict(page=page, selector=words(d["selector"], 600, False), w=number(d["w"], 100, 20000), h=number(d["h"], 100, 20000),
             x=number(d["x"], 0, 1), y=number(d["y"], 0, 1), px=number(d["px"], 0, 100000), py=number(d["py"], 0, 200000))
    if "bw" in d: p.update(bw=number(d["bw"], 0, 3), bh=number(d["bh"], 0, 3))
    if d.get("img"): p["img"] = words(d["img"], 120, False)
    return p

def picture_of(v):
    """(kind, mark, bytes) of a picture sent as base64. Pictures are only ever handed out as pictures, see do_GET."""
    if not isinstance(v, str): raise ValueError("no picture")
    b = base64.b64decode(v, validate=True); kind = next((k for start, k in KINDS.items() if b.startswith(start)), None)
    if not kind or kind == "image/webp" and b[8:12] != b"WEBP": raise ValueError("no picture")
    if len(b) > PICTURE_MAX: raise ValueError("too large")
    return kind, hashlib.sha256(b).hexdigest()[:12], b

def tune_of(v):
    """Values of the Tune window: names and plain values. The page takes only those it knows (sane in params.js)."""
    if not isinstance(v, dict) or not 0 < len(v) <= 80: raise ValueError("no values")
    for k, x in v.items():
        if not re.fullmatch(r"[A-Za-z]{1,20}", k) or not (isinstance(x, str) and re.fullmatch(r"[#A-Za-z0-9 ,.\-]{1,40}", x) or isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)): raise ValueError("no value")
    return json.dumps(v)

class Refused(Exception):
    """(status, what the visitor reads)"""

class Handler(http.server.SimpleHTTPRequestHandler):
    server_version = "spark-test"; sys_version = ""; timeout = 30
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".webp": "image/webp", ".woff2": "font/woff2", ".ics": "text/calendar", ".md": "text/plain"}
    def log_message(s, *a): pass                                             # no addresses in any log
    def end_headers(s):
        for k, v in (("X-Robots-Tag", "noindex, nofollow, noarchive"), ("X-Content-Type-Options", "nosniff"), ("Referrer-Policy", "same-origin"), ("X-Frame-Options", "SAMEORIGIN"), ("Cache-Control", "private, no-cache")):
            s.send_header(k, v)
        super().end_headers()
    def out(s, code, body, kind="application/json", extra=()):
        b = body if isinstance(body, bytes) else (body if isinstance(body, str) else json.dumps(body, ensure_ascii=False)).encode()
        if code >= 400: s.close_connection = True
        s.send_response(code); s.send_header("Content-Type", kind + "; charset=utf-8"); s.send_header("Content-Length", str(len(b)))
        for k, v in extra: s.send_header(k, v)
        s.end_headers()
        if s.command != "HEAD": s.wfile.write(b)
    def who(s):                                                              # behind our proxy, which sets the header itself
        return (os.environ.get("TRUST_PROXY") and s.headers.get("X-Real-IP")) or s.client_address[0]
    def allowed(s):
        given = s.headers.get("Authorization", "")
        if given.startswith("Basic "):
            if full("wrong", s.who(), note=False): s.out(429, "Too many wrong passwords. Try again in ten minutes.", "text/plain"); return False
            try: word = base64.b64decode(given[6:], validate=True).decode().partition(":")[2]
            except ValueError: word = ""
            if hmac.compare_digest(word.encode(), PASSWORD.encode()): return True
            full("wrong", s.who())
        s.out(401, "This is a test version of the Spark website. Ask us for the password.", "text/plain", [("WWW-Authenticate", 'Basic realm="Spark test site, any user name", charset="UTF-8"')])
        return False
    def do_HEAD(s): s.do_GET()
    def below(s):
        """Take BASE off the address, so that the rest works as at the root. False: answered already."""
        if not BASE: return True
        path, _, query = s.path.partition("?")
        if path == BASE: s.out(301, "", "text/plain", [("Location", BASE + "/" + ("?" + query if query else ""))]); return False
        if not path.startswith(BASE + "/"): s.out(404, "not found", "text/plain"); return False
        s.path = s.path[len(BASE):]; return True
    def do_GET(s):
        if s.path == "/healthz": return s.out(200, "ok", "text/plain")
        if not s.below(): return
        path = s.path.split("?")[0]
        if path == "/robots.txt": return s.out(200, "User-agent: *\nDisallow: /\n", "text/plain")
        if not s.allowed(): return
        if path == "/__c/layer.js": return s.out(200, (HERE / "layer.js").read_bytes(), "text/javascript")
        if path == "/__c/list":
            gone = expired(DATA)
            with lock: rows = DATA.execute("SELECT c.id, c.text, c.name, c.place, c.done, c.tune, p.mark FROM comments c LEFT JOIN pictures p ON p.id = c.id ORDER BY c.id").fetchall()
            return s.out(200, {"delete_on": DELETE_ON.isoformat(), "closed": gone, "b": (SITE / "b/index.html").is_file(),
                               "comments": [{**json.loads(p), "id": i, "text": t, "name": n, "done": bool(d), **({"tune": json.loads(v)} if v else {}), **({"picture": m} if m else {})} for i, t, n, p, d, v, m in rows]})
        if m := re.fullmatch(r"/__c/picture/(\d{1,9})", path):
            with lock: row = None if expired_now() else DATA.execute("SELECT kind, data FROM pictures WHERE id = ?", (int(m[1]),)).fetchone()
            return s.out(200, row[1], row[0], [("Content-Security-Policy", "default-src 'none'; sandbox"), ("Content-Disposition", "inline")]) if row else s.out(404, "not found", "text/plain")
        f = pathlib.Path(s.translate_path(s.path))
        if not f.is_relative_to(SITE) or any(p.startswith(".") for p in f.relative_to(SITE).parts): return s.missing()
        if f.is_dir():
            if not path.endswith("/"):
                clean = "/" + path.strip("/") + "/"                         # never "//other.host/", which would lead away
                return s.out(301, "", "text/plain", [("Location", BASE + clean + s.path[len(path):])])
            f = f / "index.html"
        if not f.is_file(): return s.missing()
        if f.suffix == ".html": return s.out(200, s.layered(f), "text/html")
        super().do_HEAD() if s.command == "HEAD" else super().do_GET()
    def layered(s, f):
        h = f.read_text()
        if BASE: h = re.sub(r'\b(href|src)="/(?!/)', rf'\1="{BASE}/', h.replace(f'="{BASE}/', '="//BASE//')).replace('="//BASE//', f'="{BASE}/')   # 404.html has addresses from the root; version B has them with BASE already
        i = h.find("<head>")
        return h[:i + 6] + f'\n<script src="{BASE}/__c/layer.js"></script>' + h[i + 6:] if i >= 0 else h
    def missing(s):
        f = SITE / "404.html"
        s.out(404, s.layered(f) if f.is_file() else "not found", "text/html")
    def list_directory(s, path): s.missing()
    def do_POST(s):
        if not s.below() or not s.allowed(): return
        if s.path == "/api/messages": return s.out(503, {"code": "TEST_SITE"})       # the contact form: nothing is sent or stored here
        do = {"/__c/add": s.add, "/__c/edit": s.edit, "/__c/delete": s.delete}.get(s.path)
        if not do: return s.out(404, {"error": "unknown"})
        # the browser sends the password by itself, so another website must not be able to write here
        origin = s.headers.get("Origin", "")
        if origin.split("://")[-1] != s.headers.get("Host") or not s.headers.get("Content-Type", "").startswith("application/json"): return s.out(403, {"error": "Only from this site."})
        try: n = int(s.headers.get("Content-Length", ""))
        except ValueError: return s.out(411, {"error": "no length"})
        if not 0 < n <= BODY_MAX: return s.out(413, {"error": "That is too large."})
        if expired(DATA): return s.out(410, {"error": "This test is over, no new comments."})
        if n > 16 * 1024 and not large.acquire(timeout=20): return s.out(503, {"error": "Too many pictures at once. Please try again."})
        try:
            d = json.loads(s.rfile.read(n))
            if not isinstance(d, dict): raise ValueError("no object")
            s.out(*do(d))
        except Refused as e: s.out(e.args[0], {"error": e.args[1]})
        except (ValueError, KeyError, TypeError, AttributeError, RecursionError, OSError): s.out(400, {"error": "That could not be read."})
        finally:
            if n > 16 * 1024: large.release()
    def text_of(s, d):
        t = words(d["text"], TEXT_MAX)
        if not t: raise ValueError("empty")
        return t
    def count(s, kind):
        if full(kind, s.who()) or full("all", "everyone"): raise Refused(429, "Too many comments at once. Try again later.")
    def keep_picture(s, i, picture):                                          # inside lock and transaction
        if DATA.execute("SELECT coalesce(sum(length(data)), 0) FROM pictures WHERE id != ?", (i,)).fetchone()[0] + len(picture[2]) > PICTURES_MAX: raise Refused(429, "No room for more pictures.")
        DATA.execute("INSERT OR REPLACE INTO pictures (id, kind, mark, data) VALUES (?, ?, ?, ?)", (i, *picture))
    def add(s, d):
        text, name, place = s.text_of(d), words(d.get("name", ""), NAME_MAX, False), place_of(d["place"])
        picture = picture_of(d["picture"]) if d.get("picture") else None; tune = tune_of(d["tune"]) if d.get("tune") else None
        s.count("add")
        with lock, DATA:
            if DATA.execute("SELECT count(*) FROM comments").fetchone()[0] >= ALL_MAX: raise Refused(429, "No room for more comments.")
            i = DATA.execute("INSERT INTO comments (text, name, place, tune) VALUES (?, ?, ?, ?)", (text, name, json.dumps(place), tune)).lastrowid
            if picture: s.keep_picture(i, picture)
        return 201, {"id": i}
    def which(s, d):
        if isinstance(d["id"], bool) or not isinstance(d["id"], int) or not 0 < d["id"] < 2**53: raise ValueError("no number")
        return d["id"]
    def edit(s, d):
        """Only what is sent changes: text, place (moving it), done, picture (null takes it away)."""
        i, new = s.which(d), {}
        if "text" in d: new["text"] = s.text_of(d)
        if "place" in d: new["place"] = json.dumps(place_of(d["place"]))
        if "done" in d:
            if not isinstance(d["done"], bool): raise ValueError("yes or no")
            new["done"] = int(d["done"])
        picture = picture_of(d["picture"]) if d.get("picture") else None
        if not new and "picture" not in d: raise ValueError("nothing to change")
        s.count("change")
        with lock, DATA:
            if not DATA.execute("SELECT 1 FROM comments WHERE id = ?", (i,)).fetchone(): raise Refused(404, "This comment was deleted in the meantime.")
            for k, v in new.items(): DATA.execute(f"UPDATE comments SET {k} = ? WHERE id = ?", (v, i))   # k is one of the three above
            if picture: s.keep_picture(i, picture)
            elif "picture" in d: DATA.execute("DELETE FROM pictures WHERE id = ?", (i,))
        return 200, {"id": i}
    def delete(s, d):
        i = s.which(d); s.count("change")
        with lock, DATA: n = remove(DATA, " WHERE id = ?", i)
        if not n: raise Refused(404, "This comment was deleted already.")
        return 200, {"id": i}

class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True; request_queue_size = 128
    def handle_error(s, *a):
        if not isinstance(sys.exc_info()[1], (ConnectionError, socket.timeout)): super().handle_error(*a)

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "serve"
    DATA = database()
    if cmd == "list":
        for i, text, name, place, done, tune, mark in DATA.execute("SELECT c.id, c.text, c.name, c.place, c.done, c.tune, p.mark FROM comments c LEFT JOIN pictures p ON p.id = c.id ORDER BY c.id"):
            p = json.loads(place); print(f"#{i}{' completed' if done else ''} https://spark-hpi.de{BASE or '/test'}{p['page']}?comment={i}  ({int(p['w'])} px wide{', ' + name if name else ''})\n   " + text.replace("\n", "\n   ") + (f"\n   picture: https://spark-hpi.de{BASE or '/test'}/__c/picture/{i}" if mark else "") + (f"\n   tuned: {tune}" if tune else ""))
    elif cmd in ("delete", "wipe"):
        with DATA: n = remove(DATA, " WHERE id = ?", int(sys.argv[2])) if cmd == "delete" else remove(DATA)
        print(f"{n} deleted")
    elif cmd == "serve":
        PASSWORD = os.environ.get("TEST_PASSWORD", "")
        if len(PASSWORD) < 10: sys.exit("Set TEST_PASSWORD, at least 10 characters.")
        try: DELETE_ON = datetime.date.fromisoformat(os.environ.get("DELETE_ON", ""))
        except ValueError: sys.exit("Set DELETE_ON to the day the comments are deleted, as YYYY-MM-DD.")
        if not (SITE / "index.html").is_file(): sys.exit(f"No site in {SITE}. Make one: python3 design/home/tools/release.py {SITE}")
        expired(DATA)
        def daily():                                                         # also without any visitor
            while True: time.sleep(3600); expired(DATA)
        threading.Thread(target=daily, daemon=True).start()
        host, port = os.environ.get("HOST", "127.0.0.1"), int(os.environ.get("PORT", 4750))
        print(f"{SITE} on http://{host}:{port}{BASE}/, comments deleted on {DELETE_ON}", flush=True)
        Server((host, port), lambda *a: Handler(*a, directory=str(SITE))).serve_forever()
    else: sys.exit(__doc__)
