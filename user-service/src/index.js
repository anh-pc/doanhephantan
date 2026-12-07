// User Service - Express + PostgreSQL (database riêng: users_db)
// Quản lý khách hàng + xác thực 3 vai trò (khách hàng · nhân viên · quản trị viên).
// Chỉ dùng thư viện chuẩn `crypto`: mật khẩu băm scrypt + salt, phiên đăng nhập là token ký HMAC-SHA256
// (cùng định dạng được Ticket Service kiểm tra bằng `hmac` của Python -> xác thực phi trạng thái giữa các dịch vụ).
const crypto = require('crypto');
const express = require('express');
const os = require('os');
const { promisify } = require('util');
const { Pool } = require('pg');

const scryptAsync = promisify(crypto.scrypt);

const app = express();
app.use(express.json({ limit: '32kb' }));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@postgres:5432/users_db',
  max: 5,
});
const HOSTNAME = os.hostname();
const PORT = Number(process.env.PORT || 3000);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9._-]{3,50}$/;
const STAFF_ROLES = ['admin', 'staff'];
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 72;

const AUTH_SECRET = process.env.AUTH_SECRET || 'ban-ve-gia-re-demo-secret';
const TOKEN_TTL_SEC = Number(process.env.TOKEN_TTL_SEC || 8 * 60 * 60);
if (!process.env.AUTH_SECRET) {
  console.warn('[auth] AUTH_SECRET chưa được đặt -> đang dùng khoá mặc định CHỈ dành cho demo.');
}

// Tài khoản khởi tạo lần đầu (chỉ tạo khi bảng staff còn trống) - đổi mật khẩu sau khi đăng nhập.
const DEFAULT_STAFF_ACCOUNTS = [
  {
    username: (process.env.DEFAULT_ADMIN_USER || 'admin').toLowerCase(),
    full_name: 'Đặng Văn Anh (Quản trị viên)',
    role: 'admin',
    password: process.env.DEFAULT_ADMIN_PASSWORD || 'admin123',
  },
  {
    username: 'nhanvien',
    full_name: 'Đỗ Huy Phúc',
    role: 'staff',
    password: process.env.DEFAULT_STAFF_PASSWORD || 'nhanvien123',
  },
  {
    username: 'baloc',
    full_name: 'Trương Đức Bá Lộc',
    role: 'staff',
    password: process.env.DEFAULT_STAFF_PASSWORD || 'nhanvien123',
  },
];
// Mật khẩu demo cho 8 khách hàng mẫu trong db/init.sql (chỉ gán khi họ chưa có mật khẩu).
const DEMO_CUSTOMER_PASSWORD = process.env.DEMO_CUSTOMER_PASSWORD || 'khach123';
const SEED_CUSTOMER_EMAILS = [
  'quan.nguyen@vietticket.vn',
  'thuthao.tran@gmail.com',
  'hoangnam.le@outlook.com',
  'khanhlinh.pham@gmail.com',
  'ductrong.vo@techcorp.vn',
  'ngocanh.dang@gmail.com',
  'tuankiet.bui@stu.edu.vn',
  'maiphuong.hoang@vietticket.vn',
];

// ---------------------------------------------------------------------------
// Mật khẩu & token
// ---------------------------------------------------------------------------
async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');
  if (!expected.length) return false;
  const actual = await scryptAsync(password, salt, expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// Băm giả để thời gian phản hồi như nhau dù tài khoản có tồn tại hay không (chống dò tài khoản).
const DUMMY_HASH = hashPassword('dummy-password-for-constant-time');

function signToken(claims) {
  const payload = { ...claims, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SEC };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url'));
  if (sig.length !== expected.length || !crypto.timingSafeEqual(sig, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!claims || typeof claims.exp !== 'number' || claims.exp < Date.now() / 1000) return null;
    return claims;
  } catch {
    return null;
  }
}

function readClaims(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
  return m ? verifyToken(m[1].trim()) : null;
}

// Middleware phân quyền. Với nhân viên/admin luôn đối chiếu lại CSDL:
// tài khoản bị xoá hoặc bị đổi vai trò thì quyền thay đổi ngay, không chờ token hết hạn.
function requireAuth(...roles) {
  return async (req, res, next) => {
    const claims = readClaims(req);
    if (!claims) return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn' });
    try {
      if (STAFF_ROLES.includes(claims.role)) {
        const { rows } = await pool.query('SELECT role FROM staff WHERE id=$1', [claims.sub]);
        if (!rows.length) return res.status(401).json({ error: 'Tài khoản không còn tồn tại' });
        claims.role = rows[0].role;
      } else if (claims.role === 'customer') {
        const { rows } = await pool.query('SELECT id FROM users WHERE id=$1 AND password_hash IS NOT NULL', [claims.sub]);
        if (!rows.length) return res.status(401).json({ error: 'Tài khoản không còn tồn tại' });
      } else {
        return res.status(401).json({ error: 'Token không hợp lệ' });
      }
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: 'internal error' });
    }
    if (roles.length && !roles.includes(claims.role)) {
      return res.status(403).json({ error: 'Không đủ quyền thực hiện thao tác này' });
    }
    req.auth = claims;
    return next();
  };
}

