"""Bang Bang Private — HTTP + login + static + start policy/socket threads."""
from __future__ import annotations

import argparse
import gzip
import hashlib
import os
import json
import logging
import shutil
import socket
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
if sys.stderr and hasattr(sys.stderr, "reconfigure"):
    try:
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

ROOT = Path(__file__).resolve().parents[1]
WWW = ROOT / "www"
DATA = ROOT / "data"

sys.path.insert(0, str(Path(__file__).resolve().parent))


from auth_store import Store
from storage_import import initialize
from storage import connection, SCHEMA_VERSION
from server_logging import configure, get_logger, LEVELS

log = get_logger('http')

STORE = Store()


_CACHEABLE_EXTS = (
    ".png", ".webp", ".jpg", ".jpeg", ".gif", ".mp3", ".ogg", ".wav",
    ".swf", ".wasm", ".swz", ".dat", ".cub", ".mo", ".json", ".js", ".css",
)
_GZIP_EXTS = (".json", ".js", ".css", ".html", ".htm", ".xml", ".svg", ".txt")
GZIP_CACHE_DIR = ROOT / "runtime" / "gzip_cache"
_GZIP_LOCKS_GUARD = threading.Lock()
_GZIP_KEY_LOCKS: dict[str, threading.Lock] = {}
_NETZONE_MISS_GUARD = threading.Lock()
_NETZONE_MISS_CACHE: set[str] = set()


def _gzip_lock_for(key: str) -> threading.Lock:
    with _GZIP_LOCKS_GUARD:
        lock = _GZIP_KEY_LOCKS.get(key)
        if lock is None:
            lock = threading.Lock()
            _GZIP_KEY_LOCKS[key] = lock
        return lock


def _ensure_gzip_file(source: Path, mtime_ns: int, size: int) -> Path | None:
    """Compress source into runtime/gzip_cache/ atomically once per (path, mtime_ns, size)."""
    key = hashlib.sha256(f"{source.as_posix()}|{mtime_ns}|{size}".encode("utf-8")).hexdigest()
    gz_path = GZIP_CACHE_DIR / f"{key}.gz"
    if gz_path.is_file():
        return gz_path
    with _gzip_lock_for(key):
        if gz_path.is_file():
            return gz_path
        try:
            GZIP_CACHE_DIR.mkdir(parents=True, exist_ok=True)
            tmp_path = GZIP_CACHE_DIR / f"{key}.{threading.get_ident()}.tmp"
            with source.open("rb") as src, gzip.open(tmp_path, "wb", compresslevel=6) as dst:
                shutil.copyfileobj(src, dst, length=256 * 1024)
            if tmp_path.stat().st_size >= size:
                tmp_path.unlink(missing_ok=True)
                return None
            tmp_path.replace(gz_path)
            return gz_path
        except OSError:
            return None


