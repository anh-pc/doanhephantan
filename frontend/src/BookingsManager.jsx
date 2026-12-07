import { useEffect, useRef, useState } from 'react';
import {
  IconAlertTriangle,
  IconBookmarkCheck,
  IconCheckCircle,
  IconEdit,
  IconRefresh,
  IconSearch,
  IconShield,
  IconTicket,
  IconTrash,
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

function formatDateParts(isoStr) {
  if (!isoStr) return { time: '—', date: '' };
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return { time: '—', date: '' };
  return {
    time: d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    date: d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
  };
}

function getInitial(name) {
  const s = String(name || '').trim();
  return s ? s[0].toUpperCase() : 'K';
}

/* ===== PHÂN HỆ XEM, SỬA & XOÁ VÉ KHÁCH HÀNG ĐẶT (NHÂN VIÊN & ADMIN) ===== */
export default function BookingsManager({
  api,
  currentRole,
  reloadTrigger = 0,
  filterSeed = null,
  onCountChange,
  onInventoryChanged,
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
  const [bannerMsg, setBannerMsg] = useState('');
  const [localReload, setLocalReload] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [inspectBooking, setInspectBooking] = useState(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [editingBooking, setEditingBooking] = useState(null);
  const [editTiers, setEditTiers] = useState([]);
  const [editForm, setEditForm] = useState({
    buyer: '',
    buyer_email: '',
    tier_id: '',
    quantity: 1,
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const debounceRef = useRef(null);
  const buyerInputRef = useRef(null);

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
    if (!inspectBooking && !editingBooking) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (editingBooking) setEditingBooking(null);
        else if (inspectBooking) setInspectBooking(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [inspectBooking, editingBooking]);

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

  const openEditBooking = async (b) => {
    setInspectBooking(null);
    setConfirmDeleteId(null);
    setEditingBooking(b);
    setEditTiers([]);
    setEditError('');
    setEditForm({
      buyer: b.buyer || '',
      buyer_email: b.buyer_email || '',
      tier_id: b.tier_id ? String(b.tier_id) : '',
      quantity: Number(b.quantity) || 1,
    });
    setTimeout(() => buyerInputRef.current?.focus(), 20);

    if (b.ticket_id) {
      const r = await api(`/api/tickets/${b.ticket_id}`);
      if (r.ok && Array.isArray(r.body?.ticket?.tiers)) {
        setEditTiers(r.body.ticket.tiers);
      }
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (savingEdit || !editingBooking) return;

    const trimmedBuyer = editForm.buyer.trim();
    const trimmedEmail = editForm.buyer_email.trim();
    const qtyNum = Number(editForm.quantity);

    if (!trimmedBuyer || trimmedBuyer.length > 100) {
      setEditError('Vui lòng nhập họ tên khách hàng (1–100 ký tự).');
      buyerInputRef.current?.focus();
      return;
    }
    if (trimmedEmail.length > 150) {
      setEditError('Email / liên hệ tối đa 150 ký tự.');
      return;
    }
    if (!Number.isInteger(qtyNum) || qtyNum < 1 || qtyNum > 20) {
      setEditError('Số lượng vé mỗi đơn phải từ 1 đến 20 vé.');
      return;
    }

    setSavingEdit(true);
    setEditError('');

    const payload = {
      buyer_name: trimmedBuyer,
      buyer_email: trimmedEmail,
      quantity: qtyNum,
    };
    if (editTiers.length > 0 && editForm.tier_id) {
      payload.tier_id = Number(editForm.tier_id);
    }

    const r = await api(`/api/tickets/bookings/${editingBooking.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setSavingEdit(false);

    if (r.ok) {
      const saved = r.body.booking;
      setBannerMsg(
        `Đã cập nhật đơn vé #${saved.code} của khách hàng '${saved.buyer}' (${saved.quantity} vé · tồn kho đã tự động đồng bộ).`
      );
      setEditingBooking(null);
      setLocalReload(n => n + 1);
      onInventoryChanged?.();
    } else {
      setEditError(
        r.networkError || r.status === 0 || r.status >= 500
          ? SERVER_UNREACHABLE_MSG
          : (r.body?.error || 'Không thể cập nhật đơn đặt vé.')
      );
    }
  };

  const handleDeleteBooking = async (b) => {
    if (deletingId) return;
    setDeletingId(b.id);
    const r = await api(`/api/tickets/bookings/${b.id}`, { method: 'DELETE' });
    setDeletingId(null);
    setConfirmDeleteId(null);

    if (r.ok) {
      const restored = Number(r.body?.restored_quantity ?? b.quantity ?? 0);
      setBannerMsg(`Đã huỷ & xoá đơn vé #${b.code} (hoàn lại ${restored} vé vào tồn kho sự kiện).`);
      if (inspectBooking?.id === b.id) setInspectBooking(null);
      setLocalReload(n => n + 1);
      onInventoryChanged?.();
    } else {
      setLoadError(
        r.networkError || r.status === 0 || r.status >= 500
          ? SERVER_UNREACHABLE_MSG
          : (r.body?.error || 'Không thể xoá đơn đặt vé này.')
      );
      if (r.status === 404) setLocalReload(n => n + 1);
    }
  };

  const hasFilter = Boolean(searchInput.trim() || appliedQuery || categoryFilter);

  const selectedEditTier = editingBooking && editTiers.length > 0
    ? editTiers.find(tr => String(tr.id) === String(editForm.tier_id)) || null
    : null;
  const previewUnitPrice = selectedEditTier
    ? Number(selectedEditTier.price)
    : Number(editingBooking?.unit_price || 0);
  const previewTotal = previewUnitPrice * (Number(editForm.quantity) || 1);
  const qtyDelta = editingBooking ? (Number(editForm.quantity) || 1) - Number(editingBooking.quantity || 1) : 0;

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
            Phân quyền quản lý đơn khách hàng (Xem · Sửa · Xoá hoàn kho):{' '}
            <b>{currentRole === 'admin' ? 'Quản trị viên (Admin)' : 'Nhân viên nghiệp vụ (Staff)'}</b>
            {' · '}CSDL: <code>tickets_db</code>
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

      {bannerMsg && (
        <div className="toast-strip" role="status" aria-live="polite">
          <span className="inline-flex-icon">
            <IconCheckCircle className="icon-16" />
            <span>{bannerMsg}</span>
          </span>
          <button type="button" className="toast-close" onClick={() => setBannerMsg('')} aria-label="Đóng">
            ×
          </button>
        </div>
      )}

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
            <table className="admin-table responsive-table" aria-label="Bảng danh sách vé khách hàng đã đặt">
              <thead>
                <tr>
                  <th>Mã vé</th>
                  <th>Khách hàng</th>
                  <th>Sự kiện &amp; Hạng vé</th>
                  <th className="col-right">Số lượng</th>
                  <th className="col-right">Tổng tiền</th>
                  <th>Thời gian đặt</th>
                  <th className="col-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map(b => {
                  const isConfirming = confirmDeleteId === b.id;
                  const dt = formatDateParts(b.booked_at);
                  return (
                    <tr key={b.id || b.code}>
                      <td className="mono-num" data-label="Mã vé">
                        <strong className="eticket-badge-code">#{b.code}</strong>
                      </td>
                      <td data-label="Khách hàng">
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
                      <td data-label="Sự kiện & Hạng vé">
                        <div className="booking-event-cell">
                          <span className="entity-primary">{b.event}</span>
                          <div className="booking-tag-row">
                            <span className="active-tag">{b.category}</span>
                            {b.tier_name && <span className="tier-chip">Hạng: {b.tier_name}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="col-right" data-label="Số lượng">
                        <span className="stock-pill">{b.quantity} vé</span>
                      </td>
                      <td className="col-right mono-num" data-label="Tổng tiền">
                        <b>{Number(b.total_price || 0).toLocaleString('vi-VN')} đ</b>
                      </td>
                      <td data-label="Thời gian đặt">
                        <div className="booking-time-cell">
                          <span>{dt.time}</span>
                          {dt.date && <span>{dt.date}</span>}
                        </div>
                      </td>
                      <td className="col-right" data-label="Thao tác">
                        {isConfirming ? (
                          <div className="confirm-inline justify-end">
                            <button
                              type="button"
                              className="btn-danger btn-compact"
                              disabled={deletingId === b.id}
                              onClick={() => handleDeleteBooking(b)}
                            >
                              {deletingId === b.id ? '...' : 'Xoá & hoàn kho'}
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
                            <button
                              type="button"
                              className="btn-secondary btn-compact"
                              onClick={() => setInspectBooking(b)}
                            >
                              <IconTicket className="icon-14" />
                              <span>QR</span>
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-compact"
                              onClick={() => openEditBooking(b)}
                            >
                              <IconEdit className="icon-14" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              className="btn-danger-outline btn-compact"
                              onClick={() => setConfirmDeleteId(b.id)}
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
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => openEditBooking(inspectBooking)}
                >
                  <IconEdit className="icon-14" />
                  <span>Chỉnh sửa đơn này</span>
                </button>
                <button type="button" className="btn-primary" onClick={() => setInspectBooking(null)}>
                  Đóng chi tiết
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal Chỉnh sửa đơn vé khách hàng đặt */}
      <div
        className="modal-backdrop"
        hidden={!editingBooking}
        onMouseDown={e => {
          if (e.target === e.currentTarget) setEditingBooking(null);
        }}
      >
        {editingBooking && (
          <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-booking-title">
            <div className="modal-header">
              <h3 id="edit-booking-title" className="modal-title">
                Chỉnh sửa đơn vé #{editingBooking.code}
              </h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setEditingBooking(null)}
                aria-label="Đóng"
              >
                ×
              </button>
            </div>

            <form className="seller-form" onSubmit={handleSaveEdit} noValidate>
              <div className="booking-summary-card">
                <div className="booking-price-row">
                  <span>Sự kiện:</span>
                  <b>{editingBooking.event}</b>
                </div>
                <div className="booking-price-row">
                  <span>Danh mục:</span>
                  <b>{editingBooking.category}</b>
                </div>
              </div>

              <div className="form-stack">
                <div className="field">
                  <label className="field-label" htmlFor="edit-booking-buyer">Họ và tên khách hàng *</label>
                  <input
                    ref={buyerInputRef}
                    id="edit-booking-buyer"
                    type="text"
                    className="field-input"
                    maxLength={100}
                    value={editForm.buyer}
                    onChange={e => setEditForm({ ...editForm, buyer: e.target.value })}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="edit-booking-email">Email / Liên hệ</label>
                  <input
                    id="edit-booking-email"
                    type="text"
                    className="field-input"
                    maxLength={150}
                    placeholder="khachhang@vietticket.vn"
                    value={editForm.buyer_email}
                    onChange={e => setEditForm({ ...editForm, buyer_email: e.target.value })}
                  />
                </div>

                {editTiers.length > 0 && (
                  <div className="field">
                    <label className="field-label" htmlFor="edit-booking-tier">Hạng vé</label>
                    <select
                      id="edit-booking-tier"
                      className="field-input"
                      value={editForm.tier_id}
                      onChange={e => setEditForm({ ...editForm, tier_id: e.target.value })}
                    >
                      {editTiers.map(tr => (
                        <option key={tr.id} value={String(tr.id)}>
                          {tr.name} — {Number(tr.price).toLocaleString('vi-VN')} đ (Còn {tr.quantity} vé)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="field">
                  <label className="field-label" htmlFor="edit-booking-qty">Số lượng vé (1–20) *</label>
                  <div className="qty-stepper">
                    <button
                      type="button"
                      className="btn-secondary qty-btn"
                      disabled={Number(editForm.quantity) <= 1}
                      onClick={() => setEditForm(f => ({ ...f, quantity: Math.max(1, Number(f.quantity) - 1) }))}
                      aria-label="Giảm số lượng vé"
                    >
                      −
                    </button>
                    <input
                      id="edit-booking-qty"
                      type="number"
                      min={1}
                      max={20}
                      className="field-input qty-input"
                      value={editForm.quantity}
                      onChange={e => {
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n)) {
                          setEditForm(f => ({ ...f, quantity: Math.min(20, Math.max(1, n)) }));
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary qty-btn"
                      disabled={Number(editForm.quantity) >= 20}
                      onClick={() => setEditForm(f => ({ ...f, quantity: Math.min(20, Number(f.quantity) + 1) }))}
                      aria-label="Tăng số lượng vé"
                    >
                      +
                    </button>
                  </div>
                  {qtyDelta !== 0 && (
                    <p className="field-hint">
                      {qtyDelta > 0
                        ? `Tăng thêm ${qtyDelta} vé (sẽ tự động trừ tồn kho sự kiện).`
                        : `Giảm ${Math.abs(qtyDelta)} vé (sẽ tự động hoàn lại vào tồn kho sự kiện).`}
                    </p>
                  )}
                </div>
              </div>

              <div className="booking-total-bar">
                <span>Tổng thanh toán mới ({editForm.quantity} vé):</span>
                <strong>{previewTotal.toLocaleString('vi-VN')} đ</strong>
              </div>

              {editError && (
                <p className="feedback feedback-error inline-flex-icon" role="alert">
                  <IconAlertTriangle className="icon-16" />
                  <span>{editError}</span>
                </p>
              )}

              <div className="modal-footer-actions">
                <button type="button" className="btn-secondary" onClick={() => setEditingBooking(null)}>
                  Huỷ
                </button>
                <button type="submit" className="btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
