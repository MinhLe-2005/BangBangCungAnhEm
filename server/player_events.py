"""Server-authoritative daily check-in, newbie 7-day gifts, online rewards, lucky wheel,
daily quests and giftcode redemption (GATE extension 60012 / 60013).

All grants execute atomically in the authenticated GATE owner's SQLite transaction
via mail_rewards.plan + mail_rewards.commit_plan so S1039 wallet and S1100
inventory packets stream immediately to the active player without stale world writes.
"""
from __future__ import annotations

import calendar
from datetime import datetime, timedelta, timezone
import json
import re
import secrets
import struct
import time

import mail_rewards
from mail_rewards import RewardError
import storage

REQUEST = 60012
REPLY = 60013
VERSION = 1
MAX_REQUEST_BYTES = 4096
MAX_REPLY_BYTES = 60000
DAILY_FREE_SPINS = 3
_VN_TZ = timezone(timedelta(hours=7))
_ID = re.compile(r'^[A-Za-z0-9_-]{1,64}$')
_CODE_RE = re.compile(r'^[A-Za-z0-9_-]{2,24}$')

CHECKIN_DAILY_REWARDS = [
    {'kind': 'currency', 'id': 'golden', 'quantity': 5000, 'label': '5.000 Bạc'},
    {'kind': 'currency', 'id': 'gift', 'quantity': 150, 'label': '150 Xu Khóa'},
    {'kind': 'item', 'id': 3000147, 'quantity': 3, 'label': '3 Thủy Tinh Moonlight'},
]

CHECKIN_MILESTONES = {
    3: {
        'label': 'Mốc 3 ngày',
        'rewards': [
            {'kind': 'currency', 'id': 'golden', 'quantity': 10000, 'label': '10.000 Bạc'},
            {'kind': 'currency', 'id': 'gift', 'quantity': 300, 'label': '300 Xu Khóa'},
        ],
    },
    5: {
        'label': 'Mốc 5 ngày',
        'rewards': [
            {'kind': 'currency', 'id': 'golden', 'quantity': 20000, 'label': '20.000 Bạc'},
            {'kind': 'currency', 'id': 'gift', 'quantity': 500, 'label': '500 Xu Khóa'},
            {'kind': 'item', 'id': 3000148, 'quantity': 5, 'label': '5 Thạch anh mặt trời'},
        ],
    },
    12: {
        'label': 'Mốc 12 ngày',
        'rewards': [
            {'kind': 'currency', 'id': 'golden', 'quantity': 50000, 'label': '50.000 Bạc'},
            {'kind': 'currency', 'id': 'gift', 'quantity': 1000, 'label': '1.000 Xu Khóa'},
            {'kind': 'item', 'id': 3000148, 'quantity': 10, 'label': '10 Thạch anh mặt trời'},
        ],
    },
    21: {
        'label': 'Mốc 21 ngày',
        'rewards': [
            {'kind': 'currency', 'id': 'golden', 'quantity': 100000, 'label': '100.000 Bạc'},
            {'kind': 'currency', 'id': 'gift', 'quantity': 2500, 'label': '2.500 Xu Khóa'},
            {'kind': 'item', 'id': 8000024, 'quantity': 20, 'label': '20 Tinh Thể'},
        ],
    },
}

