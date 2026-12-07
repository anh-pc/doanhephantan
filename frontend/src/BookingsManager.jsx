import { useEffect, useRef, useState } from 'react';
import {
  IconAlertTriangle,
  IconBookmarkCheck,
  IconCheckCircle,
  IconRefresh,
  IconSearch,
  IconShield,
  IconTicket,
  QrMatrixSvg,
} from './Icons.jsx';

const SERVER_UNREACHABLE_MSG = 'Không kết nối được máy chủ. Vui lòng thử lại sau.';
const DEBOUNCE_MS = 250;
const BOOKING_CATEGORIES = [
  'Âm nhạc',
  'Sân khấu',
  'Thể thao',
  'Công nghệ',
  'Triển lãm',
  'Workshop',
  'Giải trí',
];

function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitial(name) {
  const s = String(name || '').trim();
  return s ? s[0].toUpperCase() : 'K';
}

/* ===== PHÂN HỆ XEM & TRA CỨU VÉ KHÁCH HÀNG ĐẶT (NHÂN VIÊN & ADMIN) ===== */
export default function BookingsManager({
  api,
  currentRole,
  reloadTrigger = 0,
  filterSeed = null,
  onCountChange,
}) {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    total_orders: 0,
    total_tickets_sold: 0,
    total_revenue: 0,
    unique_buyers: 0,
  });
  const [servedBy, setServedBy] = useState('-');
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [localReload, setLocalReload] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [inspectBooking, setInspectBooking] = useState(null);

  const debounceRef = useRef(null);

  useEffect(() => () => clearTimeout(debounceRef.current), []);

  useEffect(() => {
    if (!filterSeed || !filterSeed.nonce) return;
    const nextQ = String(filterSeed.query || '').trim();
    clearTimeout(debounceRef.current);
    setSearchInput(nextQ);
    setAppliedQuery(nextQ);
    setCategoryFilter('');
  }, [filterSeed]);

  useEffect(() => {
    if (!inspectBooking) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setInspectBooking(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [inspectBooking]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    const params = new URLSearchParams({ limit: '150' });
    if (appliedQuery) params.set('q', appliedQuery);
    if (categoryFilter) params.set('category', categoryFilter);

    (async () => {
      const r = await api(`/api/tickets/bookings?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!active || r.aborted) return;
      setLoading(false);

      if (!r.ok) {
        setLoadError(
          r.networkError || r.status === 0 || r.status >= 500
            ? SERVER_UNREACHABLE_MSG
            : (r.body?.error || 'Không thể tải danh sách đơn đặt vé.')
        );
        return;
      }

      const nextItems = Array.isArray(r.body.items) ? r.body.items : [];
      const nextSummary = r.body.summary || {
        total_orders: nextItems.length,
        total_tickets_sold: nextItems.reduce((s, b) => s + Number(b.quantity || 0), 0),
        total_revenue: nextItems.reduce((s, b) => s + Number(b.total_price || 0), 0),
        unique_buyers: new Set(nextItems.map(b => b.buyer_email || b.buyer)).size,
      };
      setItems(nextItems);
      setSummary(nextSummary);
      setServedBy(r.body.served_by || '-');
      setLoadError('');
      setHasLoaded(true);
      onCountChange?.(Number(nextSummary.total_orders || 0));
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [api, appliedQuery, categoryFilter, reloadTrigger, localReload, onCountChange]);

  const handleSearchChange = (val) => {
    setSearchInput(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setAppliedQuery(val.trim());
    }, DEBOUNCE_MS);
  };

  const handleClearFilters = () => {
    clearTimeout(debounceRef.current);
    setSearchInput('');
    setAppliedQuery('');
    setCategoryFilter('');
  };

  const hasFilter = Boolean(searchInput.trim() || appliedQuery || categoryFilter);

  return (
    <section className="view-panel" aria-labelledby="bookings-manager-heading">
      {/* 4 Thẻ KPI Tổng hợp đơn đặt vé khách hàng */}
      <div className="kpi-row">
        <div className="kpi-card">
          <span className="kpi-label">Tổng đơn đặt vé</span>
          <strong className="kpi-value">{summary.total_orders.toLocaleString('vi-VN')}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Tổng vé khách đã mua</span>
          <strong className="kpi-value">{summary.total_tickets_sold.toLocaleString('vi-VN')}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Doanh thu đặt vé</span>
          <strong className="kpi-value">{Number(summary.total_revenue || 0).toLocaleString('vi-VN')} đ</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Khách hàng đã đặt</span>
          <strong className="kpi-value">{summary.unique_buyers.toLocaleString('vi-VN')}</strong>
        </div>
      </div>

      {/* Thanh thông tin phân quyền & đồng bộ replica */}
      <div className="booking-access-strip">
        <div className="inline-flex-icon">
          <IconShield className="icon-16" />
          <span>
            Phân quyền theo dõi đơn khách hàng:{' '}
            <b>{currentRole === 'admin' ? 'Quản trị viên (Admin)' : 'Nhân viên nghiệp vụ (Staff)'}</b>
            {' · '}Đồng bộ trực tiếp từ <code>tickets_db</code>
            {servedBy !== '-' ? (
              <>
                {' · '}Replica: <code className="mono-label">{servedBy}</code>
              </>
            ) : null}
          </span>
        </div>
        <button
          type="button"
          className="btn-secondary btn-compact"
          disabled={loading}
          onClick={() => setLocalReload(n => n + 1)}
        >
          <IconRefresh className="icon-14" />
          <span>{loading ? 'Đang tải...' : 'Làm mới'}</span>
        </button>
      </div>

      {/* Thanh tìm kiếm & lọc đơn đặt vé */}
      <div className="admin-toolbar">
        <div className="toolbar-left">
          <h2 id="bookings-manager-heading" className="sr-only">Quản lý đơn vé khách hàng đã đặt</h2>
          <label className="sr-only" htmlFor="booking-search-input">
            Tìm theo mã vé, tên khách hàng, email hoặc tên sự kiện
          </label>
          <div className="search-field-wrap">
            <span className="search-prefix-icon"><IconSearch className="icon-16" /></span>
            <input
              id="booking-search-input"
              type="text"
              className="field-input field-input-sm input-with-search toolbar-search"
              placeholder="Tìm mã vé #BV..., khách hàng, email, sự kiện..."
              maxLength={100}
              value={searchInput}
              onChange={e => handleSearchChange(e.target.value)}
            />
          </div>

          <label className="sr-only" htmlFor="booking-category-select">Lọc theo danh mục sự kiện</label>
          <select
            id="booking-category-select"
            className="field-input field-input-sm field-select-sm"
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
          >
            <option value="">Tất cả danh mục</option>
            {BOOKING_CATEGORIES.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          {hasFilter && (
            <button type="button" className="btn-secondary btn-compact" onClick={handleClearFilters}>
              Xoá lọc
            </button>
          )}
        </div>

        <span className="booking-count-note inline-flex-icon">
          <IconBookmarkCheck className="icon-16" />
          <span>Hiển thị <b>{items.length}</b> đơn đặt vé</span>
        </span>
      </div>

      {loadError && (
        <div className="state-box state-error" role="alert">
          <p className="state-text inline-flex-icon">
            <IconAlertTriangle className="icon-18" />
            <span>{loadError}</span>
          </p>
          <button type="button" className="btn-secondary" onClick={() => setLocalReload(n => n + 1)}>
            Thử lại
          </button>
        </div>
      )}

      <div className="surface-card table-card" aria-live="polite">
        {loading && !hasLoaded && (
          <div className="state-box state-loading" role="status">
            <p className="state-text">Đang tải danh sách vé khách hàng đặt...</p>
          </div>
        )}

        {!loading && !loadError && hasLoaded && items.length === 0 && (
          <div className="state-box">
            <p className="state-title">
              {hasFilter ? 'Không tìm thấy đơn đặt vé phù hợp' : 'Chưa có đơn đặt vé nào từ khách hàng'}
            </p>
            <p className="state-text">
              {hasFilter
                ? 'Hãy thử xoá bộ lọc hoặc nhập từ khoá khác (mã vé, tên khách hàng, email, sự kiện).'
                : 'Khi khách hàng đặt mua vé trên sàn sự kiện, đơn vé điện tử sẽ xuất hiện ngay tại đây.'}
            </p>
            {hasFilter && (
              <button type="button" className="btn-primary" onClick={handleClearFilters}>
                Xoá bộ lọc
              </button>
            )}
          </div>
        )}

        {items.length > 0 && (
          <div className="table-scroll">
            <table className="admin-table" aria-label="Bảng danh sách vé khách hàng đã đặt">
              <thead>
                <tr>
                  <th>Mã vé</th>
                  <th>Khách hàng</th>
                  <th>Sự kiện &amp; Hạng vé</th>
                  <th className="col-right">Số lượng</th>
                  <th className="col-right">Tổng tiền</th>
                  <th>Thời gian đặt</th>
                  <th className="col-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {items.map(b => (
                  <tr key={b.id || b.code}>
                    <td className="mono-num">
                      <strong className="eticket-badge-code">#{b.code}</strong>
                    </td>
                    <td>
                      <div className="user-cell">
                        <span className="user-avatar" aria-hidden="true">{getInitial(b.buyer)}</span>
                        <div className="booking-buyer-meta">
                          <span className="entity-primary">{b.buyer || 'Khách hàng'}</span>
                          <span className="entity-secondary">
                            {b.buyer_email || (b.buyer_role === 'customer' ? 'Tài khoản khách hàng' : `Vai trò: ${b.buyer_role}`)}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="booking-event-cell">
                        <span className="entity-primary">{b.event}</span>
                        <div className="booking-tag-row">
                          <span className="active-tag">{b.category}</span>
                          {b.tier_name && <span className="tier-chip">Hạng: {b.tier_name}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="col-right">
                      <span className="stock-pill">{b.quantity} vé</span>
                    </td>
                    <td className="col-right mono-num">
                      <b>{Number(b.total_price || 0).toLocaleString('vi-VN')} đ</b>
                    </td>
                    <td className="mono-num">{formatDateTime(b.booked_at)}</td>
                    <td className="col-right">
                      <button
                        type="button"
                        className="btn-secondary btn-compact"
                        onClick={() => setInspectBooking(b)}
                      >
                        <IconTicket className="icon-14" />
                        <span>Xem vé / QR</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal kiểm tra chi tiết vé điện tử & mã QR của khách hàng */}
      <div
        className="modal-backdrop"
        hidden={!inspectBooking}
        onMouseDown={e => {
          if (e.target === e.currentTarget) setInspectBooking(null);
        }}
      >
        {inspectBooking && (
          <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="inspect-booking-title">
            <div className="modal-header">
              <h3 id="inspect-booking-title" className="modal-title">
                Chi tiết vé khách hàng đặt
              </h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setInspectBooking(null)}
                aria-label="Đóng"
              >
                ×
              </button>
            </div>

            <div className="eticket-receipt">
              <div className="eticket-header">
                <span className="eticket-code-label inline-flex-icon">
                  <IconCheckCircle className="icon-16" />
                  <span>VÉ ĐIỆN TỬ ĐÃ XÁC NHẬN</span>
                </span>
                <strong className="eticket-code">#{inspectBooking.code}</strong>
              </div>

              <div className="eticket-body eticket-body-qr">
                <div className="eticket-info-col">
                  <p className="eticket-event">{inspectBooking.event}</p>
                  <div className="eticket-meta-grid">
                    <div>
                      <span>Khách hàng</span>
                      <b>{inspectBooking.buyer || 'Khách hàng'}</b>
                    </div>
                    <div>
                      <span>Liên hệ / Email</span>
                      <b>{inspectBooking.buyer_email || '—'}</b>
                    </div>
                    <div>
                      <span>Danh mục</span>
                      <b>{inspectBooking.category}</b>
                    </div>
                    {inspectBooking.tier_name && (
                      <div>
                        <span>Hạng vé</span>
                        <b>{inspectBooking.tier_name}</b>
                      </div>
                    )}
                    <div>
                      <span>Đơn giá × Số lượng</span>
                      <b>
                        {Number(inspectBooking.unit_price || 0).toLocaleString('vi-VN')} đ × {inspectBooking.quantity} vé
                      </b>
                    </div>
                    <div>
                      <span>Thời gian đặt</span>
                      <b>{formatDateTime(inspectBooking.booked_at)}</b>
                    </div>
                    <div>
                      <span>Tổng thanh toán</span>
                      <b className="eticket-total">
                        {Number(inspectBooking.total_price || 0).toLocaleString('vi-VN')} đ
                      </b>
                    </div>
                  </div>
                </div>
                <div className="eticket-qr-wrap">
                  <QrMatrixSvg code={inspectBooking.code} className="qr-svg qr-svg-lg" />
                  <span className="qr-hint-txt">Mã đối chiếu cửa soát vé</span>
                </div>
              </div>

              <div className="modal-footer-actions">
                <button type="button" className="btn-primary full-w" onClick={() => setInspectBooking(null)}>
                  Đóng chi tiết
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