// ---------------------------------------------------------------------------
// Kiểm tra dữ liệu đầu vào
// ---------------------------------------------------------------------------
function validateUserInput(body) {
  const name = String(body?.name ?? '').trim();
  const email = String(body?.email ?? '').trim();
  if (!name || name.length > 100 || !EMAIL_RE.test(email) || email.length > 150) {
    return null;
  }
  return { name, email };
}

function validPassword(pw) {
  return typeof pw === 'string' && pw.length >= PASSWORD_MIN && pw.length <= PASSWORD_MAX;
}

function validateStaffInput(body, { requirePassword }) {
  const username = String(body?.username ?? '').trim().toLowerCase();
  const fullName = String(body?.full_name ?? '').trim();
  const role = String(body?.role ?? '');
  const password = body?.password === undefined || body?.password === null ? '' : String(body.password);
  if (!USERNAME_RE.test(username)) return { error: 'Tên đăng nhập 3–50 ký tự (a-z, 0-9, dấu chấm, gạch dưới, gạch ngang)' };
  if (!fullName || fullName.length > 100) return { error: 'Họ tên không hợp lệ (tối đa 100 ký tự)' };
  if (!STAFF_ROLES.includes(role)) return { error: 'Vai trò không hợp lệ' };
  if (requirePassword || password) {
    if (!validPassword(password)) return { error: `Mật khẩu cần từ ${PASSWORD_MIN} đến ${PASSWORD_MAX} ký tự` };
  }
  return { value: { username, fullName, role, password } };
}

const STAFF_COLUMNS = 'id, username, full_name, role, created_at';

async function countOtherAdmins(excludeId) {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM staff WHERE role='admin' AND id<>$1", [excludeId]);
  return rows[0].n;
}

async function loadAccount(claims) {
  if (claims.role === 'customer') {
    const { rows } = await pool.query('SELECT id, name, email, created_at FROM users WHERE id=$1', [claims.sub]);
    return rows.length ? { ...rows[0], role: 'customer' } : null;
  }
  const { rows } = await pool.query(`SELECT ${STAFF_COLUMNS} FROM staff WHERE id=$1`, [claims.sub]);
  return rows.length ? { id: rows[0].id, name: rows[0].full_name, username: rows[0].username, role: rows[0].role, created_at: rows[0].created_at } : null;
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get('/api/users/health', (_req, res) => res.json({ status: 'ok', served_by: HOSTNAME }));

// ---------------------------------------------------------------------------
// Xác thực: đăng nhập (2 cổng), đăng ký khách hàng, hồ sơ cá nhân
// ---------------------------------------------------------------------------
app.post('/api/users/auth/login', async (req, res) => {
  const portal = req.body?.portal === 'staff' ? 'staff' : 'customer';
  const password = String(req.body?.password ?? '');
  const identifier = String((portal === 'staff' ? req.body?.username : req.body?.email) ?? '').trim();
  if (!identifier || !password || password.length > 128 || identifier.length > 150) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu' });
  }
  try {
    let account = null;
    let storedHash = null;
    if (portal === 'staff') {
      const { rows } = await pool.query(
        'SELECT id, username, full_name, role, password_hash FROM staff WHERE username=lower($1)',
        [identifier]
      );
      if (rows.length) {
        storedHash = rows[0].password_hash;
        account = { id: rows[0].id, name: rows[0].full_name, username: rows[0].username, role: rows[0].role };
      }
    } else {
      const { rows } = await pool.query(
        'SELECT id, name, email, password_hash FROM users WHERE lower(email)=lower($1) AND password_hash IS NOT NULL ORDER BY id LIMIT 1',
        [identifier]
      );
      if (rows.length) {
        storedHash = rows[0].password_hash;
        account = { id: rows[0].id, name: rows[0].name, email: rows[0].email, role: 'customer' };
      }
    }
    const passwordOk = await verifyPassword(password, storedHash || (await DUMMY_HASH));
    if (!account || !passwordOk) return res.status(401).json({ error: 'Sai tài khoản hoặc mật khẩu' });
    const token = signToken({ sub: account.id, role: account.role, name: account.name, email: account.email || '', username: account.username || '' });
    return res.json({ token, account, served_by: HOSTNAME });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'internal error' });
  }
});