NEWBIE_DAYS = {
    1: [{'kind': 'currency', 'id': 'golden', 'quantity': 15000, 'label': '15.000 Bạc'},
        {'kind': 'currency', 'id': 'gift', 'quantity': 500, 'label': '500 Xu Khóa'},
        {'kind': 'item', 'id': 3000147, 'quantity': 5, 'label': '5 Thủy Tinh Moonlight'}],
    2: [{'kind': 'currency', 'id': 'golden', 'quantity': 20000, 'label': '20.000 Bạc'},
        {'kind': 'currency', 'id': 'gift', 'quantity': 600, 'label': '600 Xu Khóa'},
        {'kind': 'item', 'id': 3000148, 'quantity': 5, 'label': '5 Thạch anh mặt trời'}],
    3: [{'kind': 'currency', 'id': 'golden', 'quantity': 25000, 'label': '25.000 Bạc'},
        {'kind': 'currency', 'id': 'gift', 'quantity': 800, 'label': '800 Xu Khóa'},
        {'kind': 'item', 'id': 8000024, 'quantity': 10, 'label': '10 Tinh Thể'}],
    4: [{'kind': 'currency', 'id': 'golden', 'quantity': 30000, 'label': '30.000 Bạc'},
        {'kind': 'currency', 'id': 'gift', 'quantity': 900, 'label': '900 Xu Khóa'},
        {'kind': 'item', 'id': 3000147, 'quantity': 10, 'label': '10 Thủy Tinh Moonlight'}],
    5: [{'kind': 'currency', 'id': 'golden', 'quantity': 35000, 'label': '35.000 Bạc'},
        {'kind': 'currency', 'id': 'gift', 'quantity': 1000, 'label': '1.000 Xu Khóa'},
        {'kind': 'item', 'id': 3000148, 'quantity': 10, 'label': '10 Thạch anh mặt trời'}],
    6: [{'kind': 'currency', 'id': 'golden', 'quantity': 40000, 'label': '40.000 Bạc'},
        {'kind': 'currency', 'id': 'gift', 'quantity': 1200, 'label': '1.200 Xu Khóa'},
        {'kind': 'item', 'id': 8000024, 'quantity': 15, 'label': '15 Tinh Thể'}],
    7: [{'kind': 'currency', 'id': 'golden', 'quantity': 60000, 'label': '60.000 Bạc'},
        {'kind': 'currency', 'id': 'gift', 'quantity': 2000, 'label': '2.000 Xu Khóa'},
        {'kind': 'item', 'id': 2600002, 'quantity': 1, 'label': '1 Thẻ Đổi Tên'},
        {'kind': 'item', 'id': 3000148, 'quantity': 15, 'label': '15 Thạch anh mặt trời'}],
}

ONLINE_TIERS = {
    0: {'seconds': 0, 'label': 'Quà Đăng Nhập Ngày', 'rewards': [
        {'kind': 'currency', 'id': 'gift', 'quantity': 100, 'label': '100 Xu Khóa'},
        {'kind': 'currency', 'id': 'golden', 'quantity': 3000, 'label': '3.000 Bạc'},
    ]},
    1: {'seconds': 300, 'label': 'Online 5 Phút', 'rewards': [
        {'kind': 'currency', 'id': 'gift', 'quantity': 200, 'label': '200 Xu Khóa'},
        {'kind': 'item', 'id': 3000147, 'quantity': 5, 'label': '5 Thủy Tinh Moonlight'},
    ]},
    2: {'seconds': 900, 'label': 'Online 15 Phút', 'rewards': [
        {'kind': 'currency', 'id': 'gift', 'quantity': 350, 'label': '350 Xu Khóa'},
        {'kind': 'item', 'id': 3000148, 'quantity': 5, 'label': '5 Thạch anh mặt trời'},
    ]},
}

WHEEL_SLICES = [
    {'index': 0, 'weight': 20, 'label': '+150 Xu Khóa', 'rewards': [{'kind': 'currency', 'id': 'gift', 'quantity': 150}]},
    {'index': 1, 'weight': 20, 'label': '+8.000 Bạc', 'rewards': [{'kind': 'currency', 'id': 'golden', 'quantity': 8000}]},
    {'index': 2, 'weight': 16, 'label': '+5 Thủy Tinh Moonlight', 'rewards': [{'kind': 'item', 'id': 3000147, 'quantity': 5}]},
    {'index': 3, 'weight': 14, 'label': '+300 Xu Khóa', 'rewards': [{'kind': 'currency', 'id': 'gift', 'quantity': 300}]},
    {'index': 4, 'weight': 12, 'label': '+5 Thạch anh mặt trời', 'rewards': [{'kind': 'item', 'id': 3000148, 'quantity': 5}]},
    {'index': 5, 'weight': 10, 'label': '+15.000 Bạc', 'rewards': [{'kind': 'currency', 'id': 'golden', 'quantity': 15000}]},
    {'index': 6, 'weight': 5, 'label': '+10 Tinh Thể', 'rewards': [{'kind': 'item', 'id': 8000024, 'quantity': 10}]},
    {'index': 7, 'weight': 3, 'label': 'JACKPOT +800 Xu Khóa & 25k Bạc', 'rewards': [
        {'kind': 'currency', 'id': 'gift', 'quantity': 800},
        {'kind': 'currency', 'id': 'golden', 'quantity': 25000},
    ]},
]

