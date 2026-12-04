import { useEffect, useRef, useState } from 'react';
import { IconAlertTriangle, IconCheckCircle, IconEye, IconEyeOff, IconShield, IconTicket, IconUser, QrMatrixSvg } from './Icons.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SERVER_UNREACHABLE_MSG = 'Không kết nối được máy chủ. Vui lòng thử lại sau.';
const SESSION_KEY = 'bvgr_session_v1';

export function loadSavedSession() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.account?.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  try {
    if (!session) window.sessionStorage.removeItem(SESSION_KEY);
    else window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

export function getRoleMeta(role) {
  if (role === 'admin') {
    return { label: 'Quản trị viên', badgeCls: 'role-pill is-admin', shortLabel: 'Admin' };
  }
  if (role === 'staff') {
    return { label: 'Nhân viên', badgeCls: 'role-pill is-staff', shortLabel: 'Nhân viên' };
  }
  return { label: 'Khách hàng', badgeCls: 'role-pill is-customer', shortLabel: 'Khách hàng' };
}

/* ===== CỔNG ĐĂNG NHẬP & ĐĂNG KÝ 2 PHÂN LUỒNG (KHÁCH HÀNG · NỘI BỘ ADMIN/NHÂN VIÊN) ===== */
export function AuthPortal({ api, initialPortal = 'customer', onAuthSuccess, onBrowseGuest }) {
  const [portal, setPortal] = useState(initialPortal); // 'customer' | 'staff'
  const [custMode, setCustMode] = useState('login');   // 'login' | 'register'
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [custLogin, setCustLogin] = useState({ email: '', password: '' });
  const [custReg, setCustReg] = useState({ name: '', email: '', password: '', confirm: '' });
  const [staffLogin, setStaffLogin] = useState({ username: '', password: '' });

  const firstInputRef = useRef(null);

  useEffect(() => {
    setPortal(initialPortal);
    setErrorMsg('');
  }, [initialPortal]);

  useEffect(() => {
    setErrorMsg('');
    setTimeout(() => firstInputRef.current?.focus(), 30);
  }, [portal, custMode]);

  const submitLogin = async (portalType, credentials) => {
    if (submitting) return;
    setErrorMsg('');
    setSubmitting(true);

    const payload =
      portalType === 'staff'
        ? { portal: 'staff', username: credentials.username.trim(), password: credentials.password }
        : { portal: 'customer', email: credentials.email.trim(), password: credentials.password };

    const r = await api('/api/users/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setSubmitting(false);

    if (!r.ok) {
      if (r.networkError || r.status === 0 || r.status >= 500) {
        setErrorMsg(SERVER_UNREACHABLE_MSG);
      } else if (r.status === 401) {
        setErrorMsg(
          portalType === 'staff'
            ? 'Tên đăng nhập hoặc mật khẩu nội bộ chưa đúng.'
            : 'Email hoặc mật khẩu khách hàng chưa đúng.'
        );
      } else {
        setErrorMsg(r.body?.error || 'Vui lòng nhập đầy đủ thông tin đăng nhập.');
      }
      return;
    }

    onAuthSuccess({ token: r.body.token, account: r.body.account });
  };

  const handleCustomerLoginSubmit = (e) => {
    e.preventDefault();
    if (!custLogin.email.trim() || !EMAIL_RE.test(custLogin.email.trim())) {
      setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!custLogin.password) {
      setErrorMsg('Vui lòng nhập mật khẩu.');
      return;
    }
    submitLogin('customer', custLogin);
  };

  const handleCustomerRegisterSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const name = custReg.name.trim();
    const email = custReg.email.trim();
    if (!name || name.length > 100) {
      setErrorMsg('Vui lòng nhập họ và tên (tối đa 100 ký tự).');
      return;
    }
    if (!email || !EMAIL_RE.test(email) || email.length > 150) {
      setErrorMsg('Email chưa đúng định dạng (vd: ten@gmail.com).');
      return;
    }
    if (custReg.password.length < 6) {
      setErrorMsg('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    if (custReg.password !== custReg.confirm) {
      setErrorMsg('Mật khẩu xác nhận chưa trùng khớp.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    const r = await api('/api/users/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password: custReg.password }),
    });
    setSubmitting(false);

    if (!r.ok) {
      if (r.networkError || r.status === 0 || r.status >= 500) {
        setErrorMsg(SERVER_UNREACHABLE_MSG);
      } else if (r.status === 409) {
        setErrorMsg('Email này đã có tài khoản. Vui lòng chuyển sang Đăng nhập.');
      } else {
        setErrorMsg(r.body?.error || 'Không thể đăng ký tài khoản.');
      }
      return;
    }

    onAuthSuccess({ token: r.body.token, account: r.body.account });
  };

  const handleStaffLoginSubmit = (e) => {
    e.preventDefault();
    if (!staffLogin.username.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập nhân viên / quản trị.');
      return;
    }
    if (!staffLogin.password) {
      setErrorMsg('Vui lòng nhập mật khẩu.');
      return;
    }
    submitLogin('staff', staffLogin);
  };

  return (
    <div className="auth-stage">
      <div className="auth-center-wrap">
        <div className="auth-brand-top">
          <span className="auth-logo-mark" aria-hidden="true">
            <IconTicket className="icon-22" />
          </span>
          <h1 className="auth-hero-brand">Bán vé giá rẻ</h1>
        </div>

        <section className="auth-card" aria-label="Biểu mẫu xác thực tài khoản">
          <div className="portal-switcher" role="tablist" aria-label="Chọn cổng đăng nhập">
            <button
              type="button"
              role="tab"
              aria-selected={portal === 'customer'}
              className={`portal-tab inline-flex-icon center-flex${portal === 'customer' ? ' is-active-customer' : ''}`}
              onClick={() => setPortal('customer')}
            >
              <IconUser className="icon-16" />
              <span>Khách hàng</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portal === 'staff'}
              className={`portal-tab inline-flex-icon center-flex${portal === 'staff' ? ' is-active-staff' : ''}`}
              onClick={() => setPortal('staff')}
            >
              <IconShield className="icon-16" />
              <span>Admin &amp; Nhân viên</span>
            </button>
          </div>

          {portal === 'customer' ? (
            <div className="auth-panel-body">
              <div className="auth-submode-row">
                <div>
                  <h2 className="auth-card-title">
                    {custMode === 'login' ? 'Đăng nhập Khách hàng' : 'Đăng ký tài khoản mới'}
                  </h2>
                  <p className="auth-card-sub">
                    {custMode === 'login'
                      ? 'Đăng nhập bằng email để đặt vé sự kiện.'
                      : 'Tạo tài khoản miễn phí để đặt vé ngay.'}
                  </p>
                </div>
                <div className="submode-pills" role="group" aria-label="Chuyển đăng nhập hoặc đăng ký">
                  <button
                    type="button"
                    className={`submode-btn${custMode === 'login' ? ' is-on' : ''}`}
                    onClick={() => setCustMode('login')}
                  >
                    Đăng nhập
                  </button>
                  <button
                    type="button"
                    className={`submode-btn${custMode === 'register' ? ' is-on' : ''}`}
                    onClick={() => setCustMode('register')}
                  >
                    Đăng ký
                  </button>
                </div>
              </div>

              {custMode === 'login' ? (
                <form className="auth-form" onSubmit={handleCustomerLoginSubmit} noValidate>
                  <div className="field">
                    <label className="field-label" htmlFor="cust-login-email">Email khách hàng *</label>
                    <input
                      ref={firstInputRef}
                      id="cust-login-email"
                      type="email"
                      className="field-input"
                      placeholder="Nhập địa chỉ email"
                      maxLength={150}
                      autoComplete="email"
                      value={custLogin.email}
                      onChange={e => setCustLogin({ ...custLogin, email: e.target.value })}
                      required
                    />
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="cust-login-pw">Mật khẩu *</label>
                    <div className="pw-wrap">
                      <input
                        id="cust-login-pw"
                        type={showPw ? 'text' : 'password'}
                        className="field-input input-with-pw"
                        placeholder="Nhập mật khẩu"
                        maxLength={72}
                        autoComplete="current-password"
                        value={custLogin.password}
                        onChange={e => setCustLogin({ ...custLogin, password: e.target.value })}
                        required
                      />
                      <button
                        type="button"
                        className="pw-toggle-btn"
                        aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        onClick={() => setShowPw(v => !v)}
                      >
                        {showPw ? <IconEyeOff className="icon-16" /> : <IconEye className="icon-16" />}
                      </button>
                    </div>
                  </div>

                  {errorMsg && (
                    <p className="feedback feedback-error inline-flex-icon" role="alert">
                      <IconAlertTriangle className="icon-16" />
                      <span>{errorMsg}</span>
                    </p>
                  )}

                  <button type="submit" className="btn-primary auth-submit-btn" disabled={submitting}>
                    {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
                  </button>
                </form>
              ) : (
                <form className="auth-form" onSubmit={handleCustomerRegisterSubmit} noValidate>
                  <div className="field">
                    <label className="field-label" htmlFor="cust-reg-name">Họ và tên *</label>
                    <input
                      ref={firstInputRef}
                      id="cust-reg-name"
                      type="text"
                      className="field-input"
                      placeholder="Nhập họ và tên"
                      maxLength={100}
                      value={custReg.name}
                      onChange={e => setCustReg({ ...custReg, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="cust-reg-email">Địa chỉ Email *</label>
                    <input
                      id="cust-reg-email"
                      type="email"
                      className="field-input"
                      placeholder="Nhập địa chỉ email"
                      maxLength={150}
                      value={custReg.email}
                      onChange={e => setCustReg({ ...custReg, email: e.target.value })}
                      required
                    />
                  </div>

                  <div className="create-two-col">
                    <div className="field">
                      <label className="field-label" htmlFor="cust-reg-pw">Mật khẩu (≥ 6 ký tự) *</label>
                      <input
                        id="cust-reg-pw"
                        type={showPw ? 'text' : 'password'}
                        className="field-input"
                        placeholder="••••••"
                        maxLength={72}
                        value={custReg.password}
                        onChange={e => setCustReg({ ...custReg, password: e.target.value })}
                        required
                      />
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="cust-reg-confirm">Nhập lại mật khẩu *</label>
                      <input
                        id="cust-reg-confirm"
                        type={showPw ? 'text' : 'password'}
                        className="field-input"
                        placeholder="••••••"
                        maxLength={72}
                        value={custReg.confirm}
                        onChange={e => setCustReg({ ...custReg, confirm: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <p className="feedback feedback-error inline-flex-icon" role="alert">
                      <IconAlertTriangle className="icon-16" />
                      <span>{errorMsg}</span>
                    </p>
                  )}

                  <p className="privacy-note">
                    Thông tin chỉ dùng để quản lý vé trong hệ thống này.
                  </p>

                  <button type="submit" className="btn-primary auth-submit-btn" disabled={submitting}>
                    {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký & Đăng nhập ngay'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="auth-panel-body">
              <div>
                <h2 className="auth-card-title">Đăng nhập Nội bộ</h2>
                <p className="auth-card-sub">
                  Dành cho Quản trị viên (Admin) và Nhân viên bán vé.
                </p>
              </div>

              <form className="auth-form" onSubmit={handleStaffLoginSubmit} noValidate>
                <div className="field">
                  <label className="field-label" htmlFor="staff-login-user">Tên đăng nhập *</label>
                  <input
                    ref={firstInputRef}
                    id="staff-login-user"
                    type="text"
                    className="field-input"
                    placeholder="Nhập tên đăng nhập"
                    maxLength={50}
                    autoComplete="username"
                    value={staffLogin.username}
                    onChange={e => setStaffLogin({ ...staffLogin, username: e.target.value })}
                    required
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="staff-login-pw">Mật khẩu *</label>
                  <div className="pw-wrap">
                    <input
                      id="staff-login-pw"
                      type={showPw ? 'text' : 'password'}
                      className="field-input input-with-pw"
                      placeholder="Nhập mật khẩu"
                      maxLength={72}
                      autoComplete="current-password"
                      value={staffLogin.password}
                      onChange={e => setStaffLogin({ ...staffLogin, password: e.target.value })}
                      required
                    />
                    <button
                      type="button"
                      className="pw-toggle-btn"
                      aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      onClick={() => setShowPw(v => !v)}
                    >
                      {showPw ? <IconEyeOff className="icon-16" /> : <IconEye className="icon-16" />}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <p className="feedback feedback-error inline-flex-icon" role="alert">
                    <IconAlertTriangle className="icon-16" />
                    <span>{errorMsg}</span>
                  </p>
                )}

                <button type="submit" className="btn-staff-submit auth-submit-btn" disabled={submitting}>
                  {submitting ? 'Đang xác thực...' : 'Đăng nhập'}
                </button>
              </form>
            </div>
          )}
        </section>

        <button type="button" className="auth-guest-link" onClick={onBrowseGuest}>
          ← Quay lại trang sự kiện
        </button>
      </div>
    </div>
  );
}

/* ===== MODAL CẬP NHẬT HỒ SƠ & ĐỔI MẬT KHẨU CÁ NHÂN (CHO CẢ 3 VAI TRÒ) ===== */
export function ProfileModal({ open, account, api, onClose, onUpdated }) {
  const [name, setName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState({ type: '', text: '' });

  useEffect(() => {
    if (open && account) {
      setName(account.name || '');
      setCurrentPassword('');
      setNewPassword('');
      setStatus({ type: '', text: '' });
    }
  }, [open, account]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!account) return null;
  const roleMeta = getRoleMeta(account.role);

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100) {
      setStatus({ type: 'error', text: 'Họ tên không được để trống (tối đa 100 ký tự).' });
      return;
    }
    if (newPassword && newPassword.length < 6) {
      setStatus({ type: 'error', text: 'Mật khẩu mới cần tối thiểu 6 ký tự.' });
      return;
    }
    if (newPassword && !currentPassword) {
      setStatus({ type: 'error', text: 'Vui lòng nhập mật khẩu hiện tại để xác nhận đổi mật khẩu.' });
      return;
    }

    setSaving(true);
    setStatus({ type: '', text: '' });
    const payload = { name: trimmed };
    if (newPassword) {
      payload.current_password = currentPassword;
      payload.new_password = newPassword;
    }
    const r = await api('/api/users/auth/me', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setSaving(false);

    if (!r.ok) {
      setStatus({
        type: 'error',
        text: r.networkError || r.status >= 500 ? SERVER_UNREACHABLE_MSG : (r.body?.error || 'Không thể cập nhật hồ sơ.'),
      });
      return;
    }

    onUpdated({ token: r.body.token, account: r.body.account });
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      hidden={!open}
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
        <div className="modal-header">
          <div className="modal-title-group">
            <h2 id="profile-modal-title" className="modal-title">Tài khoản của tôi</h2>
            <span className={roleMeta.badgeCls}>{roleMeta.label}</span>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Đóng">×</button>
        </div>

        <form className="seller-form" onSubmit={handleSave} noValidate>
          <div className="form-stack">
            <div className="field">
              <label className="field-label" htmlFor="prof-id-readonly">
                {account.role === 'customer' ? 'Email đăng nhập' : 'Tên đăng nhập nội bộ'}
              </label>
              <input
                id="prof-id-readonly"
                type="text"
                className="field-input field-readonly"
                value={account.role === 'customer' ? (account.email || '') : `@${account.username || ''}`}
                readOnly
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="prof-name-input">Họ và tên hiển thị *</label>
              <input
                id="prof-name-input"
                type="text"
                className="field-input"
                maxLength={100}
                value={name}
                onChange={e => setName(e.target.value)}
                required
              />
            </div>

            <div className="profile-pw-divider">
              <span>Đổi mật khẩu (để trống nếu giữ nguyên)</span>
            </div>

            <div className="create-two-col">
              <div className="field">
                <label className="field-label" htmlFor="prof-cur-pw">Mật khẩu hiện tại</label>
                <input
                  id="prof-cur-pw"
                  type="password"
                  className="field-input"
                  maxLength={72}
                  placeholder="••••••"
                  value={currentPassword}
                  onChange={e => setCurrentPassword(e.target.value)}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="prof-new-pw">Mật khẩu mới (≥ 6 ký tự)</label>
                <input
                  id="prof-new-pw"
                  type="password"
                  className="field-input"
                  maxLength={72}
                  placeholder="••••••"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                />
              </div>
            </div>
          </div>

          {status.type === 'error' && (
            <p className="feedback feedback-error inline-flex-icon" role="alert">
              <IconAlertTriangle className="icon-16" />
              <span>{status.text}</span>
            </p>
          )}

          <div className="modal-footer-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>Huỷ</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ===== MODAL ĐẶT VÉ SỰ KIỆN & VÉ ĐIỆN TỬ DÀNH CHO KHÁCH HÀNG ===== */
export function BookingModal({ open, ticket, posterImg = '', api, onClose, onBooked }) {
  const [selectedTierId, setSelectedTierId] = useState(null);
  const [qty, setQty] = useState(1);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    if (open && ticket) {
      const tiers = Array.isArray(ticket.tiers) ? ticket.tiers : [];
      const firstAvail = tiers.find(tr => Number(tr.quantity) > 0);
      setSelectedTierId(firstAvail ? firstAvail.id : null);
      setQty(1);
      setErrorMsg('');
      setReceipt(null);
    }
  }, [open, ticket]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!ticket) return null;
  const tiers = Array.isArray(ticket.tiers) ? ticket.tiers : [];
  const hasTiers = tiers.length > 0;
  const selectedTier = hasTiers ? tiers.find(tr => tr.id === selectedTierId) || null : null;
  const availStock = hasTiers
    ? (selectedTier ? Number(selectedTier.quantity) : 0)
    : Number(ticket.quantity || 0);
  const maxAvail = Math.min(20, Math.max(1, availStock));
  const unitPrice = selectedTier ? Number(selectedTier.price) : Number(ticket.price || 0);
  const totalAmount = unitPrice * qty;
  const canBook = !bookingBusy && availStock > 0 && (!hasTiers || Boolean(selectedTier));

  const handleSelectTier = (tr) => {
    setSelectedTierId(tr.id);
    const nextMax = Math.min(20, Math.max(1, Number(tr.quantity) || 1));
    setQty(q => Math.min(nextMax, Math.max(1, q)));
    setErrorMsg('');
  };

  const handleConfirmBook = async (e) => {
    e.preventDefault();
    if (!canBook) return;
    setBookingBusy(true);
    setErrorMsg('');

    const payload = hasTiers
      ? { quantity: qty, tier_id: selectedTier.id }
      : { quantity: qty };

    const r = await api(`/api/tickets/${ticket.id}/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setBookingBusy(false);

    if (!r.ok) {
      if (r.networkError || r.status === 0 || r.status >= 500) {
        setErrorMsg(SERVER_UNREACHABLE_MSG);
      } else {
        setErrorMsg(r.body?.error || 'Không thể hoàn tất đặt vé.');
      }
      return;
    }

    setReceipt(r.body.booking);
    onBooked(r.body.booking);
  };

  return (
    <div
      className="modal-backdrop"
      hidden={!open}
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="book-modal-title">
        <div className="modal-header">
          <h2 id="book-modal-title" className="modal-title">
            {receipt ? 'Đặt vé thành công!' : 'Chọn hạng vé & đặt mua'}
          </h2>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Đóng">×</button>
        </div>

        {receipt ? (
          <div className="eticket-receipt" aria-live="polite">
            <div className="eticket-header">
              <span className="eticket-code-label inline-flex-icon">
                <IconCheckCircle className="icon-16" />
                <span>MÃ VÉ ĐIỆN TỬ (E-TICKET)</span>
              </span>
              <strong className="eticket-code">#{receipt.code}</strong>
            </div>
            <div className="eticket-body eticket-body-qr">
              <div className="eticket-info-col">
                <p className="eticket-event">{receipt.event}</p>
                <div className="eticket-meta-grid">
                  <div>
                    <span>Người đặt</span>
                    <b>{receipt.buyer}</b>
                  </div>
                  <div>
                    <span>Danh mục</span>
                    <b>{receipt.category}</b>
                  </div>
                  {receipt.tier_name && (
                    <div>
                      <span>Hạng vé</span>
                      <b>{receipt.tier_name}</b>
                    </div>
                  )}
                  <div>
                    <span>Số lượng</span>
                    <b>{receipt.quantity} vé</b>
                  </div>
                  <div>
                    <span>Tổng thanh toán</span>
                    <b className="eticket-total">{Number(receipt.total_price).toLocaleString('vi-VN')} đ</b>
                  </div>
                </div>
              </div>
              <div className="eticket-qr-wrap">
                <QrMatrixSvg code={receipt.code} className="qr-svg qr-svg-lg" />
                <span className="qr-hint-txt">Quét tại cửa</span>
              </div>
            </div>
            <div className="modal-footer-actions">
              <button type="button" className="btn-primary full-w" onClick={onClose}>
                Hoàn tất &amp; Tiếp tục xem sự kiện
              </button>
            </div>
          </div>
        ) : (
          <form className="seller-form" onSubmit={handleConfirmBook}>
            <div className="booking-hero">
              {posterImg && (
                <img
                  className="poster-photo"
                  src={posterImg}
                  alt=""
                  aria-hidden="true"
                  onError={e => { e.currentTarget.style.display = 'none'; }}
                />
              )}
              <div className="booking-hero-scrim" aria-hidden="true" />
              <div className="booking-hero-content">
                <span className="hero-cat-pill">{ticket.category || 'Sự kiện'}</span>
                <h3 className="booking-hero-title">{ticket.event}</h3>
              </div>
            </div>

            {hasTiers ? (
              <fieldset className="tier-picker">
                <legend className="field-label">Chọn hạng vé *</legend>
                {tiers.map(tr => {
                  const tQty = Number(tr.quantity);
                  const soldOut = tQty <= 0;
                  const isSel = selectedTier?.id === tr.id;
                  return (
                    <label
                      key={tr.id}
                      className={`tier-option${isSel ? ' is-selected' : ''}${soldOut ? ' is-disabled' : ''}`}
                    >
                      <input
                        type="radio"
                        name="tier"
                        className="tier-radio"
                        checked={isSel}
                        disabled={soldOut}
                        onChange={() => handleSelectTier(tr)}
                      />
                      <span className="tier-option-main">
                        <span className="tier-name">{tr.name}</span>
                        <span className="tier-stock">
                          {soldOut ? 'Hết vé' : `Còn ${tQty.toLocaleString('vi-VN')} vé`}
                        </span>
                      </span>
                      <span className="tier-price">{Number(tr.price).toLocaleString('vi-VN')} đ</span>
                    </label>
                  );
                })}
              </fieldset>
            ) : (
              <div className="booking-summary-card">
                <div className="booking-price-row">
                  <span>Đơn giá niêm yết:</span>
                  <b>{Number(ticket.price).toLocaleString('vi-VN')} đ / vé</b>
                </div>
                <div className="booking-price-row">
                  <span>Còn lại trong kho:</span>
                  <b>{Number(ticket.quantity).toLocaleString('vi-VN')} vé</b>
                </div>
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="book-qty-input">Chọn số lượng vé muốn đặt *</label>
              <div className="qty-stepper">
                <button
                  type="button"
                  className="btn-secondary qty-btn"
                  disabled={qty <= 1 || availStock <= 0}
                  onClick={() => setQty(q => Math.max(1, q - 1))}
                  aria-label="Giảm số lượng"
                >
                  −
                </button>
                <input
                  id="book-qty-input"
                  type="number"
                  min={1}
                  max={maxAvail}
                  disabled={availStock <= 0}
                  className="field-input qty-input"
                  value={qty}
                  onChange={e => {
                    const n = parseInt(e.target.value, 10);
                    if (!Number.isNaN(n)) setQty(Math.min(maxAvail, Math.max(1, n)));
                  }}
                />
                <button
                  type="button"
                  className="btn-secondary qty-btn"
                  disabled={qty >= maxAvail || availStock <= 0}
                  onClick={() => setQty(q => Math.min(maxAvail, q + 1))}
                  aria-label="Tăng số lượng"
                >
                  +
                </button>
              </div>
            </div>

            <div className="booking-total-bar">
              <span>{selectedTier ? `${selectedTier.name} × ${qty} vé` : `Thành tiền (${qty} vé):`}</span>
              <strong>{totalAmount.toLocaleString('vi-VN')} đ</strong>
            </div>

            {errorMsg && (
              <p className="feedback feedback-error inline-flex-icon" role="alert">
                <IconAlertTriangle className="icon-16" />
                <span>{errorMsg}</span>
              </p>
            )}

            <div className="modal-footer-actions">
              <button type="button" className="btn-secondary" onClick={onClose}>Huỷ</button>
              <button type="submit" className="btn-primary" disabled={!canBook}>
                {bookingBusy ? 'Đang xuất mã vé...' : availStock <= 0 ? 'Đã hết vé' : 'Xác nhận đặt vé ngay'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
