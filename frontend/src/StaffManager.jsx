import { useEffect, useRef, useState } from 'react';
import { IconAlertTriangle, IconBriefcase, IconCheckCircle, IconCrown, IconEdit, IconPlus, IconTrash } from './Icons.jsx';

const USERNAME_RE = /^[a-z0-9._-]{3,50}$/;
const SERVER_UNREACHABLE_MSG = 'Không kết nối được máy chủ. Vui lòng thử lại sau.';

function formatShortDate(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getInitial(name) {
  const s = String(name || '').trim();
  return s ? s[0].toUpperCase() : 'N';
}

/* ===== PHÂN HỆ QUẢN LÝ NHÂN VIÊN & PHÂN QUYỀN (CHỈ DÀNH CHO ADMIN) ===== */
export default function StaffManager({ api, currentAccount, onCountChange, onCurrentAccountUpdated }) {
  const [items, setItems] = useState([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [queryText, setQueryText] = useState('');
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'admin' | 'staff'

  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [form, setForm] = useState({ username: '', full_name: '', role: 'staff', password: '' });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');

  const usernameRef = useRef(null);
  const fullNameRef = useRef(null);
  const passwordRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    (async () => {
      const r = await api('/api/users/staff', { signal: controller.signal });
      if (!active || r.aborted) return;
      setLoading(false);
      if (!r.ok) {
        setLoadError(
          r.networkError || r.status === 0 || r.status >= 500
            ? SERVER_UNREACHABLE_MSG
            : (r.body?.error || 'Không thể tải danh sách nhân sự.')
        );
        return;
      }
      const next = Array.isArray(r.body.items) ? r.body.items : [];
      setItems(next);
      setLoadError('');
      setHasLoaded(true);
      onCountChange?.(next.length);
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadNonce, api, onCountChange]);

  useEffect(() => {
    if (!showModal) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowModal(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showModal]);

  const openAddModal = () => {
    setEditingStaff(null);
    setConfirmDeleteId(null);
    setForm({ username: '', full_name: '', role: 'staff', password: '' });
    setFeedback('');
    setShowModal(true);
    setTimeout(() => usernameRef.current?.focus(), 20);
  };

  const openEditModal = (staff) => {
    setEditingStaff(staff);
    setConfirmDeleteId(null);
    setForm({
      username: staff.username,
      full_name: staff.full_name,
      role: staff.role,
      password: '',
    });
    setFeedback('');
    setShowModal(true);
    setTimeout(() => fullNameRef.current?.focus(), 20);
  };

  const handleDelete = async (staff) => {
    if (deletingId) return;
    setDeletingId(staff.id);
    const r = await api(`/api/users/staff/${staff.id}`, { method: 'DELETE' });
    setDeletingId(null);
    setConfirmDeleteId(null);

    if (r.ok) {
      setBannerMsg(`Đã xoá tài khoản nhân sự '${staff.full_name}' (@${staff.username}).`);
      setReloadNonce(n => n + 1);
    } else {
      setLoadError(
        r.networkError || r.status === 0 || r.status >= 500
          ? SERVER_UNREACHABLE_MSG
          : (r.body?.error || 'Không thể xoá nhân viên này.')
      );
      if (r.status === 404) setReloadNonce(n => n + 1);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const username = form.username.trim().toLowerCase();
    const fullName = form.full_name.trim();
    const password = form.password;
    const isEdit = Boolean(editingStaff);

    if (!USERNAME_RE.test(username)) {
      setFeedback('Tên đăng nhập cần 3–50 ký tự (chữ thường a-z, số 0-9, dấu chấm, gạch ngang, gạch dưới).');
      usernameRef.current?.focus();
      return;
    }
    if (!fullName || fullName.length > 100) {
      setFeedback('Vui lòng nhập họ và tên nhân viên (tối đa 100 ký tự).');
      fullNameRef.current?.focus();
      return;
    }
    if (!isEdit && password.length < 6) {
      setFeedback('Mật khẩu khởi tạo cần tối thiểu 6 ký tự.');
      passwordRef.current?.focus();
      return;
    }
    if (isEdit && password && password.length < 6) {
      setFeedback('Mật khẩu mới cần tối thiểu 6 ký tự (hoặc để trống nếu giữ nguyên).');
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setFeedback('');

    const payload = { username, full_name: fullName, role: form.role };
    if (password) payload.password = password;

    const url = isEdit ? `/api/users/staff/${editingStaff.id}` : '/api/users/staff';
    const method = isEdit ? 'PUT' : 'POST';

    const r = await api(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setSubmitting(false);

    if (r.ok) {
      const saved = r.body.staff;
      setBannerMsg(
        isEdit
          ? `Đã cập nhật nhân sự '${saved.full_name}' (@${saved.username}).`
          : `Đã tạo tài khoản '${saved.full_name}' (@${saved.username}).`
      );
      if (isEdit && Number(saved.id) === Number(currentAccount?.id)) {
        onCurrentAccountUpdated?.({
          ...currentAccount,
          name: saved.full_name,
          username: saved.username,
          role: saved.role,
        });
      }
      setShowModal(false);
      setEditingStaff(null);
      setReloadNonce(n => n + 1);
    } else {
      setFeedback(
        r.networkError || r.status === 0 || r.status >= 500
          ? SERVER_UNREACHABLE_MSG
          : (r.body?.error || 'Không thể lưu thông tin nhân viên.')
      );
    }
  };

  const adminCount = items.filter(s => s.role === 'admin').length;
  const staffOnlyCount = items.filter(s => s.role === 'staff').length;

  const qNorm = queryText.trim().toLowerCase();
  const filteredItems = items.filter(s => {
    if (roleFilter !== 'all' && s.role !== roleFilter) return false;
    if (!qNorm) return true;
    return s.full_name.toLowerCase().includes(qNorm) || s.username.toLowerCase().includes(qNorm);
  });

  return (
    <section className="view-panel" aria-labelledby="staff-heading">
      {/* 3 Thẻ KPI Nhân sự */}
      <div className="kpi-row kpi-3">
        <div className="kpi-card">
          <span className="kpi-label">Tổng nhân sự nội bộ</span>
          <strong className="kpi-value">{items.length}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Quản trị viên (Admin)</span>
          <strong className="kpi-value">{adminCount}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Nhân viên nghiệp vụ</span>
          <strong className="kpi-value">{staffOnlyCount}</strong>
        </div>
      </div>

      {/* Thanh công cụ tìm kiếm + lọc vai trò + thêm nhân viên */}
      <div className="admin-toolbar">
        <div className="toolbar-left">
          <h2 id="staff-heading" className="sr-only">Quản lý nhân viên</h2>
          <label className="sr-only" htmlFor="staff-search-input">Tìm nhân viên</label>
          <input
            id="staff-search-input"
            type="text"
            className="field-input field-input-sm toolbar-search"
            placeholder="Tìm theo họ tên hoặc @username..."
            maxLength={100}
            value={queryText}
            onChange={e => setQueryText(e.target.value)}
          />

          <div className="view-toggle" role="group" aria-label="Lọc theo vai trò">
            {[
              { id: 'all', label: `Tất cả (${items.length})` },
              { id: 'admin', label: `Admin (${adminCount})` },
              { id: 'staff', label: `Nhân viên (${staffOnlyCount})` },
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                className={`toggle-btn${roleFilter === opt.id ? ' is-selected' : ''}`}
                onClick={() => setRoleFilter(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {(queryText || roleFilter !== 'all') && (
            <button
              type="button"
              className="btn-secondary btn-compact"
              onClick={() => {
                setQueryText('');
                setRoleFilter('all');
              }}
            >
              Xoá lọc
            </button>
          )}
        </div>

        <button type="button" className="btn-primary btn-compact-main" onClick={openAddModal}>
          <IconPlus className="icon-16" />
          <span>Thêm nhân viên</span>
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
            <p className="state-text">Đang tải danh sách nhân viên...</p>
          </div>
        )}

        {!loading && !loadError && hasLoaded && filteredItems.length === 0 && (
          <div className="state-box">
            <p className="state-text">Không có nhân sự phù hợp bộ lọc hiện tại.</p>
          </div>
        )}

        {filteredItems.length > 0 && (
          <div className="table-scroll">
            <table className="admin-table responsive-table" aria-label="Bảng danh sách nhân sự">
              <thead>
                <tr>
                  <th>Mã NV</th>
                  <th>Họ và tên</th>
                  <th>Tài khoản</th>
                  <th>Vai trò &amp; Quyền</th>
                  <th>Ngày cấp</th>
                  <th className="col-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map(s => {
                  const isSelf = Number(s.id) === Number(currentAccount?.id);
                  const isConfirming = confirmDeleteId === s.id;
                  return (
                    <tr key={s.id}>
                      <td className="mono-num" data-label="Mã NV">#NV{String(s.id).padStart(3, '0')}</td>
                      <td data-label="Họ và tên">
                        <div className="user-cell">
                          <span
                            className={`user-avatar${s.role === 'admin' ? ' is-admin-av' : ' is-staff-av'}`}
                            aria-hidden="true"
                          >
                            {getInitial(s.full_name)}
                          </span>
                          <div>
                            <span className="entity-primary">{s.full_name}</span>
                            {isSelf && <span className="self-chip">Đang đăng nhập</span>}
                          </div>
                        </div>
                      </td>
                      <td data-label="Tài khoản"><code className="username-code">@{s.username}</code></td>
                      <td data-label="Vai trò & Quyền">
                        {s.role === 'admin' ? (
                          <span className="role-pill is-admin">
                            <IconCrown className="icon-14" />
                            <span>Quản trị viên</span>
                          </span>
                        ) : (
                          <span className="role-pill is-staff">
                            <IconBriefcase className="icon-14" />
                            <span>Nhân viên</span>
                          </span>
                        )}
                      </td>
                      <td className="mono-num" data-label="Ngày cấp">{formatShortDate(s.created_at)}</td>
                      <td className="col-right" data-label="Thao tác">
                        {isConfirming ? (
                          <div className="confirm-inline justify-end">
                            <button
                              type="button"
                              className="btn-danger btn-compact"
                              disabled={deletingId === s.id}
                              onClick={() => handleDelete(s)}
                            >
                              {deletingId === s.id ? '...' : 'Xoá ngay'}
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
                              onClick={() => openEditModal(s)}
                            >
                              <IconEdit className="icon-14" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              className="btn-danger-outline btn-compact"
                              disabled={isSelf}
                              title={isSelf ? 'Không thể tự xoá tài khoản đang đăng nhập' : 'Xoá nhân viên'}
                              onClick={() => setConfirmDeleteId(s.id)}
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

      {/* Modal Thêm / Chỉnh sửa Nhân viên */}
      <div
        className="modal-backdrop"
        hidden={!showModal}
        onMouseDown={e => {
          if (e.target === e.currentTarget) setShowModal(false);
        }}
      >
        <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="staff-modal-title">
          <div className="modal-header">
            <h3 id="staff-modal-title" className="modal-title">
              {editingStaff
                ? `Chỉnh sửa nhân sự #NV${String(editingStaff.id).padStart(3, '0')}`
                : 'Thêm tài khoản nhân viên mới'}
            </h3>
            <button type="button" className="modal-close-btn" onClick={() => setShowModal(false)} aria-label="Đóng">×</button>
          </div>

          <form className="seller-form" onSubmit={handleSubmit} noValidate>
            <div className="form-stack">
              <div className="create-two-col">
                <div className="field">
                  <label className="field-label" htmlFor="staff-username-input">Tên đăng nhập *</label>
                  <input
                    ref={usernameRef}
                    id="staff-username-input"
                    type="text"
                    className="field-input"
                    placeholder="vd: thuha.nv"
                    maxLength={50}
                    value={form.username}
                    onChange={e => setForm({ ...form, username: e.target.value })}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="staff-role-select">Vai trò phân quyền *</label>
                  <select
                    id="staff-role-select"
                    className="field-input"
                    value={form.role}
                    disabled={Boolean(editingStaff && Number(editingStaff.id) === Number(currentAccount?.id))}
                    onChange={e => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="staff">Nhân viên nghiệp vụ (Vé &amp; Khách hàng)</option>
                    <option value="admin">Quản trị viên (Toàn quyền hệ thống)</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="staff-fullname-input">Họ và tên nhân sự *</label>
                <input
                  ref={fullNameRef}
                  id="staff-fullname-input"
                  type="text"
                  className="field-input"
                  placeholder="VD: Phạm Thu Hà"
                  maxLength={100}
                  value={form.full_name}
                  onChange={e => setForm({ ...form, full_name: e.target.value })}
                  required
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="staff-pw-input">
                  {editingStaff ? 'Đặt lại mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu khởi tạo (≥ 6 ký tự) *'}
                </label>
                <input
                  ref={passwordRef}
                  id="staff-pw-input"
                  type="password"
                  className="field-input"
                  placeholder={editingStaff ? 'Để trống nếu không đổi mật khẩu' : 'Nhập mật khẩu tối thiểu 6 ký tự'}
                  maxLength={72}
                  value={form.password}
                  onChange={e => setForm({ ...form, password: e.target.value })}
                />
              </div>
            </div>

            {feedback && (
              <p className="feedback feedback-error inline-flex-icon" role="alert">
                <IconAlertTriangle className="icon-16" />
                <span>{feedback}</span>
              </p>
            )}

            <div className="modal-footer-actions">
              <button type="button" className="btn-secondary" onClick={() => setShowModal(false)}>Huỷ</button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Đang lưu...' : editingStaff ? 'Lưu thay đổi' : 'Tạo tài khoản nhân viên'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