app.post('/api/users/auth/register', async (req, res) => {
  const valid = validateUserInput(req.body);
  if (!valid) return res.status(400).json({ error: 'Họ tên hoặc email không hợp lệ' });
  const password = req.body?.password;
  if (!validPassword(password)) {
    return res.status(400).json({ error: `Mật khẩu cần từ ${PASSWORD_MIN} đến ${PASSWORD_MAX} ký tự` });
  }
  try {
    const existed = await pool.query('SELECT 1 FROM users WHERE lower(email)=lower($1)', [valid.email]);
    if (existed.rows.length) return res.status(409).json({ error: 'Email này đã được đăng ký' });
    const hash = await hashPassword(password);
    const { rows } = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3) RETURNING id, name, email, created_at',
      [valid.name, valid.email, hash]
    );
    const account = { ...rows[0], role: 'customer' };
    const token = signToken({ sub: account.id, role: 'customer', name: account.name, email: account.email || '' });
    return res.status(201).json({ token, account, served_by: HOSTNAME });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email này đã được đăng ký' });
    console.error(e);
    return res.status(500).json({ error: 'internal error' });
  }
});

app.get('/api/users/auth/me', requireAuth(), async (req, res) => {
  try {
    const account = await loadAccount(req.auth);
    if (!account) return res.status(401).json({ error: 'Tài khoản không còn tồn tại' });
    return res.json({ account, served_by: HOSTNAME });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'internal error' });
  }
});

// Cập nhật hồ sơ của chính mình: đổi tên hiển thị và (tuỳ chọn) đổi mật khẩu.
app.put('/api/users/auth/me', requireAuth(), async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const newPassword = req.body?.new_password ? String(req.body.new_password) : '';
  const currentPassword = String(req.body?.current_password ?? '');
  if (!name || name.length > 100) return res.status(400).json({ error: 'Họ tên không hợp lệ (tối đa 100 ký tự)' });
  if (newPassword && !validPassword(newPassword)) {
    return res.status(400).json({ error: `Mật khẩu mới cần từ ${PASSWORD_MIN} đến ${PASSWORD_MAX} ký tự` });
  }
  const isCustomer = req.auth.role === 'customer';
  const table = isCustomer ? 'users' : 'staff';
  const nameCol = isCustomer ? 'name' : 'full_name';
  try {
    if (newPassword) {
      const { rows } = await pool.query(`SELECT password_hash FROM ${table} WHERE id=$1`, [req.auth.sub]);
      if (!rows.length) return res.status(401).json({ error: 'Tài khoản không còn tồn tại' });
      if (!(await verifyPassword(currentPassword, rows[0].password_hash))) {
        return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng' });
      }
      const hash = await hashPassword(newPassword);
      await pool.query(`UPDATE ${table} SET ${nameCol}=$1, password_hash=$2 WHERE id=$3`, [name, hash, req.auth.sub]);
    } else {
      await pool.query(`UPDATE ${table} SET ${nameCol}=$1 WHERE id=$2`, [name, req.auth.sub]);
    }
    const account = await loadAccount(req.auth);
    const token = signToken({ sub: account.id, role: account.role, name: account.name, email: account.email || '', username: account.username || '' });
    return res.json({ account, token, served_by: HOSTNAME });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'internal error' });
  }
});

// ---------------------------------------------------------------------------
// Quản lý nhân viên (chỉ quản trị viên)
// ---------------------------------------------------------------------------
app.get('/api/users/staff', requireAuth('admin'), async (_req, res) => {
  try {
    const { rows } = await pool.query(`SELECT ${STAFF_COLUMNS} FROM staff ORDER BY id`);
    return res.json({ items: rows, served_by: HOSTNAME });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'internal error' });
  }
});