def _prewarm_gzip_cache() -> None:
    """Pre-compress large JSON catalogs in the background at startup for instant Cloudflare transfer."""
    html5_dir = WWW / "html5"
    if not html5_dir.is_dir():
        return
    try:
        candidates = sorted(
            (p for p in html5_dir.glob("*.json") if p.is_file() and p.stat().st_size >= 256 * 1024),
            key=lambda p: p.stat().st_size,
            reverse=True,
        )
        for p in candidates:
            st = p.stat()
            _ensure_gzip_file(p, st.st_mtime_ns, st.st_size)
    except Exception:
        pass


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def setup(self) -> None:
        super().setup()
        try:
            self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except OSError:
            pass

    def __init__(self, *args, **kwargs):
        self._has_cache_control = False
        self._response_code = 0
        super().__init__(*args, directory=str(WWW), **kwargs)

    def send_response(self, code: int, message: str | None = None) -> None:
        self._has_cache_control = False
        self._response_code = code
        super().send_response(code, message)

    def send_header(self, keyword: str, value: str) -> None:
        if keyword.lower() == "cache-control":
            self._has_cache_control = True
        super().send_header(keyword, value)

    def _is_https_request(self) -> bool:
        import ssl
        if isinstance(self.connection, ssl.SSLSocket):
            return True
        peer = self.client_address[0] if getattr(self, "client_address", None) else ""
        return (peer in ("127.0.0.1", "::1")
                and self.headers.get("X-Forwarded-Proto", "").strip().lower() == "https")

    def _client_ip(self) -> str:
        peer = self.client_address[0] if getattr(self, "client_address", None) else ""
        if peer in ("127.0.0.1", "::1"):
            forwarded = (self.headers.get("CF-Connecting-IP") or "").strip()
            if forwarded:
                return forwarded
        return peer

    def end_headers(self) -> None:
        path = urlparse(getattr(self, 'path', '')).path
        import admin_buff
        if admin_buff.page_path(path):
            if not getattr(self, "_has_cache_control", False):
                self.send_header('Cache-Control', 'no-store')
                self.send_header('X-Content-Type-Options', 'nosniff')
                self.send_header('Referrer-Policy', 'no-referrer')
                self.send_header('X-Frame-Options', 'DENY')
                self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
        elif getattr(self, "_response_code", 0) == 200 and not getattr(self, "_has_cache_control", False):
            lower_path = path.lower()
            if lower_path.endswith("/") or lower_path.endswith((".html", ".htm", ".js", ".css")):
                self.send_header("Cache-Control", "no-cache")
            elif lower_path.endswith(_CACHEABLE_EXTS):
                self.send_header("Cache-Control", "public, max-age=86400")
        super().end_headers()

    def _serve_static_fast(self, path: str, *, head_only: bool = False) -> bool:
        """Serve static files with ETag 304 support and pre-cached gzip for text/JSON."""
        local = Path(self.translate_path(path))
        try:
            local.resolve().relative_to(WWW.resolve())
        except ValueError:
            return False
        if local.is_dir():
            if not path.endswith("/"):
                return False
            for idx in ("index.html", "index.htm"):
                candidate = local / idx
                if candidate.is_file():
                    local = candidate
                    break
            else:
                return False
        if not local.is_file():
            return False
        try:
            st = local.stat()
        except OSError:
            return False
        etag = f'"{st.st_mtime_ns:x}-{st.st_size:x}"'
        lower = local.name.lower()
        if lower.endswith((".html", ".htm", ".js", ".css")):
            cache_ctrl = "no-cache"
        elif lower.endswith(_CACHEABLE_EXTS):
            cache_ctrl = "public, max-age=86400"
        else:
            cache_ctrl = "no-cache"

        inm = self.headers.get("If-None-Match")
        if inm:
            tags = [t.strip().removeprefix("W/").strip() for t in inm.split(",")]
            if etag in tags or "*" in tags:
                self.send_response(304)
                self.send_header("ETag", etag)
                self.send_header("Last-Modified", self.date_time_string(st.st_mtime))
                self.send_header("Cache-Control", cache_ctrl)
                self.end_headers()
                return True

        ctype = self.guess_type(str(local))
        accept_gzip = "gzip" in (self.headers.get("Accept-Encoding") or "").lower()
        want_gzip = (
            accept_gzip
            and not self.headers.get("Range")
            and lower.endswith(_GZIP_EXTS)
            and st.st_size >= 1024
        )
        gz_path = _ensure_gzip_file(local, st.st_mtime_ns, st.st_size) if want_gzip else None

        try:
            if gz_path is not None:
                gz_size = gz_path.stat().st_size
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Encoding", "gzip")
                self.send_header("Vary", "Accept-Encoding")
                self.send_header("Content-Length", str(gz_size))
                self.send_header("ETag", etag)
                self.send_header("Last-Modified", self.date_time_string(st.st_mtime))
                self.send_header("Cache-Control", cache_ctrl)
                self.end_headers()
                if not head_only:
                    with gz_path.open("rb") as fh:
                        shutil.copyfileobj(fh, self.wfile, length=256 * 1024)
            else:
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                if lower.endswith(_GZIP_EXTS):
                    self.send_header("Vary", "Accept-Encoding")
                self.send_header("Content-Length", str(st.st_size))
                self.send_header("ETag", etag)
                self.send_header("Last-Modified", self.date_time_string(st.st_mtime))
                self.send_header("Cache-Control", cache_ctrl)
                self.end_headers()
                if not head_only:
                    with local.open("rb") as fh:
                        shutil.copyfileobj(fh, self.wfile, length=256 * 1024)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        return True

    def do_HEAD(self) -> None:
        path = urlparse(self.path).path
        import admin_buff
        if path.startswith('/api/admin/'):
            return admin_buff.handle(self)
        if admin_buff.page_path(path):
            if not admin_buff.protect_page(self):
                return
        if self._serve_static_fast(path, head_only=True):
            return
        super().do_HEAD()

    def log_message(self, fmt: str, *args) -> None:
        log.info('[http] ' + fmt, *args)

    def log_request(self, code='-', size='-') -> None:
        status = int(code) if str(code).isdigit() else 0
        level = logging.ERROR if status >= 500 else logging.WARNING if status >= 400 else logging.INFO
        if not log.isEnabledFor(level):
            return
        # Log status failures, including JSON responses that do not call send_error.
        # Avoid copying query tokens into persistent diagnostics.
        log.log(level, '[http] %s %s %s %s', self.command,
                urlparse(getattr(self, 'path', '')).path, code, size)

    def log_error(self, fmt: str, *args) -> None:
        # The status/path is recorded once by log_request().
        log.debug('[http] ' + fmt, *args)

    def _json(self, code: int, obj: dict, set_cookie: str | None = None, clear_cookie: bool = False) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=UTF-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        secure_flag = "; Secure" if self._is_https_request() else ""
        if clear_cookie:
            self.send_header(
                "Set-Cookie",
                f"bb_web_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax{secure_flag}",
            )
        elif set_cookie:
            self.send_header(
                "Set-Cookie",
                f"bb_web_session={set_cookie}; Path=/; Max-Age=86400; HttpOnly; SameSite=Lax{secure_flag}",
            )
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if n > 1024 * 1024:
            self.close_connection = True
            return {}
        raw = self.rfile.read(n) if n > 0 else b"{}"
        try:
            return json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            return {}

    def _cookie(self) -> str | None:
        raw = self.headers.get("Cookie") or ""
        for part in raw.split(";"):
            if "=" in part:
                k, v = part.strip().split("=", 1)
                if k == "bb_web_session":
                    return v
        return None

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        import admin_buff
        if path.startswith('/api/admin/'):
            return admin_buff.handle(self)
        if admin_buff.page_path(path):
            if not admin_buff.protect_page(self):
                return
        if path == "/html5/ws":
            from html5_bridge import handle_websocket
            session = STORE.session_from_cookie(self._cookie())
            return handle_websocket(self, session=session, store=STORE)
        if path == "/api/chat/poll":
            session = STORE.session_from_cookie(self._cookie())
            if not session:
                return self._json(401, {"ok": False, "message": "Chưa đăng nhập."})
            from urllib.parse import parse_qs
            import live_chat
            qs = parse_qs(urlparse(self.path).query)
            try:
                since = int((qs.get("since") or ["0"])[0])
            except ValueError:
                since = 0
            room_ch = (qs.get("room") or [""])[0]
            battle_ch = (qs.get("battle") or [""])[0]
            return self._json(200, live_chat.poll_messages(since=since, room_channel=room_ch, battle_channel=battle_ch))
        if path == "/health":
            from cpp_backend import status as acceleration_status
            with connection() as db:
                db.execute('SELECT 1 FROM worlds LIMIT 1').fetchone()
            return self._json(200, {"ok": True, "service": "bangbang-private",
                                    "storage": "sqlite", "schema": SCHEMA_VERSION, "instance": os.environ.get("BB_LAUNCH_ID", ""),
                                    "battle_signals": 1,
                                    "live_chat": 1,
                                    "ws_chat": 1,
                                    "combat_acceleration": acceleration_status()})
        from guild_protocol import HTTP_ROUTES
        from character_info import HTTP_ROUTES as CHARACTER_ROUTES
        if path.startswith("/capi") or path == "/goodsshopquery.php" or path.lstrip('/').lower() in HTTP_ROUTES | CHARACTER_ROUTES:
            from capi import handle

            hit = handle(self.path)
            if hit is None:
                self.send_error(404)
                return
            body, ctype = hit
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path in ("/", "/index.html"):
            self.path = "/index.html"
            if self._serve_static_fast("/index.html"):
                return
            return super().do_GET()

        if self._serve_static_fast(path):
            return

        file_path = WWW / path.lstrip("/")
        if not file_path.exists():
            # Dynamically fetch & cache any missing asset from netzone mirror (negative-cached)
            if path.startswith("/rez/") or path.endswith((".swf", ".png", ".jpg", ".dat", ".cub", ".xml")):
                with _NETZONE_MISS_GUARD:
                    already_missed = path in _NETZONE_MISS_CACHE
                if not already_missed:
                    try:
                        import urllib.request
                        import ssl
                        ctx = ssl.create_default_context()
                        ctx.check_hostname = False
                        ctx.verify_mode = ssl.CERT_NONE
                        upstream_url = f"https://netzone.id.vn{path}"
                        req = urllib.request.Request(upstream_url, headers={"User-Agent": "Mozilla/5.0 BB-private-mirror"})
                        with urllib.request.urlopen(req, context=ctx, timeout=1.5) as resp:
                            if resp.status == 200:
                                data = resp.read()
                                file_path.parent.mkdir(parents=True, exist_ok=True)
                                file_path.write_bytes(data)
                                log.info(f"[http] Proxy-cached {path} ({len(data)} bytes) from netzone")
                                self.send_response(200)
                                ctype = self.guess_type(str(file_path))
                                self.send_header("Content-Type", ctype)
                                self.send_header("Content-Length", str(len(data)))
                                self.end_headers()
                                self.wfile.write(data)
                                return
                    except Exception:
                        with _NETZONE_MISS_GUARD:
                            _NETZONE_MISS_CACHE.add(path)

            if path.endswith(".xml"):
                log.warning(f"[http] Missing XML fallback for {path}")
                empty_xml = b'<?xml version="1.0" encoding="utf-8"?><config><localDatas></localDatas></config>'
                self.send_response(200)
                self.send_header("Content-Type", "application/xml; charset=utf-8")
                self.send_header("Content-Length", str(len(empty_xml)))
                self.end_headers()
                self.wfile.write(empty_xml)
                return

        return super().do_GET()

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path.startswith('/api/admin/'):
            import admin_buff
            return admin_buff.handle(self)
        if path == "/api/chat/send":
            payload = self._read_json()
            session = STORE.session_from_cookie(self._cookie())
            if not session:
                return self._json(401, {"ok": False, "message": "Đăng nhập để chat."})
            import live_chat
            status, body = live_chat.post_message(
                session["username"],
                payload.get("channel"),
                payload.get("text"),
            )
            return self._json(status, body)
        if path in ('/api/bots/get','/api/bots/save'):
            session = STORE.session_from_cookie(self._cookie())
            if not session:
                return self._json(401,dict(success=False,message='Đăng nhập lại để thiết lập trận.'))
            from bot_setup import load_setup, save_setup, AI_TANKS
            try:
                import characters
                from storage import for_profile
                with for_profile(characters.for_username(session['username'])):
                    setup = save_setup(self._read_json()) if path.endswith('/save') else load_setup()
                return self._json(200,dict(success=True,setup=setup,tanks=list(AI_TANKS.values())))
            except ValueError as exc:
                return self._json(400,dict(success=False,message=str(exc)))
        if path == "/api/login":
            payload = self._read_json()
            result = STORE.login(
                str(payload.get("username") or ""),
                str(payload.get("password") or ""),
                client_ip=self._client_ip(),
            )
            if result.get("success"):
                cookie = result.pop("cookie")
                return self._json(200, result, set_cookie=cookie)
            return self._json(200, result, clear_cookie=True)
        if path == "/api/session":
            self._read_json()
            result = STORE.refresh_from_cookie(self._cookie())
            if result is None:
                return self._json(200, {"success": False}, clear_cookie=True)
            return self._json(200, result)
        if path == "/api/logout":
            self._read_json()
            STORE.logout_cookie(self._cookie())
            return self._json(200, {"success": True}, clear_cookie=True)
        if path == "/capi":
            self._read_json()
            return self._json(200, {"ok": True})
        self.close_connection = True
        self.send_error(404)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 256

    def handle_error(self, request, client_address):
        log.exception('[http] Request failed from %s', client_address)


