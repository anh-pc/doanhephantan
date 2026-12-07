# Bán vé giá rẻ — Microservices + Docker + Nginx + Redis

Đồ án **Hệ phân tán (Nhóm 09)**: nền tảng đặt vé sự kiện (**70 sự kiện · 7 danh mục · 210 hạng vé**) xây dựng theo kiến trúc **Microservices phi trạng thái**, tách 2 mạng Docker (`edge` / `data`) và mô hình *Database-per-Service*.

```text
Client (:8080) ──► Nginx API Gateway (Round-Robin · Failover · X-Upstream-Addr)
                     ├── /            ──► frontend (React + Nginx tĩnh)
                     ├── /api/users   ──► user-service (Node.js) ──► users_db [users, staff]
                     └── /api/tickets ──► ticket-service ×3 (Flask + Gunicorn đa luồng)
                                            ├──► tickets_db [tickets, ticket_tiers, ticket_bookings]
                                            └──► Redis 7 (Cache-Aside · Graceful Degradation)
```

---

## Cài đặt & Khởi chạy trên Ubuntu

### 1. Cài đặt môi trường & chạy lần đầu *(máy Ubuntu mới)*
```bash
sudo apt update && sudo apt install -y git curl python3 docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
newgrp docker

git clone https://github.com/anh-pc/doanhephantan.git ~/Desktop/doanhephantan
cd ~/Desktop/doanhephantan
chmod +x scripts/*.sh
sudo env DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0 docker compose up -d --build --scale ticket-service=3
sudo docker compose exec gateway nginx -s reload
```
Mở trình duyệt tại **`http://localhost:8080`**.

### 2. Bật nhanh hàng ngày *(~5 giây, không cần Internet)*
```bash
cd ~/Desktop/doanhephantan
./scripts/scale.sh 3
```

### 3. Kéo code mới & Build lại
```bash
cd ~/Desktop/doanhephantan
git pull origin main
chmod +x scripts/*.sh
sudo env DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0 docker compose up -d --build --scale ticket-service=3
sudo docker compose exec gateway nginx -s reload
```

### 4. Tắt hệ thống
```bash
sudo docker compose down      # Dừng container, giữ nguyên dữ liệu
sudo docker compose down -v   # Dừng và xoá sạch dữ liệu DB
```

---

## Tài khoản đăng nhập (Nhóm 09)

| Vai trò | Cổng | Tài khoản | Mật khẩu | Họ tên & Quyền hạn |
|---|---|---|---|---|
| **Admin** | Nội bộ | `admin` | `admin123` | **Đặng Văn Anh** — Toàn quyền (Vé, Đơn đặt vé, Khách hàng, Nhân viên, Hệ thống) |
| **Nhân viên** | Nội bộ | `nhanvien` | `nhanvien123` | **Đỗ Huy Phúc** — Quản lý Vé, Đơn đặt vé (QR/Sửa/Xoá hoàn kho), Khách hàng |
| **Nhân viên** | Nội bộ | `baloc` | `nhanvien123` | **Trương Đức Bá Lộc** — Quản lý Vé, Đơn đặt vé (QR/Sửa/Xoá hoàn kho), Khách hàng |
| **Khách hàng** | Khách hàng | `quan.nguyen@vietticket.vn` | `khach123` | **Nguyễn Minh Quân** — Duyệt 70 sự kiện, đặt vé đa hạng, xem `Vé đã đặt` |

---

## Kịch bản Demo nhanh (Trình duyệt + Terminal)

1. **Khách hàng đặt vé đa hạng (`Khám phá`):** Lướt 7 danh mục (**70 sự kiện**, 8 thẻ/mục) → bấm **`Đặt vé ngay`** → đăng nhập `quan.nguyen@vietticket.vn` → chọn hạng **VIP** → nhận **E-Ticket `#BV-...` + QR** (F5 ở tab `Vé đã đặt` vẫn còn).
2. **Nhân viên & Admin quản lý `Đơn đặt vé`:** Đăng nhập `nhanvien` (ẩn tab `Nhân viên`, API chặn `403`) → mở **`Đơn đặt vé`** xem **QR**, bấm **`Sửa`** đổi số lượng/hạng vé, bấm **`Xoá & hoàn kho`** (tự đồng bộ tồn kho ACID & xoá cache Redis) → đăng nhập `admin` xem tab **`Nhân viên`**.
3. **Thí nghiệm 1-click (Tab `Hệ thống`):** Bắn **60 request Round-Robin** (`33,3%` × 3 replica) → bấm **`Xoá Cache & Đo MISS → HIT`** (`~550 ms → ~5 ms`) → bấm **`Chạy 12 luồng tranh 3 vé VIP`** (`3 OK / 9 lỗi 409 / tồn kho = 0`).
4. **Cao trào Luồng Tải Sống & Failover:** Bấm **`Bật Luồng Tải Sống (4 req/s)`** → ở Terminal chạy `./scripts/kill-one.sh` (thẻ replica chuyển `ĐÃ DỪNG · Đã Failover`, **`SLA: 100.0% · 0 lỗi`**) → chạy `./scripts/scale.sh 3` (tự xanh lại).
5. **Tắt nóng Redis & Demo tự động CLI:**
   ```bash
   sudo docker compose stop redis     # Sơ đồ cụm chuyển vàng 'Suy giảm êm sang PostgreSQL', SLA vẫn 100%
   sudo docker compose start redis    # Tự hồi phục Redis ONLINE
   ./scripts/demo_baove.sh --auto     # Chạy tự động toàn bộ 8 phần kiểm chứng
   python3 scripts/test_search.py     # Chạy 20 bài kiểm thử tự động (API, RBAC, ACID, WCAG)
   ```

---

## API chính

| Nhóm | Endpoint | Mô tả |
|---|---|---|
| **Xác thực** | `POST /api/users/auth/login`, `register`, `GET/PUT /auth/me` | Đăng nhập 2 cổng, cấp token HMAC-SHA256 phi trạng thái |
| **Nhân sự** | `GET/POST/PUT/DELETE /api/users/staff` | *(Chỉ Admin)* Quản lý nhân viên, thu hồi token tức thì khi xoá |
| **Khách hàng** | `GET/POST/PUT/DELETE /api/users` | *(Admin & Nhân viên)* Quản lý hồ sơ khách hàng (`users_db`) |
| **Kho vé** | `GET/POST/PUT/DELETE /api/tickets`, `/categories` | 70 sự kiện đa hạng, tìm kiếm/lọc chống SQLi, cache Redis 30s |
| **Đặt vé ACID** | `POST /api/tickets/{id}/book`, `GET /bookings/mine` | Khoá dòng `FOR UPDATE`, lưu `ticket_bookings`, xuất E-Ticket QR |
| **Đơn đặt vé** | `GET/PUT/DELETE /api/tickets/bookings` | *(Admin & Nhân viên)* Xem QR, Sửa & Xoá hoàn kho ACID + xoá cache |
| **Giám sát & Lab** | `GET /api/tickets/health?detail=1`, `/whoami`, `/stats` | Đo độ trễ PG/Redis thật, đo Round-Robin & tốc độ Redis |
| **Demo Lab** | `POST /api/tickets/cache/flush`, `/demo/race-test` | Xoá cache chủ động & bắn 12 luồng tranh 3 vé VIP từ Web |
