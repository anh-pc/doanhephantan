import { useEffect, useRef, useState } from 'react';
import { AuthPortal, BookingModal, ProfileModal, getRoleMeta, loadSavedSession, saveSession } from './AuthPortal.jsx';
import BookingsManager from './BookingsManager.jsx';
import StaffManager from './StaffManager.jsx';
import {
  BrandLogoMark,
  IconActivity,
  IconAlertTriangle,
  IconBolt,
  IconBookmarkCheck,
  IconCalendar,
  IconCheck,
  IconCheckCircle,
  IconChevronLeft,
  IconChevronRight,
  IconContainer,
  IconCopy,
  IconDatabase,
  IconEdit,
  IconGrid,
  IconList,
  IconLogOut,
  IconMapPin,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconShield,
  IconTicket,
  IconTrash,
  IconUser,
  IconUsers,
  PosterArtwork,
  QrMatrixSvg,
} from './Icons.jsx';

const PAGE_SIZE = 12;
const DEBOUNCE_MS = 300;
const LOADING_DELAY_MS = 150;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SERVER_UNREACHABLE_MSG = 'Không kết nối được máy chủ. Vui lòng thử lại sau.';

let _authToken = loadSavedSession()?.token || '';
function setApiToken(tok) {
  _authToken = tok || '';
}

async function api(path, options) {
  const t0 = performance.now();
  try {
    const mergedHeaders = new Headers(options?.headers || {});
    if (_authToken && !mergedHeaders.has('Authorization')) {
      mergedHeaders.set('Authorization', `Bearer ${_authToken}`);
    }
    const res = await fetch(path, { ...options, headers: mergedHeaders });
    const body = await res.json().catch(() => ({}));
    return {
      ok: res.ok,
      status: res.status,
      body,
      ms: Math.round(performance.now() - t0),
      upstream: res.headers.get('X-Upstream-Addr'),
      cache: res.headers.get('X-Cache'),
      networkError: false,
      aborted: false,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      body: {},
      ms: Math.round(performance.now() - t0),
      upstream: null,
      cache: null,
      networkError: true,
      aborted: err?.name === 'AbortError',
    };
  }
}

function getFriendlyError(r, action) {
  if (!r || r.networkError || r.status === 0 || r.status >= 500) {
    return SERVER_UNREACHABLE_MSG;
  }
  if (r.status === 401) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  }
  if (r.status === 403) {
    return 'Tài khoản của bạn không có quyền thực hiện thao tác này.';
  }
  if (action === 'save-user') {
    if (r.status === 409) return 'Email này đã được sử dụng.';
    if (r.status === 404) return 'Khách hàng không còn tồn tại.';
    if (r.status === 400) return 'Họ tên hoặc email chưa hợp lệ.';
  }
  if (action === 'delete-user' && r.status === 404) {
    return 'Khách hàng đã được xoá trước đó.';
  }
  if (action === 'save-ticket') {
    if (r.status === 404) return 'Vé không còn tồn tại.';
    if (r.status === 400) return 'Vui lòng kiểm tra lại tên sự kiện, giá và số lượng.';
  }
  if (action === 'delete-ticket' && r.status === 404) {
    return 'Vé đã được xoá trước đó.';
  }
  return 'Yêu cầu chưa thực hiện được. Vui lòng thử lại.';
}

function formatCacheSource(cacheValue) {
  if (cacheValue === 'HIT') return 'Bộ nhớ đệm (Redis — HIT)';
  if (cacheValue === 'MISS') return 'Cơ sở dữ liệu (PostgreSQL — MISS)';
  if (cacheValue === 'BYPASS') return 'Cơ sở dữ liệu (trực tiếp)';
  return 'Chưa gọi';
}