DAILY_QUESTS = {
    'q_checkin': {'title': 'Điểm danh hôm nay', 'target': 1, 'rewards': [
        {'kind': 'currency', 'id': 'gift', 'quantity': 200, 'label': '200 Xu Khóa'},
        {'kind': 'currency', 'id': 'golden', 'quantity': 3000, 'label': '3.000 Bạc'},
    ]},
    'q_play1': {'title': 'Tham gia 1 trận PK / Xếp hạng', 'target': 1, 'rewards': [
        {'kind': 'currency', 'id': 'gift', 'quantity': 400, 'label': '400 Xu Khóa'},
        {'kind': 'currency', 'id': 'golden', 'quantity': 8000, 'label': '8.000 Bạc'},
        {'kind': 'item', 'id': 3000147, 'quantity': 5, 'label': '5 Thủy Tinh Moonlight'},
    ]},
    'q_win1': {'title': 'Giành 1 trận thắng hôm nay', 'target': 1, 'rewards': [
        {'kind': 'currency', 'id': 'gift', 'quantity': 600, 'label': '600 Xu Khóa'},
        {'kind': 'currency', 'id': 'golden', 'quantity': 12000, 'label': '12.000 Bạc'},
        {'kind': 'item', 'id': 3000148, 'quantity': 5, 'label': '5 Thạch anh mặt trời'},
    ]},
    'q_spin1': {'title': 'Quay Vòng Quay Bí Ẩn 1 lần', 'target': 1, 'rewards': [
        {'kind': 'currency', 'id': 'gift', 'quantity': 200, 'label': '200 Xu Khóa'},
        {'kind': 'item', 'id': 8000024, 'quantity': 5, 'label': '5 Tinh Thể'},
    ]},
}

GIFTCODES = {
    'BANGBANGAE': {
        'label': 'Quà Anh Em Hội Ngộ',
        'rewards': [
            {'kind': 'currency', 'id': 'gift', 'quantity': 1000, 'label': '1.000 Xu Khóa'},
            {'kind': 'currency', 'id': 'golden', 'quantity': 30000, 'label': '30.000 Bạc'},
            {'kind': 'item', 'id': 3000148, 'quantity': 10, 'label': '10 Thạch anh mặt trời'},
        ],
    },
    'TANTHU': {
        'label': 'Quà Tân Thủ Nhập Môn',
        'rewards': [
            {'kind': 'currency', 'id': 'gift', 'quantity': 800, 'label': '800 Xu Khóa'},
            {'kind': 'currency', 'id': 'golden', 'quantity': 20000, 'label': '20.000 Bạc'},
            {'kind': 'item', 'id': 3000147, 'quantity': 10, 'label': '10 Thủy Tinh Moonlight'},
        ],
    },
    'DOITENFREE': {
        'label': 'Quà Đổi Tên Miễn Phí',
        'rewards': [
            {'kind': 'item', 'id': 2600002, 'quantity': 1, 'label': '1 Thẻ Đổi Tên'},
            {'kind': 'currency', 'id': 'gift', 'quantity': 300, 'label': '300 Xu Khóa'},
        ],
    },
    'CUOITUAN': {
        'label': 'Quà Tiếp Tế Nâng Cấp',
        'rewards': [
            {'kind': 'currency', 'id': 'gift', 'quantity': 1200, 'label': '1.200 Xu Khóa'},
            {'kind': 'item', 'id': 8000024, 'quantity': 15, 'label': '15 Tinh Thể'},
        ],
    },
}


def initialize() -> None:
    with storage.connection(write=True) as db:
        db.execute(
            'CREATE TABLE IF NOT EXISTS player_events_v1 ('
            'profile_id INTEGER PRIMARY KEY REFERENCES characters(profile_id),'
            'state TEXT NOT NULL, updated_at INTEGER NOT NULL)'
        )


