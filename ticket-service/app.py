"""Ticket Service - Flask + PostgreSQL + Redis (cache-aside).

Dịch vụ KHÔNG giữ trạng thái (stateless): dữ liệu bền vững ở PostgreSQL,
dữ liệu cache ở Redis dùng chung -> có thể chạy nhiều bản sao (replica) phía sau load balancer.
"""
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import hmac
import json
import math
import os
import socket
import time
import unicodedata

import redis
from flask import Flask, jsonify, request
from psycopg2 import InterfaceError, OperationalError, pool
from psycopg2.extras import RealDictCursor
from werkzeug.exceptions import HTTPException

app = Flask(__name__)

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@postgres:5432/tickets_db")
REDIS_URL = os.environ.get("REDIS_URL", "redis://redis:6379/0")
AUTH_SECRET = os.environ.get("AUTH_SECRET", "ban-ve-gia-re-demo-secret").encode("utf-8")
LIST_TTL = int(os.environ.get("LIST_TTL", "30"))    # giây
STATS_TTL = int(os.environ.get("STATS_TTL", "60"))  # giây
HOSTNAME = os.environ.get("INSTANCE_NAME") or socket.gethostname()

MAX_TEXT_LEN = 100
MAX_EVENT_LEN = 150
MAX_TIER_NAME_LEN = 50
MAX_TIERS_PER_TICKET = 6
DEFAULT_CATEGORY = "Khac"
DEFAULT_PAGE_SIZE = 10
MAX_PAGE_SIZE = 100
DEFAULT_CAT_LIMIT = 20
MAX_CAT_LIMIT = 50

TIER_TEMPLATES = {
    "Âm nhạc": ("GA – Khu đứng", "VIP – Ghế ngồi", "VVIP – Sát sân khấu"),
    "Công nghệ": ("Standard", "Business – Kèm tiệc trưa", "All-Access – Kèm Workshop"),
    "Thể thao": ("Phổ thông", "Khán đài A", "VIP"),
    "Sân khấu": ("Ghế thường", "Ghế hạng A", "Ghế VIP"),
    "Triển lãm": ("Vé thường", "Vé + Audio Guide", "Combo VIP"),
    "Workshop": ("Cơ bản", "Nâng cao", "Trọn gói kèm dụng cụ"),
    "Giải trí": ("Tiêu chuẩn", "Combo + Buffet", "VIP Fast-track"),
}

EXTRA_EVENTS = [
    ("Đại nhạc hội EDM Countdown 2027 - Phố đi bộ Nguyễn Huệ TP.HCM", 990000, 600, "Âm nhạc"),
    ("AWS Community Day Vietnam 2026 - TP.HCM", 200000, 300, "Công nghệ"),
    ("Workshop Kubernetes & Docker Thực chiến - Hà Nội", 450000, 60, "Công nghệ"),
    ("Giải Bóng chuyền Nữ Quốc tế VTV Cup - Hà Nội", 180000, 220, "Thể thao"),
    ("Giải Quần vợt Vietnam Open - Sân Lan Anh TP.HCM", 350000, 140, "Thể thao"),
    ("Nhạc kịch Những Người Khốn Khổ - Nhà hát Hoà Bình TP.HCM", 750000, 120, "Sân khấu"),
    ("Triển lãm Ánh sáng Lumière Sài Gòn - TP.HCM", 250000, 300, "Triển lãm"),
    ("Triển lãm Di sản Áo dài Việt Nam - Bảo tàng Phụ nữ Hà Nội", 120000, 200, "Triển lãm"),
    ("Triển lãm Công nghệ AI & Robot Tương lai - Đà Nẵng", 150000, 260, "Triển lãm"),
    ("Workshop Vẽ Tranh Sơn Dầu Cho Người Mới - Hà Nội", 390000, 18, "Workshop"),
    ("Workshop Làm Nến Thơm & Hoa Khô - TP.HCM", 260000, 20, "Workshop"),
    ("Vé VinWonders Nam Hội An - Trọn gói Ngày", 650000, 500, "Giải trí"),
    ("Show Thực cảnh Ký Ức Hội An - Ghế ngồi", 600000, 240, "Giải trí"),
    ("Đêm nhạc Acoustic Trên Mây: Lululola Show - Đà Lạt", 520000, 110, "Âm nhạc"),
    ("Live Concert Anh Trai Vượt Ngàn Chông Gai - TP.HCM", 1100000, 480, "Âm nhạc"),
    ("Đêm nhạc Jazz & Saxophone Trịnh Công Sơn - Huế", 480000, 90, "Âm nhạc"),
    ("RockStorm trở lại: Đêm Lửa Cảng - Sân Lạch Tray Hải Phòng", 390000, 350, "Âm nhạc"),
    ("Hoà nhạc Acoustic Sunset By The Bay - Vịnh Hạ Long", 680000, 140, "Âm nhạc"),
    ("À Ố Show - Xiếc Tre Nghệ thuật tại Nhà hát Thành phố TP.HCM", 700000, 130, "Sân khấu"),
    ("Kịch tâm lý: Dế Mèn Phiêu Lưu Ký - Sân khấu IDECAF TP.HCM", 350000, 160, "Sân khấu"),
    ("Vở Vũ kịch Khổng Tước - Nhà hát Hồ Gươm Hà Nội", 950000, 85, "Sân khấu"),
    ("Đêm Cải lương Kinh điển: Tiếng Trống Mê Linh - TP.HCM", 280000, 150, "Sân khấu"),
    ("Kịch Kinh dị Đêm Trăng Máu - Sân khấu Thế Giới Trẻ TP.HCM", 240000, 9, "Sân khấu"),
    ("Show Tinh Hoa Bắc Bộ - Sân khấu Thực cảnh Mặt nước Hà Nội", 550000, 220, "Sân khấu"),
    ("Giải chạy Trail Đà Lạt Ultra Marathon 2026 - Cự ly 42km", 890000, 320, "Thể thao"),
    ("IRONMAN 70.3 Việt Nam - Ba môn Phối hợp Biển Đà Nẵng", 1450000, 180, "Thể thao"),
    ("Chung kết VCS Liên Minh Huyền Thoại 2026 - Nhà thi đấu Phú Thọ TP.HCM", 290000, 400, "Thể thao"),
    ("Đêm Võ thuật MMA Lion Championship 20 - Cung Quần Ngựa Hà Nội", 450000, 190, "Thể thao"),
    ("Giải Bơi - Chạy Aquaman Vietnam 2026 - Bãi Dài Nha Trang", 650000, 250, "Thể thao"),
    ("Vietnam Cyber Security & Zero-Trust Conference 2026 - Hà Nội", 420000, 210, "Công nghệ"),
    ("Vietnam AI & Data Engineering Day 2026 - Đà Nẵng", 250000, 260, "Công nghệ"),
    ("PyCon Vietnam 2026: Python, Backend & AI Agents - TP.HCM", 300000, 240, "Công nghệ"),
    ("Diễn đàn FinTech & Open Banking Việt Nam 2026 - TP.HCM", 550000, 150, "Công nghệ"),
    ("DevOps & Site Reliability Engineering Bootcamp - Hà Nội", 380000, 70, "Công nghệ"),
    ("Triển lãm Đa giác quan Monet & Những Khu Vườn Nước - TP.HCM", 360000, 240, "Triển lãm"),
    ("Vietnam Motor Show 2026 - Trung tâm SECC TP.HCM", 150000, 500, "Triển lãm"),
    ("Triển lãm Nhiếp ảnh Di sản Cố đô - Đại Nội Huế", 120000, 180, "Triển lãm"),
    ("Triển lãm Kiến trúc Xanh & Không gian Đương đại - Hà Nội", 160000, 210, "Triển lãm"),
    ("Triển lãm Vũ trụ & Thiên văn Khám phá Ngân Hà - TP.HCM", 220000, 280, "Triển lãm"),
    ("Triển lãm Gốm Cổ & Mỹ thuật Đông Dương - Bảo tàng Mỹ thuật Hà Nội", 110000, 160, "Triển lãm"),
    ("Workshop Điều chế Nước hoa Cá nhân hoá - Quận 1 TP.HCM", 480000, 16, "Workshop"),
    ("Workshop Cắm hoa Nghệ thuật Ikebana Nhật Bản - Hà Nội", 420000, 15, "Workshop"),
    ("Workshop Làm Bánh Ngọt Pháp Croissant & Tart - TP.HCM", 370000, 12, "Workshop"),
    ("Workshop Khắc dấu Cao su & In tranh Linocut - Đà Lạt", 290000, 20, "Workshop"),
    ("Workshop Terrarium Khu vườn Thu nhỏ Trong Bình Thủy tinh - Hà Nội", 330000, 7, "Workshop"),
    ("Workshop Chế tác Đồ da Thủ công Ví & Thắt lưng - Đà Nẵng", 450000, 18, "Workshop"),
    ("Vé VinWonders & Safari Phú Quốc - Combo Khám phá Trọn ngày", 950000, 420, "Giải trí"),
    ("Vé Cáp treo Hòn Thơm & Công viên Nước Aquatopia - Phú Quốc", 650000, 360, "Giải trí"),
    ("Vé Thủy cung Lotte World Aquarium Hà Nội - Trọn gói", 320000, 300, "Giải trí"),
    ("Du thuyền Ngắm Hoàng hôn & Ăn tối Trên Vịnh Hạ Long", 850000, 110, "Giải trí"),
    ("Vé VinWonders Nha Trang - Cáp treo Vượt biển & Nhạc nước", 800000, 380, "Giải trí"),
    ("Tour Khám phá Chợ nổi Cái Răng & Miệt vườn Sông nước - Cần Thơ", 290000, 95, "Giải trí"),
]