app.post('/api/users/staff', requireAuth('admin'), async (req, res) => {
  const parsed = validateStaffInput(req.body, { requirePassword: true });
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const { username, fullName, role, password } = parsed.value;
  try {
    const hash = await hashPassword(password);
    const { rows } = await pool.query(
      `INSERT INTO staff (username, full_name, role, password_hash) VALUES ($1,$2,$3,$4) RETURNING ${STAFF_COLUMNS}`,
      [username, fullName, role, hash]
    );
    return res.status(201).json({ staff: rows[0], served_by: HOSTNAME });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại' });
    console.error(e);
    return res.status(500).json({ error: 'internal error' });
  }
});

app.put(/^\/api\/users\/staff\/(\d+)$/, requireAuth('admin'), async (req, res) => {
  const id = Number(req.params[0]);
  const parsed = validateStaffInput(req.body, { requirePassword: false });
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const { username, fullName, role, password } = parsed.value;
  try {
    const current = await pool.query('SELECT role FROM staff WHERE id=$1', [id]);
    if (!current.rows.length) return res.status(404).json({ error: 'not found' });
    if (current.rows[0].role === 'admin' && role !== 'admin') {
      if (id === Number(req.auth.sub)) return res.status(400).json({ error: 'Không thể tự hạ quyền của chính mình' });
      if ((await countOtherAdmins(id)) === 0) return res.status(400).json({ error: 'Hệ thống phải còn ít nhất 1 quản trị viên' });
    }
    let rows;
    if (password) {
      const hash = await hashPassword(password);
      ({ rows } = await pool.query(
        `UPDATE staff SET username=$1, full_name=$2, role=$3, password_hash=$4 WHERE id=$5 RETURNING ${STAFF_COLUMNS}`,
        [username, fullName, role, hash, id]
      ));
    } else {
      ({ rows } = await pool.query(
        `UPDATE staff SET username=$1, full_name=$2, role=$3 WHERE id=$4 RETURNING ${STAFF_COLUMNS}`,
        [username, fullName, role, id]
      ));
    }
    return res.json({ staff: rows[0], served_by: HOSTNAME });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Tên đăng nhập đã tồn tại' });
    console.error(e);
    return res.status(500).json({ error: 'internal error' });
  }
});

app.delete(/^\/api\/users\/staff\/(\d+)$/, requireAuth('admin'), async (req, res) => {
  const id = Number(req.params[0]);
  if (id === Number(req.auth.sub)) return res.status(400).json({ error: 'Không thể tự xoá tài khoản đang đăng nhập' });
  try {
    const current = await pool.query('SELECT role FROM staff WHERE id=$1', [id]);
    if (!current.rows.length) return res.status(404).json({ error: 'not found' });
    if (current.rows[0].role === 'admin' && (await countOtherAdmins(id)) === 0) {
      return res.status(400).json({ error: 'Hệ thống phải còn ít nhất 1 quản trị viên' });
    }
    const { rows } = await pool.query(`DELETE FROM staff WHERE id=$1 RETURNING ${STAFF_COLUMNS}`, [id]);
    return res.json({ deleted: rows[0], served_by: HOSTNAME });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: 'internal error' });
  }
});

// ---------------------------------------------------------------------------
// Quản lý khách hàng (nhân viên & quản trị viên)
// ---------------------------------------------------------------------------
app.get('/api/users', requireAuth('admin', 'staff'), async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, email, created_at, (password_hash IS NOT NULL) AS has_account FROM users ORDER BY id'
    );
    res.json({ items: rows, served_by: HOSTNAME });
  } catch (e) { console.error(e); res.status(500).json({ error: 'internal error' }); }
});

app.get(/^\/api\/users\/(\d+)$/, requireAuth('admin', 'staff'), async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, email, created_at, (password_hash IS NOT NULL) AS has_account FROM users WHERE id=$1',
      [req.params[0]]
    );
    if (!rows.length) return res.status(404).json({ error: 'not found' });
    res.json({ user: rows[0], served_by: HOSTNAME });
  } catch (e) { console.error(e); res.status(500).json({ error: 'internal error' }); }
});

app.post('/api/users', requireAuth('admin', 'staff'), async (req, res) => {
  const valid = validateUserInput(req.body);
  if (!valid) return res.status(400).json({ error: 'name/email không hợp lệ' });
  try {
    const { rows } = await pool.query(
      'INSERT INTO users (name, email) VALUES ($1,$2) RETURNING id, name, email, created_at, (password_hash IS NOT NULL) AS has_account',
      [valid.name, valid.email]
    );
    res.status(201).json({ user: rows[0], served_by: HOSTNAME });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'email đã tồn tại' });
    console.error(e); res.status(500).json({ error: 'internal error' });
  }
});

