"""One-click Online launcher using portable Cloudflare Quick Tunnel."""
from __future__ import annotations

import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import platform
import re
import socket
import sqlite3
import subprocess
import sys
import threading
import time
import uuid
import webbrowser
from urllib.request import ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))

from portable_launcher import available_port, health, open_pages, project_lock

TUNNEL_URL_RE = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com", re.IGNORECASE)


def find_cloudflared() -> Path:
    bundled = ROOT / "runtime" / "cloudflared" / "cloudflared.exe"
    if bundled.is_file():
        return bundled
    import shutil
    found = shutil.which("cloudflared")
    if found:
        return Path(found)
    raise RuntimeError(
        "Không tìm thấy runtime\\cloudflared\\cloudflared.exe. Hãy kiểm tra lại thư mục runtime."
    )


def copy_to_clipboard(text: str) -> bool:
    if os.name != "nt":
        return False
    try:
        proc = subprocess.run(
            ["clip.exe"],
            input=text.encode("utf-16le"),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=3,
            check=False,
        )
        return proc.returncode == 0
    except OSError:
        return False


def auto_backup_database(database: Path, backup_dir: Path, keep: int = 5) -> Path | None:
    try:
        import storage
        backup_dir.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        dest = backup_dir / f"bangbang_{stamp}.sqlite3"
        if dest.exists():
            dest = backup_dir / f"bangbang_{stamp}_{uuid.uuid4().hex[:6]}.sqlite3"
        os.environ["BB_DATABASE"] = str(database)
        storage.backup(dest)
        backups = sorted(backup_dir.glob("bangbang_*.sqlite3"), key=lambda p: p.stat().st_mtime, reverse=True)
        for old in backups[keep:]:
            old.unlink(missing_ok=True)
        return dest
    except Exception as exc:
        print(f"[backup] Cảnh báo: không tạo được bản sao lưu tự động ({exc})", flush=True)
        return None


def print_online_banner(online_game_url: str, local_base: str, admin_key: Path, copied: bool) -> None:
    clip_note = " (ĐÃ TỰ COPY VÀO CLIPBOARD - nhấn Ctrl+V để gửi!)" if copied else ""
    line = "=" * 72
    print("\n" + line, flush=True)
    print("  SẴN SÀNG CHƠI ONLINE QUA CLOUDFLARE TUNNEL!", flush=True)
    print(line, flush=True)
    print(f"  LINK GỬI BẠN BÈ{clip_note}:", flush=True)
    print(f"    {online_game_url}", flush=True)
    print("-" * 72, flush=True)
    print(f"  Game trên máy bạn (nhanh nhất): {local_base}/html5/", flush=True)
    print(f"  Web Buff (chỉ máy bạn mở được): {local_base}/admin/buff/", flush=True)
    print(f"  File khóa mở Web Buff:          {admin_key}", flush=True)
    print("-" * 72, flush=True)
    print("  Lưu ý: Mỗi người tự đăng nhập 1 tài khoản riêng. Giữ cửa sổ này mở", flush=True)
    print("  trong suốt lúc chơi; nhấn Ctrl+C tại đây khi muốn đóng server & ngắt link.", flush=True)
    print(line + "\n", flush=True)


class TunnelRunner:
    def __init__(self, cloudflared: Path, local_base: str, state_dir: Path):
        self.cloudflared = cloudflared
        self.local_base = local_base
        self.url_file = state_dir / "online_url.txt"
        self.proc: subprocess.Popen[str] | None = None
        self.public_base: str | None = None
        self.found = threading.Event()
        self._lock = threading.Lock()

    def start(self) -> None:
        self.url_file.unlink(missing_ok=True)
        cmd = [
            str(self.cloudflared),
            "tunnel",
            "--url",
            self.local_base,
            "--no-autoupdate",
        ]
        self.proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        threading.Thread(target=self._reader, name="bb-cloudflared-log", daemon=True).start()

    def _reader(self) -> None:
        assert self.proc is not None and self.proc.stdout is not None
        for raw_line in self.proc.stdout:
            match = TUNNEL_URL_RE.search(raw_line)
            if match and not self.found.is_set():
                with self._lock:
                    self.public_base = match.group(0).rstrip("/")
                try:
                    self.url_file.write_text(self.public_base + "/html5/\n", encoding="utf-8")
                except OSError:
                    pass
                self.found.set()

    def stop(self) -> None:
        self.url_file.unlink(missing_ok=True)
        proc = self.proc
        if proc is None:
            return
        if proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=5)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass


def main() -> int:
    parser = argparse.ArgumentParser(description="BangBang Online via Cloudflare Tunnel")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--database", type=Path, default=ROOT / "data/bangbang.sqlite3")
    parser.add_argument("--state-dir", type=Path, default=ROOT / "runtime/state")
    parser.add_argument("--admin-key", type=Path, default=ROOT / "data/admin_buff.key")
    args = parser.parse_args()

    os.chdir(ROOT)
    if os.name != "nt" or sys.maxsize < 2**32:
        raise RuntimeError("Gói portable này dành cho Windows 64-bit.")
    if sys.version_info[:3] != (3, 13, 15):
        raise RuntimeError("Hãy chạy Choi_Online.bat để dùng đúng Python đi kèm.")

    cloudflared = find_cloudflared()
    database = args.database.resolve()
    if not database.is_file():
        raise RuntimeError("Thiếu database data/bangbang.sqlite3.")

    os.environ["BB_DATABASE"] = str(database)
    os.environ["BB_ACCELERATION"] = "auto"
    from cpp_backend import initialize
    initialize()

    args.state_dir = args.state_dir.resolve()
    ready_file = args.state_dir / "ready.json"
    online_url_file = args.state_dir / "online_url.txt"

    with project_lock(args.state_dir) as acquired:
        if not acquired:
            try:
                existing = json.loads(ready_file.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                raise RuntimeError("Server đang khởi động. Chờ vài giây rồi thử lại.")
            if health(existing["url"], existing["instance"]):
                if online_url_file.is_file():
                    saved_url = online_url_file.read_text(encoding="utf-8").strip()
                    if saved_url:
                        copied = copy_to_clipboard(saved_url)
                        print_online_banner(saved_url, existing["url"], args.admin_key.resolve(), copied)
                        if not args.no_browser:
                            open_pages(existing["url"])
                        return 0
                print("Server local đã mở sẵn tại", existing["url"], "— đang bật thêm Cloudflare Tunnel...", flush=True)
                tunnel = TunnelRunner(cloudflared, existing["url"], args.state_dir)
                tunnel.start()
                try:
                    if not tunnel.found.wait(timeout=45) or not tunnel.public_base:
                        raise RuntimeError("Không lấy được link Cloudflare Tunnel. Kiểm tra kết nối mạng Internet.")
                    game_url = tunnel.public_base + "/html5/"
                    copied = copy_to_clipboard(game_url)
                    print_online_banner(game_url, existing["url"], args.admin_key.resolve(), copied)
                    while tunnel.proc and tunnel.proc.poll() is None and health(existing["url"], existing["instance"]):
                        time.sleep(2)
                    return 0
                finally:
                    tunnel.stop()
            raise RuntimeError("Bản game này đang bận khởi động ở một cửa sổ khác.")

        backup_path = auto_backup_database(database, database.parent / "backups", keep=5)
        if backup_path is not None:
            print(f"[backup] Đã sao lưu tự động database: {backup_path.name}", flush=True)

        http_port, native_port = available_port(19083), available_port(49119)
        instance = uuid.uuid4().hex
        os.environ["BB_LAUNCH_ID"] = instance
        base = f"http://127.0.0.1:{http_port}"
        ready = threading.Event()
        stopping = threading.Event()
        tunnel = TunnelRunner(cloudflared, base, args.state_dir)

        print("BANG BANG ONLINE — Server chịu tải cao + Cloudflare Tunnel miễn phí", flush=True)
        print("Đang khởi động server local và xin cấp link HTTPS từ Cloudflare...", flush=True)

        def when_ready() -> None:
            for _ in range(180):
                if stopping.wait(0.5):
                    return
                if not health(base, instance):
                    continue
                ready_file.write_text(
                    json.dumps(dict(url=base, instance=instance, pid=os.getpid(), native_port=native_port)),
                    encoding="utf-8",
                )
                ready.set()
                tunnel.start()
                if tunnel.found.wait(timeout=45) and tunnel.public_base:
                    game_url = tunnel.public_base + "/html5/"
                    copied = copy_to_clipboard(game_url)
                    print_online_banner(game_url, base, args.admin_key.resolve(), copied)
                else:
                    print(
                        "\n[cảnh báo] Server local đã SẴN SÀNG nhưng chưa lấy được link Cloudflare (kiểm tra Internet).",
                        flush=True,
                    )
                    print("Game local:", base + "/html5/", flush=True)
                if not args.no_browser:
                    open_pages(base)
                return
            print("Chưa sẵn sàng sau 90 giây. Xem thông báo lỗi phía trên.", flush=True)

        worker = threading.Thread(target=when_ready, name="bb-online-ready", daemon=True)
        worker.start()

        import app
        sys.argv = [
            str(ROOT / "server/app.py"),
            "--bind", "127.0.0.1",
            "--port", str(http_port),
            "--html5-local",
            "--native-port", str(native_port),
            "--enable-admin-buff",
            "--admin-key-file", str(args.admin_key.resolve()),
            "--log-level", "WARNING",
        ]
        try:
            app.main()
        finally:
            stopping.set()
            tunnel.stop()
            worker.join(timeout=2)
            ready_file.unlink(missing_ok=True)
        return 0 if ready.is_set() else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("\nĐã dừng server và ngắt link Online.")
    except Exception as exc:
        print("\nKHÔNG KHỞI ĐỘNG ĐƯỢC:", exc, file=sys.stderr)
        raise SystemExit(1)