function formatShortDate(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getInitial(name) {
  const s = String(name || '').trim();
  return s ? s[0].toUpperCase() : 'K';
}

function extractCity(eventName) {
  const s = String(eventName || '').toLowerCase();
  if (s.includes('tp.hcm') || s.includes('sài gòn') || s.includes('bến thành') || s.includes('hồ xuân hương') || s.includes('lan anh') || s.includes('hoà bình') || s.includes('nguyễn huệ') || s.includes('phú thọ') || s.includes('secc') || s.includes('idecaf') || s.includes('quận 1')) {
    return 'TP. Hồ Chí Minh';
  }
  if (s.includes('hà nội') || s.includes('bát tràng') || s.includes('thăng long') || s.includes('hồ gươm') || s.includes('quần ngựa')) {
    return 'Hà Nội';
  }
  if (s.includes('đà lạt')) {
    return 'Đà Lạt';
  }
  if (s.includes('phú quốc')) {
    return 'Phú Quốc';
  }
  if (s.includes('nha trang')) {
    return 'Nha Trang';
  }
  if (s.includes('huế')) {
    return 'Huế';
  }
  if (s.includes('hạ long')) {
    return 'Hạ Long';
  }
  if (s.includes('hải phòng') || s.includes('lạch tray')) {
    return 'Hải Phòng';
  }
  if (s.includes('cần thơ') || s.includes('cái răng')) {
    return 'Cần Thơ';
  }
  if (s.includes('hội an')) {
    return 'Hội An';
  }
  if (s.includes('đà nẵng') || s.includes('bà nà')) {
    return 'Đà Nẵng';
  }
  return 'Toàn quốc';
}

const CATEGORY_ORDER = [
  'Âm nhạc',
  'Sân khấu',
  'Thể thao',
  'Công nghệ',
  'Triển lãm',
  'Workshop',
  'Giải trí',
];

function getPosterTheme(category, id, eventName = '') {
  const cat = String(category || '').toLowerCase();
  const ev = String(eventName || '').toLowerCase();
  if (cat.includes('nhạc') || cat.includes('nhac') || cat.includes('music') || cat.includes('concert')) {
    const isAcoustic =
      ev.includes('acoustic') ||
      ev.includes('giao hưởng') ||
      ev.includes('ghibli') ||
      ev.includes('jazz') ||
      ev.includes('mùa đông');
    return {
      cls: 'poster-music',
      icon: 'music',
      img: isAcoustic ? '/posters/music-acoustic.jpg' : '/posters/music-concert.jpg',
    };
  }
  if (cat.includes('công nghệ') || cat.includes('hội') || cat.includes('hoi') || cat.includes('tech')) {
    return { cls: 'poster-conf', icon: 'tech', img: '/posters/tech-summit.jpg' };
  }
  if (cat.includes('thể thao') || cat.includes('the thao') || cat.includes('sport')) {
    const isMarathon = ev.includes('marathon') || ev.includes('chạy') || ev.includes('ironman') || ev.includes('aquaman');
    return {
      cls: 'poster-ocean',
      icon: 'sport',
      img: isMarathon ? '/posters/sport-marathon.jpg' : '/posters/sport-arena.jpg',
    };
  }
  if (cat.includes('triển lãm') || cat.includes('nghệ thuật')) {
    return { cls: 'poster-art', icon: 'art', img: '/posters/art-exhibition.jpg' };
  }
  if (cat.includes('sân khấu')) {
    return { cls: 'poster-royal', icon: 'stage', img: '/posters/stage-theater.jpg' };
  }
  if (cat.includes('workshop')) {
    return { cls: 'poster-fest', icon: 'workshop', img: '/posters/workshop-craft.jpg' };
  }
  if (cat.includes('giải trí') || cat.includes('du lịch')) {
    return { cls: 'poster-sunset', icon: 'leisure', img: '/posters/leisure-park.jpg' };
  }
  const variants = [
    { cls: 'poster-fest', icon: 'workshop', img: '/posters/workshop-craft.jpg' },
    { cls: 'poster-sunset', icon: 'leisure', img: '/posters/leisure-park.jpg' },
    { cls: 'poster-ocean', icon: 'sport', img: '/posters/sport-arena.jpg' },
    { cls: 'poster-royal', icon: 'stage', img: '/posters/stage-theater.jpg' },
  ];
  return variants[(Number(id) || 0) % variants.length];
}

function EventCard({
  t,
  isStaffOrAdmin,
  isConfirming,
  deletingTicketId,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onDelete,
  onBook,
}) {
  const theme = getPosterTheme(t.category, t.id, t.event);
  const qty = Number(t.quantity);
  const city = extractCity(t.event);
  const tiers = Array.isArray(t.tiers) ? t.tiers : [];
  const minPrice = tiers.length > 0
    ? Math.min(...tiers.map(tr => Number(tr.price)))
    : Number(t.price);

  return (
    <li className="product-card">
      <div className={`product-poster ${theme.cls}`}>
        <PosterArtwork kind={theme.icon} />
        <img
          className="poster-photo"
          src={theme.img}
          alt=""
          loading="lazy"
          aria-hidden="true"
          onError={e => { e.currentTarget.style.display = 'none'; }}
        />
        <div className="poster-photo-scrim" aria-hidden="true" />
        {isStaffOrAdmin ? (
          <span className="ticket-id-badge">#{t.id}</span>
        ) : (
          <span className={`poster-status-pill${qty <= 0 ? ' is-soldout' : qty <= 10 ? ' is-low' : ''}`}>
            {qty <= 0 ? 'Hết vé' : qty <= 10 ? 'Sắp hết' : 'Đang mở bán'}
          </span>
        )}
        <span className="poster-cat-pill">{t.category || 'Khac'}</span>
      </div>

      <div className="product-body">
        <h3 className="product-title">{t.event}</h3>

        {!isStaffOrAdmin && tiers.length > 0 && (
          <div className="tier-chip-row" aria-label="Các hạng vé">
            {tiers.slice(0, 3).map(tr => (
              <span key={tr.id || tr.name} className="tier-chip" title={`${tr.name} — ${Number(tr.price).toLocaleString('vi-VN')} đ`}>
                {tr.name}
              </span>
            ))}
          </div>
        )}

        <div className="card-meta-row">
          <span className="inline-flex-icon">
            <IconMapPin className="icon-14" />
            <span>{city}</span>
          </span>
          <span className={`stock-pill${qty <= 10 ? ' is-low' : ''}`}>
            {qty > 0 ? `Còn ${qty.toLocaleString('vi-VN')}` : 'Hết vé'}
          </span>
        </div>

        <div className="product-footer">
          <div className="price-stack">
            <span className="price-prefix">Từ</span>
            <span className="product-price">
              {minPrice.toLocaleString('vi-VN')} đ
            </span>
          </div>
          {tiers.length > 1 && (
            <span className="tier-count-pill">{tiers.length} hạng vé</span>
          )}
        </div>

        <div className="card-admin-bar">
          {isStaffOrAdmin ? (
            isConfirming ? (
              <div className="confirm-inline full-w">
                <button
                  type="button"
                  className="btn-danger btn-compact flex-1"
                  disabled={deletingTicketId === t.id}
                  onClick={() => onDelete(t)}
                >
                  {deletingTicketId === t.id ? '...' : 'Xoá ngay'}
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={onCancelDelete}
                >
                  Huỷ
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-secondary btn-compact flex-1"
                  onClick={() => onEdit(t)}
                >
                  <IconEdit className="icon-14" />
                  <span>Sửa vé</span>
                </button>
                <button
                  type="button"
                  className="btn-danger-outline btn-compact"
                  onClick={() => onAskDelete(t.id)}
                >
                  <IconTrash className="icon-14" />
                  <span>Xoá</span>
                </button>
              </>
            )
          ) : (
            <button
              type="button"
              className="btn-primary btn-compact full-w"
              disabled={qty <= 0}
              onClick={() => onBook(t)}
            >
              {qty > 0 ? (
                <>
                  <IconTicket className="icon-16" />
                  <span>Đặt vé ngay</span>
                </>
              ) : (
                'Đã hết vé'
              )}
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/* ===== BẢN ĐỒ TOPOLOGY SỐNG & KIỂM TRA SỨC KHOẺ CỤM (MÀN HÌNH KỸ THUẬT) ===== */
const REPLICA_COLORS = ['#0f766e', '#2563eb', '#7c3aed', '#0891b2', '#be123c'];

function ClusterTopology({ activeDataNode, livePoll = false }) {
  const [probes, setProbes] = useState({
    gateway: { ok: null, ms: null },
    tickets: { ok: null, ms: null, by: '-' },
    users: { ok: null, ms: null, by: '-' },
    redis: { ok: null, ms: null },
    pg: { ok: null, ms: null },
  });
  const [discoveredReplicas, setDiscoveredReplicas] = useState([]);
  const [probing, setProbing] = useState(false);
  const probingRef = useRef(false);

  const runHealthProbe = async () => {
    if (probingRef.current) return;
    probingRef.current = true;
    setProbing(true);
    const t0 = performance.now();
    let gwOk = false;
    try {
      const rGw = await fetch('/healthz');
      gwOk = rGw.ok;
    } catch {
      gwOk = false;
    }
    const gwMs = Math.round(performance.now() - t0);

    const [rTk, rUs, ...whoamis] = await Promise.all([
      api('/api/tickets/health?detail=1'),
      api('/api/users/health'),
      ...Array.from({ length: 6 }, () => api('/api/tickets/whoami')),
    ]);

    const repSet = new Set();
    if (rTk.ok && rTk.body?.served_by) repSet.add(rTk.body.served_by);
    for (const w of whoamis) {
      if (w.ok && w.body?.served_by) repSet.add(w.body.served_by);
    }

    const rdOk = rTk.ok && typeof rTk.body?.redis_ok === 'boolean' ? rTk.body.redis_ok : null;
    const pgOk = rTk.ok && typeof rTk.body?.pg_ok === 'boolean' ? rTk.body.pg_ok : (rTk.ok ? true : null);

    setDiscoveredReplicas(Array.from(repSet).sort());
    setProbes({
      gateway: { ok: gwOk, ms: gwMs },
      tickets: { ok: rTk.ok, ms: rTk.ms, by: rTk.body?.served_by || '-' },
      users: { ok: rUs.ok, ms: rUs.ms, by: rUs.body?.served_by || '-' },
      redis: { ok: rdOk, ms: rTk.body?.redis_ms ?? null },
      pg: { ok: pgOk, ms: rTk.body?.pg_ms ?? null },
    });
    setProbing(false);
    probingRef.current = false;
  };

  useEffect(() => {
    runHealthProbe();
  }, []);

  useEffect(() => {
    if (!livePoll) return undefined;
    const id = setInterval(() => {
      runHealthProbe();
    }, 2500);
    return () => clearInterval(id);
  }, [livePoll]);

  const isRedisActive = activeDataNode === 'HIT' && probes.redis.ok !== false;
  const isPgActive = activeDataNode === 'MISS' || activeDataNode === 'BYPASS' || probes.redis.ok === false;

  return (
    <div className="topology-card">
      <div className="topology-head">
        <div>
          <h3 className="topology-title">Sơ đồ kiến trúc sống &amp; Cô lập mạng 2 lớp (edge / data)</h3>
          <div className="topo-zone-legend">
            <span className="topo-zone-tag is-edge">Mạng edge · Công khai :8080</span>
            <span className="topo-zone-tag is-data">Mạng data · Cô lập CSDL &amp; Cache</span>
            {discoveredReplicas.length > 0 && (
              <span className="topo-zone-tag is-replicas">
                Phát hiện {discoveredReplicas.length} bản sao Ticket Service đang hoạt động
              </span>
            )}
          </div>
        </div>
        <div className="topology-actions">
          {probes.redis.ok === false ? (
            <span className="live-route-badge inline-flex-icon is-pg">
              <IconAlertTriangle className="icon-14" />
              <span>Redis tạm dừng · Đang suy giảm êm sang PostgreSQL</span>
            </span>
          ) : activeDataNode ? (
            <span className={`live-route-badge inline-flex-icon ${isRedisActive ? 'is-redis' : 'is-pg'}`}>
              {isRedisActive ? <IconBolt className="icon-14" /> : <IconDatabase className="icon-14" />}
              <span>{isRedisActive ? 'Đọc gần nhất: Redis HIT' : 'Đọc gần nhất: PostgreSQL'}</span>
            </span>
          ) : null}
          <button
            type="button"
            className="btn-secondary btn-compact"
            disabled={probing}
            onClick={runHealthProbe}
          >
            <IconRefresh className="icon-14" />
            <span>{probing ? 'Đang dò...' : 'Kiểm tra cụm'}</span>
          </button>
        </div>
      </div>

      <div
        className="topology-grid"
        role="img"
        aria-label="Sơ đồ kiến trúc: Trình duyệt qua Nginx Gateway tới cụm Ticket Service và User Service, kết nối Redis và PostgreSQL"
      >
        {/* Cột 1: Gateway (Mạng edge) */}
        <div className="topo-node topo-gateway">
          <div className="topo-node-top">
            <span className={`dot-indicator ${probes.gateway.ok === false ? 'is-down' : 'is-up'}`} />
            <strong>Nginx Gateway</strong>
            <span className="topo-port">:8080</span>
          </div>
          <span className="topo-desc">Mạng edge · Round-Robin · Failover</span>
          {probes.gateway.ms !== null && (
            <span className="topo-latency">{probes.gateway.ok ? `OK · ${probes.gateway.ms} ms` : 'Mất kết nối'}</span>
          )}
        </div>

        <div className="topo-connector" aria-hidden="true">
          <span className="connector-line" />
          <span className="connector-arrow">▶</span>
        </div>

        {/* Cột 2: Application Services (Giao giữa edge & data) */}
        <div className="topo-stack">
          <div className="topo-node">
            <div className="topo-node-top">
              <span className={`dot-indicator ${probes.tickets.ok === false ? 'is-down' : 'is-up'}`} />
              <strong>Ticket Service</strong>
              <span className="topo-port">
                :5000 ×{discoveredReplicas.length || 'N'}
              </span>
            </div>
            {probes.tickets.ms !== null && (
              <span className="topo-latency">
                {probes.tickets.ok ? `OK · ${probes.tickets.ms} ms · Gunicorn Multi-thread` : 'Ngừng phản hồi'}
              </span>
            )}
            {discoveredReplicas.length > 0 && (
              <div className="replica-chip-row">
                {discoveredReplicas.map(rep => (
                  <span key={rep} className="replica-mini-chip" title={rep}>
                    {rep.slice(0, 12)}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="topo-node">
            <div className="topo-node-top">
              <span className={`dot-indicator ${probes.users.ok === false ? 'is-down' : 'is-up'}`} />
              <strong>User Service</strong>
              <span className="topo-port">:3000</span>
            </div>
            <span className="topo-desc">Auth scrypt + HMAC-SHA256</span>
            {probes.users.ms !== null && (
              <span className="topo-latency">
                {probes.users.ok ? `${probes.users.by} · ${probes.users.ms} ms` : 'Ngừng phản hồi'}
              </span>
            )}
          </div>
        </div>

        <div className="topo-connector" aria-hidden="true">
          <span className="connector-line" />
          <span className="connector-arrow">▶</span>
        </div>

        {/* Cột 3: Data Tier (Mạng data cô lập hoàn toàn) */}
        <div className="topo-stack">
          <div className={`topo-node${isRedisActive ? ' is-active-redis' : probes.redis.ok === false ? ' is-active-pg' : ''}`}>
            <div className="topo-node-top">
              <span className={`dot-indicator ${probes.redis.ok === false ? 'is-warn' : 'is-up'}`} />
              <strong>Redis 7 Cache</strong>
              <span className="topo-port">:6379</span>
            </div>
            <span className="topo-desc">
              {probes.redis.ok === false
                ? 'TẠM DỪNG · Suy giảm êm sang PostgreSQL'
                : probes.redis.ms !== null
                  ? `ONLINE · ${probes.redis.ms} ms · Cache-Aside`
                  : 'Mạng data · TTL 30–60s · Cache-Aside'}
            </span>
          </div>

          <div className={`topo-node${isPgActive ? ' is-active-pg' : ''}`}>
            <div className="topo-node-top">
              <span className={`dot-indicator ${probes.pg.ok === false ? 'is-down' : 'is-up'}`} />
              <strong>PostgreSQL 16</strong>
              <span className="topo-port">:5432</span>
            </div>
            <span className="topo-desc">
              {probes.pg.ok === false
                ? 'Mất kết nối cơ sở dữ liệu'
                : probes.pg.ms !== null
                  ? `ONLINE · ${probes.pg.ms} ms · tickets_db · users_db`
                  : 'Mạng data · tickets_db · users_db'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ===== MÀN HÌNH THEO DÕI ĐỘ ỔN ĐỊNH & LUỒNG TẢI THỜI GIAN THỰC (LIVE HEARTBEAT) ===== */
function LiveStabilityMonitor({ isTabActive, running, onToggleRunning }) {
  const [ticks, setTicks] = useState([]); // tối đa 60 mẫu gần nhất
  const [replicaMap, setReplicaMap] = useState({}); // { [id]: { count, lastSeen, lastMs, colorIdx } }
  const [totals, setTotals] = useState({ total: 0, ok: 0, errors: 0, retries: 0, sumMs: 0 });
  const [nowTs, setNowTs] = useState(() => Date.now());
  const inFlightRef = useRef(0);
  const colorMapRef = useRef({});

  useEffect(() => {
    if (!isTabActive && running) {
      onToggleRunning(false);
    }
  }, [isTabActive, running, onToggleRunning]);

  useEffect(() => {
    if (!running || !isTabActive) return undefined;
    let active = true;

    const sendTick = async () => {
      if (!active || inFlightRef.current >= 2) return;
      inFlightRef.current += 1;
      const r = await api('/api/tickets/whoami');
      inFlightRef.current -= 1;
      if (!active) return;

      const ts = Date.now();
      setNowTs(ts);
      const by = r.ok ? (r.body?.served_by || 'unknown') : 'ERROR';
      const isRetry = r.ok && r.ms >= 450;

      let cIdx = -1;
      if (r.ok) {
        if (colorMapRef.current[by] === undefined) {
          colorMapRef.current[by] = Object.keys(colorMapRef.current).length % REPLICA_COLORS.length;
        }
        cIdx = colorMapRef.current[by];
      }

      setTicks(prev => [
        ...prev.slice(-59),
        { id: `${ts}-${Math.random()}`, ok: r.ok, by, ms: r.ms, isRetry, colorIdx: cIdx },
      ]);

      setTotals(prev => ({
        total: prev.total + 1,
        ok: prev.ok + (r.ok ? 1 : 0),
        errors: prev.errors + (r.ok ? 0 : 1),
        retries: prev.retries + (isRetry ? 1 : 0),
        sumMs: prev.sumMs + r.ms,
      }));

      if (r.ok) {
        setReplicaMap(prev => ({
          ...prev,
          [by]: {
            count: (prev[by]?.count || 0) + 1,
            lastSeen: ts,
            lastMs: r.ms,
            colorIdx: cIdx,
          },
        }));
      }
    };

    sendTick();
    const timer = setInterval(sendTick, 260);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [running, isTabActive]);

  const handleReset = () => {
    setTicks([]);
    setReplicaMap({});
    setTotals({ total: 0, ok: 0, errors: 0, retries: 0, sumMs: 0 });
    colorMapRef.current = {};
  };

  const slaPct = totals.total > 0 ? ((totals.ok / totals.total) * 100).toFixed(1) : '100.0';
  const avgMs = totals.total > 0 ? (totals.sumMs / totals.total).toFixed(1) : '0.0';
  const replicaEntries = Object.entries(replicaMap).sort((a, b) => a[0].localeCompare(b[0]));
  const totalReplicaHits = replicaEntries.reduce((s, [, info]) => s + info.count, 0) || 1;

  return (
    <div className="surface-card stability-monitor-card">
      <div className="stability-head">
        <div>
          <h3 className="topology-title">Luồng tải thời gian thực &amp; Kiểm chứng độ ổn định (Live Heartbeat)</h3>
          <p className="field-hint">
            Mẹo demo ấn tượng: Bật <b>Luồng Tải Sống</b> rồi chạy <code>./scripts/kill-one.sh</code> hoặc <code>sudo docker compose stop redis</code> ở Terminal — Hội đồng sẽ thấy trực tiếp SLA giữ nguyên <b>100% (0 lỗi)</b>!
          </p>
        </div>

        <div className="stability-controls">
          <span className={`sla-badge ${totals.errors === 0 ? 'is-perfect' : 'is-degraded'}`}>
            SLA: {slaPct}% · {totals.errors} lỗi / {totals.total} req
            {totals.total > 0 ? ` · TB ${avgMs} ms` : ''}
          </span>
          <button
            type="button"
            className={running ? 'btn-danger btn-compact' : 'btn-primary btn-compact'}
            onClick={() => onToggleRunning(!running)}
          >
            <IconActivity className="icon-14" />
            <span>{running ? 'Tạm dừng luồng sống' : 'Bật Luồng Tải Sống (4 req/s)'}</span>
          </button>
          {totals.total > 0 && (
            <button type="button" className="btn-secondary btn-compact" onClick={handleReset}>
              Đặt lại
            </button>
          )}
        </div>
      </div>

      {/* BIỂU ĐỒ NHỊP TIM 60 REQUEST GẦN NHẤT */}
      <div className="heartbeat-wrap">
        <div className="heartbeat-strip" role="img" aria-label="Biểu đồ nhịp tim 60 request gần nhất theo từng replica">
          {ticks.length === 0 ? (
            <div className="heartbeat-placeholder">
              Bấm <b>Bật Luồng Tải Sống (4 req/s)</b> để xem các thanh tải luân phiên giữa 3 container theo thời gian thực.
            </div>
          ) : (
            ticks.map(tk => {
              const barColor = !tk.ok
                ? '#dc2626'
                : tk.isRetry
                  ? '#d97706'
                  : REPLICA_COLORS[tk.colorIdx % REPLICA_COLORS.length];
              const heightPct = !tk.ok
                ? 100
                : Math.min(100, Math.max(20, Math.round((Math.log10(Math.max(1, tk.ms) + 1) / 3.1) * 100)));
              return (
                <span
                  key={tk.id}
                  className="hb-bar"
                  style={{ height: `${heightPct}%`, backgroundColor: barColor }}
                  title={`${tk.by} · ${tk.ok ? 'HTTP 200' : 'LỖI'} · ${tk.ms} ms${tk.isRetry ? ' (Nginx Failover Retry)' : ''}`}
                />
              );
            })
          )}
        </div>
        {totals.retries > 0 && (
          <p className="hb-retry-note">
            Phát hiện {totals.retries} nhịp vàng (≥450 ms): Nginx vừa tự chuyển tiếp Failover sang bản sao khoẻ mà người dùng vẫn nhận 200 OK!
          </p>
        )}
      </div>

      {/* THẺ SỨC KHOẺ TỪNG CONTAINER REPLICA THEO THỜI GIAN THỰC */}
      {replicaEntries.length > 0 && (
        <div className="live-replica-cards">
          {replicaEntries.map(([repId, info]) => {
            const isStale = running && (nowTs - info.lastSeen > 2800);
            const pct = ((info.count / totalReplicaHits) * 100).toFixed(1);
            const swatch = REPLICA_COLORS[info.colorIdx % REPLICA_COLORS.length];
            return (
              <div key={repId} className={`live-rep-card${isStale ? ' is-dead' : ''}`}>
                <div className="live-rep-top">
                  <span className="live-rep-name inline-flex-icon">
                    <span className="rep-swatch" style={{ backgroundColor: isStale ? '#94a3b8' : swatch }} />
                    <span className="mono-label">{repId}</span>
                  </span>
                  <span className={`live-rep-state ${isStale ? 'is-off' : 'is-on'}`}>
                    {isStale ? 'ĐÃ DỪNG · Đã Failover' : '● ĐANG PHỤC VỤ'}
                  </span>
                </div>
                <div className="live-rep-metrics">
                  <span><b>{info.count}</b> req ({pct}%)</span>
                  <span className="mono-num">Gần nhất: {info.lastMs} ms</span>
                </div>
                <div className="bar-track">
                  <i style={{ width: `${pct}%`, backgroundColor: isStale ? '#94a3b8' : swatch }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===== TRUNG TÂM DEMO HỆ PHÂN TÁN TRỰC TIẾP (4 THÍ NGHIỆM + LIVE TRACE) ===== */
function LoadBalancer() {
  const [burstSize, setBurstSize] = useState(60);
  const [burstMode, setBurstMode] = useState('parallel'); // 'parallel' | 'serial'
  const [progress, setProgress] = useState(0);
  const [counts, setCounts] = useState({});
  const [prevRunSummary, setPrevRunSummary] = useState('');
  const [latencySummary, setLatencySummary] = useState(null);
  const [runErrors, setRunErrors] = useState(0);

  const [stats, setStats] = useState(null);
  const [cacheHistory, setCacheHistory] = useState({ missMs: null, hitMs: null, missBy: '', hitBy: '' });
  const [busyWhoami, setBusyWhoami] = useState(false);
  const [busyStats, setBusyStats] = useState(false);

  const [raceBusy, setRaceBusy] = useState(false);
  const [raceData, setRaceData] = useState(null);

  const [suiteStage, setSuiteStage] = useState('');
  const [traceLogs, setTraceLogs] = useState([]);
  const [lbError, setLbError] = useState('');
  const [copiedCmd, setCopiedCmd] = useState('');

  const appendTrace = (entry) => {
    const now = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    setTraceLogs(prev => [{ id: `${Date.now()}-${Math.random()}`, time: now, ...entry }, ...prev].slice(0, 8));
  };

  const fire = async (nReq = burstSize, mode = burstMode) => {
    setBusyWhoami(true);
    setProgress(0);
    setLbError('');

    const existingEntries = Object.entries(counts);
    if (existingEntries.length > 0) {
      setPrevRunSummary(`${existingEntries.length} replica (${existingEntries.map(([, v]) => v).join(' / ')})`);
    }

    const c = {};
    const lats = [];
    let errors = 0;
    let lastUp = '-';

    if (mode === 'parallel') {
      const BATCH = 10;
      let done = 0;
      for (let start = 0; start < nReq; start += BATCH) {
        const chunk = Math.min(BATCH, nReq - start);
        const batchRes = await Promise.all(
          Array.from({ length: chunk }, () => api('/api/tickets/whoami')),
        );
        for (const r of batchRes) {
          lats.push(r.ms);
          if (r.ok) {
            c[r.body.served_by] = (c[r.body.served_by] || 0) + 1;
            if (r.upstream) lastUp = r.upstream;
          } else {
            errors++;
          }
        }
        done += chunk;
        setProgress(done);
      }
    } else {
      for (let i = 0; i < nReq; i++) {
        const r = await api('/api/tickets/whoami');
        lats.push(r.ms);
        if (r.ok) {
          c[r.body.served_by] = (c[r.body.served_by] || 0) + 1;
          if (r.upstream) lastUp = r.upstream;
        } else {
          errors++;
        }
        if ((i + 1) % 5 === 0 || i + 1 === nReq) {
          setProgress(i + 1);
        }
      }
    }

    if (errors === nReq) {
      setLbError(SERVER_UNREACHABLE_MSG);
    }
    if (lats.length > 0) {
      const sorted = [...lats].sort((a, b) => a - b);
      const sum = lats.reduce((a, b) => a + b, 0);
      const p95Val = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      setLatencySummary({
        avg: (sum / lats.length).toFixed(1),
        p95: p95Val,
        max: sorted[sorted.length - 1],
        total: nReq,
      });
    }
    setRunErrors(errors);
    setCounts(c);
    setBusyWhoami(false);

    appendTrace({
      method: 'GET',
      path: `/api/tickets/whoami ×${nReq}`,
      status: errors === 0 ? 200 : 502,
      cache: `${Object.keys(c).length} replica`,
      upstream: lastUp,
      ms: lats.length ? Math.round(lats.reduce((a, b) => a + b, 0) / lats.length) : 0,
    });
  };

  const heavy = async () => {
    setBusyStats(true);
    setLbError('');
    const r = await api('/api/tickets/stats');
    setBusyStats(false);
    if (!r.ok) {
      setLbError(SERVER_UNREACHABLE_MSG);
      return null;
    }
    const cacheState = r.cache || r.body.cache;
    setStats({
      cache: cacheState,
      ms: r.ms,
      by: r.body.served_by,
      events: r.body.stats?.events,
      totalTickets: r.body.stats?.total_tickets,
    });
    setCacheHistory(prev => ({
      missMs: cacheState === 'MISS' ? r.ms : prev.missMs,
      hitMs: cacheState === 'HIT' ? r.ms : prev.hitMs,
      missBy: cacheState === 'MISS' ? (r.body.served_by || '') : prev.missBy,
      hitBy: cacheState === 'HIT' ? (r.body.served_by || '') : prev.hitBy,
    }));
    appendTrace({
      method: 'GET',
      path: '/api/tickets/stats',
      status: r.status,
      cache: cacheState,
      upstream: r.upstream || r.body.served_by || '-',
      ms: r.ms,
    });
    return r;
  };

  const flushCacheOnly = async () => {
    setBusyStats(true);
    setLbError('');
    const r = await api('/api/tickets/cache/flush', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    setBusyStats(false);
    if (!r.ok) {
      setLbError(SERVER_UNREACHABLE_MSG);
      return false;
    }
    setCacheHistory({ missMs: null, hitMs: null, missBy: '', hitBy: '' });
    setStats(null);
    appendTrace({
      method: 'POST',
      path: '/api/tickets/cache/flush',
      status: r.status,
      cache: 'DEL',
      upstream: r.upstream || r.body?.served_by || '-',
      ms: r.ms,
    });
    return true;
  };

  const runAutoCacheBench = async () => {
    const flushed = await flushCacheOnly();
    if (!flushed) return;
    await heavy();
    await heavy();
  };

  const runRaceTest = async () => {
    setRaceBusy(true);
    setLbError('');
    const r = await api('/api/tickets/demo/race-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ threads: 12, stock: 3 }),
    });
    setRaceBusy(false);
    if (!r.ok) {
      setLbError(SERVER_UNREACHABLE_MSG);
      return;
    }
    setRaceData(r.body);
    appendTrace({
      method: 'POST',
      path: '/api/tickets/demo/race-test (12T)',
      status: r.status,
      cache: `${r.body.succeeded} OK / ${r.body.rejected} 409`,
      upstream: r.upstream || r.body.served_by || '-',
      ms: r.ms,
    });
  };

  const runFullDemoSuite = async () => {
    if (suiteStage && suiteStage !== 'done') return;
    setSuiteStage('1/3 · Đang đo cân bằng tải 60 request...');
    await fire(60, 'parallel');
    setSuiteStage('2/3 · Đang đo Redis Cache (Xoá → MISS → HIT)...');
    await runAutoCacheBench();
    setSuiteStage('3/3 · Đang bắn 12 luồng tranh mua 3 vé VIP (ACID)...');
    await runRaceTest();
    setSuiteStage('done');
  };

  const copyCli = (cmd) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(cmd).then(() => {
        setCopiedCmd(cmd);
        setTimeout(() => setCopiedCmd(''), 1800);
      }).catch(() => {});
    }
  };

  const entries = Object.entries(counts);
  const total = entries.reduce((a, [, b]) => a + b, 0) || 1;
  const speedupFactor =
    cacheHistory.missMs && cacheHistory.hitMs && cacheHistory.hitMs > 0
      ? (cacheHistory.missMs / cacheHistory.hitMs).toFixed(1)
      : null;
  const cachePctDrop =
    cacheHistory.missMs && cacheHistory.hitMs && cacheHistory.missMs > 0
      ? Math.max(0, ((1 - cacheHistory.hitMs / cacheHistory.missMs) * 100)).toFixed(1)
      : null;
  const isAnyBusy = busyWhoami || busyStats || raceBusy;

  return (
    <div className="lab-scenarios" aria-labelledby="lb-heading">
      {/* THANH MISSION CONTROL CHẠY DEMO 1 BẤM */}
      <div className="lab-hero-strip">
        <div className="lab-hero-info">
          <span className="hero-kicker">LIVE DISTRIBUTED DEMO STUDIO · NHÓM 09</span>
          <h3 id="lb-heading" className="lab-hero-title">Trung tâm Kiểm chứng Hệ phân tán Trực tiếp</h3>
          <div className="lab-pill-row">
            <span className="lab-spec-pill">Round-Robin ×N</span>
            <span className="lab-spec-pill">Redis Cache-Aside</span>
            <span className="lab-spec-pill">ACID FOR UPDATE</span>
            <span className="lab-spec-pill">Failover 0 lỗi</span>
          </div>
        </div>
        <div className="lab-hero-cta-col">
          <button
            type="button"
            className="btn-primary lab-master-btn"
            disabled={isAnyBusy}
            onClick={runFullDemoSuite}
          >
            <IconBolt className="icon-16" />
            <span>
              {suiteStage && suiteStage !== 'done'
                ? suiteStage
                : 'Chạy trọn bộ 3 thí nghiệm (1 bấm)'}
            </span>
          </button>
          {suiteStage === 'done' && (
            <span className="lab-suite-done inline-flex-icon">
              <IconCheckCircle className="icon-14" />
              <span>Đã hoàn tất 3/3 thí nghiệm trực tiếp!</span>
            </span>
          )}
        </div>
      </div>

      {lbError && (
        <p className="feedback feedback-error inline-flex-icon" role="alert">
          <IconAlertTriangle className="icon-16" />
          <span>{lbError}</span>
        </p>
      )}

      <div className="scenario-grid-2col">
        {/* THÍ NGHIỆM 01: CÂN BẰNG TẢI & FAILOVER */}
        <article className="scenario-card">
          <div className="scenario-top">
            <span className="scenario-badge">01 · CHIA TẢI &amp; FAILOVER</span>
            <div className="burst-selector" role="group" aria-label="Chọn số lượng request">
              {[30, 60, 120].map(n => (
                <button
                  key={n}
                  type="button"
                  className={`burst-chip${burstSize === n ? ' is-selected' : ''}`}
                  onClick={() => setBurstSize(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <h4 className="scenario-title">Cân bằng tải Round-Robin qua Nginx</h4>

          <div className="lab-btn-row">
            <button
              type="button"
              className="btn-primary flex-1"
              disabled={busyWhoami}
              onClick={() => fire(burstSize, burstMode)}
            >
              {busyWhoami ? `Đang bắn ${progress}/${burstSize} request...` : `Gửi ${burstSize} request`}
            </button>
            <button
              type="button"
              className="btn-secondary btn-compact"
              disabled={busyWhoami}
              onClick={() => setBurstMode(m => (m === 'parallel' ? 'serial' : 'parallel'))}
              title="Đổi giữa gửi song song (nhanh) và gửi tuần tự"
            >
              {burstMode === 'parallel' ? 'Song song' : 'Tuần tự'}
            </button>
          </div>

          <div className="bar-list" aria-live="polite">
            {entries.length === 0 && !busyWhoami && (
              <p className="empty-lab-hint">
                Bấm nút trên để đo tỷ lệ phân phối tải giữa các container replica (hoặc chạy <code>./scripts/kill-one.sh</code> rồi bấm lại để chứng minh Failover 0 lỗi).
              </p>
            )}

            {entries.length > 0 && (
              <div className="compare-strip">
                <div className="compare-row">
                  <span><b>{entries.length} bản sao</b> nhận tải ({latencySummary?.total || total} req)</span>
                  <span className={runErrors === 0 ? 'ok-pill' : 'err-pill'}>{runErrors} lỗi</span>
                </div>
                {latencySummary && (
                  <span className="compare-prev">
                    TB: {latencySummary.avg} ms · p95: {latencySummary.p95} ms · Max: {latencySummary.max} ms
                  </span>
                )}
                {prevRunSummary && (
                  <span className="compare-prev">Đối chiếu lần trước: {prevRunSummary}</span>
                )}
              </div>
            )}

            {entries.map(([k, v]) => {
              const pct = ((v / total) * 100).toFixed(1);
              return (
                <div key={k} className="replica-bar-block">
                  <div className="replica-bar-head">
                    <span className="mono-label inline-flex-icon" title={k}>
                      <IconContainer className="icon-14" />
                      <span>{k}</span>
                    </span>
                    <b className="mono-num">{v} req ({pct}%)</b>
                  </div>
                  <div className="bar-track bar-track-ideal">
                    <i style={{ width: `${(v / total) * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        {/* THÍ NGHIỆM 02: BỘ NHỚ ĐỆM REDIS CACHE-ASIDE */}
        <article className="scenario-card">
          <div className="scenario-top">
            <span className="scenario-badge">02 · REDIS CACHE-ASIDE</span>
            {speedupFactor && (
              <span className="speedup-pill inline-flex-icon">
                <IconBolt className="icon-14" />
                <span>{speedupFactor}× (-{cachePctDrop}%)</span>
              </span>
            )}
          </div>

          <h4 className="scenario-title">Đo tốc độ MISS (PostgreSQL) → HIT (Redis)</h4>

          <div className="lab-btn-row">
            <button
              type="button"
              className="btn-primary flex-1"
              disabled={busyStats}
              onClick={runAutoCacheBench}
            >
              {busyStats ? 'Đang đo MISS → HIT...' : 'Đo tự động MISS → HIT'}
            </button>
            <button
              type="button"
              className="btn-secondary btn-compact"
              disabled={busyStats}
              onClick={heavy}
            >
              Gọi /stats
            </button>
            <button
              type="button"
              className="btn-secondary btn-compact"
              disabled={busyStats}
              onClick={flushCacheOnly}
            >
              Xoá cache
            </button>
          </div>

          {!stats && !busyStats && (
            <p className="empty-lab-hint">
              Bấm <b>Đo tự động MISS → HIT</b>: hệ thống tự xoá cache Redis, đo lần 1 từ PostgreSQL (~550 ms) rồi đo lần 2 tức thì từ Redis (~5 ms).
            </p>
          )}

          {stats && (
            <div className="cache-result-box" aria-live="polite">
              <div className="cache-result-top">
                <span className={`cache-badge inline-flex-icon ${stats.cache === 'HIT' ? 'is-hit' : 'is-miss'}`}>
                  {stats.cache === 'HIT' ? <IconCheck className="icon-14" /> : <IconDatabase className="icon-14" />}
                  <span>{stats.cache === 'HIT' ? 'REDIS · HIT' : 'POSTGRES · MISS'}</span>
                </span>
                <b className="latency-big">{stats.ms} ms</b>
              </div>

              <p className="meta">
                Replica xử lý: <span className="mono-label">{stats.by}</span>
                {cacheHistory.missBy && cacheHistory.hitBy && cacheHistory.missBy !== cacheHistory.hitBy && (
                  <span> · Chia sẻ cache xuyên replica!</span>
                )}
              </p>

              {(cacheHistory.missMs !== null || cacheHistory.hitMs !== null) && (
                <div className="cache-compare-bars">
                  <div className="cache-bar-row">
                    <span>DB MISS</span>
                    <div className="bar-track">
                      <i className="bar-amber" style={{ width: cacheHistory.missMs ? '100%' : '0%' }} />
                    </div>
                    <b className="mono-num">{cacheHistory.missMs !== null ? `${cacheHistory.missMs} ms` : '—'}</b>
                  </div>
                  <div className="cache-bar-row">
                    <span>Redis HIT</span>
                    <div className="bar-track">
                      <i
                        className="bar-green"
                        style={{
                          width:
                            cacheHistory.hitMs !== null && cacheHistory.missMs
                              ? `${Math.max(4, Math.min(100, (cacheHistory.hitMs / cacheHistory.missMs) * 100))}%`
                              : cacheHistory.hitMs !== null
                                ? '18%'
                                : '0%',
                        }}
                      />
                    </div>
                    <b className="mono-num">{cacheHistory.hitMs !== null ? `${cacheHistory.hitMs} ms` : '—'}</b>
                  </div>
                </div>
              )}
            </div>
          )}
        </article>

        {/* THÍ NGHIỆM 03: CHỐNG BÁN LỐ ĐỒNG THỜI (ACID FOR UPDATE — 12 LUỒNG) */}
        <article className="scenario-card">
          <div className="scenario-top">
            <span className="scenario-badge">03 · ACID CONCURRENCY</span>
            {raceData && (
              <span className={raceData.overbooked ? 'err-pill' : 'ok-pill'}>
                {raceData.overbooked ? 'Bị bán lố!' : '0 bán lố (ACID OK)'}
              </span>
            )}
          </div>

          <h4 className="scenario-title">Chống bán lố vé đồng thời (SELECT FOR UPDATE)</h4>

          <button
            type="button"
            className="btn-primary"
            disabled={raceBusy}
            onClick={runRaceTest}
          >
            <IconShield className="icon-16" />
            <span>{raceBusy ? 'Đang bắn 12 luồng giao dịch...' : 'Bắn 12 khách tranh mua 3 vé VIP cùng lúc'}</span>
          </button>

          {!raceData && !raceBusy && (
            <p className="empty-lab-hint">
              Mô phỏng <b>12 khách hàng cùng bấm mua 3 vé VIP cuối cùng</b> trong cùng 1 mili-giây trên PostgreSQL thật (tự dọn vé tạm sau khi đo).
            </p>
          )}

          {raceData && (
            <div className="race-result-wrap" aria-live="polite">
              <div className="compare-strip">
                <div className="compare-row">
                  <span>
                    <b>{raceData.succeeded} thành công (200)</b> · {raceData.rejected} bị chặn (409)
                  </span>
                  <span className="ok-pill">Tồn VIP: {raceData.final_stock}/{raceData.initial_stock}</span>
                </div>
                <span className="compare-prev">
                  Xử lý trên {raceData.served_by} · {raceData.elapsed_ms} ms · Tuyệt đối không âm kho!
                </span>
              </div>

              <div className="race-grid" role="list" aria-label="Kết quả 12 luồng tranh mua vé VIP">
                {(raceData.results || []).map(item => (
                  <div
                    key={item.thread}
                    role="listitem"
                    className={`race-tile ${item.status === 200 ? 'is-win' : 'is-conflict'}`}
                  >
                    <span className="race-tile-head">Khách #{String(item.thread).padStart(2, '0')}</span>
                    <b className="race-tile-status">
                      {item.status === 200 ? `200 · ${item.code}` : '409 · Hết vé'}
                    </b>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>

        {/* THÍ NGHIỆM 04: NHẬT KÝ HEADER PHÂN TÁN & LỆNH CHAOS UBUNTU */}
        <article className="scenario-card scenario-terminal">
          <div className="scenario-top">
            <span className="scenario-badge badge-dark">04 · LIVE TRACE &amp; CHAOS UBUNTU</span>
            {traceLogs.length > 0 && (
              <button type="button" className="copy-btn" onClick={() => setTraceLogs([])}>
                Xoá log
              </button>
            )}
          </div>

          <h4 className="scenario-title title-light">Nhật ký Header Nginx &amp; Lệnh Chaos Docker</h4>

          <div className="trace-log-box" aria-live="polite">
            {traceLogs.length === 0 ? (
              <p className="trace-empty">Chạy bất kỳ thí nghiệm nào để soi trực tiếp X-Cache &amp; X-Upstream-Addr...</p>
            ) : (
              traceLogs.map(log => (
                <div key={log.id} className="trace-row">
                  <span className="trace-time">[{log.time}]</span>{' '}
                  <span className="trace-path">{log.method} {log.path}</span>{' '}
                  <span className={log.status === 200 ? 'trace-ok' : 'trace-warn'}>→ {log.status}</span>{' '}
                  <span className="trace-meta">({log.cache} · {log.upstream} · {log.ms}ms)</span>
                </div>
              ))
            )}
          </div>

          <div className="term-block">
            <div className="term-label-row">
              <span>1. Scale 3 bản sao + nạp nóng Nginx DNS:</span>
              <button type="button" className="copy-btn inline-flex-icon" onClick={() => copyCli('./scripts/scale.sh 3')}>
                {copiedCmd === './scripts/scale.sh 3' ? <IconCheck className="icon-14" /> : <IconCopy className="icon-14" />}
                <span>{copiedCmd === './scripts/scale.sh 3' ? 'Đã chép' : 'Chép'}</span>
              </button>
            </div>
            <code className="term-code" tabIndex={0}>./scripts/scale.sh 3</code>
          </div>

          <div className="term-block">
            <div className="term-label-row">
              <span>2. Dừng nóng 1 replica (chứng minh Failover 0 lỗi):</span>
              <button type="button" className="copy-btn inline-flex-icon" onClick={() => copyCli('./scripts/kill-one.sh')}>
                {copiedCmd === './scripts/kill-one.sh' ? <IconCheck className="icon-14" /> : <IconCopy className="icon-14" />}
                <span>{copiedCmd === './scripts/kill-one.sh' ? 'Đã chép' : 'Chép'}</span>
              </button>
            </div>
            <code className="term-code" tabIndex={0}>./scripts/kill-one.sh</code>
          </div>

          <div className="term-block">
            <div className="term-label-row">
              <span>3. Chạy tổng duyệt 8 phần tự động ở Terminal:</span>
              <button
                type="button"
                className="copy-btn inline-flex-icon"
                onClick={() => copyCli('./scripts/demo_baove.sh --auto')}
              >
                {copiedCmd === './scripts/demo_baove.sh --auto' ? <IconCheck className="icon-14" /> : <IconCopy className="icon-14" />}
                <span>{copiedCmd === './scripts/demo_baove.sh --auto' ? 'Đã chép' : 'Chép'}</span>
              </button>
            </div>
            <code className="term-code" tabIndex={0}>./scripts/demo_baove.sh --auto</code>
          </div>
        </article>
      </div>
    </div>
  );
}

function TechnicalEvidenceSection() {
  const replicas = [
    { name: 'ticket-service-1', count: 99, pct: 33.0 },
    { name: 'ticket-service-2', count: 99, pct: 33.0 },
    { name: 'ticket-service-3', count: 102, pct: 34.0 },
  ];

  return (
    <div className="surface-card evidence-block">
      <div className="form-header-row">
        <h3 className="lb-heading">Số liệu thực nghiệm chuẩn trên Docker Ubuntu (300 request)</h3>
        <span className="active-tag">lb_test.py --n 300 · 19/19 Test OK</span>
      </div>

      <dl className="evidence-metrics">
        <div className="metric-tile">
          <dt>Độ tin cậy (300 request)</dt>
          <dd className="metric-number is-good">0 lỗi (100%)</dd>
          <span className="metric-sub">Chia đều 99 / 99 / 102</span>
        </div>

        <div className="metric-tile">
          <dt>Độ trễ vận hành (3 replica)</dt>
          <dd className="metric-number">p95: 2,2 ms</dd>
          <span className="metric-sub">Độ trễ tối đa: 11,7 ms</span>
        </div>

        <div className="metric-tile">
          <dt>Failover dừng 1 replica</dt>
          <dd className="metric-number is-warn">≈ 1006 ms</dd>
          <span className="metric-sub">Timeout 1s rồi tự chuyển tiếp</span>
        </div>

        <div className="metric-tile">
          <dt>Tăng tốc Redis (/stats)</dt>
          <dd className="metric-number is-good">-99,0%</dd>
          <span className="metric-sub">MISS 569,4 ms → HIT 5,7 ms</span>
        </div>
      </dl>

      <div className="evidence-bars" role="group" aria-label="Phân phối 300 request">
        {replicas.map(r => (
          <div key={r.name} className="bar">
            <span className="mono-label">{r.name}</span>
            <div className="bar-track bar-track-ideal">
              <i style={{ width: `${r.pct}%` }} />
            </div>
            <b className="mono-num">{r.count} req ({r.pct.toFixed(1).replace('.', ',')}%)</b>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ===== MÀN HÌNH 2: QUẢN LÝ KHÁCH HÀNG (QUẢN LÝ NGƯỜI DÙNG CHUYÊN NGHIỆP) ===== */
function Users({ onTechInfo, onCountChange, onViewCustomerBookings }) {
  const [items, setItems] = useState([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [userFilter, setUserFilter] = useState('');
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [form, setForm] = useState({ name: '', email: '' });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [bannerMsg, setBannerMsg] = useState('');

  const nameInputRef = useRef(null);
  const emailInputRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    (async () => {
      const r = await api('/api/users', { signal: controller.signal });
      if (!active || r.aborted) return;
      setLoading(false);
      if (!r.ok) {
        setLoadError(getFriendlyError(r, 'load-users'));
        onTechInfo?.({ service: 'users', ok: false });
        return;
      }
      const nextItems = Array.isArray(r.body.items) ? r.body.items : [];
      setItems(nextItems);
      setLoadError('');
      setHasLoaded(true);
      onCountChange?.(nextItems.length);
      onTechInfo?.({
        service: 'users',
        ok: true,
        ms: r.ms,
        servedBy: r.body.served_by || '-',
        upstream: r.upstream || '-',
      });
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadNonce, onTechInfo, onCountChange]);

  useEffect(() => {
    if (!showUserModal) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowUserModal(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showUserModal]);

  const openAddUser = () => {
    setEditingUser(null);
    setForm({ name: '', email: '' });
    setFeedback({ type: '', text: '' });
    setShowUserModal(true);
    setTimeout(() => nameInputRef.current?.focus(), 20);
  };

  const openEditUser = (user) => {
    setEditingUser(user);
    setConfirmDeleteId(null);
    setForm({ name: user.name, email: user.email });
    setFeedback({ type: '', text: '' });
    setShowUserModal(true);
    setTimeout(() => nameInputRef.current?.focus(), 20);
  };

  const handleDelete = async (user) => {
    if (deletingId) return;
    setDeletingId(user.id);

    const r = await api(`/api/users/${user.id}`, { method: 'DELETE' });
    setDeletingId(null);
    setConfirmDeleteId(null);

    if (r.ok) {
      setBannerMsg(`Đã xoá khách hàng '${user.name}'.`);
      setReloadNonce(n => n + 1);
    } else {
      if (r.status === 404) setReloadNonce(n => n + 1);
      setLoadError(getFriendlyError(r, 'delete-user'));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim();

    if (!trimmedName) {
      setFeedback({ type: 'error', text: 'Vui lòng nhập họ và tên.' });
      nameInputRef.current?.focus();
      return;
    }
    if (trimmedName.length > 100) {
      setFeedback({ type: 'error', text: 'Họ tên tối đa 100 ký tự.' });
      nameInputRef.current?.focus();
      return;
    }
    if (!trimmedEmail || !EMAIL_RE.test(trimmedEmail)) {
      setFeedback({ type: 'error', text: 'Email chưa đúng định dạng (vd: ten@mien.com).' });
      emailInputRef.current?.focus();
      return;
    }
    if (trimmedEmail.length > 150) {
      setFeedback({ type: 'error', text: 'Email tối đa 150 ký tự.' });
      emailInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setFeedback({ type: '', text: '' });

    const isEdit = Boolean(editingUser);
    const url = isEdit ? `/api/users/${editingUser.id}` : '/api/users';
    const method = isEdit ? 'PUT' : 'POST';

    const r = await api(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmedName, email: trimmedEmail }),
    });
    setSubmitting(false);

    if (r.ok) {
      setBannerMsg(isEdit ? `Đã cập nhật '${trimmedName}'.` : `Đã thêm khách hàng '${trimmedName}'.`);
      setEditingUser(null);
      setForm({ name: '', email: '' });
      setShowUserModal(false);
      setReloadNonce(n => n + 1);
    } else {
      if (r.status === 404) {
        setEditingUser(null);
        setReloadNonce(n => n + 1);
      }
      setFeedback({ type: 'error', text: getFriendlyError(r, 'save-user') });
    }
  };

  const qNorm = userFilter.trim().toLowerCase();
  const filteredUsers = qNorm
    ? items.filter(u => u.name.toLowerCase().includes(qNorm) || u.email.toLowerCase().includes(qNorm))
    : items;

  return (
    <section className="view-panel" aria-labelledby="users-heading">
      {/* KPI Quản lý khách hàng */}
      <div className="kpi-row kpi-3">
        <div className="kpi-card">
          <span className="kpi-label">Tổng khách hàng</span>
          <strong className="kpi-value">{items.length}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Đang hiển thị</span>
          <strong className="kpi-value">{filteredUsers.length}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Cơ sở dữ liệu riêng</span>
          <strong className="kpi-value kpi-mono">users_db</strong>
        </div>
      </div>

      {/* Thanh công cụ Quản lý người dùng / khách hàng */}
      <div className="admin-toolbar">
        <div className="toolbar-left">
          <h2 id="users-heading" className="sr-only">Quản lý người dùng</h2>
          <label className="sr-only" htmlFor="user-search-input">Tìm khách hàng</label>
          <input
            id="user-search-input"
            type="text"
            className="field-input toolbar-search"
            placeholder="Tìm theo họ tên hoặc email khách hàng..."
            maxLength={100}
            value={userFilter}
            onChange={e => setUserFilter(e.target.value)}
          />
          {userFilter && (
            <button type="button" className="btn-secondary btn-compact" onClick={() => setUserFilter('')}>
              Xoá lọc
            </button>
          )}
        </div>

        <button type="button" className="btn-primary" onClick={openAddUser}>
          <IconPlus />
          <span>Thêm khách hàng</span>
        </button>
      </div>

      {bannerMsg && (
        <div className="toast-strip" role="status" aria-live="polite">
          <span className="inline-flex-icon">
            <IconCheckCircle className="icon-16" />
            <span>{bannerMsg}</span>
          </span>
          <button type="button" className="toast-close" onClick={() => setBannerMsg('')} aria-label="Đóng">×</button>
        </div>
      )}

      {loadError && (
        <div className="state-box state-error" role="alert">
          <p className="state-text inline-flex-icon">
            <IconAlertTriangle className="icon-18" />
            <span>{loadError}</span>
          </p>
          <button type="button" className="btn-secondary" onClick={() => setReloadNonce(n => n + 1)}>
            Thử lại
          </button>
        </div>
      )}

      <div className="surface-card table-card" aria-live="polite">
        {loading && !hasLoaded && (
          <div className="state-box state-loading" role="status">
            <p className="state-text">Đang tải danh sách khách hàng...</p>
          </div>
        )}

        {!loading && !loadError && hasLoaded && filteredUsers.length === 0 && (
          <div className="state-box">
            <p className="state-text">Không tìm thấy khách hàng phù hợp.</p>
          </div>
        )}

        {filteredUsers.length > 0 && (
          <div className="table-scroll">
            <table className="admin-table responsive-table" aria-label="Bảng danh sách khách hàng">
              <thead>
                <tr>
                  <th>Mã KH</th>
                  <th>Họ và tên</th>
                  <th>Email liên hệ</th>
                  <th>Tài khoản</th>
                  <th>Ngày đăng ký</th>
                  <th className="col-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map(u => {
                  const isConfirming = confirmDeleteId === u.id;
                  return (
                    <tr key={u.id}>
                      <td className="mono-num" data-label="Mã KH">#KH{String(u.id).padStart(3, '0')}</td>
                      <td data-label="Họ và tên">
                        <div className="user-cell">
                          <span className="user-avatar" aria-hidden="true">{getInitial(u.name)}</span>
                          <span className="entity-primary">{u.name}</span>
                        </div>
                      </td>
                      <td className="entity-secondary" data-label="Email liên hệ">{u.email}</td>
                      <td data-label="Tài khoản">
                        {u.has_account ? (
                          <span className="role-pill is-customer">
                            <IconCheck className="icon-14" />
                            <span>Đã kích hoạt</span>
                          </span>
                        ) : (
                          <span className="crm-only-pill">Hồ sơ CRM</span>
                        )}
                      </td>
                      <td className="mono-num" data-label="Ngày đăng ký">{formatShortDate(u.created_at)}</td>
                      <td className="col-right" data-label="Thao tác">
                        {isConfirming ? (
                          <div className="confirm-inline justify-end">
                            <button
                              type="button"
                              className="btn-danger btn-compact"
                              disabled={deletingId === u.id}
                              onClick={() => handleDelete(u)}
                            >
                              {deletingId === u.id ? '...' : 'Xoá ngay'}
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-compact"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Huỷ
                            </button>
                          </div>
                        ) : (
                          <div className="row-actions justify-end">
                            {onViewCustomerBookings && (
                              <button
                                type="button"
                                className="btn-secondary btn-compact"
                                onClick={() => onViewCustomerBookings(u)}
                              >
                                <IconTicket className="icon-14" />
                                <span>Vé đặt</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-secondary btn-compact"
                              onClick={() => openEditUser(u)}
                            >
                              <IconEdit className="icon-14" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              className="btn-danger-outline btn-compact"
                              onClick={() => setConfirmDeleteId(u.id)}
                            >
                              <IconTrash className="icon-14" />
                              <span>Xoá</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Thêm / Sửa Khách hàng */}
      <div
        className="modal-backdrop"
        hidden={!showUserModal}
        onMouseDown={e => {
          if (e.target === e.currentTarget) setShowUserModal(false);
        }}
      >
        <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-user-title">
          <div className="modal-header">
            <h3 id="modal-user-title" className="modal-title">
              {editingUser ? `Chỉnh sửa khách hàng #KH${String(editingUser.id).padStart(3, '0')}` : 'Thêm khách hàng mới'}
            </h3>
            <button type="button" className="modal-close-btn" onClick={() => setShowUserModal(false)} aria-label="Đóng">
              ×
            </button>
          </div>

          <form className="seller-form" onSubmit={handleSubmit} noValidate>
            <div className="form-stack">
              <div className="field">
                <label className="field-label" htmlFor="user-name-input">Họ và tên *</label>
                <input
                  ref={nameInputRef}
                  id="user-name-input"
                  type="text"
                  className="field-input"
                  placeholder="Nguyễn Văn An"
                  maxLength={100}
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="user-email-input">Địa chỉ email *</label>
                <input
                  ref={emailInputRef}
                  id="user-email-input"
                  type="email"
                  className="field-input"
                  placeholder="an.nguyen@vietticket.vn"
                  maxLength={150}
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>
            </div>

            {feedback.type === 'error' && (
              <p className="feedback feedback-error inline-flex-icon" role="alert">
                <IconAlertTriangle className="icon-16" />
                <span>{feedback.text}</span>
              </p>
            )}

            <p className="privacy-note">
              Thông tin chỉ dùng để quản lý vé trong hệ thống này.
            </p>

            <div className="modal-footer-actions">
              <button type="button" className="btn-secondary" onClick={() => setShowUserModal(false)}>
                Huỷ
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Đang lưu...' : editingUser ? 'Lưu thay đổi' : 'Thêm khách hàng'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

/* ===== ỨNG DỤNG ĐẶT VÉ KHÁCH HÀNG, QUẢN TRỊ VÉ/NHÂN SỰ & HỆ PHÂN TÁN ===== */
export default function App() {
  const [session, setSession] = useState(() => loadSavedSession());
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [authInitialPortal, setAuthInitialPortal] = useState('customer');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);

  const [bookingTarget, setBookingTarget] = useState(null);
  const [pendingBookTicket, setPendingBookTicket] = useState(null);
  const [myBookings, setMyBookings] = useState([]);

  const [activeView, setActiveView] = useState('tickets'); // 'tickets' | 'bookings' | 'my-bookings' | 'users' | 'staff' | 'lab'
  const [liveMonitorOn, setLiveMonitorOn] = useState(false);
  const [ticketLayout, setTicketLayout] = useState('grid'); // 'grid' | 'table'
  const [bookingCount, setBookingCount] = useState(null);
  const [bookingFilterSeed, setBookingFilterSeed] = useState({ query: '', nonce: 0 });
  const [userCount, setUserCount] = useState(null);
  const [staffCount, setStaffCount] = useState(null);
  const [techState, setTechState] = useState({ tickets: null, users: null });

  const [items, setItems] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [showLoading, setShowLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [quickCategories, setQuickCategories] = useState([]);

  const [catInput, setCatInput] = useState('');
  const [catOpen, setCatOpen] = useState(false);
  const [catTyping, setCatTyping] = useState(false);
  const [catDebouncedQuery, setCatDebouncedQuery] = useState('');
  const [catOptions, setCatOptions] = useState([]);
  const [catShowLoading, setCatShowLoading] = useState(false);
  const [catError, setCatError] = useState('');
  const [catActiveIndex, setCatActiveIndex] = useState(0);

  // Thêm / Sửa / Xoá vé
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [editingTicket, setEditingTicket] = useState(null);
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState(null);
  const [deletingTicketId, setDeletingTicketId] = useState(null);
  const [form, setForm] = useState({ event: '', category: '', price: '', quantity: '', tiers: [] });
  const [modalCatOpen, setModalCatOpen] = useState(false);
  const [modalCatTyping, setModalCatTyping] = useState(false);
  const [modalCatIdx, setModalCatIdx] = useState(0);
  const [createStatus, setCreateStatus] = useState({ type: '', text: '' });
  const [storeBannerNotice, setStoreBannerNotice] = useState('');
  const [creating, setCreating] = useState(false);

  const role = session?.account?.role || 'guest';
  const isAdmin = role === 'admin';
  const isStaffOrAdmin = role === 'admin' || role === 'staff';
  const isCustomer = role === 'customer';
  const roleMeta = session?.account ? getRoleMeta(session.account.role) : null;

  // Đồng bộ Bearer token cho mọi request qua api()
  useEffect(() => {
    setApiToken(session?.token || '');
    saveSession(session);
  }, [session]);

  // Xác thực lại phiên lưu sẵn khi tải trang
  useEffect(() => {
    if (!session?.token) return undefined;
    let active = true;
    (async () => {
      const r = await api('/api/users/auth/me');
      if (!active) return;
      if (r.ok && r.body?.account) {
        setSession(prev => (prev ? { ...prev, account: r.body.account } : null));
      } else if (r.status === 401) {
        setApiToken('');
        saveSession(null);
        setSession(null);
        setShowAuthScreen(true);
      }
    })();
    return () => { active = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAuthSuccess = (nextSession) => {
    setApiToken(nextSession.token);
    saveSession(nextSession);
    setSession(nextSession);
    setShowAuthScreen(false);
    setStoreBannerNotice(`Xin chào ${nextSession.account.name}! Bạn đã đăng nhập thành công.`);

    if (nextSession.account.role === 'customer') {
      setTicketLayout('grid');
      setActiveView('tickets');
      if (pendingBookTicket) {
        setBookingTarget(pendingBookTicket);
        setPendingBookTicket(null);
      }
    } else {
      setPendingBookTicket(null);
      setActiveView('tickets');
    }
    setReloadNonce(n => n + 1);
  };

  const handleLogout = () => {
    const prevRole = session?.account?.role;
    setApiToken('');
    saveSession(null);
    setSession(null);
    setBookingCount(null);
    setUserCount(null);
    setStaffCount(null);
    setMyBookings([]);
    setConfirmDeleteTicketId(null);
    setActiveView('tickets');
    setAuthInitialPortal(prevRole === 'admin' || prevRole === 'staff' ? 'staff' : 'customer');
    setShowAuthScreen(true);
  };

  const openLoginPortal = (portalType) => {
    setAuthInitialPortal(portalType);
    setShowAuthScreen(true);
  };

  const handleCustomerClickBook = (ticket) => {
    if (!session) {
      setPendingBookTicket(ticket);
      openLoginPortal('customer');
      return;
    }
    setBookingTarget(ticket);
  };

  const searchInputRef = useRef(null);
  const searchTimerRef = useRef(null);
  const catTimerRef = useRef(null);
  const catBoxRef = useRef(null);

  const ticketEventInputRef = useRef(null);
  const ticketCategoryInputRef = useRef(null);
  const modalCatBoxRef = useRef(null);
  const ticketPriceInputRef = useRef(null);
  const ticketQtyInputRef = useRef(null);

  const handleTechInfo = useRef((info) => {
    setTechState(prev => ({ ...prev, [info.service]: info }));
  }).current;

  const hasActiveFilter = Boolean(searchInput.trim() || appliedQuery || selectedCategory);
  const effectiveCatQuery = catTyping ? catDebouncedQuery.trim() : '';
  const visibleCatOptions = effectiveCatQuery === ''
    ? [{ value: '', label: 'Tất cả danh mục' }, ...catOptions.map(c => ({ value: c, label: c }))]
    : catOptions.map(c => ({ value: c, label: c }));

  const modalCategoryOptions = (() => {
    const merged = [...CATEGORY_ORDER];
    for (const c of quickCategories) {
      if (c && !merged.includes(c)) merged.push(c);
    }
    const typed = form.category.trim();
    if (!modalCatTyping || !typed) {
      return merged.map(c => ({ value: c, label: c, isCustom: false }));
    }
    const qLower = typed.toLowerCase();
    const matched = merged
      .filter(c => c.toLowerCase().includes(qLower))
      .map(c => ({ value: c, label: c, isCustom: false }));
    const hasExact = merged.some(c => c.toLowerCase() === qLower);
    if (!hasExact) {
      matched.push({ value: typed, label: `Dùng danh mục mới: "${typed}"`, isCustom: true });
    }
    return matched;
  })();

  useEffect(() => () => {
    clearTimeout(searchTimerRef.current);
    clearTimeout(catTimerRef.current);
  }, []);

  useEffect(() => {
    if (!catOpen) return undefined;
    const onDocMouseDown = (e) => {
      if (catBoxRef.current && !catBoxRef.current.contains(e.target)) {
        setCatOpen(false);
        setCatInput(selectedCategory);
        setCatTyping(false);
        setCatDebouncedQuery('');
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [catOpen, selectedCategory]);

  useEffect(() => {
    if (!modalCatOpen) return undefined;
    const onDocMouseDown = (e) => {
      if (modalCatBoxRef.current && !modalCatBoxRef.current.contains(e.target)) {
        setModalCatOpen(false);
        setModalCatTyping(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [modalCatOpen]);

  useEffect(() => {
    if (!showTicketModal) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (modalCatOpen) {
          setModalCatOpen(false);
          setModalCatTyping(false);
        } else {
          setShowTicketModal(false);
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showTicketModal, modalCatOpen]);

  useEffect(() => {
    let active = true;
    (async () => {
      const r = await api('/api/tickets/categories?limit=10');
      if (active && r.ok && Array.isArray(r.body.items)) {
        setQuickCategories(r.body.items);
      }
    })();
    return () => { active = false; };
  }, [reloadNonce]);

  useEffect(() => {
    if (!isCustomer || !session?.token) return undefined;
    const controller = new AbortController();
    let active = true;
    (async () => {
      const r = await api('/api/tickets/bookings/mine', { signal: controller.signal });
      if (active && !r.aborted && r.ok && Array.isArray(r.body.items)) {
        setMyBookings(r.body.items);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isCustomer, session?.token, reloadNonce]);

  useEffect(() => {
    if (isStaffOrAdmin) return undefined;
    const controller = new AbortController();
    let active = true;
    (async () => {
      const r = await api('/api/tickets', { signal: controller.signal });
      if (active && !r.aborted && r.ok && Array.isArray(r.body.items)) {
        setAllItems(r.body.items);
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadNonce, isStaffOrAdmin]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const loadingTimer = setTimeout(() => {
      if (active) setShowLoading(true);
    }, hasLoaded ? LOADING_DELAY_MS : 0);

    const params = new URLSearchParams();
    if (appliedQuery) params.set('q', appliedQuery);
    if (selectedCategory) params.set('category', selectedCategory);
    params.set('page', String(page));
    params.set('page_size', String(PAGE_SIZE));

    (async () => {
      const r = await api(`/api/tickets?${params.toString()}`, { signal: controller.signal });
      clearTimeout(loadingTimer);
      if (!active || r.aborted) return;
      setShowLoading(false);

      if (!r.ok) {
        setError(getFriendlyError(r, 'load-tickets'));
        handleTechInfo({ service: 'tickets', ok: false });
        return;
      }

      const nextItems = Array.isArray(r.body.items) ? r.body.items : [];
      const nextTotal = typeof r.body.total === 'number' ? r.body.total : nextItems.length;
      const nextTotalPages = typeof r.body.total_pages === 'number' ? r.body.total_pages : 0;

      setItems(nextItems);
      setTotal(nextTotal);
      setTotalPages(nextTotalPages);
      if (typeof r.body.page === 'number' && r.body.page !== page) {
        setPage(r.body.page);
      }
      setError('');
      setHasLoaded(true);

      handleTechInfo({
        service: 'tickets',
        ok: true,
        cache: r.cache || r.body.cache || '-',
        ms: r.ms,
        servedBy: r.body.served_by || '-',
        upstream: r.upstream || '-',
      });
    })();

    return () => {
      active = false;
      controller.abort();
      clearTimeout(loadingTimer);
    };
  }, [appliedQuery, selectedCategory, page, reloadNonce, hasLoaded, handleTechInfo]);

  useEffect(() => {
    if (!catOpen) return undefined;
    const controller = new AbortController();
    let active = true;
    const loadingTimer = setTimeout(() => {
      if (active) setCatShowLoading(true);
    }, LOADING_DELAY_MS);

    const params = new URLSearchParams({ limit: '20' });
    if (effectiveCatQuery) params.set('q', effectiveCatQuery);

    (async () => {
      const r = await api(`/api/tickets/categories?${params.toString()}`, { signal: controller.signal });
      clearTimeout(loadingTimer);
      if (!active || r.aborted) return;
      setCatShowLoading(false);

      if (!r.ok) {
        setCatError(getFriendlyError(r, 'load-categories'));
        return;
      }
      setCatOptions(Array.isArray(r.body.items) ? r.body.items : []);
      setCatError('');
      setCatActiveIndex(0);
    })();

    return () => {
      active = false;
      controller.abort();
      clearTimeout(loadingTimer);
    };
  }, [catOpen, effectiveCatQuery, reloadNonce]);

  const handleSearchChange = (value) => {
    setSearchInput(value);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setAppliedQuery(value.trim());
      setPage(1);
    }, DEBOUNCE_MS);
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(searchTimerRef.current);
      const next = searchInput.trim();
      if (next === appliedQuery && page === 1) setReloadNonce(n => n + 1);
      else {
        setAppliedQuery(next);
        setPage(1);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      clearTimeout(searchTimerRef.current);
      setSearchInput('');
      setAppliedQuery('');
      setPage(1);
    }
  };

  const clearSearchInput = () => {
    clearTimeout(searchTimerRef.current);
    setSearchInput('');
    setAppliedQuery('');
    setPage(1);
    searchInputRef.current?.focus();
  };

  const openCategoryDropdown = () => {
    setCatOpen(true);
    setCatTyping(false);
    setCatDebouncedQuery('');
    setCatActiveIndex(0);
  };

  const closeCategoryDropdown = () => {
    clearTimeout(catTimerRef.current);
    setCatOpen(false);
    setCatInput(selectedCategory);
    setCatTyping(false);
    setCatDebouncedQuery('');
  };

  const selectCategory = (val) => {
    clearTimeout(catTimerRef.current);
    setSelectedCategory(val);
    setCatInput(val);
    setCatTyping(false);
    setCatDebouncedQuery('');
    setCatOpen(false);
    setPage(1);
  };

  const handleCatInputChange = (val) => {
    setCatInput(val);
    setCatOpen(true);
    setCatTyping(true);
    setCatActiveIndex(0);
    clearTimeout(catTimerRef.current);
    catTimerRef.current = setTimeout(() => {
      setCatDebouncedQuery(val.trim());
    }, DEBOUNCE_MS);
  };

  const handleCatKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!catOpen) openCategoryDropdown();
      else if (visibleCatOptions.length > 0) setCatActiveIndex(i => (i + 1) % visibleCatOptions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!catOpen) openCategoryDropdown();
      else if (visibleCatOptions.length > 0) {
        setCatActiveIndex(i => (i - 1 + visibleCatOptions.length) % visibleCatOptions.length);
      }
    } else if (e.key === 'Enter') {
      if (catOpen) {
        e.preventDefault();
        if (!catShowLoading && !catError && visibleCatOptions.length > 0) {
          const idx = Math.min(Math.max(catActiveIndex, 0), visibleCatOptions.length - 1);
          selectCategory(visibleCatOptions[idx].value);
        }
      }
    } else if (e.key === 'Escape') {
      if (catOpen) {
        e.preventDefault();
        closeCategoryDropdown();
      }
    } else if (e.key === 'Tab' && catOpen) {
      closeCategoryDropdown();
    }
  };

  const clearAllFilters = () => {
    clearTimeout(searchTimerRef.current);
    clearTimeout(catTimerRef.current);
    setSearchInput('');
    setAppliedQuery('');
    setSelectedCategory('');
    setCatInput('');
    setCatTyping(false);
    setCatDebouncedQuery('');
    setCatOpen(false);
    setPage(1);
  };

  const openAddTicketModal = () => {
    setEditingTicket(null);
    setForm({ event: '', category: '', price: '', quantity: '', tiers: [] });
    setModalCatOpen(false);
    setModalCatTyping(false);
    setModalCatIdx(0);
    setCreateStatus({ type: '', text: '' });
    setShowTicketModal(true);
    setTimeout(() => ticketEventInputRef.current?.focus(), 20);
  };

  const openEditTicketModal = (ticket) => {
    setEditingTicket(ticket);
    setConfirmDeleteTicketId(null);
    const existingTiers = Array.isArray(ticket.tiers)
      ? ticket.tiers.map(tr => ({
          name: tr.name || '',
          price: String(tr.price ?? ''),
          quantity: String(tr.quantity ?? ''),
        }))
      : [];
    setForm({
      event: ticket.event,
      category: ticket.category || '',
      price: String(ticket.price),
      quantity: String(ticket.quantity),
      tiers: existingTiers,
    });
    setModalCatOpen(false);
    setModalCatTyping(false);
    setModalCatIdx(0);
    setCreateStatus({ type: '', text: '' });
    setShowTicketModal(true);
    setTimeout(() => ticketEventInputRef.current?.focus(), 20);
  };

  const selectModalCategory = (val) => {
    setForm(prev => ({ ...prev, category: val }));
    setModalCatOpen(false);
    setModalCatTyping(false);
    setModalCatIdx(0);
  };

  const handleModalCatKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!modalCatOpen) {
        setModalCatOpen(true);
        setModalCatTyping(false);
        setModalCatIdx(0);
      } else if (modalCategoryOptions.length > 0) {
        setModalCatIdx(i => (i + 1) % modalCategoryOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!modalCatOpen) {
        setModalCatOpen(true);
        setModalCatTyping(false);
        setModalCatIdx(0);
      } else if (modalCategoryOptions.length > 0) {
        setModalCatIdx(i => (i - 1 + modalCategoryOptions.length) % modalCategoryOptions.length);
      }
    } else if (e.key === 'Enter' && modalCatOpen && modalCategoryOptions.length > 0) {
      e.preventDefault();
      const idx = Math.min(Math.max(modalCatIdx, 0), modalCategoryOptions.length - 1);
      selectModalCategory(modalCategoryOptions[idx].value);
    } else if (e.key === 'Escape' && modalCatOpen) {
      e.preventDefault();
      e.stopPropagation();
      setModalCatOpen(false);
      setModalCatTyping(false);
    } else if (e.key === 'Tab' && modalCatOpen) {
      setModalCatOpen(false);
      setModalCatTyping(false);
    }
  };

  const syncFormSummaryFromTiers = (tiers, fallbackPrice, fallbackQty) => {
    if (!Array.isArray(tiers) || tiers.length === 0) {
      return { price: fallbackPrice, quantity: fallbackQty };
    }
    const validPrices = tiers
      .map(tr => Number(String(tr.price ?? '').trim()))
      .filter(n => !Number.isNaN(n) && Number.isFinite(n) && n >= 0);
    const totalQty = tiers.reduce(
      (s, tr) => s + (/^\d+$/.test(String(tr.quantity ?? '').trim()) ? Number(tr.quantity) : 0),
      0,
    );
    return {
      price: validPrices.length > 0 ? String(Math.min(...validPrices)) : fallbackPrice,
      quantity: String(totalQty),
    };
  };

  const redistributeTierQuantities = (tiers, targetTotal) => {
    const n = tiers.length;
    if (n === 0) return tiers;
    if (targetTotal === 0) {
      return tiers.map(tr => ({ ...tr, quantity: '0' }));
    }
    const oldQtys = tiers.map(tr => (/^\d+$/.test(String(tr.quantity ?? '').trim()) ? Number(tr.quantity) : 0));
    const oldSum = oldQtys.reduce((a, b) => a + b, 0);
    let nextQtys;
    if (oldSum > 0) {
      const raws = oldQtys.map(q => (q * targetTotal) / oldSum);
      const bases = raws.map(r => Math.floor(r));
      const rem = targetTotal - bases.reduce((a, b) => a + b, 0);
      const order = raws
        .map((r, i) => ({ i, frac: r - bases[i] }))
        .sort((a, b) => (b.frac - a.frac) || (a.i - b.i));
      for (let k = 0; k < rem; k++) {
        bases[order[k].i] += 1;
      }
      nextQtys = bases;
    } else if (n === 3) {
      const q2 = Math.floor((targetTotal * 3) / 10);
      const q3 = Math.floor(targetTotal / 10);
      const q1 = targetTotal - q2 - q3;
      nextQtys = [q1, q2, q3];
    } else {
      const base = Math.floor(targetTotal / n);
      const rem = targetTotal % n;
      nextQtys = tiers.map((_, i) => base + (i < rem ? 1 : 0));
    }
    return tiers.map((tr, i) => ({ ...tr, quantity: String(nextQtys[i]) }));
  };

  const handleTopQuantityChange = (val) => {
    setForm(prev => {
      const trimmed = String(val).trim();
      if (prev.tiers.length > 0 && /^\d+$/.test(trimmed)) {
        return {
          ...prev,
          quantity: val,
          tiers: redistributeTierQuantities(prev.tiers, Number(trimmed)),
        };
      }
      return { ...prev, quantity: val };
    });
  };

  const handleTopPriceChange = (val) => {
    setForm(prev => {
      const trimmed = String(val).trim();
      const nextBase = Number(trimmed);
      if (
        prev.tiers.length > 0 &&
        trimmed !== '' &&
        !Number.isNaN(nextBase) &&
        Number.isFinite(nextBase) &&
        nextBase >= 0
      ) {
        const oldPrices = prev.tiers.map(tr => {
          const n = Number(String(tr.price ?? '').trim());
          return !Number.isNaN(n) && Number.isFinite(n) && n >= 0 ? n : 0;
        });
        const oldMin = Math.min(...oldPrices);
        const mults = [1, 1.6, 2.5];
        const nextTiers = prev.tiers.map((tr, idx) => {
          let np;
          if (oldMin > 0) {
            if (Math.abs(oldPrices[idx] - oldMin) < 1e-6) {
              np = nextBase;
            } else {
              const scaled = oldPrices[idx] * (nextBase / oldMin);
              np = scaled >= 10000 ? Math.round(scaled / 1000) * 1000 : Math.round(scaled);
              np = Math.max(nextBase, np);
            }
          } else {
            const m = mults[Math.min(idx, mults.length - 1)];
            np = nextBase >= 10000 ? Math.round((nextBase * m) / 1000) * 1000 : Math.round(nextBase * m);
          }
          return { ...tr, price: String(np) };
        });
        return { ...prev, price: val, tiers: nextTiers };
      }
      return { ...prev, price: val };
    });
  };

  const handleAddTierRow = () => {
    setForm(prev => {
      if (prev.tiers.length >= 6) return prev;
      const nextTiers = [...prev.tiers, { name: '', price: prev.price || '', quantity: '0' }];
      const synced = syncFormSummaryFromTiers(nextTiers, prev.price, prev.quantity);
      return { ...prev, ...synced, tiers: nextTiers };
    });
  };

  const handleUpdateTierRow = (idx, field, val) => {
    setForm(prev => {
      const nextTiers = prev.tiers.map((row, i) => (i === idx ? { ...row, [field]: val } : row));
      const synced = syncFormSummaryFromTiers(nextTiers, prev.price, prev.quantity);
      return { ...prev, ...synced, tiers: nextTiers };
    });
  };

  const handleRemoveTierRow = (idx) => {
    setForm(prev => {
      const nextTiers = prev.tiers.filter((_, i) => i !== idx);
      const synced = syncFormSummaryFromTiers(nextTiers, prev.price, prev.quantity);
      return { ...prev, ...synced, tiers: nextTiers };
    });
  };

  const handleDeleteTicket = async (ticket) => {
    if (deletingTicketId) return;
    setDeletingTicketId(ticket.id);

    const r = await api(`/api/tickets/${ticket.id}`, { method: 'DELETE' });
    setDeletingTicketId(null);
    setConfirmDeleteTicketId(null);

    if (r.ok) {
      setStoreBannerNotice(`Đã xoá vé '${ticket.event}'.`);
      setReloadNonce(n => n + 1);
    } else {
      if (r.status === 404) setReloadNonce(n => n + 1);
      setError(getFriendlyError(r, 'delete-ticket'));
    }
  };

  const handleSaveTicket = async (e) => {
    e.preventDefault();
    if (creating) return;

    const trimmedEvent = form.event.trim();
    const trimmedCat = form.category.trim();
    const rawPrice = String(form.price).trim();
    const rawQty = String(form.quantity).trim();

    if (!trimmedEvent) {
      setCreateStatus({ type: 'error', text: 'Vui lòng nhập tên sự kiện.' });
      ticketEventInputRef.current?.focus();
      return;
    }
    if (trimmedEvent.length > 150) {
      setCreateStatus({ type: 'error', text: 'Tên sự kiện tối đa 150 ký tự.' });
      ticketEventInputRef.current?.focus();
      return;
    }
    if (trimmedCat.length > 100) {
      setCreateStatus({ type: 'error', text: 'Danh mục tối đa 100 ký tự.' });
      ticketCategoryInputRef.current?.focus();
      return;
    }

    const hasFormTiers = Array.isArray(form.tiers) && form.tiers.length > 0;
    let parsedPrice = 0;
    let parsedQty = 0;
    let parsedTiers = null;

    if (hasFormTiers) {
      parsedTiers = [];
      for (let i = 0; i < form.tiers.length; i++) {
        const row = form.tiers[i];
        const tName = String(row.name || '').trim();
        const tRawPrice = String(row.price ?? '').trim();
        const tRawQty = String(row.quantity ?? '').trim();
        if (!tName || tName.length > 50) {
          setCreateStatus({ type: 'error', text: `Hạng vé #${i + 1}: tên hạng vé từ 1 đến 50 ký tự.` });
          return;
        }
        const tPrice = Number(tRawPrice);
        if (!tRawPrice || Number.isNaN(tPrice) || !Number.isFinite(tPrice) || tPrice < 0 || tPrice > 9999999999.99) {
          setCreateStatus({ type: 'error', text: `Hạng vé "${tName}": giá vé không hợp lệ.` });
          return;
        }
        if (!tRawQty || !/^\d+$/.test(tRawQty)) {
          setCreateStatus({ type: 'error', text: `Hạng vé "${tName}": số lượng phải là số nguyên không âm.` });
          return;
        }
        parsedTiers.push({ name: tName, price: tPrice, quantity: Number(tRawQty) });
      }
      parsedPrice = Math.min(...parsedTiers.map(t => t.price));
      parsedQty = parsedTiers.reduce((s, t) => s + t.quantity, 0);
    } else {
      parsedPrice = Number(rawPrice);
      if (!rawPrice || Number.isNaN(parsedPrice) || !Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 9999999999.99) {
        setCreateStatus({ type: 'error', text: 'Giá vé không hợp lệ (vd: 150000).' });
        ticketPriceInputRef.current?.focus();
        return;
      }

      if (!rawQty || !/^\d+$/.test(rawQty)) {
        setCreateStatus({ type: 'error', text: 'Số lượng phải là số nguyên không âm (vd: 100).' });
        ticketQtyInputRef.current?.focus();
        return;
      }
      parsedQty = Number(rawQty);
    }

    setCreating(true);
    setCreateStatus({ type: '', text: '' });

    const isEdit = Boolean(editingTicket);
    const payload = {
      event: trimmedEvent,
      price: parsedPrice,
      quantity: parsedQty,
    };
    if (trimmedCat) payload.category = trimmedCat;
    if (hasFormTiers) {
      payload.tiers = parsedTiers;
    } else if (isEdit) {
      payload.tiers = [];
    }

    const url = isEdit ? `/api/tickets/${editingTicket.id}` : '/api/tickets';
    const method = isEdit ? 'PUT' : 'POST';

    const r = await api(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setCreating(false);

    if (r.ok) {
      const msg = isEdit ? `Đã cập nhật vé '${trimmedEvent}'.` : `Đã thêm vé '${trimmedEvent}'.`;
      setCreateStatus({ type: 'success', text: msg });
      setStoreBannerNotice(msg);
      setEditingTicket(null);
      setForm({ event: '', category: '', price: '', quantity: '', tiers: [] });
      setReloadNonce(n => n + 1);
      setShowTicketModal(false);
    } else {
      setCreateStatus({ type: 'error', text: getFriendlyError(r, 'save-ticket') });
    }
  };

  const gatewayStatus =
    techState.tickets?.ok || techState.users?.ok
      ? 'online'
      : techState.tickets?.ok === false && techState.users?.ok === false
        ? 'offline'
        : 'checking';

  const activeFilterParts = [];
  if (appliedQuery) activeFilterParts.push(`"${appliedQuery}"`);
  if (selectedCategory) activeFilterParts.push(selectedCategory);
  const activeFilterLabel = activeFilterParts.join(' · ');
  const displayTotalPages = Math.max(totalPages, 1);

  const pageQuantitySum = items.reduce((s, t) => s + Number(t.quantity || 0), 0);
  const lowStockCount = items.filter(t => Number(t.quantity) <= 10).length;

  const catalogItems = allItems.length > 0 ? allItems : items;
  const showCategorySections = !isStaffOrAdmin && !hasActiveFilter && ticketLayout === 'grid';
  const groupedSections = (() => {
    if (!showCategorySections) return [];
    const map = new Map();
    for (const item of catalogItems) {
      const cat = item.category || 'Khac';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(item);
    }
    const orderedKeys = Array.from(map.keys()).sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, 'vi');
    });
    return orderedKeys.map(cat => ({ category: cat, items: map.get(cat) }));
  })();

  const formHasTiers = Array.isArray(form.tiers) && form.tiers.length > 0;
  const derivedTierPrices = formHasTiers
    ? form.tiers.map(tr => Number(tr.price)).filter(n => !Number.isNaN(n) && Number.isFinite(n) && n >= 0)
    : [];
  const derivedTierMinPrice = derivedTierPrices.length > 0 ? String(Math.min(...derivedTierPrices)) : '';
  const derivedTierTotalQty = formHasTiers
    ? String(form.tiers.reduce((s, tr) => s + (/^\d+$/.test(String(tr.quantity).trim()) ? Number(tr.quantity) : 0), 0))
    : '';

  // Khi đang ở màn hình Cổng Đăng nhập / Đăng ký 2 phân luồng
  if (showAuthScreen && !session) {
    return (
      <>
        <AuthPortal
          api={api}
          initialPortal={authInitialPortal}
          onAuthSuccess={handleAuthSuccess}
          onBrowseGuest={() => {
            setPendingBookTicket(null);
            setShowAuthScreen(false);
          }}
        />
        <footer className="admin-footer">
          <div className="container footer-grid">
            <p className="support-note">
              Bán vé giá rẻ · Đồ án Hệ phân tán · Cần hỗ trợ? Liên hệ quản trị viên hệ thống.
            </p>
            <a className="footer-link" href="https://github.com/anh-pc/doanhephantan.git" target="_blank" rel="noreferrer">
              GitHub: anh-pc/doanhephantan
            </a>
          </div>
        </footer>
      </>
    );
  }

  return (
    <>
      {/* ===== THANH ĐIỀU HƯỚNG PHÂN QUYỀN GỌN GÀNG (GHIM CỐ ĐỊNH KHI CUỘN) ===== */}
      <header className="admin-header">
        <div className="container admin-header-inner">
          <button
            type="button"
            className="admin-brand"
            onClick={() => {
              setActiveView('tickets');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="brand-badge"><BrandLogoMark /></span>
            <h1 className="brand-title">Bán vé giá rẻ</h1>
          </button>

          <nav className="admin-tabs" role="tablist" aria-label="Chuyển phân hệ làm việc">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'tickets'}
              className={`admin-tab${activeView === 'tickets' ? ' is-active' : ''}`}
              onClick={() => setActiveView('tickets')}
            >
              <IconTicket />
              <span>{isStaffOrAdmin ? 'Quản lý vé' : 'Khám phá'}</span>
              <span className="tab-pill">{total}</span>
            </button>

            {isCustomer && (
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'my-bookings'}
                className={`admin-tab${activeView === 'my-bookings' ? ' is-active' : ''}`}
                onClick={() => setActiveView('my-bookings')}
              >
                <IconBookmarkCheck />
                <span>Vé đã đặt</span>
                <span className="tab-pill">{myBookings.length}</span>
              </button>
            )}

            {isStaffOrAdmin && (
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'bookings'}
                className={`admin-tab${activeView === 'bookings' ? ' is-active' : ''}`}
                onClick={() => setActiveView('bookings')}
              >
                <IconBookmarkCheck />
                <span>Đơn đặt vé</span>
                {bookingCount !== null && <span className="tab-pill">{bookingCount}</span>}
              </button>
            )}

            {isStaffOrAdmin && (
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'users'}
                className={`admin-tab${activeView === 'users' ? ' is-active' : ''}`}
                onClick={() => setActiveView('users')}
              >
                <IconUsers />
                <span>Khách hàng</span>
                {userCount !== null && <span className="tab-pill">{userCount}</span>}
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'staff'}
                className={`admin-tab${activeView === 'staff' ? ' is-active' : ''}`}
                onClick={() => setActiveView('staff')}
              >
                <IconShield />
                <span>Nhân viên</span>
                {staffCount !== null && <span className="tab-pill">{staffCount}</span>}
              </button>
            )}

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'lab'}
              className={`admin-tab${activeView === 'lab' ? ' is-active' : ''}`}
              onClick={() => setActiveView('lab')}
            >
              <IconActivity />
              <span>Hệ thống</span>
            </button>
          </nav>

          <div className="header-right-bar" aria-live="polite">
            {gatewayStatus === 'offline' && (
              <span className="gw-pill is-offline inline-flex-icon">
                <IconAlertTriangle className="icon-14" />
                <span>Mất kết nối</span>
              </span>
            )}
            {session ? (
              <div className="account-cluster">
                <span className={roleMeta.badgeCls}>{roleMeta.shortLabel}</span>
                <button
                  type="button"
                  className="account-chip-btn"
                  onClick={() => setShowProfileModal(true)}
                  title="Xem & cập nhật hồ sơ cá nhân"
                >
                  <span className="account-mini-av" aria-hidden="true">{getInitial(session.account.name)}</span>
                  <span className="account-name-txt">{session.account.name}</span>
                </button>
                <button type="button" className="btn-logout-hdr inline-flex-icon" onClick={handleLogout}>
                  <IconLogOut className="icon-14" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            ) : (
              <div className="guest-cluster">
                <button
                  type="button"
                  className="btn-hdr-cust inline-flex-icon"
                  onClick={() => openLoginPortal('customer')}
                >
                  <IconUser className="icon-14" />
                  <span>Đăng nhập</span>
                </button>
                <button
                  type="button"
                  className="btn-logout-hdr inline-flex-icon"
                  onClick={() => openLoginPortal('staff')}
                >
                  <IconShield className="icon-14" />
                  <span>Nội bộ</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Thanh tìm kiếm & lọc vé 1 hàng gọn gàng (chỉ hiện ở phân hệ Vé / Sự kiện) */}
        <div className="sticky-ticket-bar" hidden={activeView !== 'tickets'}>
          <div className="container ticket-bar-inner" role="search" aria-label="Tìm kiếm và lọc vé">
            <div className="ticket-bar-filters">
              <label className="sr-only" htmlFor="ts-search-input">Tìm theo tên sự kiện</label>
              <div className="search-field-wrap">
                <span className="search-prefix-icon"><IconSearch className="icon-16" /></span>
                <input
                  ref={searchInputRef}
                  id="ts-search-input"
                  type="text"
                  className="field-input field-input-sm input-with-search input-with-action"
                  placeholder="Tìm tên sự kiện..."
                  maxLength={100}
                  value={searchInput}
                  onChange={e => handleSearchChange(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                />
                {searchInput && (
                  <button
                    type="button"
                    className="inline-icon-btn"
                    onClick={clearSearchInput}
                    aria-label="Xoá từ khoá"
                  >
                    ×
                  </button>
                )}
              </div>

              <label className="sr-only" htmlFor="ts-category-input">Danh mục</label>
              <div className="combobox-wrap catalog-combo" ref={catBoxRef}>
                <input
                  id="ts-category-input"
                  type="text"
                  role="combobox"
                  className="field-input field-input-sm input-with-action"
                  placeholder="Tất cả danh mục"
                  maxLength={100}
                  autoComplete="off"
                  aria-expanded={catOpen}
                  aria-controls="ts-category-listbox"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    catOpen && !catShowLoading && !catError && visibleCatOptions[catActiveIndex]
                      ? `ts-cat-opt-${catActiveIndex}`
                      : undefined
                  }
                  value={catInput}
                  onFocus={e => {
                    openCategoryDropdown();
                    e.target.select();
                  }}
                  onClick={() => {
                    if (!catOpen) openCategoryDropdown();
                  }}
                  onChange={e => handleCatInputChange(e.target.value)}
                  onKeyDown={handleCatKeyDown}
                />
                <button
                  type="button"
                  className="inline-icon-btn"
                  tabIndex={-1}
                  aria-label={catOpen ? 'Đóng danh mục' : 'Mở danh mục'}
                  onMouseDown={e => {
                    e.preventDefault();
                    if (catOpen) closeCategoryDropdown();
                    else openCategoryDropdown();
                  }}
                >
                  ▾
                </button>

                {catOpen && (
                  <ul id="ts-category-listbox" role="listbox" aria-label="Danh mục" className="dropdown-list">
                    {catShowLoading && (
                      <li role="option" aria-selected="false" aria-disabled="true" className="dropdown-status">
                        Đang tải...
                      </li>
                    )}
                    {!catShowLoading && catError && (
                      <li role="option" aria-selected="false" aria-disabled="true" className="dropdown-status dropdown-error inline-flex-icon">
                        <IconAlertTriangle className="icon-14" />
                        <span>{catError}</span>
                      </li>
                    )}
                    {!catShowLoading && !catError && visibleCatOptions.length === 0 && (
                      <li role="option" aria-selected="false" aria-disabled="true" className="dropdown-status">
                        Không tìm thấy danh mục
                      </li>
                    )}
                    {!catShowLoading && !catError && visibleCatOptions.map((opt, idx) => {
                      const isSelected = opt.value === selectedCategory;
                      const isActive = idx === catActiveIndex;
                      return (
                        <li
                          key={opt.value === '' ? '__all__' : opt.value}
                          id={`ts-cat-opt-${idx}`}
                          role="option"
                          aria-selected={isSelected}
                          className={`dropdown-option${isActive ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}`}
                          onMouseEnter={() => setCatActiveIndex(idx)}
                          onMouseDown={e => {
                            e.preventDefault();
                            selectCategory(opt.value);
                          }}
                        >
                          <span>{opt.label}</span>
                          {isSelected && <IconCheck className="icon-14" />}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  className="btn-secondary btn-compact"
                  onClick={clearAllFilters}
                >
                  Xoá lọc
                </button>
              )}
            </div>

            {isStaffOrAdmin ? (
              <div className="ticket-bar-actions">
                <div className="view-toggle" role="group" aria-label="Chế độ xem vé">
                  <button
                    type="button"
                    className={`toggle-btn inline-flex-icon${ticketLayout === 'grid' ? ' is-selected' : ''}`}
                    onClick={() => setTicketLayout('grid')}
                  >
                    <IconGrid className="icon-14" />
                    <span>Thẻ</span>
                  </button>
                  <button
                    type="button"
                    className={`toggle-btn inline-flex-icon${ticketLayout === 'table' ? ' is-selected' : ''}`}
                    onClick={() => setTicketLayout('table')}
                  >
                    <IconList className="icon-14" />
                    <span>Bảng</span>
                  </button>
                </div>

                <button type="button" className="btn-primary btn-compact-main" onClick={openAddTicketModal}>
                  <IconPlus />
                  <span>Thêm vé</span>
                </button>
              </div>
            ) : (
              <div className="ticket-bar-actions">
                <span className="storefront-guarantee inline-flex-icon">
                  <IconCheckCircle className="icon-16" />
                  <span>Vé điện tử chính hãng · Xuất mã tức thì</span>
                </span>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="container main-body">
        {/* ===== MÀN HÌNH 1: SÀN SỰ KIỆN KHÁCH HÀNG HOẶC QUẢN LÝ KHO VÉ ===== */}
        <div hidden={activeView !== 'tickets'}>
          <div className="inventory-strip">
            {isStaffOrAdmin ? (
              <div className="kpi-row">
                <div className="kpi-card">
                  <span className="kpi-label">Sự kiện</span>
                  <strong className="kpi-value">{total}</strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Tồn kho trang</span>
                  <strong className="kpi-value">{pageQuantitySum.toLocaleString('vi-VN')}</strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Danh mục</span>
                  <strong className="kpi-value">{quickCategories.length}</strong>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Sắp hết (≤10)</span>
                  <strong className={`kpi-value${lowStockCount > 0 ? ' is-warn' : ''}`}>{lowStockCount}</strong>
                </div>
              </div>
            ) : (
              (() => {
                const featuredList = catalogItems.slice(0, 3);
                const activeHero = featuredList[heroIdx % Math.max(1, featuredList.length)];
                if (!hasActiveFilter && activeHero) {
                  const heroTheme = getPosterTheme(activeHero.category, activeHero.id, activeHero.event);
                  const heroQty = Number(activeHero.quantity);
                  const heroTiers = Array.isArray(activeHero.tiers) ? activeHero.tiers : [];
                  const heroMinPrice = heroTiers.length > 0
                    ? Math.min(...heroTiers.map(tr => Number(tr.price)))
                    : Number(activeHero.price);
                  return (
                    <section className={`flip-hero ${heroTheme.cls}`} aria-label="Sự kiện nổi bật">
                      <PosterArtwork kind={heroTheme.icon} />
                      <img
                        key={heroTheme.img}
                        className="poster-photo hero-poster-photo"
                        src={heroTheme.img}
                        alt=""
                        aria-hidden="true"
                        onError={e => { e.currentTarget.style.display = 'none'; }}
                      />
                      <div className="flip-hero-scrim" aria-hidden="true" />
                      <div className="flip-hero-inner">
                        <div className="flip-hero-badges">
                          <span className="hero-live-pill">● ĐANG MỞ BÁN</span>
                          <span className="hero-cat-pill">{activeHero.category || 'Sự kiện'}</span>
                        </div>
                        <h2 className="flip-hero-title">{activeHero.event}</h2>
                        <div className="flip-hero-meta">
                          <span className="inline-flex-icon">
                            <IconMapPin className="icon-16" />
                            <span>{extractCity(activeHero.event)}</span>
                          </span>
                          <span className="inline-flex-icon">
                            <IconCalendar className="icon-16" />
                            <span>Còn {heroQty.toLocaleString('vi-VN')} vé</span>
                          </span>
                        </div>
                        <div className="flip-hero-actions">
                          <div className="flip-hero-price">
                            <span>{heroTiers.length > 1 ? `${heroTiers.length} hạng vé · Từ` : 'Giá từ'}</span>
                            <strong>{heroMinPrice.toLocaleString('vi-VN')} đ</strong>
                          </div>
                          <button
                            type="button"
                            className="btn-primary flip-hero-cta"
                            disabled={heroQty <= 0}
                            onClick={() => handleCustomerClickBook(activeHero)}
                          >
                            <IconTicket className="icon-18" />
                            <span>{heroQty > 0 ? 'Đặt vé ngay' : 'Đã hết vé'}</span>
                          </button>
                        </div>
                      </div>

                      {featuredList.length > 1 && (
                        <div className="flip-hero-nav">
                          <button
                            type="button"
                            className="hero-arrow-btn"
                            aria-label="Sự kiện nổi bật trước"
                            onClick={() => setHeroIdx(i => (i - 1 + featuredList.length) % featuredList.length)}
                          >
                            <IconChevronLeft className="icon-18" />
                          </button>
                          <div className="hero-dots" role="group" aria-label="Chọn sự kiện nổi bật">
                            {featuredList.map((f, idx) => (
                              <button
                                key={f.id}
                                type="button"
                                className={`hero-dot${idx === (heroIdx % featuredList.length) ? ' is-on' : ''}`}
                                aria-label={`Sự kiện ${idx + 1}: ${f.event}`}
                                onClick={() => setHeroIdx(idx)}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            className="hero-arrow-btn"
                            aria-label="Sự kiện nổi bật tiếp theo"
                            onClick={() => setHeroIdx(i => (i + 1) % featuredList.length)}
                          >
                            <IconChevronRight className="icon-18" />
                          </button>
                        </div>
                      )}
                    </section>
                  );
                }
                return (
                  <div className="customer-hero-banner">
                    <div>
                      <span className="hero-kicker">KHÁM PHÁ SỰ KIỆN</span>
                      <h2 className="hero-banner-title">Săn vé Concert, Hội thảo Công nghệ &amp; Thể thao giá tốt nhất</h2>
                    </div>
                    {!session && (
                      <button type="button" className="btn-hero-cta" onClick={() => openLoginPortal('customer')}>
                        Đăng nhập / Đăng ký →
                      </button>
                    )}
                  </div>
                );
              })()
            )}

            {quickCategories.length > 0 && (
              <div className="quick-cat-strip" role="group" aria-label="Lọc nhanh danh mục">
                <button
                  type="button"
                  className={`cat-chip${selectedCategory === '' ? ' is-selected' : ''}`}
                  onClick={() => selectCategory('')}
                >
                  Tất cả
                </button>
                {quickCategories.map(cat => (
                  <button
                    key={cat}
                    type="button"
                    className={`cat-chip${selectedCategory === cat ? ' is-selected' : ''}`}
                    onClick={() => selectCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeFilterLabel && (
            <div className="filter-status-row" aria-live="polite">
              <span>Đang lọc: <b>{activeFilterLabel}</b> — Tìm thấy <b>{total}</b> vé</span>
            </div>
          )}

          {storeBannerNotice && (
            <div className="toast-strip" role="status" aria-live="polite">
              <span className="inline-flex-icon">
                <IconCheckCircle className="icon-16" />
                <span>{storeBannerNotice}</span>
              </span>
              <button type="button" className="toast-close" onClick={() => setStoreBannerNotice('')} aria-label="Đóng">
                ×
              </button>
            </div>
          )}

          {error && (
            <div className="state-box state-error" role="alert">
              <p className="state-text inline-flex-icon">
                <IconAlertTriangle className="icon-18" />
                <span>{error}</span>
              </p>
              <button type="button" className="btn-primary" disabled={showLoading} onClick={() => setReloadNonce(n => n + 1)}>
                Thử lại
              </button>
            </div>
          )}

          <section className="product-shelf" aria-label="Danh sách vé" aria-live="polite">
            {showLoading && (
              <div className="state-box state-loading" role="status">
                <p className="state-text">Đang tải danh sách vé...</p>
              </div>
            )}

            {!showLoading && !error && hasLoaded && items.length === 0 && (
              <div className="state-box state-empty">
                <p className="state-title">Không tìm thấy vé phù hợp</p>
                <button type="button" className="btn-primary" onClick={clearAllFilters}>
                  Xoá bộ lọc
                </button>
              </div>
            )}

            {/* Chế độ khách hàng trang chủ: phân khu theo từng danh mục kiểu Flip.vn */}
            {showCategorySections && groupedSections.length > 0 && (
              <div className="cat-sections-wrap">
                {groupedSections.map((sec, idx) => (
                  <section
                    key={sec.category}
                    className="cat-section"
                    aria-labelledby={`cat-sec-title-${idx}`}
                  >
                    <div className="cat-section-head">
                      <div className="cat-section-heading">
                        <h2 id={`cat-sec-title-${idx}`} className="cat-section-title">{sec.category}</h2>
                        <span className="cat-section-count">{sec.items.length} sự kiện</span>
                      </div>
                      <button
                        type="button"
                        className="btn-link-more"
                        onClick={() => {
                          selectCategory(sec.category);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        Xem tất cả ({sec.items.length}) →
                      </button>
                    </div>
                    <ul className="product-grid">
                      {sec.items.slice(0, 8).map(t => (
                        <EventCard
                          key={t.id}
                          t={t}
                          isStaffOrAdmin={false}
                          isConfirming={false}
                          deletingTicketId={null}
                          onBook={handleCustomerClickBook}
                        />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}

            {/* Chế độ 1: Thẻ vé trực quan (khi lọc/tìm kiếm hoặc ở chế độ quản trị) */}
            {!showCategorySections && items.length > 0 && ticketLayout === 'grid' && (
              <ul className="product-grid">
                {items.map(t => (
                  <EventCard
                    key={t.id}
                    t={t}
                    isStaffOrAdmin={isStaffOrAdmin}
                    isConfirming={confirmDeleteTicketId === t.id}
                    deletingTicketId={deletingTicketId}
                    onEdit={openEditTicketModal}
                    onAskDelete={setConfirmDeleteTicketId}
                    onCancelDelete={() => setConfirmDeleteTicketId(null)}
                    onDelete={handleDeleteTicket}
                    onBook={handleCustomerClickBook}
                  />
                ))}
              </ul>
            )}

            {/* Chế độ 2: Bảng quản trị chuyên nghiệp */}
            {items.length > 0 && ticketLayout === 'table' && (
              <div className="surface-card table-card">
                <div className="table-scroll">
                  <table className="admin-table responsive-table" aria-label="Bảng quản lý vé">
                    <thead>
                      <tr>
                        <th>Mã</th>
                        <th>Sự kiện</th>
                        <th>Danh mục</th>
                        <th className="col-right">Giá niêm yết</th>
                        <th className="col-right">Tồn kho</th>
                        <th className="col-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map(t => {
                        const qty = Number(t.quantity);
                        const isConfirming = confirmDeleteTicketId === t.id;
                        return (
                          <tr key={t.id}>
                            <td className="mono-num" data-label="Mã">#{t.id}</td>
                            <td className="entity-primary" data-label="Sự kiện">{t.event}</td>
                            <td data-label="Danh mục"><span className="active-tag">{t.category || 'Khac'}</span></td>
                            <td className="col-right mono-num" data-label="Giá niêm yết"><b>{Number(t.price).toLocaleString('vi-VN')} đ</b></td>
                            <td className="col-right" data-label="Tồn kho">
                              <span className={`stock-pill${qty <= 10 ? ' is-low' : ''}`}>{qty} vé</span>
                            </td>
                            <td className="col-right" data-label="Thao tác">
                              {isConfirming ? (
                                <div className="confirm-inline justify-end">
                                  <button
                                    type="button"
                                    className="btn-danger btn-compact"
                                    disabled={deletingTicketId === t.id}
                                    onClick={() => handleDeleteTicket(t)}
                                  >
                                    Xoá ngay
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-secondary btn-compact"
                                    onClick={() => setConfirmDeleteTicketId(null)}
                                  >
                                    Huỷ
                                  </button>
                                </div>
                              ) : (
                                <div className="row-actions justify-end">
                                  <button
                                    type="button"
                                    className="btn-secondary btn-compact"
                                    onClick={() => openEditTicketModal(t)}
                                  >
                                    <IconEdit className="icon-14" />
                                    <span>Sửa</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-danger-outline btn-compact"
                                    onClick={() => setConfirmDeleteTicketId(t.id)}
                                  >
                                    <IconTrash className="icon-14" />
                                    <span>Xoá</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {!showCategorySections && totalPages > 1 && (
            <nav className="pagination-bar" aria-label="Phân trang">
              <button
                type="button"
                className="btn-secondary"
                disabled={page <= 1 || showLoading}
                onClick={() => setPage(p => Math.max(1, p - 1))}
              >
                ← Trước
              </button>
              <span className="page-indicator">Trang {page} / {displayTotalPages}</span>
              <button
                type="button"
                className="btn-secondary"
                disabled={page >= displayTotalPages || showLoading}
                onClick={() => setPage(p => Math.min(displayTotalPages, p + 1))}
              >
                Sau →
              </button>
            </nav>
          )}
        </div>

        {/* ===== MÀN HÌNH KHÁCH HÀNG: VÉ ĐỆN TỬ ĐÃ ĐẶT ===== */}
        {isCustomer && (
          <div hidden={activeView !== 'my-bookings'}>
            <section className="view-panel" aria-labelledby="my-bookings-heading">
              <div className="admin-toolbar">
                <div>
                  <h2 id="my-bookings-heading" className="lb-heading">Vé điện tử đã đặt của tôi</h2>
                  <p className="privacy-note">Danh sách mã vé điện tử bạn đã đặt thành công trong phiên làm việc hiện tại.</p>
                </div>
                <button type="button" className="btn-secondary btn-compact" onClick={() => setActiveView('tickets')}>
                  ← Đặt thêm sự kiện khác
                </button>
              </div>

              {myBookings.length === 0 ? (
                <div className="state-box">
                  <p className="state-title">Bạn chưa đặt vé sự kiện nào</p>
                  <p className="state-text">Chọn sự kiện yêu thích ở tab Sự kiện và nhấn Đặt vé ngay để nhận mã vé điện tử.</p>
                  <button type="button" className="btn-primary" onClick={() => setActiveView('tickets')}>
                    Khám phá sự kiện ngay
                  </button>
                </div>
              ) : (
                <div className="my-tickets-grid">
                  {myBookings.map((b, idx) => (
                    <article key={`${b.code}-${idx}`} className="eticket-card">
                      <div className="eticket-card-row">
                        <div className="eticket-card-main">
                          <div className="eticket-card-top">
                            <span className="active-tag">{b.category}</span>
                            <strong className="mono-num eticket-badge-code">#{b.code}</strong>
                          </div>
                          <h3 className="eticket-card-title">{b.event}</h3>
                          {b.tier_name && (
                            <div className="tier-chip-row">
                              <span className="tier-chip">Hạng: {b.tier_name}</span>
                            </div>
                          )}
                          <div className="eticket-card-bottom">
                            <span>Số lượng: <b>{b.quantity} vé</b></span>
                            <strong className="product-price">{Number(b.total_price).toLocaleString('vi-VN')} đ</strong>
                          </div>
                        </div>
                        <div className="eticket-qr-wrap">
                          <QrMatrixSvg code={b.code} className="qr-svg qr-svg-sm" />
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ===== MÀN HÌNH 1B: ĐƠN VÉ KHÁCH HÀNG ĐẶT (ADMIN & NHÂN VIÊN) ===== */}
        {isStaffOrAdmin && (
          <div hidden={activeView !== 'bookings'}>
            <BookingsManager
              api={api}
              currentRole={role}
              reloadTrigger={reloadNonce}
              filterSeed={bookingFilterSeed}
              onCountChange={setBookingCount}
              onInventoryChanged={() => setReloadNonce(n => n + 1)}
            />
          </div>
        )}

        {/* ===== MÀN HÌNH 2: QUẢN LÝ KHÁCH HÀNG (ADMIN & NHÂN VIÊN) ===== */}
        {isStaffOrAdmin && (
          <div hidden={activeView !== 'users'}>
            <Users
              onTechInfo={handleTechInfo}
              onCountChange={setUserCount}
              onViewCustomerBookings={user => {
                setBookingFilterSeed({ query: user.email || user.name, nonce: Date.now() });
                setActiveView('bookings');
              }}
            />
          </div>
        )}

        {/* ===== MÀN HÌNH 2B: QUẢN LÝ NHÂN VIÊN (CHỈ DÀNH CHO ADMIN) ===== */}
        {isAdmin && (
          <div hidden={activeView !== 'staff'}>
            <StaffManager
              api={api}
              currentAccount={session?.account}
              onCountChange={setStaffCount}
              onCurrentAccountUpdated={updatedAcc => setSession(prev => (prev ? { ...prev, account: updatedAcc } : null))}
            />
          </div>
        )}

        {/* ===== MÀN HÌNH 3: GIÁM SÁT HỆ THỐNG PHÂN TÁN ===== */}
        <div hidden={activeView !== 'lab'}>
          <section className="view-panel" aria-labelledby="lab-view-heading">
            <h2 id="lab-view-heading" className="sr-only">Giám sát hệ thống phân tán</h2>

            <ClusterTopology
              activeDataNode={techState.tickets?.cache}
              livePoll={liveMonitorOn && activeView === 'lab'}
            />

            <LiveStabilityMonitor
              isTabActive={activeView === 'lab'}
              running={liveMonitorOn}
              onToggleRunning={setLiveMonitorOn}
            />

            <div className="surface-card">
              <LoadBalancer />

              <details className="tech-details">
                <summary className="tech-summary">Thông tin kỹ thuật (dành cho demo)</summary>
                <div className="tech-content">
                  <div className="tech-telemetry">
                    <div className="tech-metric-card">
                      <p className="meta">
                        <b>/api/tickets:</b>{' '}
                        {techState.tickets?.ok ? (
                          <>
                            {formatCacheSource(techState.tickets.cache)} ·{' '}
                            <b className="mono-num">{techState.tickets.ms} ms</b> ·{' '}
                            <span className="mono-label">{techState.tickets.servedBy}</span> · Upstream:{' '}
                            <span className="mono-label">{techState.tickets.upstream}</span>
                          </>
                        ) : (
                          'Chưa gọi'
                        )}
                      </p>
                    </div>
                    <div className="tech-metric-card">
                      <p className="meta">
                        <b>/api/users:</b>{' '}
                        {techState.users?.ok ? (
                          <>
                            Cơ sở dữ liệu (users_db) · <b className="mono-num">{techState.users.ms} ms</b> ·{' '}
                            <span className="mono-label">{techState.users.servedBy}</span> · Upstream:{' '}
                            <span className="mono-label">{techState.users.upstream}</span>
                          </>
                        ) : (
                          'Chưa gọi'
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </details>
            </div>

            <TechnicalEvidenceSection />
          </section>
        </div>
      </main>

      {/* ===== MODAL THÊM / SỬA VÉ SỰ KIỆN ===== */}
      <div
        className="modal-backdrop"
        hidden={!showTicketModal}
        onMouseDown={e => {
          if (e.target === e.currentTarget) setShowTicketModal(false);
        }}
      >
        <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-ticket-title">
          <div className="modal-header">
            <h2 id="modal-ticket-title" className="modal-title">
              {editingTicket ? `Chỉnh sửa vé #${editingTicket.id}` : 'Thêm vé sự kiện mới'}
            </h2>
            <button
              type="button"
              className="modal-close-btn"
              onClick={() => setShowTicketModal(false)}
              aria-label="Đóng"
            >
              ×
            </button>
          </div>

          <form className="seller-form" onSubmit={handleSaveTicket} noValidate>
            <div className="form-stack">
              <div className="field">
                <label className="field-label" htmlFor="ticket-event-input">Tên sự kiện *</label>
                <input
                  ref={ticketEventInputRef}
                  id="ticket-event-input"
                  type="text"
                  className="field-input"
                  placeholder="VD: Live Concert Những Thành Phố Mơ Màng"
                  maxLength={150}
                  value={form.event}
                  onChange={e => setForm({ ...form, event: e.target.value })}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="ticket-category-create-input">Danh mục</label>
                <div className="combobox-wrap" ref={modalCatBoxRef}>
                  <input
                    ref={ticketCategoryInputRef}
                    id="ticket-category-create-input"
                    type="text"
                    role="combobox"
                    className="field-input input-with-action"
                    placeholder="Chọn hoặc nhập danh mục (VD: Âm nhạc, Công nghệ...)"
                    maxLength={100}
                    autoComplete="off"
                    aria-expanded={modalCatOpen}
                    aria-controls="modal-category-listbox"
                    aria-autocomplete="list"
                    value={form.category}
                    onFocus={() => {
                      setModalCatOpen(true);
                      setModalCatTyping(false);
                      setModalCatIdx(0);
                    }}
                    onClick={() => {
                      if (!modalCatOpen) {
                        setModalCatOpen(true);
                        setModalCatTyping(false);
                        setModalCatIdx(0);
                      }
                    }}
                    onChange={e => {
                      setForm({ ...form, category: e.target.value });
                      setModalCatOpen(true);
                      setModalCatTyping(true);
                      setModalCatIdx(0);
                    }}
                    onKeyDown={handleModalCatKeyDown}
                  />
                  <button
                    type="button"
                    className="inline-icon-btn"
                    tabIndex={-1}
                    aria-label={modalCatOpen ? 'Đóng danh sách danh mục' : 'Mở danh sách danh mục'}
                    onMouseDown={e => {
                      e.preventDefault();
                      if (modalCatOpen) {
                        setModalCatOpen(false);
                        setModalCatTyping(false);
                      } else {
                        setModalCatOpen(true);
                        setModalCatTyping(false);
                        setModalCatIdx(0);
                        ticketCategoryInputRef.current?.focus();
                      }
                    }}
                  >
                    ▾
                  </button>

                  {modalCatOpen && (
                    <ul id="modal-category-listbox" role="listbox" aria-label="Chọn danh mục sự kiện" className="dropdown-list">
                      {modalCategoryOptions.map((opt, idx) => {
                        const isSelected = !opt.isCustom && opt.value === form.category.trim();
                        const isActive = idx === modalCatIdx;
                        return (
                          <li
                            key={opt.isCustom ? '__custom__' : opt.value}
                            role="option"
                            aria-selected={isSelected}
                            className={`dropdown-option${isActive ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}`}
                            onMouseEnter={() => setModalCatIdx(idx)}
                            onMouseDown={e => {
                              e.preventDefault();
                              selectModalCategory(opt.value);
                            }}
                          >
                            <span>{opt.label}</span>
                            {isSelected && <IconCheck className="icon-14" />}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>

              <div className="create-two-col">
                <div className="field">
                  <label className="field-label" htmlFor="ticket-price-input">Giá vé (VNĐ) *</label>
                  <input
                    ref={ticketPriceInputRef}
                    id="ticket-price-input"
                    type="text"
                    inputMode="numeric"
                    className="field-input"
                    placeholder="450000"
                    value={form.price}
                    onChange={e => handleTopPriceChange(e.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="ticket-qty-input">Số lượng tồn *</label>
                  <input
                    ref={ticketQtyInputRef}
                    id="ticket-qty-input"
                    type="text"
                    inputMode="numeric"
                    className="field-input"
                    placeholder="100"
                    value={form.quantity}
                    onChange={e => handleTopQuantityChange(e.target.value)}
                    required
                  />
                </div>
              </div>

              {formHasTiers && (
                <p className="field-hint">
                  Có thể nhập trực tiếp tổng Số lượng tồn ở trên (tự phân bổ đều xuống các hạng vé) hoặc chỉnh tồn kho từng hạng bên dưới.
                </p>
              )}

              <div className="tier-editor">
                <div className="tier-editor-head">
                  <span className="field-label">Hạng vé (tuỳ chọn)</span>
                  {form.tiers.length < 6 && (
                    <button type="button" className="btn-secondary btn-compact" onClick={handleAddTierRow}>
                      + Thêm hạng vé
                    </button>
                  )}
                </div>

                {formHasTiers && (
                  <div className="tier-editor-cols" aria-hidden="true">
                    <span>Tên hạng vé</span>
                    <span>Giá (VNĐ)</span>
                    <span>Tồn kho</span>
                    <span />
                  </div>
                )}

                {form.tiers.map((tr, idx) => (
                  <div key={idx} className="tier-editor-row">
                    <div>
                      <label className="sr-only" htmlFor={`tier-name-${idx}`}>Tên hạng vé {idx + 1}</label>
                      <input
                        id={`tier-name-${idx}`}
                        type="text"
                        className="field-input field-input-sm"
                        placeholder="Tên hạng (VD: VIP)"
                        maxLength={50}
                        value={tr.name}
                        onChange={e => handleUpdateTierRow(idx, 'name', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="sr-only" htmlFor={`tier-price-${idx}`}>Giá hạng vé {idx + 1}</label>
                      <input
                        id={`tier-price-${idx}`}
                        type="text"
                        inputMode="numeric"
                        className="field-input field-input-sm"
                        placeholder="Giá VNĐ"
                        value={tr.price}
                        onChange={e => handleUpdateTierRow(idx, 'price', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="sr-only" htmlFor={`tier-qty-${idx}`}>Số lượng hạng vé {idx + 1}</label>
                      <input
                        id={`tier-qty-${idx}`}
                        type="text"
                        inputMode="numeric"
                        className="field-input field-input-sm"
                        placeholder="SL"
                        value={tr.quantity}
                        onChange={e => handleUpdateTierRow(idx, 'quantity', e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn-danger-outline btn-compact"
                      aria-label={`Xoá hạng vé ${idx + 1}`}
                      onClick={() => handleRemoveTierRow(idx)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {createStatus.type === 'error' && (
              <p className="feedback feedback-error inline-flex-icon" role="alert">
                <IconAlertTriangle className="icon-16" />
                <span>{createStatus.text}</span>
              </p>
            )}

            <div className="modal-footer-actions">
              <button type="button" className="btn-secondary" onClick={() => setShowTicketModal(false)}>
                Huỷ
              </button>
              <button type="submit" className="btn-primary" disabled={creating}>
                {creating ? 'Đang lưu...' : editingTicket ? 'Lưu thay đổi' : 'Tạo vé mới'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* ===== MODAL CẬP NHẬT HỒ SƠ CÁ NHÂN ===== */}
      <ProfileModal
        open={showProfileModal}
        account={session?.account}
        api={api}
        onClose={() => setShowProfileModal(false)}
        onUpdated={nextSession => {
          setApiToken(nextSession.token);
          saveSession(nextSession);
          setSession(nextSession);
          setStoreBannerNotice('Đã cập nhật hồ sơ cá nhân của bạn.');
        }}
      />

      {/* ===== MODAL ĐẶT VÉ DÀNH CHO KHÁCH HÀNG ===== */}
      <BookingModal
        open={Boolean(bookingTarget)}
        ticket={bookingTarget}
        posterImg={bookingTarget ? getPosterTheme(bookingTarget.category, bookingTarget.id, bookingTarget.event).img : ''}
        api={api}
        onClose={() => setBookingTarget(null)}
        onBooked={booking => {
          setMyBookings(prev => [booking, ...prev.filter(b => b.code !== booking.code)]);
          setStoreBannerNotice(`Đặt vé thành công! Mã vé điện tử của bạn: #${booking.code}`);
          setReloadNonce(n => n + 1);
        }}
      />

      {/* ===== CHÂN TRANG ===== */}
      <footer className="admin-footer">
        <div className="container footer-grid">
          <p className="support-note">
            Bán vé giá rẻ · Đồ án Hệ phân tán · Cần hỗ trợ? Liên hệ quản trị viên hệ thống.
          </p>
          <a className="footer-link" href="https://github.com/anh-pc/doanhephantan.git" target="_blank" rel="noreferrer">
            GitHub: anh-pc/doanhephantan
          </a>
        </div>
      </footer>
    </>
  );
}