def start_side_servers(html5_local=False, native_port=49119) -> None:
    from policy import start_policy_servers
    from sixcube_server import start_sixcube

    if html5_local:
        import sixcube_server, html5_bridge
        sixcube_server.LISTEN_PORT = native_port
        html5_bridge.TCP_DESTINATION = ("127.0.0.1", native_port)
        start_sixcube(bind="127.0.0.1")
    else:
        start_policy_servers()
        start_sixcube()


def start_https(bind: str, port: int) -> None:
    import ssl

    cert = DATA / "certs" / "cert.pem"
    key = DATA / "certs" / "key.pem"
    if not cert.exists() or not key.exists():
        log.warning("[https] missing certs, skip")
        return
    httpd = Server((bind, port), Handler)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(str(cert), str(key))
    httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
    log.info(f"[https] https://{bind}:{port}/")
    threading.Thread(target=httpd.serve_forever, daemon=True).start()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--html5-local", action="store_true", help="HTML5 loopback only; no Flash policy or HTTPS services")
    parser.add_argument("--native-port", type=int, default=49119)
    parser.add_argument("--port", type=int, default=18083)
    parser.add_argument("--https-port", type=int, default=18443)
    parser.add_argument("--bind", default="0.0.0.0")
    parser.add_argument('--enable-admin-buff', action='store_true',
                        help='Explicitly enable loopback-only gift-mail admin; never grants on startup')
    parser.add_argument('--admin-key-file', type=Path,
                        help='Private key file outside www; contents are never printed or logged')
    parser.add_argument("--log-level", choices=LEVELS, default="WARNING", type=str.upper,
                        help="WARNING by default; DEBUG also records raw TCP packets")
    args = parser.parse_args()
    if args.admin_key_file and not args.enable_admin_buff:
        parser.error('--admin-key-file requires --enable-admin-buff')
    configure(args.log_level)
    from cpp_backend import initialize as initialize_acceleration
    initialize_acceleration()
    DATA.mkdir(parents=True, exist_ok=True)
    WWW.mkdir(parents=True, exist_ok=True)
    initialize()
    import characters
    characters.initialize()
    import guilds
    guilds.initialize()
    import offline_mail
    offline_mail.initialize()
    import world_boss_store
    world_boss_store.initialize()
    if args.enable_admin_buff:
        import admin_buff
        key_path = admin_buff.enable(args.admin_key_file)
        print('[admin] Local gift-mail admin: http://127.0.0.1:' + str(args.port) + '/admin/buff/')
        print('[admin] Operator key file (open locally, never share): ' + str(key_path))
    start_side_servers(args.html5_local, args.native_port)
    if not args.html5_local:
        start_https(args.bind, args.https_port)

    Server.allow_reuse_address = True
    for attempt in range(5):
        try:
            httpd = Server((args.bind, args.port), Handler)
            break
        except OSError as e:
            log.warning(f"[http] bind attempt {attempt+1} failed: {e}, retrying...")
            time.sleep(1)
    else:
        log.error(f"[http] ERROR: Could not bind port {args.port}!")
        return

    threading.Thread(target=_prewarm_gzip_cache, name="bb-gzip-prewarm", daemon=True).start()
    log.info(f"[http] http://{args.bind}:{args.port}/  www={WWW}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        log.info("[http] stop")


if __name__ == "__main__":
    main()