SAMPLE_BOOKING_CUSTOMERS = [
    (1, "Nguyễn Minh Quân", "quan.nguyen@vietticket.vn", 2, "BV-001-84201"),
    (2, "Trần Thu Thảo", "thuthao.tran@gmail.com", 3, "BV-002-84202"),
    (3, "Lê Hoàng Nam", "hoangnam.le@outlook.com", 1, "BV-003-84203"),
    (4, "Phạm Khánh Linh", "khanhlinh.pham@gmail.com", 2, "BV-004-84204"),
    (5, "Võ Đức Trọng", "ductrong.vo@techcorp.vn", 4, "BV-005-84205"),
    (6, "Đặng Ngọc Ánh", "ngocanh.dang@gmail.com", 2, "BV-006-84206"),
]

_pool = None
_schema_ready = False
_redis = redis.Redis.from_url(REDIS_URL, decode_responses=True,
                              socket_connect_timeout=1, socket_timeout=1)


class _TxHttpError(Exception):
    """Lỗi nghiệp vụ trong transaction: rollback tự động và trả mã HTTP chuẩn."""

    def __init__(self, status_code, message):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def db():
    """Connection pool PostgreSQL (tạo lười; mỗi tiến trình gunicorn có một pool)."""
    global _pool
    if _pool is None:
        _pool = pool.ThreadedConnectionPool(1, 12, DATABASE_URL)
    return _pool


def _reset_pool():
    global _pool
    old = _pool
    _pool = None
    if old is not None:
        try:
            old.closeall()
        except Exception:
            pass


def query(sql, params=None, fetch=True, commit=False):
    for attempt in range(2):
        p = db()
        conn = p.getconn()
        broken = False
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                cur.execute(sql, params)
                rows = cur.fetchall() if fetch else None
            if commit:
                conn.commit()
            else:
                conn.rollback()
            return rows
        except (OperationalError, InterfaceError):
            broken = True
            if attempt == 0:
                _reset_pool()
                continue
            raise
        except Exception:
            try:
                conn.rollback()
            except Exception:
                broken = True
            raise
        finally:
            try:
                p.putconn(conn, close=broken)
            except Exception:
                pass


def run_tx(fn):
    for attempt in range(2):
        p = db()
        conn = p.getconn()
        broken = False
        try:
            with conn.cursor(cursor_factory=RealDictCursor) as cur:
                result = fn(cur)
            conn.commit()
            return result
        except (OperationalError, InterfaceError):
            broken = True
            if attempt == 0:
                _reset_pool()
                continue
            raise
        except Exception:
            try:
                conn.rollback()
            except Exception:
                broken = True
            raise
        finally:
            try:
                p.putconn(conn, close=broken)
            except Exception:
                pass