def _vn_now(now_sec: float | None = None):
    ts = time.time() if now_sec is None else float(now_sec)
    dt = datetime.fromtimestamp(ts, tz=_VN_TZ)
    midnight = dt.replace(hour=0, minute=0, second=0, microsecond=0)
    return ts, dt, int(midnight.timestamp())


def _bare_rewards(rows):
    return [dict(kind=r['kind'], id=r['id'], quantity=r['quantity']) for r in rows]


def _default_state(date_str: str, month_str: str, now_int: int) -> dict:
    return {
        'month': month_str,
        'checked_days': [],
        'milestones_claimed': [],
        'login_days': [date_str],
        'newbie_claimed': [],
        'daily_date': date_str,
        'online_start_ts': now_int,
        'online_claimed': [],
        'daily_spins_used': 0,
        'bonus_spins': 0,
        'quests_claimed': [],
        'codes_redeemed': [],
    }


def _sync_date(ev: dict, date_str: str, month_str: str, now_int: int) -> bool:
    changed = False
    if ev.get('month') != month_str:
        ev['month'] = month_str
        ev['checked_days'] = []
        ev['milestones_claimed'] = []
        changed = True
    login_days = ev.setdefault('login_days', [])
    if date_str not in login_days:
        login_days.append(date_str)
        if len(login_days) > 60:
            ev['login_days'] = login_days[-60:]
        changed = True
    if ev.get('daily_date') != date_str:
        ev['daily_date'] = date_str
        ev['online_start_ts'] = now_int
        ev['online_claimed'] = []
        ev['daily_spins_used'] = 0
        ev['quests_claimed'] = []
        changed = True
    ev.setdefault('bonus_spins', 0)
    ev.setdefault('newbie_claimed', [])
    ev.setdefault('codes_redeemed', [])
    return changed


def _match_stats_today(db, profile_id: int, midnight_sec: int) -> tuple[int, int]:
    midnight_ms = midnight_sec * 1000
    played = 0
    wins = 0
    try:
        rows = db.execute(
            'SELECT summary FROM match_history WHERE profile_id=? AND ended_ms>=?',
            (profile_id, midnight_ms),
        ).fetchall()
        for row in rows:
            played += 1
            try:
                summary = json.loads(row['summary'])
                if summary.get('outcome') == 'win':
                    wins += 1
            except Exception:
                pass
    except Exception:
        pass
    return played, wins


