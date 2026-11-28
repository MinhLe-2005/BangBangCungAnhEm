"""100% Stateless, Zero-Storage WebSocket Pass-Through Chat Relay.

Resource guarantees:
- 0 bytes on Disk / SQLite (nothing is ever saved or logged).
- 0 messages stored in RAM (pure fire-and-forget relay: frame enters -> pushes
  to active CHAT WebSockets -> immediately garbage-collected).
- 0 background HTTP polling requests (idle cost = 0% CPU, 0 B/s bandwidth).
"""
from __future__ import annotations

import json
import re
import struct
import threading
import time
import unicodedata
from typing import Callable

LIVE_CHAT_SEND_ID = 60020
LIVE_CHAT_PUSH_ID = 60021

SENDER_CACHE_TTL_SEC = 180.0
RATE_LIMIT_SEC = 0.85
MAX_TEXT_LEN = 120

_CHANNEL_RE = re.compile(
    r"^(?:world|team:camp:[12]|room:[A-Za-z0-9_-]{1,24}(?::team:[12])?|battle:[A-Za-z0-9_:-]{1,32})$"
)
_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]+")

_LOCK = threading.Lock()
_NEXT_SEQ = 0
_SUBSCRIBERS: set[tuple[str, Callable[[bytes], None]]] = set()
_LAST_SEND_AT: dict[str, float] = {}
_SENDER_CACHE: dict[str, tuple[float, dict]] = {}


def sanitize_text(raw: object) -> str:
    if not isinstance(raw, str):
        return ""
    cleaned = _CONTROL_RE.sub(" ", unicodedata.normalize("NFC", raw)).strip()
    cleaned = re.sub(r"\s{2,}", " ", cleaned)
    if len(cleaned) > MAX_TEXT_LEN:
        cleaned = cleaned[:MAX_TEXT_LEN].rstrip()
    return cleaned


def valid_channel(channel: object) -> str | None:
    if not isinstance(channel, str):
        return None
    ch = channel.strip()
    return ch if _CHANNEL_RE.match(ch) else None


def pack_push_frame(msg: dict) -> bytes:
    payload = json.dumps(msg, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return struct.pack("<HHI", len(payload) + 8, LIVE_CHAT_PUSH_ID, 0) + payload


def subscribe_ws(username: str, send_ws: Callable[[bytes], None]) -> tuple[str, Callable[[bytes], None]]:
    entry = (username, send_ws)
    with _LOCK:
        _SUBSCRIBERS.add(entry)
    return entry


def unsubscribe_ws(entry: tuple[str, Callable[[bytes], None]] | None) -> None:
    if entry is None:
        return
    with _LOCK:
        _SUBSCRIBERS.discard(entry)


def resolve_sender(username: str) -> dict:
    now = time.monotonic()
    with _LOCK:
        cached = _SENDER_CACHE.get(username)
        if cached and now - cached[0] < SENDER_CACHE_TTL_SEC:
            return cached[1]

    info = {"name": username, "accountId": 0, "vipLevel": 0}
    try:
        import characters
        import storage

        profile_id = characters.for_username(username)
        info["accountId"] = int(profile_id)
        with storage.for_profile(profile_id):
            st, _ = storage.load_world()
            if st.get("name"):
                info["name"] = str(st["name"])
            info["vipLevel"] = int(st.get("vip_level") or st.get("vipLevel") or 0)
    except Exception:
        pass

    with _LOCK:
        if len(_SENDER_CACHE) > 256:
            _SENDER_CACHE.clear()
        _SENDER_CACHE[username] = (now, info)
    return info


def post_message(username: str, channel: object, text: object) -> tuple[int, dict]:
    """Validate and relay immediately to active WebSockets without storing history."""
    ch = valid_channel(channel)
    if not ch:
        return 400, {"ok": False, "message": "Kênh chat không hợp lệ."}
    body = sanitize_text(text)
    if not body:
        return 400, {"ok": False, "message": "Tin nhắn trống."}

    sender = resolve_sender(username)
    now_mono = time.monotonic()

    with _LOCK:
        global _NEXT_SEQ
        last_ts = _LAST_SEND_AT.get(username, -999.0)
        if now_mono - last_ts < RATE_LIMIT_SEC:
            return 429, {"ok": False, "message": "Bạn gửi quá nhanh, vui lòng đợi 1 giây."}
        if len(_LAST_SEND_AT) > 512:
            _LAST_SEND_AT.clear()
        _LAST_SEND_AT[username] = now_mono

        _NEXT_SEQ += 1
        seq = _NEXT_SEQ
        targets = list(_SUBSCRIBERS)

    scope = "world" if ch == "world" else (
        "team" if (ch.startswith("team:") or ":team:" in ch) else (
            "room" if ch.startswith("room:") else "battle"
        )
    )
    msg = {
        "id": seq,
        "channel": ch,
        "scope": scope,
        "accountId": sender["accountId"],
        "sender": sender["name"],
        "vipLevel": sender["vipLevel"],
        "text": body,
    }
    frame = pack_push_frame(msg)
    dead = []
    for sub in targets:
        try:
            sub[1](frame)
        except Exception:
            dead.append(sub)
    if dead:
        with _LOCK:
            for sub in dead:
                _SUBSCRIBERS.discard(sub)

    return 200, {"ok": True, "seq": seq, "message": msg}


def handle_ws_frame(username: str, payload: bytes) -> None:
    try:
        data = json.loads(payload.decode("utf-8"))
    except Exception:
        return
    if isinstance(data, dict):
        post_message(username, data.get("channel"), data.get("text"))


def poll_messages(since: int = 0, room_channel: str = "", battle_channel: str = "") -> dict:
    # Stateless mode stores 0 messages on server.
    return {"ok": True, "seq": _NEXT_SEQ, "messages": []}


def reset_for_tests() -> None:
    with _LOCK:
        global _NEXT_SEQ
        _NEXT_SEQ = 0
        _SUBSCRIBERS.clear()
        _LAST_SEND_AT.clear()
        _SENDER_CACHE.clear()