app.put(/^\/api\/users\/(\d+)$/, requireAuth('admin', 'staff'), async (req, res) => {
  const valid = validateUserInput(req.body);
  if (!valid) return res.status(400).json({ error: 'name/email không hợp lệ' });
  try {
    const { rows } = await pool.query(
      'UPDATE users SET name=$1, email=$2 WHERE id=$3 RETURNING id, name, email, created_at, (password_hash IS NOT NULL) AS has_account',
      [valid.name, valid.email, req.params[0]]
    );
    if (!rows.length) return res.status(404).json({ error: 'not found' });
    res.json({ user: rows[0], served_by: HOSTNAME });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'email đã tồn tại' });
    console.error(e); res.status(500).json({ error: 'internal error' });
  }
});

app.delete(/^\/api\/users\/(\d+)$/, requireAuth('admin', 'staff'), async (req, res) => {
  try {
    const { rows } = await pool.query(
      'DELETE FROM users WHERE id=$1 RETURNING id, name, email',
      [req.params[0]]
    );
    if (!rows.length) return res.status(404).json({ error: 'not found' });
    res.json({ deleted: rows[0], served_by: HOSTNAME });
  } catch (e) {
    console.error(e); res.status(500).json({ error: 'internal error' });
  }
});

// 404 & lỗi JSON đầu vào luôn trả JSON thống nhất
app.use((_req, res) => res.status(404).json({ error: 'not found' }));
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON không hợp lệ' });
  console.error(err);
  return res.status(500).json({ error: 'internal error' });
});

// ---------------------------------------------------------------------------
// Khởi tạo lược đồ (idempotent - chạy được cả trên volume PostgreSQL cũ) & khởi động
// ---------------------------------------------------------------------------
async function ensureSchema() {
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS staff (
      id            SERIAL PRIMARY KEY,
      username      VARCHAR(50)  NOT NULL UNIQUE,
      full_name     VARCHAR(100) NOT NULL,
      role          VARCHAR(10)  NOT NULL CHECK (role IN ('admin', 'staff')),
      password_hash TEXT         NOT NULL,
      created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
    )`);

  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM staff');
  if (rows[0].n === 0) {
    for (const acc of DEFAULT_STAFF_ACCOUNTS) {
      await pool.query(
        'INSERT INTO staff (username, full_name, role, password_hash) VALUES ($1,$2,$3,$4) ON CONFLICT (username) DO NOTHING',
        [acc.username, acc.full_name, acc.role, await hashPassword(acc.password)]
      );
    }
    console.log('[startup] Đã tạo tài khoản mặc định: admin (quản trị) và nhanvien (nhân viên).');
  }

  // Đồng bộ tên thành viên nhóm trên cả volume PostgreSQL cũ (nếu vẫn còn tên mẫu mặc định cũ)
  await pool.query(
    "UPDATE staff SET full_name = 'Đỗ Huy Phúc' WHERE username = 'nhanvien' AND full_name = 'Lê Thị Minh Châu'"
  );
  await pool.query(
    "UPDATE staff SET username = 'baloc', full_name = 'Trương Đức Bá Lộc' WHERE (username = 'minhtuan' AND full_name = 'Trần Minh Tuấn') OR username = 'Bá Lộc'"
  );

  const seeded = await pool.query(
    'SELECT id FROM users WHERE password_hash IS NULL AND email = ANY($1::text[])',
    [SEED_CUSTOMER_EMAILS]
  );
  for (const row of seeded.rows) {
    await pool.query('UPDATE users SET password_hash=$1 WHERE id=$2', [await hashPassword(DEMO_CUSTOMER_PASSWORD), row.id]);
  }
}

let server = null;

async function start() {
  for (let attempt = 1; ; attempt++) {
    try {
      await ensureSchema();
      break;
    } catch (e) {
      if (attempt >= 30) {
        console.error('[startup] Không khởi tạo được lược đồ CSDL:', e);
        process.exit(1);
      }
      console.warn(`[startup] Chờ CSDL sẵn sàng (lần ${attempt}): ${e.message}`);
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  server = app.listen(PORT, '0.0.0.0', () => console.log(`user-service listening on :${PORT} (${HOSTNAME})`));
}

start();
process.on('SIGTERM', () => {
  const finish = () => pool.end().then(() => process.exit(0));
  if (server) server.close(finish); else finish();
});
