import { useEffect, useRef, useState } from 'react';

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
      <div className="container auth-grid">
        {/* CỘT TRÁI: GIỚI THIỆU HỆ THỐNG & PHÂN QUYỀN 3 VAI TRÒ */}
        <section className="auth-showcase" aria-label="Giới thiệu nền tảng Bán vé giá rẻ">
          <div className="auth-brand-row">
            <span className="auth-logo-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 8V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 6v2m0 4v2" />
              </svg>
            </span>
            <div>
              <h1 className="auth-hero-brand">Bán vé giá rẻ</h1>
              <p className="auth-hero-tag">Nền tảng Đặt Vé Sự Kiện &amp; Quản Trị Microservices</p>
            </div>
          </div>

          <h2 className="auth-hero-headline">
            Trải nghiệm đặt vé nhanh chóng &amp; vận hành phân tán an toàn theo từng vai trò
          </h2>

          <div className="auth-role-cards">
            <div className="auth-role-item">
              <span className="auth-role-icon is-cust" aria-hidden="true">🎫</span>
              <div>
                <strong>Cổng Khách hàng</strong>
                <p>Tìm kiếm sự kiện theo danh mục, đặt mua vé trực tuyến và nhận mã vé điện tử tức thì.</p>
              </div>
            </div>

            <div className="auth-role-item">
              <span className="auth-role-icon is-staff" aria-hidden="true">💼</span>
              <div>
                <strong>Nhân viên nghiệp vụ</strong>
                <p>Quản lý kho vé sự kiện (Thêm, Sửa, Xoá), tra cứu và chăm sóc hồ sơ khách hàng.</p>
              </div>
            </div>

            <div className="auth-role-item">
              <span className="auth-role-icon is-admin" aria-hidden="true">👑</span>
              <div>
                <strong>Quản trị viên (Admin)</strong>
                <p>Toàn quyền điều hành hệ thống, quản lý tài khoản nhân viên và giám sát cụm Docker/Nginx.</p>
              </div>
            </div>
          </div>

          <div className="auth-guest-Row">
            <button type="button" className="btn-guest-explore" onClick={onBrowseGuest}>
              <span>Xem trước danh sách sự kiện (Chế độ Khách)</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </section>

        {/* CỘT PHẢI: KHUNG ĐĂNG NHẬP / ĐĂNG KÝ TÁCH BIỆT */}
        <section className="auth-card" aria-label="Biểu mẫu xác thực tài khoản">
          <div className="portal-switcher" role="tablist" aria-label="Chọn cổng đăng nhập">
            <button
              type="button"
              role="tab"
              aria-selected={portal === 'customer'}
              className={`portal-tab${portal === 'customer' ? ' is-active-customer' : ''}`}
              onClick={() => setPortal('customer')}
            >
              <span>🎫 Dành cho Khách hàng</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portal === 'staff'}
              className={`portal-tab${portal === 'staff' ? ' is-active-staff' : ''}`}
              onClick={() => setPortal('staff')}
            >
              <span>🛡 Admin &amp; Nhân viên</span>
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
                      ? 'Đăng nhập bằng email để đặt vé sự kiện và quản lý vé của bạn.'
                      : 'Tạo tài khoản miễn phí chỉ trong 15 giây để đặt vé ngay.'}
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
                <>
                  <form className="auth-form" onSubmit={handleCustomerLoginSubmit} noValidate>
                    <div className="field">
                      <label className="field-label" htmlFor="cust-login-email">Email khách hàng *</label>
                      <input
                        ref={firstInputRef}
                        id="cust-login-email"
                        type="email"
                        className="field-input"
                        placeholder="quan.nguyen@vietticket.vn"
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
                          onClick={() => setShowPw(v => !v)}
                        >
                          {showPw ? 'Ẩn' : 'Hiện'}
                        </button>
                      </div>
                    </div>

                    {errorMsg && (
                      <p className="feedback feedback-error" role="alert">⚠ {errorMsg}</p>
                    )}

                    <button type="submit" className="btn-primary auth-submit-btn" disabled={submitting}>
                      {submitting ? 'Đang xác thực...' : 'Đăng nhập vào Sàn vé'}
                    </button>
                  </form>

                  <div className="quick-demo-box">
                    <span className="quick-demo-title">Tài khoản Khách hàng mẫu (1 chạm để vào nhanh):</span>
                    <div className="quick-demo-grid">
                      <button
                        type="button"
                        className="demo-acc-card"
                        disabled={submitting}
                        onClick={() => {
                          const creds = { email: 'quan.nguyen@vietticket.vn', password: 'khach123' };
                          setCustLogin(creds);
                          submitLogin('customer', creds);
                        }}
                      >
                        <div className="demo-acc-top">
                          <strong>Nguyễn Minh Quân</strong>
                          <span className="demo-enter-tag">Vào ngay →</span>
                        </div>
                        <span className="mono-label">quan.nguyen@vietticket.vn · MK: khach123</span>
                      </button>

                      <button
                        type="button"
                        className="demo-acc-card"
                        disabled={submitting}
                        onClick={() => {
                          const creds = { email: 'thuthao.tran@gmail.com', password: 'khach123' };
                          setCustLogin(creds);
                          submitLogin('customer', creds);
                        }}
                      >
                        <div className="demo-acc-top">
                          <strong>Trần Thu Thảo</strong>
                          <span className="demo-enter-tag">Vào ngay →</span>
                        </div>
                        <span className="mono-label">thuthao.tran@gmail.com · MK: khach123</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <form className="auth-form" onSubmit={handleCustomerRegisterSubmit} noValidate>
                  <div className="field">
                    <label className="field-label" htmlFor="cust-reg-name">Họ và tên *</label>
                    <input
                      ref={firstInputRef}
                      id="cust-reg-name"
                      type="text"
                      className="field-input"
                      placeholder="VD: Nguyễn Hoàng Long"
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
                      placeholder="hoanglong@gmail.com"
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
                    <p className="feedback feedback-error" role="alert">⚠ {errorMsg}</p>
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
                <h2 className="auth-card-title">Đăng nhập Cổng Nội bộ</h2>
                <p className="auth-card-sub">
                  Dành cho <b>Quản trị viên (Admin)</b> và <b>Nhân viên bán vé</b>. Quyền hạn được phân tách tự động theo tài khoản.
                </p>
              </div>

              <form className="auth-form" onSubmit={handleStaffLoginSubmit} noValidate>
                <div className="field">
                  <label className="field-label" htmlFor="staff-login-user">Tên đăng nhập nội bộ *</label>
                  <input
                    ref={firstInputRef}
                    id="staff-login-user"
                    type="text"
                    className="field-input"
                    placeholder="admin hoặc nhanvien"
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
                      placeholder="Nhập mật khẩu nội bộ"
                      maxLength={72}
                      autoComplete="current-password"
                      value={staffLogin.password}
                      onChange={e => setStaffLogin({ ...staffLogin, password: e.target.value })}
                      required
                    />
                    <button
                      type="button"
                      className="pw-toggle-btn"
                      onClick={() => setShowPw(v => !v)}
                    >
                      {showPw ? 'Ẩn' : 'Hiện'}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <p className="feedback feedback-error" role="alert">⚠ {errorMsg}</p>
                )}

                <button type="submit" className="btn-staff-submit auth-submit-btn" disabled={submitting}>
                  {submitting ? 'Đang xác thực...' : 'Đăng nhập Quản trị / Nghiệp vụ'}
                </button>
              </form>

              <div className="quick-demo-box is-internal">
                <span className="quick-demo-title">Tài khoản Nội bộ mẫu (Bấm để đăng nhập nhanh khi Demo):</span>
                <div className="quick-demo-grid">
                  <button
                    type="button"
                    className="demo-acc-card is-admin-card"
                    disabled={submitting}
                    onClick={() => {
                      const creds = { username: 'admin', password: 'admin123' };
                      setStaffLogin(creds);
                      submitLogin('staff', creds);
                    }}
                  >
                    <div className="demo-acc-top">
                      <span>👑 <b>Quản trị viên (Admin)</b></span>
                      <span className="demo-enter-tag">Vào ngay →</span>
                    </div>
                    <span className="mono-label">TK: admin · MK: admin123</span>
                    <span className="demo-acc-perm">Toàn quyền: Vé · Khách hàng · Nhân viên · Hệ thống</span>
                  </button>

                  <button
                    type="button"
                    className="demo-acc-card is-staff-card"
                    disabled={submitting}
                    onClick={() => {
                      const creds = { username: 'nhanvien', password: 'nhanvien123' };
                      setStaffLogin(creds);
                      submitLogin('staff', creds);
                    }}
                  >
                    <div className="demo-acc-top">
                      <span>💼 <b>Nhân viên bán vé</b></span>
                      <span className="demo-enter-tag">Vào ngay →</span>
                    </div>
                    <span className="mono-label">TK: nhanvien · MK: nhanvien123</span>
                    <span className="demo-acc-perm">Nghiệp vụ: Quản lý Vé &amp; Khách hàng (không sửa nhân sự)</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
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
            <p className="feedback feedback-error" role="alert">⚠ {status.text}</p>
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
export function BookingModal({ open, ticket, api, onClose, onBooked }) {
  const [qty, setQty] = useState(1);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    if (open && ticket) {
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
  const maxAvail = Math.min(20, Math.max(1, Number(ticket.quantity) || 1));
  const totalAmount = Number(ticket.price || 0) * qty;

  const handleConfirmBook = async (e) => {
    e.preventDefault();
    if (bookingBusy) return;
    setBookingBusy(true);
    setErrorMsg('');

    const r = await api(`/api/tickets/${ticket.id}/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity: qty }),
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
            {receipt ? 'Đặt vé thành công!' : 'Xác nhận đặt vé sự kiện'}
          </h2>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Đóng">×</button>
        </div>

        {receipt ? (
          <div className="eticket-receipt" aria-live="polite">
            <div className="eticket-header">
              <span className="eticket-code-label">MÃ VÉ ĐIỆN TỬ (E-TICKET)</span>
              <strong className="eticket-code">#{receipt.code}</strong>
            </div>
            <div className="eticket-body">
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
            <div className="modal-footer-actions">
              <button type="button" className="btn-primary full-w" onClick={onClose}>
                Hoàn tất &amp; Tiếp tục xem sự kiện
              </button>
            </div>
          </div>
        ) : (
          <form className="seller-form" onSubmit={handleConfirmBook}>
            <div className="booking-summary-card">
              <span className="active-tag">{ticket.category || 'Sự kiện'}</span>
              <h3 className="booking-event-name">{ticket.event}</h3>
              <div className="booking-price-row">
                <span>Đơn giá niêm yết:</span>
                <b>{Number(ticket.price).toLocaleString('vi-VN')} đ / vé</b>
              </div>
              <div className="booking-price-row">
                <span>Còn lại trong kho:</span>
                <b>{Number(ticket.quantity).toLocaleString('vi-VN')} vé</b>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="book-qty-input">Chọn số lượng vé muốn đặt *</label>
              <div className="qty-stepper">
                <button
                  type="button"
                  className="btn-secondary qty-btn"
                  disabled={qty <= 1}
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
                  disabled={qty >= maxAvail}
                  onClick={() => setQty(q => Math.min(maxAvail, q + 1))}
                  aria-label="Tăng số lượng"
                >
                  +
                </button>
              </div>
            </div>

            <div className="booking-total-bar">
              <span>Thành tiền ({qty} vé):</span>
              <strong>{totalAmount.toLocaleString('vi-VN')} đ</strong>
            </div>

            {errorMsg && (
              <p className="feedback feedback-error" role="alert">⚠ {errorMsg}</p>
            )}

            <div className="modal-footer-actions">
              <button type="button" className="btn-secondary" onClick={onClose}>Huỷ</button>
              <button type="submit" className="btn-primary" disabled={bookingBusy}>
                {bookingBusy ? 'Đang xuất mã vé...' : 'Xác nhận đặt vé ngay'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