def _packet(obj: dict) -> tuple[int, bytes]:
    raw = json.dumps(dict(v=VERSION, **obj), ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    if len(raw) > MAX_REPLY_BYTES:
        raise RewardError('packet_limit', 'Dữ liệu sự kiện vượt giới hạn gói tin.')
    return REPLY, struct.pack('<H', len(raw)) + raw


def decode_request(body: bytes) -> dict:
    if len(body) < 2 or len(body) > MAX_REQUEST_BYTES + 2:
        raise ValueError('Truncated events-v1 request')
    size, = struct.unpack_from('<H', body)
    if size != len(body) - 2:
        raise ValueError('Events-v1 length mismatch')
    value = json.loads(bytes(body[2:]).decode('utf-8'))
    if (not isinstance(value, dict) or type(value.get('v')) is not int or value['v'] != VERSION
            or not isinstance(value.get('request_id'), str) or not _ID.fullmatch(value['request_id'])):
        raise ValueError('Invalid events-v1 envelope')
    action = value.get('action')
    if action not in ('status', 'checkin', 'checkin_milestone', 'newbie_claim',
                      'online_claim', 'spin', 'quest_claim', 'redeem_code'):
        raise ValueError('Unsupported events-v1 action')
    if action == 'checkin_milestone' and value.get('target') not in CHECKIN_MILESTONES:
        raise ValueError('Invalid check-in milestone')
    if action == 'newbie_claim' and (type(value.get('day')) is not int or not 1 <= value['day'] <= 7):
        raise ValueError('Invalid newbie day')
    if action == 'online_claim' and value.get('tier') not in ONLINE_TIERS:
        raise ValueError('Invalid online tier')
    if action == 'quest_claim' and value.get('quest_id') not in DAILY_QUESTS:
        raise ValueError('Invalid quest id')
    if action == 'redeem_code':
        code = str(value.get('code') or '').strip().upper()
        if not _CODE_RE.fullmatch(code):
            raise ValueError('Giftcode chứa ký tự không hợp lệ.')
        value['code'] = code
    return value


def _build_view(db, profile_id: int, ev: dict, dt: datetime, now_int: int, midnight_sec: int) -> dict:
    days_in_month = calendar.monthrange(dt.year, dt.month)[1]
    today_day = dt.day
    played_today, wins_today = _match_stats_today(db, profile_id, midnight_sec)
    online_elapsed = max(0, now_int - int(ev.get('online_start_ts', now_int)))
    spins_left = max(0, DAILY_FREE_SPINS - int(ev.get('daily_spins_used', 0))) + int(ev.get('bonus_spins', 0))
    newbie_unlocked = min(7, max(1, len(ev.get('login_days', []))))

    quest_progress = {
        'q_checkin': 1 if today_day in ev['checked_days'] else 0,
        'q_play1': min(1, played_today),
        'q_win1': min(1, wins_today),
        'q_spin1': 1 if int(ev.get('daily_spins_used', 0)) >= 1 else 0,
    }
    quests = []
    for qid, qmeta in DAILY_QUESTS.items():
        prog = quest_progress[qid]
        quests.append({
            'id': qid,
            'title': qmeta['title'],
            'progress': prog,
            'target': qmeta['target'],
            'done': prog >= qmeta['target'],
            'claimed': qid in ev['quests_claimed'],
            'rewards': qmeta['rewards'],
        })

    online_tiers = []
    for tier_id, tmeta in ONLINE_TIERS.items():
        online_tiers.append({
            'tier': tier_id,
            'label': tmeta['label'],
            'required_seconds': tmeta['seconds'],
            'ready': online_elapsed >= tmeta['seconds'],
            'claimed': tier_id in ev['online_claimed'],
            'rewards': tmeta['rewards'],
        })

    newbie_days = []
    for day in range(1, 8):
        newbie_days.append({
            'day': day,
            'unlocked': day <= newbie_unlocked,
            'claimed': day in ev['newbie_claimed'],
            'rewards': NEWBIE_DAYS[day],
        })

    milestones = []
    for target, mmeta in CHECKIN_MILESTONES.items():
        milestones.append({
            'target': target,
            'label': mmeta['label'],
            'ready': len(ev['checked_days']) >= target,
            'claimed': target in ev['milestones_claimed'],
            'rewards': mmeta['rewards'],
        })

    has_pending = (
        (today_day not in ev['checked_days'])
        or any(m['ready'] and not m['claimed'] for m in milestones)
        or any(d['unlocked'] and not d['claimed'] for d in newbie_days)
        or any(t['ready'] and not t['claimed'] for t in online_tiers)
        or any(q['done'] and not q['claimed'] for q in quests)
        or (spins_left > 0)
    )

    return {
        'server_time': now_int,
        'month': dt.month,
        'year': dt.year,
        'days_in_month': days_in_month,
        'today_day': today_day,
        'checked_days': sorted(ev['checked_days']),
        'checkin_daily_rewards': CHECKIN_DAILY_REWARDS,
        'milestones': milestones,
        'newbie_unlocked_days': newbie_unlocked,
        'newbie_days': newbie_days,
        'online_elapsed_sec': online_elapsed,
        'online_tiers': online_tiers,
        'spins_left': spins_left,
        'wheel_slices': [{'index': s['index'], 'label': s['label']} for s in WHEEL_SLICES],
        'quests': quests,
        'codes_redeemed': list(ev['codes_redeemed']),
        'available_codes_hint': list(GIFTCODES.keys()),
        'has_pending': has_pending,
    }


def _grant_commit(db, state, profile_id: int, rewards_rows: list[dict]) -> list[tuple[int, bytes]]:
    plan = mail_rewards.plan(db, profile_id, _bare_rewards(rewards_rows))
    return mail_rewards.commit_plan(db, state, plan)


def apply(state: dict, body: bytes, db) -> tuple[list[tuple[int, bytes]], str | None]:
    request_id, action = '', ''
    try:
        req = decode_request(body)
        request_id, action = req['request_id'], req['action']
        profile_id = int(state.get('char_id') or 0)
        if profile_id <= 0 or profile_id != storage.profile_id():
            raise RewardError('profile_mismatch', 'Phiên game không khớp nhân vật.')
        ts, dt, midnight_sec = _vn_now()
        now_int = int(ts)
        date_str = dt.strftime('%Y-%m-%d')
        month_str = dt.strftime('%Y-%m')

        if not db.in_transaction:
            db.execute('BEGIN IMMEDIATE')
        db.execute(
            'CREATE TABLE IF NOT EXISTS player_events_v1 ('
            'profile_id INTEGER PRIMARY KEY REFERENCES characters(profile_id),'
            'state TEXT NOT NULL, updated_at INTEGER NOT NULL)'
        )
        row = db.execute('SELECT state FROM player_events_v1 WHERE profile_id=?', (profile_id,)).fetchone()
        if row is None:
            ev = _default_state(date_str, month_str, now_int)
            changed = True
        else:
            ev = json.loads(row['state'])
            changed = _sync_date(ev, date_str, month_str, now_int)

        native: list[tuple[int, bytes]] = []
        notice = ''
        granted_labels: list[str] = []
        extra: dict = {}

        if action == 'checkin':
            if dt.day in ev['checked_days']:
                raise RewardError('already_checked', 'Hôm nay bạn đã điểm danh rồi.')
            native = _grant_commit(db, state, profile_id, CHECKIN_DAILY_REWARDS)
            ev['checked_days'].append(dt.day)
            ev['bonus_spins'] = int(ev.get('bonus_spins', 0)) + 1
            changed = True
            granted_labels = [r['label'] for r in CHECKIN_DAILY_REWARDS] + ['+1 Lượt Vòng Quay']
            notice = 'Điểm danh thành công! Nhận: ' + ', '.join(granted_labels)

        elif action == 'checkin_milestone':
            target = req['target']
            meta = CHECKIN_MILESTONES[target]
            if len(ev['checked_days']) < target:
                raise RewardError('not_enough_days', f'Cần điểm danh đủ {target} ngày trong tháng.')
            if target in ev['milestones_claimed']:
                raise RewardError('already_claimed', f'Bạn đã nhận quà {meta["label"]} rồi.')
            native = _grant_commit(db, state, profile_id, meta['rewards'])
            ev['milestones_claimed'].append(target)
            changed = True
            granted_labels = [r['label'] for r in meta['rewards']]
            notice = f'Đã nhận quà {meta["label"]}: ' + ', '.join(granted_labels)

        elif action == 'newbie_claim':
            day = req['day']
            unlocked = min(7, max(1, len(ev.get('login_days', []))))
            if day > unlocked:
                raise RewardError('locked_day', f'Đăng nhập sang ngày thứ {day} để mở khóa phần thưởng này.')
            if day in ev['newbie_claimed']:
                raise RewardError('already_claimed', f'Đã nhận Quà Tân Thủ ngày {day} rồi.')
            rewards = NEWBIE_DAYS[day]
            native = _grant_commit(db, state, profile_id, rewards)
            ev['newbie_claimed'].append(day)
            changed = True
            granted_labels = [r['label'] for r in rewards]
            notice = f'Đã nhận Quà Tân Thủ Ngày {day}: ' + ', '.join(granted_labels)

        elif action == 'online_claim':
            tier = req['tier']
            tmeta = ONLINE_TIERS[tier]
            elapsed = max(0, now_int - int(ev.get('online_start_ts', now_int)))
            if elapsed < tmeta['seconds']:
                rem = tmeta['seconds'] - elapsed
                raise RewardError('online_not_ready', f'Cần thêm {rem} giây nữa để nhận {tmeta["label"]}.')
            if tier in ev['online_claimed']:
                raise RewardError('already_claimed', f'Hôm nay bạn đã nhận {tmeta["label"]} rồi.')
            native = _grant_commit(db, state, profile_id, tmeta['rewards'])
            ev['online_claimed'].append(tier)
            changed = True
            granted_labels = [r['label'] for r in tmeta['rewards']]
            notice = f'Đã nhận {tmeta["label"]}: ' + ', '.join(granted_labels)

        elif action == 'spin':
            free_rem = max(0, DAILY_FREE_SPINS - int(ev.get('daily_spins_used', 0)))
            bonus_rem = int(ev.get('bonus_spins', 0))
            if free_rem + bonus_rem <= 0:
                raise RewardError('no_spins', 'Hết lượt quay hôm nay! Hãy Điểm danh để nhận thêm lượt hoặc quay lại ngày mai.')
            total_w = sum(s['weight'] for s in WHEEL_SLICES)
            pick = secrets.randbelow(total_w)
            chosen = WHEEL_SLICES[0]
            acc = 0
            for s in WHEEL_SLICES:
                acc += s['weight']
                if pick < acc:
                    chosen = s
                    break
            native = _grant_commit(db, state, profile_id, chosen['rewards'])
            if free_rem > 0:
                ev['daily_spins_used'] = int(ev.get('daily_spins_used', 0)) + 1
            else:
                ev['bonus_spins'] = bonus_rem - 1
            changed = True
            extra['spin_result'] = {'index': chosen['index'], 'label': chosen['label']}
            granted_labels = [chosen['label']]
            notice = f'Chúc mừng! Bạn quay trúng: {chosen["label"]}'

        elif action == 'quest_claim':
            qid = req['quest_id']
            qmeta = DAILY_QUESTS[qid]
            if qid in ev['quests_claimed']:
                raise RewardError('already_claimed', 'Hôm nay bạn đã nhận thưởng nhiệm vụ này rồi.')
            played_today, wins_today = _match_stats_today(db, profile_id, midnight_sec)
            done = {
                'q_checkin': dt.day in ev['checked_days'],
                'q_play1': played_today >= 1,
                'q_win1': wins_today >= 1,
                'q_spin1': int(ev.get('daily_spins_used', 0)) >= 1,
            }[qid]
            if not done:
                raise RewardError('quest_incomplete', f'Chưa hoàn thành nhiệm vụ: {qmeta["title"]}.')
            native = _grant_commit(db, state, profile_id, qmeta['rewards'])
            ev['quests_claimed'].append(qid)
            changed = True
            granted_labels = [r['label'] for r in qmeta['rewards']]
            notice = f'Hoàn thành nhiệm vụ "{qmeta["title"]}": ' + ', '.join(granted_labels)

        elif action == 'redeem_code':
            code = req['code']
            cmeta = GIFTCODES.get(code)
            if cmeta is None:
                raise RewardError('invalid_code', f'Giftcode "{code}" không tồn tại hoặc đã hết hạn.')
            if code in ev['codes_redeemed']:
                raise RewardError('code_used', f'Tài khoản đã sử dụng Giftcode "{code}" rồi.')
            native = _grant_commit(db, state, profile_id, cmeta['rewards'])
            ev['codes_redeemed'].append(code)
            changed = True
            granted_labels = [r['label'] for r in cmeta['rewards']]
            notice = f'Đổi mã {code} thành công! Nhận: ' + ', '.join(granted_labels)

        if changed:
            db.execute(
                'INSERT INTO player_events_v1(profile_id, state, updated_at) VALUES(?,?,?) '
                'ON CONFLICT(profile_id) DO UPDATE SET state=excluded.state, updated_at=excluded.updated_at',
                (profile_id, json.dumps(ev, ensure_ascii=False, separators=(',', ':')), now_int),
            )

        view = _build_view(db, profile_id, ev, dt, now_int, midnight_sec)
        reply_frame = _packet({
            'request_id': request_id,
            'action': action,
            'ok': True,
            'notice': notice,
            'granted': granted_labels,
            'events': view,
            **extra,
        })
        db.commit()
        return native + [reply_frame], None
    except (RewardError, ValueError, UnicodeError, struct.error) as exc:
        db.rollback()
        err = exc if isinstance(exc, RewardError) else RewardError('events_invalid', str(exc))
        return [_packet({'request_id': request_id, 'action': action, 'ok': False, 'error': err.envelope()})], str(err)
    except BaseException:
        db.rollback()
        raise