def build_default_tiers(category, price, qty):
    names = TIER_TEMPLATES.get(category, ("Phổ thông", "Hạng A", "VIP"))
    base = round(float(price), 2)
    qty = int(qty)
    if qty < 3:
        return [(names[0], base, qty, 0)]
    mid = max(base, round(base * 1.6 / 10000) * 10000)
    top = max(mid, round(base * 2.5 / 10000) * 10000)
    q2 = max(1, (qty * 3) // 10)
    q3 = max(1, qty // 10)
    q1 = qty - q2 - q3
    return [
        (names[0], base, q1, 0),
        (names[1], mid, q2, 1),
        (names[2], top, q3, 2),
    ]


def ensure_schema():
    def _migrate(cur):
        cur.execute("SELECT pg_advisory_xact_lock(424242)")
        cur.execute(
            "SELECT to_regclass('public.tickets') AS t, "
            "to_regclass('public.ticket_tiers') AS tt, "
            "to_regclass('public.ticket_bookings') AS tb, "
            "to_regclass('public.ticket_seed_v2') AS sv2"
        )
        row = cur.fetchall()[0]
        if row["t"] is None:
            return False, False

        did_seed = False

        if row["tt"] is None:
            cur.execute(
                "CREATE TABLE ticket_tiers ("
                "id SERIAL PRIMARY KEY, "
                "ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, "
                "name VARCHAR(50) NOT NULL, "
                "price NUMERIC(12,2) NOT NULL CHECK (price >= 0), "
                "quantity INTEGER NOT NULL CHECK (quantity >= 0), "
                "sort_order INTEGER NOT NULL DEFAULT 0)"
            )
            cur.execute("CREATE INDEX idx_ticket_tiers_ticket ON ticket_tiers(ticket_id)")

        if row["sv2"] is None:
            did_seed = True
            cur.execute("CREATE TABLE ticket_seed_v2 (applied_at TIMESTAMPTZ PRIMARY KEY DEFAULT now())")
            for ev, pr, qt, cat in EXTRA_EVENTS:
                cur.execute(
                    "INSERT INTO tickets (event, price, quantity, category) "
                    "SELECT %s, %s, %s, %s WHERE NOT EXISTS (SELECT 1 FROM tickets WHERE event = %s)",
                    (ev, pr, qt, cat, ev),
                )

            cur.execute(
                "SELECT t.id, t.price, t.quantity, t.category FROM tickets t "
                "WHERE t.category = ANY(%s) "
                "AND NOT EXISTS (SELECT 1 FROM ticket_tiers tt WHERE tt.ticket_id = t.id)",
                (list(TIER_TEMPLATES.keys()),),
            )
            seeded_tickets = cur.fetchall()
            for t in seeded_tickets:
                for t_name, t_price, t_qty, sort_idx in build_default_tiers(t["category"], t["price"], t["quantity"]):
                    cur.execute(
                        "INSERT INTO ticket_tiers (ticket_id, name, price, quantity, sort_order) "
                        "VALUES (%s, %s, %s, %s, %s)",
                        (t["id"], t_name, t_price, t_qty, sort_idx),
                    )

        if row["tb"] is None:
            cur.execute(
                "CREATE TABLE ticket_bookings ("
                "id SERIAL PRIMARY KEY, "
                "code VARCHAR(40) NOT NULL UNIQUE, "
                "ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, "
                "event VARCHAR(150) NOT NULL, "
                "category VARCHAR(100) NOT NULL DEFAULT 'Khac', "
                "tier_id INTEGER, "
                "tier_name VARCHAR(50) NOT NULL DEFAULT '', "
                "quantity INTEGER NOT NULL CHECK (quantity >= 1), "
                "unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0), "
                "total_price NUMERIC(14,2) NOT NULL CHECK (total_price >= 0), "
                "buyer_id INTEGER, "
                "buyer_role VARCHAR(20) NOT NULL DEFAULT 'customer', "
                "buyer_name VARCHAR(100) NOT NULL, "
                "buyer_email VARCHAR(150) NOT NULL DEFAULT '', "
                "booked_at TIMESTAMPTZ NOT NULL DEFAULT now())"
            )
            cur.execute("CREATE INDEX idx_ticket_bookings_booked_at ON ticket_bookings(booked_at DESC)")
            cur.execute("CREATE INDEX idx_ticket_bookings_buyer ON ticket_bookings(buyer_role, buyer_id)")

            cur.execute(
                "SELECT id, event, price, category FROM tickets "
                "WHERE category = ANY(%s) ORDER BY id ASC LIMIT 6",
                (list(TIER_TEMPLATES.keys()),),
            )
            sample_tickets = cur.fetchall()
            for idx, (tk, cust) in enumerate(zip(sample_tickets, SAMPLE_BOOKING_CUSTOMERS)):
                buyer_id, buyer_name, buyer_email, qty, code = cust
                cur.execute(
                    "SELECT id, name, price FROM ticket_tiers WHERE ticket_id=%s ORDER BY sort_order ASC, id ASC LIMIT 2",
                    (tk["id"],),
                )
                tiers = cur.fetchall()
                if tiers:
                    chosen = tiers[idx % len(tiers)]
                    tier_id = chosen["id"]
                    tier_name = chosen["name"]
                    unit_price = float(chosen["price"])
                else:
                    tier_id = None
                    tier_name = ""
                    unit_price = float(tk["price"])
                total_price = round(unit_price * qty, 2)
                cur.execute(
                    "INSERT INTO ticket_bookings "
                    "(code, ticket_id, event, category, tier_id, tier_name, quantity, unit_price, total_price, "
                    "buyer_id, buyer_role, buyer_name, buyer_email, booked_at) "
                    "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'customer', %s, %s, now() - (%s * interval '1 hour'))",
                    (
                        code,
                        tk["id"],
                        tk["event"],
                        tk.get("category") or DEFAULT_CATEGORY,
                        tier_id,
                        tier_name,
                        qty,
                        unit_price,
                        total_price,
                        buyer_id,
                        buyer_name,
                        buyer_email,
                        (idx + 1) * 5,
                    ),
                )

        return True, did_seed

    ok, did_seed = run_tx(_migrate)
    if did_seed:
        cache_delete("tickets:list", "tickets:stats")
    return ok


def _maybe_ensure_schema():
    global _schema_ready
    if _schema_ready:
        return
    try:
        if ensure_schema():
            _schema_ready = True
    except Exception as err:
        app.logger.error("schema init deferred: %s", type(err).__name__)


def cache_get(key):
    """Redis lỗi -> coi như cache miss (suy giảm êm, hệ thống vẫn chạy)."""
    try:
        raw = _redis.get(key)
        return json.loads(raw) if raw else None
    except redis.RedisError:
        return None


def cache_set(key, value, ttl):
    try:
        _redis.setex(key, ttl, json.dumps(value))
    except redis.RedisError:
        pass


def cache_delete(*keys):
    try:
        _redis.delete(*keys)
    except redis.RedisError:
        pass


def clean_text(raw, max_len=MAX_TEXT_LEN):
    """Loại bỏ ký tự điều khiển, bỏ khoảng trắng đầu/cuối và cắt độ dài tối đa."""
    if raw is None:
        return ""
    cleaned = "".join(ch for ch in str(raw) if unicodedata.category(ch) != "Cc")
    return cleaned.strip()[:max_len].strip()


def escape_like(value):
    """Escape ký tự đặc biệt của ILIKE (\\, %, _) để khớp như ký tự thường."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def parse_bounded_int(raw, default, min_val, max_val=None):
    if raw is None or str(raw).strip() == "":
        return default
    try:
        val = int(str(raw).strip())
    except ValueError:
        return default
    if val < min_val:
        val = min_val
    if max_val is not None and val > max_val:
        val = max_val
    return val


def serialize_tier(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "price": float(row["price"]),
        "quantity": int(row["quantity"]),
    }


def serialize(row):
    return {
        "id": row["id"],
        "event": row["event"],
        "price": float(row["price"]),
        "quantity": row["quantity"],
        "category": row.get("category") or DEFAULT_CATEGORY,
        "created_at": row["created_at"].isoformat(),
    }


def serialize_booking(row):
    booked_at = row.get("booked_at")
    booked_iso = booked_at.isoformat() if hasattr(booked_at, "isoformat") else str(booked_at or "")
    return {
        "id": row["id"],
        "code": row["code"],
        "ticket_id": row["ticket_id"],
        "event": row["event"],
        "category": row.get("category") or DEFAULT_CATEGORY,
        "tier_id": row.get("tier_id"),
        "tier_name": row.get("tier_name") or "",
        "quantity": int(row["quantity"]),
        "unit_price": float(row["unit_price"]),
        "total_price": float(row["total_price"]),
        "buyer_id": row.get("buyer_id"),
        "buyer_role": row.get("buyer_role") or "customer",
        "buyer": row.get("buyer_name") or "",
        "buyer_email": row.get("buyer_email") or "",
        "booked_at": booked_iso,
    }


def attach_tiers(items):
    if not items:
        return items
    ids = [it["id"] for it in items]
    try:
        rows = query(
            "SELECT * FROM ticket_tiers WHERE ticket_id = ANY(%s) "
            "ORDER BY ticket_id ASC, sort_order ASC, id ASC",
            (ids,),
        )
        grouped = {}
        for r in rows:
            grouped.setdefault(r["ticket_id"], []).append(serialize_tier(r))
        for it in items:
            it["tiers"] = grouped.get(it["id"], [])
    except Exception:
        for it in items:
            it["tiers"] = []
    return items


def _b64url_encode(raw_bytes):
    return base64.urlsafe_b64encode(raw_bytes).rstrip(b"=").decode("ascii")


def _b64url_decode(text):
    pad = "=" * ((4 - len(text) % 4) % 4)
    return base64.urlsafe_b64decode(text + pad)


def verify_bearer_token(auth_header):
    """Xác thực token HMAC-SHA256 phi trạng thái do User Service cấp (mọi replica đều kiểm tra độc lập)."""
    if not auth_header or not auth_header.lower().startswith("bearer "):
        return None
    token = auth_header[7:].strip()
    dot = token.find(".")
    if dot <= 0:
        return None
    body_b64, sig = token[:dot], token[dot + 1:]
    try:
        expected = _b64url_encode(hmac.new(AUTH_SECRET, body_b64.encode("ascii"), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return None
        claims = json.loads(_b64url_decode(body_b64).decode("utf-8"))
        if not isinstance(claims, dict) or float(claims.get("exp", 0)) < time.time():
            return None
        return claims
    except Exception:
        return None


def require_roles(*allowed_roles):
    claims = verify_bearer_token(request.headers.get("Authorization", ""))
    if not claims:
        return None, (jsonify(error="Chưa đăng nhập hoặc phiên đã hết hạn"), 401)
    if allowed_roles and claims.get("role") not in allowed_roles:
        return None, (jsonify(error="Không đủ quyền thực hiện thao tác này"), 403)
    return claims, None


@app.errorhandler(Exception)
def handle_unexpected_error(err):
    if isinstance(err, HTTPException):
        return jsonify(error=err.description), err.code
    app.logger.error("Unhandled server error: %s", type(err).__name__)
    return jsonify(error="Lỗi hệ thống nội bộ"), 500


@app.get("/api/tickets/health")
def health():
    if request.args.get("detail") == "1":
        t_pg = time.perf_counter()
        pg_ok = True
        try:
            query("SELECT 1 AS ok")
        except Exception:
            pg_ok = False
        pg_ms = round((time.perf_counter() - t_pg) * 1000, 1)

        t_rd = time.perf_counter()
        redis_ok = True
        try:
            _redis.ping()
        except Exception:
            redis_ok = False
        redis_ms = round((time.perf_counter() - t_rd) * 1000, 1)

        return (
            jsonify(
                status="ok" if pg_ok else "error",
                served_by=HOSTNAME,
                pg_ok=pg_ok,
                pg_ms=pg_ms,
                redis_ok=redis_ok,
                redis_ms=redis_ms,
                degraded_cache=(not redis_ok),
            ),
            200 if pg_ok else 503,
        )
    return jsonify(status="ok", served_by=HOSTNAME)


@app.get("/api/tickets/whoami")
def whoami():
    return jsonify(served_by=HOSTNAME)


@app.get("/api/tickets/categories")
def list_categories():
    _maybe_ensure_schema()
    q = clean_text(request.args.get("q"), MAX_TEXT_LEN)
    limit = parse_bounded_int(request.args.get("limit"), DEFAULT_CAT_LIMIT, 1, MAX_CAT_LIMIT)
    if q:
        rows = query(
            "SELECT DISTINCT category FROM tickets "
            "WHERE category ILIKE %s ESCAPE '\\' "
            "ORDER BY category ASC LIMIT %s",
            (f"%{escape_like(q)}%", limit),
        )
    else:
        rows = query(
            "SELECT DISTINCT category FROM tickets ORDER BY category ASC LIMIT %s",
            (limit,),
        )
    items = [r["category"] for r in rows]
    return jsonify(items=items, total=len(items), served_by=HOSTNAME)


@app.get("/api/tickets")
def list_tickets():
    _maybe_ensure_schema()
    t0 = time.perf_counter()
    q = clean_text(request.args.get("q"), MAX_TEXT_LEN)
    category = clean_text(request.args.get("category"), MAX_TEXT_LEN)
    raw_page = request.args.get("page")
    raw_page_size = request.args.get("page_size")

    has_page = raw_page is not None and raw_page.strip() != ""
    has_page_size = raw_page_size is not None and raw_page_size.strip() != ""
    has_params = bool(q or category or has_page or has_page_size)

    if not has_params:
        data = cache_get("tickets:list")
        status = "HIT"
        if data is None:
            status = "MISS"
            data = attach_tiers([serialize(r) for r in query("SELECT * FROM tickets ORDER BY id ASC")])
            cache_set("tickets:list", data, LIST_TTL)
        total = len(data)
        page = 1
        page_size = total
        total_pages = 1 if total > 0 else 0
    else:
        status = "BYPASS"
        clauses = []
        params = []
        if q:
            clauses.append("event ILIKE %s ESCAPE '\\'")
            params.append(f"%{escape_like(q)}%")
        if category:
            clauses.append("category = %s")
            params.append(category)
        where_sql = (" WHERE " + " AND ".join(clauses)) if clauses else ""

        if has_page or has_page_size:
            page_size = parse_bounded_int(raw_page_size, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE)
            count_row = query(f"SELECT COUNT(*) AS cnt FROM tickets{where_sql}", tuple(params) or None)[0]
            total = int(count_row["cnt"])
            total_pages = (total + page_size - 1) // page_size if total > 0 else 0
            req_page = parse_bounded_int(raw_page, 1, 1)
            page = min(req_page, total_pages) if total_pages > 0 else 1
            if total == 0:
                data = []
            else:
                offset = (page - 1) * page_size
                rows = query(
                    f"SELECT * FROM tickets{where_sql} ORDER BY id ASC LIMIT %s OFFSET %s",
                    tuple(params) + (page_size, offset),
                )
                data = attach_tiers([serialize(r) for r in rows])
        else:
            rows = query(
                f"SELECT * FROM tickets{where_sql} ORDER BY id ASC",
                tuple(params) or None,
            )
            data = attach_tiers([serialize(r) for r in rows])
            total = len(data)
            page = 1
            page_size = total
            total_pages = 1 if total > 0 else 0

    resp = jsonify(
        items=data,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        cache=status,
        served_by=HOSTNAME,
        elapsed_ms=round((time.perf_counter() - t0) * 1000, 2),
    )
    resp.headers["X-Cache"] = status
    return resp


@app.get("/api/tickets/stats")
def stats():
    """Truy vấn 'nặng' MÔ PHỎNG: pg_sleep(0.5) giả lập phép tổng hợp tốn thời gian."""
    _maybe_ensure_schema()
    t0 = time.perf_counter()
    data = cache_get("tickets:stats")
    status = "HIT"
    if data is None:
        status = "MISS"
        row = query("""SELECT count(*) AS events, COALESCE(sum(quantity),0) AS total_tickets,
                              COALESCE(sum(price*quantity),0) AS potential_revenue
                       FROM tickets, pg_sleep(0.5)""")[0]
        data = {"events": int(row["events"]), "total_tickets": int(row["total_tickets"]),
                "potential_revenue": float(row["potential_revenue"])}
        cache_set("tickets:stats", data, STATS_TTL)
    resp = jsonify(stats=data, cache=status, served_by=HOSTNAME,
                   elapsed_ms=round((time.perf_counter() - t0) * 1000, 2))
    resp.headers["X-Cache"] = status
    return resp


@app.get("/api/tickets/<int:ticket_id>")
def get_ticket(ticket_id):
    _maybe_ensure_schema()
    rows = query("SELECT * FROM tickets WHERE id=%s", (ticket_id,))
    if not rows:
        return jsonify(error="not found"), 404
    item = attach_tiers([serialize(rows[0])])[0]
    return jsonify(ticket=item, served_by=HOSTNAME)


def _validate_tiers(raw):
    if raw is None:
        return None, None
    if not isinstance(raw, list) or len(raw) > MAX_TIERS_PER_TICKET:
        return None, f"Danh sách hạng vé không hợp lệ (tối đa {MAX_TIERS_PER_TICKET} hạng)"
    cleaned = []
    for item in raw:
        if not isinstance(item, dict):
            return None, "Dữ liệu hạng vé không hợp lệ"
        name = "".join(ch for ch in str(item.get("name", "") or "") if unicodedata.category(ch) != "Cc").strip()
        if not name or len(name) > MAX_TIER_NAME_LEN:
            return None, "Tên hạng vé từ 1 đến 50 ký tự"
        raw_p = item.get("price")
        raw_q = item.get("quantity")
        if isinstance(raw_p, bool) or isinstance(raw_q, bool):
            return None, "Giá và số lượng hạng vé phải là số"
        try:
            price = float(raw_p)
            quantity = int(raw_q)
            if float(raw_q) != quantity:
                return None, "Số lượng hạng vé phải là số nguyên"
        except (TypeError, ValueError):
            return None, "Giá và số lượng hạng vé phải là số"
        if not math.isfinite(price) or price < 0 or price > 9999999999.99 or quantity < 0:
            return None, "Giá hoặc số lượng hạng vé không hợp lệ"
        cleaned.append({"name": name, "price": price, "quantity": quantity})
    return cleaned, None


def _validate_ticket_payload(body):
    raw_event = body.get("event", "")
    raw_category = body.get("category")
    event = "".join(ch for ch in str(raw_event or "") if unicodedata.category(ch) != "Cc").strip()
    cat_clean = "".join(ch for ch in str(raw_category or "") if unicodedata.category(ch) != "Cc").strip()
    if len(event) > MAX_EVENT_LEN or len(cat_clean) > MAX_TEXT_LEN:
        return None, "dữ liệu vượt quá độ dài cho phép"
    category = cat_clean or DEFAULT_CATEGORY

    raw_price = body.get("price")
    raw_qty = body.get("quantity")
    if isinstance(raw_price, bool) or isinstance(raw_qty, bool):
        return None, "price và quantity phải là số"
    try:
        price = float(raw_price)
        quantity = int(raw_qty)
        if float(raw_qty) != quantity:
            return None, "quantity phải là số nguyên"
    except (TypeError, ValueError):
        return None, "price và quantity phải là số"
    if not math.isfinite(price) or not event or price < 0 or price > 9999999999.99 or quantity < 0:
        return None, "dữ liệu không hợp lệ"
    return (event, price, quantity, category), None


@app.post("/api/tickets")
def create_ticket():
    _maybe_ensure_schema()
    _, auth_err = require_roles("admin", "staff")
    if auth_err:
        return auth_err
    body = request.get_json(silent=True) or {}
    parsed, err_msg = _validate_ticket_payload(body)
    if err_msg:
        return jsonify(error=err_msg), 400
    tiers, tier_err = _validate_tiers(body.get("tiers")) if "tiers" in body else (None, None)
    if tier_err:
        return jsonify(error=tier_err), 400

    event, price, quantity, category = parsed
    if tiers:
        price = min(t["price"] for t in tiers)
        quantity = sum(t["quantity"] for t in tiers)

    def _do_create(cur):
        cur.execute(
            "INSERT INTO tickets (event, price, quantity, category) VALUES (%s,%s,%s,%s) RETURNING *",
            (event, price, quantity, category),
        )
        ticket_row = cur.fetchall()[0]
        if tiers:
            for idx, t in enumerate(tiers):
                cur.execute(
                    "INSERT INTO ticket_tiers (ticket_id, name, price, quantity, sort_order) "
                    "VALUES (%s, %s, %s, %s, %s)",
                    (ticket_row["id"], t["name"], t["price"], t["quantity"], idx),
                )
        return ticket_row

    row = run_tx(_do_create)
    cache_delete("tickets:list", "tickets:stats")  # vô hiệu hoá cache khi dữ liệu đổi
    item = attach_tiers([serialize(row)])[0]
    return jsonify(ticket=item, served_by=HOSTNAME), 201


def _redistribute_quantities(old_qtys, target_total):
    n = len(old_qtys)
    if n == 0:
        return []
    target = max(0, int(target_total))
    if target == 0:
        return [0] * n
    old_sum = sum(max(0, int(q)) for q in old_qtys)
    if old_sum > 0:
        raws = [(max(0, int(q)) * target) / old_sum for q in old_qtys]
        bases = [int(r) for r in raws]
        rem = target - sum(bases)
        order = sorted(range(n), key=lambda i: (-(raws[i] - bases[i]), i))
        for i in order[:rem]:
            bases[i] += 1
        return bases
    if n == 3:
        q2 = (target * 3) // 10
        q3 = target // 10
        q1 = target - q2 - q3
        return [q1, q2, q3]
    base, rem = divmod(target, n)
    return [base + (1 if i < rem else 0) for i in range(n)]


@app.put("/api/tickets/<int:ticket_id>")
def update_ticket(ticket_id):
    _maybe_ensure_schema()
    _, auth_err = require_roles("admin", "staff")
    if auth_err:
        return auth_err
    body = request.get_json(silent=True) or {}
    parsed, err_msg = _validate_ticket_payload(body)
    if err_msg:
        return jsonify(error=err_msg), 400
    has_tiers_key = "tiers" in body and body.get("tiers") is not None
    tiers, tier_err = _validate_tiers(body.get("tiers")) if has_tiers_key else (None, None)
    if tier_err:
        return jsonify(error=tier_err), 400

    event, price, quantity, category = parsed

    def _do_update(cur):
        if has_tiers_key:
            eff_price = min(t["price"] for t in tiers) if tiers else price
            eff_qty = sum(t["quantity"] for t in tiers) if tiers else quantity
            cur.execute(
                "UPDATE tickets SET event=%s, price=%s, quantity=%s, category=%s WHERE id=%s RETURNING *",
                (event, eff_price, eff_qty, category, ticket_id),
            )
            rows = cur.fetchall()
            if not rows:
                return None
            cur.execute("DELETE FROM ticket_tiers WHERE ticket_id=%s", (ticket_id,))
            for idx, t in enumerate(tiers):
                cur.execute(
                    "INSERT INTO ticket_tiers (ticket_id, name, price, quantity, sort_order) "
                    "VALUES (%s, %s, %s, %s, %s)",
                    (ticket_id, t["name"], t["price"], t["quantity"], idx),
                )
            return rows[0]

        cur.execute(
            "SELECT * FROM ticket_tiers WHERE ticket_id=%s ORDER BY sort_order ASC, id ASC",
            (ticket_id,),
        )
        existing_tiers = cur.fetchall()
        if existing_tiers:
            new_qtys = _redistribute_quantities([int(t["quantity"]) for t in existing_tiers], quantity)
            old_prices = [float(t["price"]) for t in existing_tiers]
            old_min_p = min(old_prices)
            if abs(price - old_min_p) > 1e-6:
                if old_min_p > 0:
                    ratio = price / old_min_p
                    new_prices = []
                    for op in old_prices:
                        if abs(op - old_min_p) <= 1e-6:
                            new_prices.append(round(price, 2))
                        else:
                            scaled = op * ratio
                            if scaled >= 10000:
                                scaled = round(scaled / 1000.0) * 1000.0
                            else:
                                scaled = round(scaled, 2)
                            new_prices.append(max(round(price, 2), scaled))
                else:
                    mults = (1.0, 1.6, 2.5)
                    new_prices = [
                        round(price * mults[min(i, len(mults) - 1)], 2)
                        for i in range(len(existing_tiers))
                    ]
            else:
                new_prices = old_prices

            for t, np, nq in zip(existing_tiers, new_prices, new_qtys):
                cur.execute(
                    "UPDATE ticket_tiers SET price=%s, quantity=%s WHERE id=%s",
                    (np, nq, t["id"]),
                )
            eff_price = min(new_prices)
            eff_qty = sum(new_qtys)
            cur.execute(
                "UPDATE tickets SET event=%s, price=%s, quantity=%s, category=%s WHERE id=%s RETURNING *",
                (event, eff_price, eff_qty, category, ticket_id),
            )
        else:
            cur.execute(
                "UPDATE tickets SET event=%s, price=%s, quantity=%s, category=%s WHERE id=%s RETURNING *",
                (event, price, quantity, category, ticket_id),
            )
        rows = cur.fetchall()
        return rows[0] if rows else None

    row = run_tx(_do_update)
    if not row:
        return jsonify(error="not found"), 404
    cache_delete("tickets:list", "tickets:stats")
    item = attach_tiers([serialize(row)])[0]
    return jsonify(ticket=item, served_by=HOSTNAME)


@app.delete("/api/tickets/<int:ticket_id>")
def delete_ticket(ticket_id):
    _maybe_ensure_schema()
    _, auth_err = require_roles("admin", "staff")
    if auth_err:
        return auth_err
    rows = query("DELETE FROM tickets WHERE id=%s RETURNING *", (ticket_id,), commit=True)
    if not rows:
        return jsonify(error="not found"), 404
    cache_delete("tickets:list", "tickets:stats")
    return jsonify(deleted=serialize(rows[0]), served_by=HOSTNAME)


@app.post("/api/tickets/<int:ticket_id>/book")
def book_ticket(ticket_id):
    _maybe_ensure_schema()
    claims, auth_err = require_roles("customer", "staff", "admin")
    if auth_err:
        return auth_err
    body = request.get_json(silent=True) or {}
    raw_qty = body.get("quantity", 1)
    if isinstance(raw_qty, bool):
        return jsonify(error="Số lượng đặt không hợp lệ (1–20 vé)"), 400
    try:
        qty_str = str(raw_qty).strip()
        if not qty_str.isdigit():
            raise ValueError
        qty = int(qty_str)
    except (TypeError, ValueError):
        return jsonify(error="Số lượng đặt không hợp lệ (1–20 vé)"), 400
    if qty < 1 or qty > 20:
        return jsonify(error="Mỗi lượt đặt từ 1 đến 20 vé"), 400

    tier_id = None
    raw_tier_id = body.get("tier_id")
    if raw_tier_id is not None and str(raw_tier_id).strip() != "":
        if isinstance(raw_tier_id, bool):
            return jsonify(error="Hạng vé không hợp lệ"), 400
        tier_str = str(raw_tier_id).strip()
        if not tier_str.isdigit() or int(tier_str) < 1:
            return jsonify(error="Hạng vé không hợp lệ"), 400
        tier_id = int(tier_str)

    def _do_book(cur):
        cur.execute("SELECT id FROM tickets WHERE id=%s FOR UPDATE", (ticket_id,))
        if not cur.fetchall():
            raise _TxHttpError(404, "not found")

        cur.execute("SELECT COUNT(*) AS cnt FROM ticket_tiers WHERE ticket_id=%s", (ticket_id,))
        tier_count = int(cur.fetchall()[0]["cnt"])
        if tier_count > 0 and tier_id is None:
            raise _TxHttpError(400, "Vui lòng chọn hạng vé")

        tier_row = None
        if tier_id is not None:
            cur.execute(
                "UPDATE ticket_tiers SET quantity = quantity - %s "
                "WHERE id=%s AND ticket_id=%s AND quantity >= %s RETURNING *",
                (qty, tier_id, ticket_id, qty),
            )
            updated_tier = cur.fetchall()
            if not updated_tier:
                cur.execute("SELECT id FROM ticket_tiers WHERE id=%s AND ticket_id=%s", (tier_id, ticket_id))
                if not cur.fetchall():
                    raise _TxHttpError(404, "Không tìm thấy hạng vé")
                raise _TxHttpError(409, "Số lượng vé tồn kho không đủ")
            tier_row = updated_tier[0]

        cur.execute(
            "UPDATE tickets SET quantity = quantity - %s WHERE id=%s AND quantity >= %s RETURNING *",
            (qty, ticket_id, qty),
        )
        updated = cur.fetchall()
        if not updated:
            raise _TxHttpError(409, "Số lượng vé tồn kho không đủ")
        ticket_row = updated[0]
        unit_price = float(tier_row["price"]) if tier_row else float(ticket_row["price"])
        total_price = round(unit_price * qty, 2)
        rand_num = (int(time.time() * 1000) ^ int.from_bytes(os.urandom(2), "big")) % 100000
        code = f"BV-{ticket_id:03d}-{rand_num:05d}"
        raw_sub = claims.get("sub")
        buyer_id = raw_sub if isinstance(raw_sub, int) and not isinstance(raw_sub, bool) else None
        buyer_role = clean_text(claims.get("role") or "customer", 20) or "customer"
        buyer_name = clean_text(claims.get("name") or "Khách hàng", MAX_TEXT_LEN) or "Khách hàng"
        buyer_email = clean_text(claims.get("email") or claims.get("username") or "", 150)

        cur.execute(
            "INSERT INTO ticket_bookings "
            "(code, ticket_id, event, category, tier_id, tier_name, quantity, unit_price, total_price, "
            "buyer_id, buyer_role, buyer_name, buyer_email) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING *",
            (
                code,
                ticket_row["id"],
                ticket_row["event"],
                ticket_row.get("category") or DEFAULT_CATEGORY,
                tier_row["id"] if tier_row else None,
                tier_row["name"] if tier_row else "",
                qty,
                unit_price,
                total_price,
                buyer_id,
                buyer_role,
                buyer_name,
                buyer_email,
            ),
        )
        booking_row = cur.fetchall()[0]
        return ticket_row, booking_row

    try:
        row, booking_row = run_tx(_do_book)
    except _TxHttpError as err:
        return jsonify(error=err.message), err.status_code

    cache_delete("tickets:list", "tickets:stats")
    booking = serialize_booking(booking_row)
    item = attach_tiers([serialize(row)])[0]
    return jsonify(ticket=item, booking=booking, served_by=HOSTNAME)


@app.get("/api/tickets/bookings")
def list_all_bookings():
    """Danh sách toàn bộ vé khách hàng đã đặt (chỉ dành cho nhân viên và quản trị viên)."""
    _maybe_ensure_schema()
    _, auth_err = require_roles("admin", "staff")
    if auth_err:
        return auth_err

    q = clean_text(request.args.get("q"), MAX_TEXT_LEN)
    category = clean_text(request.args.get("category"), MAX_TEXT_LEN)
    raw_tid = request.args.get("ticket_id")
    limit = parse_bounded_int(request.args.get("limit"), 100, 1, 200)

    clauses = []
    params = []
    if q:
        pat = f"%{escape_like(q)}%"
        clauses.append(
            "(code ILIKE %s ESCAPE '\\' OR event ILIKE %s ESCAPE '\\' "
            "OR buyer_name ILIKE %s ESCAPE '\\' OR buyer_email ILIKE %s ESCAPE '\\')"
        )
        params.extend([pat, pat, pat, pat])
    if category:
        clauses.append("category = %s")
        params.append(category)
    if raw_tid is not None and str(raw_tid).strip().isdigit() and int(str(raw_tid).strip()) > 0:
        clauses.append("ticket_id = %s")
        params.append(int(str(raw_tid).strip()))

    where_sql = (" WHERE " + " AND ".join(clauses)) if clauses else ""

    sum_row = query(
        "SELECT COUNT(*) AS total_orders, "
        "COALESCE(SUM(quantity), 0) AS total_tickets_sold, "
        "COALESCE(SUM(total_price), 0) AS total_revenue, "
        "COUNT(DISTINCT COALESCE(NULLIF(LOWER(buyer_email), ''), LOWER(buyer_name))) AS unique_buyers "
        "FROM ticket_bookings"
    )[0]
    count_row = query(f"SELECT COUNT(*) AS cnt FROM ticket_bookings{where_sql}", tuple(params) or None)[0]
    rows = query(
        f"SELECT * FROM ticket_bookings{where_sql} ORDER BY booked_at DESC, id DESC LIMIT %s",
        tuple(params) + (limit,),
    )
    summary = {
        "total_orders": int(sum_row["total_orders"]),
        "total_tickets_sold": int(sum_row["total_tickets_sold"]),
        "total_revenue": float(sum_row["total_revenue"]),
        "unique_buyers": int(sum_row["unique_buyers"]),
    }
    return jsonify(
        items=[serialize_booking(r) for r in rows],
        total=int(count_row["cnt"]),
        summary=summary,
        served_by=HOSTNAME,
    )


@app.get("/api/tickets/bookings/mine")
def list_my_bookings():
    """Lịch sử vé điện tử của chính tài khoản đang đăng nhập."""
    _maybe_ensure_schema()
    claims, auth_err = require_roles("customer", "staff", "admin")
    if auth_err:
        return auth_err

    role = clean_text(claims.get("role") or "customer", 20) or "customer"
    raw_sub = claims.get("sub")
    if isinstance(raw_sub, int) and not isinstance(raw_sub, bool):
        rows = query(
            "SELECT * FROM ticket_bookings WHERE buyer_role = %s AND buyer_id = %s "
            "ORDER BY booked_at DESC, id DESC LIMIT %s",
            (role, raw_sub, 100),
        )
    else:
        buyer_name = clean_text(claims.get("name") or "", MAX_TEXT_LEN)
        rows = query(
            "SELECT * FROM ticket_bookings WHERE buyer_role = %s AND buyer_name = %s "
            "ORDER BY booked_at DESC, id DESC LIMIT %s",
            (role, buyer_name, 100),
        )
    return jsonify(
        items=[serialize_booking(r) for r in rows],
        total=len(rows),
        served_by=HOSTNAME,
    )


@app.put("/api/tickets/bookings/<int:booking_id>")
def update_booking(booking_id):
    """Chỉnh sửa đơn vé khách hàng (họ tên, email, hạng vé, số lượng) và tự đồng bộ tồn kho ACID."""
    _maybe_ensure_schema()
    _, auth_err = require_roles("admin", "staff")
    if auth_err:
        return auth_err

    body = request.get_json(silent=True) or {}
    has_buyer = ("buyer_name" in body) or ("buyer" in body)
    raw_buyer = body.get("buyer_name") if "buyer_name" in body else body.get("buyer")
    parsed_buyer = clean_text(raw_buyer, MAX_TEXT_LEN) if has_buyer else None
    if has_buyer and not parsed_buyer:
        return jsonify(error="Họ tên khách hàng không hợp lệ (1–100 ký tự)"), 400

    has_email = "buyer_email" in body
    parsed_email = clean_text(body.get("buyer_email"), 150) if has_email else None

    has_qty = "quantity" in body and body.get("quantity") is not None and str(body.get("quantity")).strip() != ""
    parsed_qty = None
    if has_qty:
        raw_qty = body.get("quantity")
        if isinstance(raw_qty, bool):
            return jsonify(error="Số lượng vé không hợp lệ (1–20 vé)"), 400
        try:
            qty_str = str(raw_qty).strip()
            if not qty_str.isdigit():
                raise ValueError
            parsed_qty = int(qty_str)
        except (TypeError, ValueError):
            return jsonify(error="Số lượng vé không hợp lệ (1–20 vé)"), 400
        if parsed_qty < 1 or parsed_qty > 20:
            return jsonify(error="Số lượng mỗi đơn từ 1 đến 20 vé"), 400

    has_tier = "tier_id" in body and body.get("tier_id") is not None and str(body.get("tier_id")).strip() != ""
    parsed_tier_id = None
    if has_tier:
        raw_tier = body.get("tier_id")
        if isinstance(raw_tier, bool):
            return jsonify(error="Hạng vé không hợp lệ"), 400
        tier_str = str(raw_tier).strip()
        if not tier_str.isdigit() or int(tier_str) < 1:
            return jsonify(error="Hạng vé không hợp lệ"), 400
        parsed_tier_id = int(tier_str)

    def _do_update_booking(cur):
        cur.execute("SELECT * FROM ticket_bookings WHERE id=%s FOR UPDATE", (booking_id,))
        b_rows = cur.fetchall()
        if not b_rows:
            raise _TxHttpError(404, "Không tìm thấy đơn đặt vé")
        old_b = b_rows[0]
        tid = old_b["ticket_id"]

        cur.execute("SELECT * FROM tickets WHERE id=%s FOR UPDATE", (tid,))
        tk_rows = cur.fetchall()
        if not tk_rows:
            raise _TxHttpError(404, "Sự kiện của đơn vé không còn tồn tại")
        tk_row = tk_rows[0]

        cur.execute(
            "SELECT * FROM ticket_tiers WHERE ticket_id=%s ORDER BY sort_order ASC, id ASC",
            (tid,),
        )
        tiers = cur.fetchall()
        tier_map = {t["id"]: t for t in tiers}

        new_buyer_name = parsed_buyer if has_buyer else (old_b.get("buyer_name") or "Khách hàng")
        new_buyer_email = parsed_email if has_email else (old_b.get("buyer_email") or "")
        old_qty = int(old_b["quantity"])
        new_qty = parsed_qty if has_qty else old_qty
        old_tier_id = old_b.get("tier_id")

        if has_tier:
            if parsed_tier_id not in tier_map:
                raise _TxHttpError(404, "Không tìm thấy hạng vé thuộc sự kiện này")
            new_tier_id = parsed_tier_id
        else:
            new_tier_id = old_tier_id

        if new_tier_id == old_tier_id:
            delta = new_qty - old_qty
            if delta > 0:
                if new_tier_id is not None and new_tier_id in tier_map:
                    cur.execute(
                        "UPDATE ticket_tiers SET quantity = quantity - %s "
                        "WHERE id=%s AND ticket_id=%s AND quantity >= %s RETURNING *",
                        (delta, new_tier_id, tid, delta),
                    )
                    if not cur.fetchall():
                        raise _TxHttpError(409, "Số lượng vé tồn kho của hạng vé này không đủ")
                cur.execute(
                    "UPDATE tickets SET quantity = quantity - %s WHERE id=%s AND quantity >= %s RETURNING *",
                    (delta, tid, delta),
                )
                if not cur.fetchall():
                    raise _TxHttpError(409, "Số lượng vé tồn kho không đủ")
            elif delta < 0:
                refund = -delta
                if new_tier_id is not None and new_tier_id in tier_map:
                    cur.execute(
                        "UPDATE ticket_tiers SET quantity = quantity + %s "
                        "WHERE id=%s AND ticket_id=%s RETURNING *",
                        (refund, new_tier_id, tid),
                    )
                cur.execute(
                    "UPDATE tickets SET quantity = quantity + %s WHERE id=%s RETURNING *",
                    (refund, tid),
                )
        else:
            if old_tier_id is not None and old_tier_id in tier_map:
                cur.execute(
                    "UPDATE ticket_tiers SET quantity = quantity + %s "
                    "WHERE id=%s AND ticket_id=%s RETURNING *",
                    (old_qty, old_tier_id, tid),
                )
            cur.execute(
                "UPDATE tickets SET quantity = quantity + %s WHERE id=%s RETURNING *",
                (old_qty, tid),
            )
            if new_tier_id is not None:
                cur.execute(
                    "UPDATE ticket_tiers SET quantity = quantity - %s "
                    "WHERE id=%s AND ticket_id=%s AND quantity >= %s RETURNING *",
                    (new_qty, new_tier_id, tid, new_qty),
                )
                if not cur.fetchall():
                    raise _TxHttpError(409, "Số lượng vé tồn kho của hạng vé mới không đủ")
            cur.execute(
                "UPDATE tickets SET quantity = quantity - %s WHERE id=%s AND quantity >= %s RETURNING *",
                (new_qty, tid, new_qty),
            )
            if not cur.fetchall():
                raise _TxHttpError(409, "Số lượng vé tồn kho không đủ")

        if new_tier_id is not None and new_tier_id in tier_map:
            unit_price = float(tier_map[new_tier_id]["price"])
            tier_name = tier_map[new_tier_id]["name"]
        elif new_tier_id == old_tier_id:
            unit_price = float(old_b["unit_price"])
            tier_name = old_b.get("tier_name") or ""
        else:
            unit_price = float(tk_row["price"])
            tier_name = ""

        total_price = round(unit_price * new_qty, 2)
        cur.execute(
            "UPDATE ticket_bookings "
            "SET buyer_name=%s, buyer_email=%s, tier_id=%s, tier_name=%s, "
            "quantity=%s, unit_price=%s, total_price=%s "
            "WHERE id=%s RETURNING *",
            (new_buyer_name, new_buyer_email, new_tier_id, tier_name, new_qty, unit_price, total_price, booking_id),
        )
        return cur.fetchall()[0]

    try:
        updated_row = run_tx(_do_update_booking)
    except _TxHttpError as err:
        return jsonify(error=err.message), err.status_code

    cache_delete("tickets:list", "tickets:stats")
    return jsonify(booking=serialize_booking(updated_row), served_by=HOSTNAME)


@app.delete("/api/tickets/bookings/<int:booking_id>")
def delete_booking(booking_id):
    """Huỷ và xoá đơn vé khách hàng, tự động hoàn trả số lượng vé vào tồn kho sự kiện."""
    _maybe_ensure_schema()
    _, auth_err = require_roles("admin", "staff")
    if auth_err:
        return auth_err

    def _do_delete_booking(cur):
        cur.execute("SELECT * FROM ticket_bookings WHERE id=%s FOR UPDATE", (booking_id,))
        b_rows = cur.fetchall()
        if not b_rows:
            raise _TxHttpError(404, "Không tìm thấy đơn đặt vé")
        b_row = b_rows[0]
        tid = b_row["ticket_id"]
        qty = int(b_row["quantity"])
        tier_id = b_row.get("tier_id")

        cur.execute("SELECT id FROM tickets WHERE id=%s FOR UPDATE", (tid,))
        if cur.fetchall():
            if tier_id is not None:
                cur.execute(
                    "UPDATE ticket_tiers SET quantity = quantity + %s "
                    "WHERE id=%s AND ticket_id=%s RETURNING *",
                    (qty, tier_id, tid),
                )
            cur.execute(
                "UPDATE tickets SET quantity = quantity + %s WHERE id=%s RETURNING *",
                (qty, tid),
            )

        cur.execute("DELETE FROM ticket_bookings WHERE id=%s RETURNING *", (booking_id,))
        return cur.fetchall()[0]

    try:
        deleted_row = run_tx(_do_delete_booking)
    except _TxHttpError as err:
        return jsonify(error=err.message), err.status_code

    cache_delete("tickets:list", "tickets:stats")
    return jsonify(
        deleted=serialize_booking(deleted_row),
        restored_quantity=int(deleted_row["quantity"]),
        served_by=HOSTNAME,
    )


@app.post("/api/tickets/cache/flush")
def flush_demo_cache():
    """Xoá chủ động 2 khoá cache đọc (tickets:list, tickets:stats) phục vụ demo MISS -> HIT trực tiếp trên Web."""
    _maybe_ensure_schema()
    cache_delete("tickets:list", "tickets:stats")
    return jsonify(cleared=["tickets:list", "tickets:stats"], served_by=HOSTNAME)


@app.post("/api/tickets/demo/race-test")
def demo_race_test():
    """Mô phỏng N khách hàng đồng thời tranh mua K vé VIP trên PostgreSQL thật (SELECT ... FOR UPDATE)."""
    _maybe_ensure_schema()
    t0 = time.perf_counter()
    body = request.get_json(silent=True) or {}
    threads = parse_bounded_int(body.get("threads"), 12, 4, 16)
    stock = parse_bounded_int(body.get("stock"), 3, 1, 5)

    ev_name = f"drace-{int(time.time() * 1000)}"

    def _seed_temp(cur):
        cur.execute(
            "INSERT INTO tickets (event, price, quantity, category) VALUES (%s,%s,%s,%s) RETURNING *",
            (ev_name, 400000, stock, "Âm nhạc"),
        )
        tk_row = cur.fetchall()[0]
        cur.execute(
            "INSERT INTO ticket_tiers (ticket_id, name, price, quantity, sort_order) "
            "VALUES (%s, %s, %s, %s, %s) RETURNING *",
            (tk_row["id"], "VIP", 400000, stock, 0),
        )
        tr_row = cur.fetchall()[0]
        return tk_row["id"], tr_row["id"]

    tid, tier_id = run_tx(_seed_temp)

    def _attempt(worker_idx):
        wt0 = time.perf_counter()

        def _tx(cur):
            cur.execute("SELECT id FROM tickets WHERE id=%s FOR UPDATE", (tid,))
            if not cur.fetchall():
                return 404, None
            cur.execute(
                "UPDATE ticket_tiers SET quantity = quantity - %s "
                "WHERE id=%s AND ticket_id=%s AND quantity >= %s RETURNING *",
                (1, tier_id, tid, 1),
            )
            if not cur.fetchall():
                return 409, None
            cur.execute(
                "UPDATE tickets SET quantity = quantity - %s WHERE id=%s AND quantity >= %s RETURNING *",
                (1, tid, 1),
            )
            if not cur.fetchall():
                raise _TxHttpError(409, "Hết vé")
            code = f"BV-{tid:03d}-R{worker_idx:02d}"
            return 200, code

        try:
            st, code = run_tx(_tx)
        except _TxHttpError as err:
            st, code = err.status_code, None
        return {
            "thread": worker_idx,
            "status": st,
            "code": code,
            "ms": round((time.perf_counter() - wt0) * 1000, 1),
        }

    try:
        with ThreadPoolExecutor(max_workers=min(threads, 10)) as ex:
            results = list(ex.map(_attempt, range(1, threads + 1)))
        left_rows = query(
            "SELECT quantity FROM ticket_tiers WHERE id=%s AND ticket_id=%s",
            (tier_id, tid),
        )
        final_stock = int(left_rows[0]["quantity"]) if left_rows else 0
    finally:
        query("DELETE FROM tickets WHERE id=%s RETURNING *", (tid,), commit=True)

    results.sort(key=lambda r: r["thread"])
    succeeded = sum(1 for r in results if r["status"] == 200)
    rejected = sum(1 for r in results if r["status"] == 409)
    return jsonify(
        threads=threads,
        initial_stock=stock,
        succeeded=succeeded,
        rejected=rejected,
        final_stock=final_stock,
        overbooked=(final_stock < 0 or succeeded > stock),
        served_by=HOSTNAME,
        elapsed_ms=round((time.perf_counter() - t0) * 1000, 1),
        results=results,
    )
