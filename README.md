# Bán vé giá rẻ — Microservices + API Gateway + Load Balancing (Docker, Nginx, Redis)

Đồ án môn **Hệ phân tán (Nhóm 09)** xây dựng nền tảng đặt vé sự kiện **Bán vé giá rẻ** theo kiến trúc **Microservices phi trạng thái (Stateless)** gồm 3 dịch vụ độc lập (**Frontend React/Vite**, **User Service Node.js/Express**, **Ticket Service Python/Flask + Gunicorn đa luồng**) đặt sau **Nginx API Gateway**; **Redis 7** làm *Cache-Aside*; **PostgreSQL 16** lưu dữ liệu tách biệt theo mẫu *Database-per-Service*.

```text
Client (Trình duyệt / CLI)
   │
   ▼  HTTP :8080 (điểm vào duy nhất — mạng edge)
Nginx API Gateway (Round-Robin · Passive Health Check · Failover · X-Upstream-Addr · X-Request-ID)
   ├── /            ──► frontend (React + Nginx tĩnh, 9 bộ ảnh poster cục bộ)
   ├── /api/users   ──► user-service (Node.js/Express, scrypt + HMAC-SHA256)
   │                       └──► PostgreSQL :5432 / users_db   [users, staff]
   └── /api/tickets ──► ticket-service ×N (Flask + Gunicorn -w 2 --threads 4)
                           ├──► PostgreSQL :5432 / tickets_db [tickets, ticket_tiers, ticket_bookings]
                           └──► Redis :6379 (Cache-Aside TTL 30–60s · Graceful Degradation)
```

Hai mạng Docker cô lập hoàn toàn: **`edge`** (`gateway ↔ frontend / services`) và **`data`** (`services ↔ postgres / redis`). Gateway và mạng bên ngoài **không có đường mạng chạm tới PostgreSQL hoặc Redis**.

---

## Tính năng nổi bật của phiên bản mới nhất

1. **Sàn sự kiện 70 vé đa hạng & giao diện thích ứng mọi mức thu phóng (`50% – 200%`)**:
   - **70 sự kiện** chia đều **7 danh mục** (`Âm nhạc`, `Sân khấu`, `Thể thao`, `Công nghệ`, `Triển lãm`, `Workshop`, `Giải trí` — mỗi danh mục **10 sự kiện**), mỗi sự kiện gồm **3 hạng vé** độc lập (`GA / VIP / VVIP`, tổng **210 hạng vé**) với 9 bộ ảnh poster tĩnh đóng gói nội bộ (0 liên kết ngoài).
   - Trang chủ hiển thị **8 thẻ / khu danh mục** kèm nút `Xem tất cả (10) →`; bảng quản trị tự chuyển sang dạng thẻ dọc khi phóng to (`150% – 200%`) hoặc chia đôi màn hình.
2. **Xác thực Stateless HMAC-SHA256 & Phân quyền RBAC 3 vai trò**:
   - Mật khẩu băm `crypto.scrypt` + salt ngẫu nhiên 16 byte; token ký `HMAC-SHA256` mang sẵn `(sub, role, name, email/username, exp)` giúp mọi bản sao `ticket-service` tự kiểm quyền độc lập (`< 0,1 ms`) không dùng session RAM.
   - Hỗ trợ 2 cổng đăng nhập tách biệt (**Khách hàng** và **Nội bộ Admin/Nhân viên**), thu hồi phiên ngay khi Admin xoá nhân viên.
3. **Đặt vé nguyên tử ACID & Quản lý Đơn đặt vé (`Đơn đặt vé`) cho Nhân viên & Admin**:
   - Đặt vé (`POST /api/tickets/{id}/book`) chạy trong PostgreSQL transaction kết hợp khoá dòng `SELECT ... FOR UPDATE` chống bán lố (Overbooking), lưu bền vững vào bảng `ticket_bookings` và xuất **E-Ticket `#BV-...` kèm mã QR**.
   - Khách hàng xem lại toàn bộ vé đã đặt qua `GET /api/tickets/bookings/mine` (không mất sau khi F5).
   - **Nhân viên (`staff`) & Admin (`admin`)** có tab **`Đơn đặt vé`** (và nút **`Vé đặt`** trên từng dòng ở tab `Khách hàng`) để **xem mã QR đối chiếu, chỉnh sửa tên/email/hạng vé/số lượng, hoặc huỷ & xoá đơn** — tự động trừ/hoàn lại tồn kho ACID trên cả `ticket_tiers` lẫn `tickets` và vô hiệu hoá cache Redis tức thì.
4. **Trung tâm Demo Hệ phân tán & Luồng Tải Sống `4 req/s` (Tab `Hệ thống`)**:
   - **Sơ đồ kiến trúc sống**: Dò trực tiếp PostgreSQL (`SELECT 1`) và Redis (`PING`) qua `/api/tickets/health?detail=1`; khi dừng Redis, nút Redis tự chuyển hổ phách **`TẠM DỪNG · Suy giảm êm sang PostgreSQL`**.
   - **Live Heartbeat Stability Monitor (`4 req/s`)**: Biểu đồ 60 thanh nhịp đập tô màu theo từng replica, huy hiệu **`SLA: 100.0% · 0 lỗi`**, thanh màu vàng đánh dấu Nginx Failover Retry, và thẻ sức khỏe từng container tự chuyển **`ĐÃ DỪNG · Đã Failover`** khi chạy `kill-one.sh` rồi tự xanh lại khi chạy `scale.sh 3`.
   - **3 thí nghiệm 1-click ngay trên web**: Bắn 60 request Round-Robin (`33,3%`), Xoá cache & đo `MISS (~550 ms) → HIT (~5 ms)`, và mô phỏng **12 luồng đồng thời tranh 3 vé VIP** (`3 OK / 9 lỗi 409 / tồn kho = 0`).
5. **Tối ưu ổn định runtime & 20 bài kiểm thử tự động**:
   - Gunicorn đa luồng `-w 2 --threads 4 --timeout 30` (24 luồng xử lý song song trên 3 replica), tự phục hồi connection pool PostgreSQL khi máy ảo VMware suspend/resume, tự động migrate schema & seed dữ liệu qua `pg_advisory_xact_lock(424242)` mà không cần xoá volume cũ.

---

## Cài đặt, Khởi động nhanh & Cập nhật trên Ubuntu

### 1. Cài môi trường *(chỉ làm 1 lần trên máy mới)*
```bash
sudo apt update && sudo apt install -y git curl python3 docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
newgrp docker

docker --version && docker compose version && python3 --version
```
*(Nếu vẫn báo lỗi quyền Docker sau `newgrp docker`, hãy đăng xuất và đăng nhập lại Ubuntu.)*

### 2. Tải mã nguồn và cấp quyền script
```bash
git clone https://github.com/anh-pc/doanhephantan.git
cd doanhephantan
chmod +x scripts/*.sh
sed -i 's/\r$//' scripts/*.sh
```

### 3. Bật lại nhanh hàng ngày *(đã build trước đó — không cần Internet, ~5 giây)*
```bash
cd ~/Desktop/doanhephantan
./scripts/scale.sh 3
```
Mở trình duyệt tại **`http://localhost:8080`**.

### 4. Kéo code mới & Build lại *(an toàn khi máy ảo VMware bị lệch giờ chứng chỉ TLS)*
Luôn dùng `DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0` để build bằng classic builder từ cache cục bộ:
```bash
cd ~/Desktop/doanhephantan
git pull origin main
chmod +x scripts/*.sh
sudo env DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0 docker compose build user-service ticket-service frontend
sudo docker compose up -d --force-recreate user-service ticket-service frontend gateway
./scripts/scale.sh 3
```
*(Nếu muốn dựng lại sạch hoàn toàn từ đầu kèm xoá toàn bộ dữ liệu cũ: `sudo docker compose down -v` rồi chạy `sudo env DOCKER_BUILDKIT=0 COMPOSE_DOCKER_CLI_BUILD=0 docker compose up -d --build --scale ticket-service=3 && sudo docker compose exec gateway nginx -s reload`.)*

### 5. Kiểm tra & Dừng hệ thống
```bash
sudo docker compose ps          # Kiểm tra toàn bộ container đang Up (healthy)
sudo docker compose down        # Dừng toàn bộ container, GIỮ NGUYÊN dữ liệu PostgreSQL
sudo docker compose down -v     # Dừng và XOÁ SẠCH volume dữ liệu PostgreSQL
```

---

## Tài khoản mẫu (Nhóm 09 — tự động khởi tạo & đồng bộ)

| Vai trò | Cổng đăng nhập | Tài khoản / Email | Mật khẩu | Họ tên hiển thị & Quyền hạn |
|---|---|---|---|---|
| **Quản trị viên (Admin)** | Nội bộ (`Admin & Nhân viên`) | `admin` | `admin123` | **Đặng Văn Anh (Quản trị viên)** — Toàn quyền: Quản lý vé, **Đơn đặt vé (Xem/Sửa/Xoá hoàn kho)**, Khách hàng, **Quản lý Nhân viên**, Hệ thống |
| **Nhân viên bán vé** | Nội bộ (`Admin & Nhân viên`) | `nhanvien` | `nhanvien123` | **Đỗ Huy Phúc** — Quản lý vé, **Đơn đặt vé (Xem QR/Sửa/Xoá hoàn kho)**, Khách hàng *(bị chặn tab & API Nhân viên `403`)* |
| **Nhân viên bán vé** | Nội bộ (`Admin & Nhân viên`) | `baloc` | `nhanvien123` | **Trương Đức Bá Lộc** — Nghiệp vụ bán vé, quản lý Đơn đặt vé & Khách hàng *(bị chặn quản lý Nhân sự `403`)* |
| **Khách hàng** | Khách hàng *(hoặc tự Đăng ký)* | `quan.nguyen@vietticket.vn` | `khach123` | **Nguyễn Minh Quân** — Duyệt 70 sự kiện, chọn hạng vé (`GA/VIP/VVIP`), đặt E-Ticket QR, xem lại mục `Vé đã đặt` *(bị chặn API quản trị `403`)* |

---

## Kịch bản Demo Bảo vệ Chi tiết (10 phút — Trình duyệt + Terminal)

**Chuẩn bị 30 giây trước khi lên bục:**
```bash
cd ~/Desktop/doanhephantan
./scripts/cleanup-test-data.sh
./scripts/scale.sh 3
sudo docker compose ps
```
Chia đôi màn hình chiếu: **Bên trái (65%)** mở trình duyệt `http://localhost:8080` (bấm `Ctrl + Shift + R` ở trạng thái Khách vãng lai); **Bên phải (35%)** mở Terminal Ubuntu phóng chữ to hiển thị sẵn `docker compose ps` với 3 container `ticket-service` đều `healthy`.

### Bước 1 — Kiến trúc Microservices, Cô lập mạng & Database-per-Service *(1,5 phút)*
1. Chỉ Terminal bên phải cho thấy đủ 6 dịch vụ (`gateway`, `frontend`, `user-service`, `ticket-service ×3`, `postgres`, `redis`) đang `Up (healthy)`.
2. Trên trình duyệt bấm tab **`Hệ thống`** → bấm **`Kiểm tra cụm`** trên **Sơ đồ kiến trúc sống**:
   - Chỉ rõ điểm vào duy nhất Nginx `:8080`, 3 mã container `ticket-service` đang hoạt động, cùng độ trễ đo thật của **PostgreSQL 16** và **Redis 7** (`/api/tickets/health?detail=1`).
   - Nhấn mạnh 2 mạng tách biệt (`edge` / `data`) và mô hình *Database-per-Service* (`users_db` tách hoàn toàn `tickets_db`).

### Bước 2 — Sàn 70 sự kiện đa hạng vé, Đặt vé ACID & E-Ticket QR *(2,0 phút)*
1. Bấm về tab **`Khám phá`**, lướt Hero Banner và 7 khu danh mục (**70 sự kiện — 10 sự kiện/danh mục**, hiển thị 8 thẻ/mục, 9 bộ ảnh poster cục bộ).
2. Thử tìm kiếm `Concert` hoặc bấm **`Xem tất cả (10) →`** ở mục `Âm nhạc` để chứng minh tìm kiếm/lọc tham số hoá chống SQLi và escape wildcard `%`.
3. Bấm **`Đặt vé ngay`** trên 1 sự kiện → Đăng nhập Khách hàng (`quan.nguyen@vietticket.vn` / `khach123`) → Chọn hạng **`VIP – Ghế ngồi`**, tăng số lượng `2` vé → bấm **`Xác nhận đặt vé ngay`**.
4. Chiếu mã vé điện tử **`#BV-...` kèm QR** → Đóng popup, mở tab **`Vé đã đặt`** và thử bấm **F5** để chứng minh đơn vé đã lưu bền vững vào `ticket_bookings` của PostgreSQL.

### Bước 3 — Phân quyền RBAC 3 vai trò & Quản lý `Đơn đặt vé` (Xem QR · Sửa · Xoá hoàn kho) *(2,0 phút)*
1. Đăng xuất → Đăng nhập cổng **Nội bộ** bằng tài khoản Nhân viên **`nhanvien` / `nhanvien123`** (**Đỗ Huy Phúc**):
   - Chỉ rõ thanh điều hướng có `Quản lý vé`, **`Đơn đặt vé`**, `Khách hàng`, `Hệ thống` — **ẩn hoàn toàn tab `Nhân viên`** (gọi API `/api/users/staff` sẽ nhận `403 Forbidden`).
   - Mở tab **`Đơn đặt vé`**: thấy ngay đơn vé `#BV-...` khách hàng vừa đặt ở đầu bảng cùng 4 thẻ KPI doanh thu/số vé.
   - Bấm **`QR`** để soi vé soát cửa → bấm **`Sửa`** tăng/giảm số lượng hoặc đổi hạng vé → lưu lại (tồn kho sự kiện tự đồng bộ ACID và xoá cache Redis tức thì).
   - Bấm **`Xoá` → `Xoá & hoàn kho`** trên 1 đơn thử để chứng minh tồn kho được hoàn trả 100% về đúng hạng vé trong `Quản lý vé`.
   - Sang tab **`Khách hàng`**, bấm nút **`Vé đặt`** trên dòng *Nguyễn Minh Quân* để nhảy thẳng sang danh sách các vé khách đó đã mua.
2. Đăng xuất → Đăng nhập **`admin` / `admin123`** (**Đặng Văn Anh**) → mở tab **`Nhân viên`** (chỉ Admin mới có, hiện đủ 3 thành viên `admin`, `nhanvien`, `baloc` kèm cơ chế chống tự xoá chính mình).

### Bước 4 — Trung tâm Thí nghiệm Hệ phân tán 1-Click (Tab `Hệ thống`) *(2,0 phút)*
1. Ở tab **`Hệ thống`**, bấm **`Chạy trọn bộ 3 thí nghiệm`** (hoặc bấm lần lượt từng thí nghiệm để giải thích rõ hơn):
   - **Thí nghiệm 01 — Cân bằng tải Round-Robin**: Gửi `60 request` → biểu đồ 3 thanh ngang chia đều **20 / 20 / 20 (33,3%)**, `0 lỗi`.
   - **Thí nghiệm 02 — Redis Cache-Aside (`MISS → HIT`)**: Bấm **`Xoá Cache & Đo MISS → HIT`** trên truy vấn nặng `/api/tickets/stats` (`pg_sleep(0.5)`) → đối chiếu trực tiếp **`POSTGRES · MISS (~550 ms)`** so với **`REDIS · HIT (~5 ms)`** (nhanh hơn **~50–100×**).
   - **Thí nghiệm 03 — Chống bán lố ACID (12 luồng tranh 3 vé VIP)**: Bấm **`Chạy 12 luồng tranh 3 vé VIP`** → màn hình hiện 12 ô trực quan: **đúng 3 luồng `200 OK`**, **9 luồng `409 Hết vé`**, **`Tồn kho cuối = 0`** (tuyệt đối không âm kho!).

### Bước 5 — Cao trào trực quan: Luồng Tải Sống `4 req/s`, Chaos Failover & Tắt nóng Redis *(2,5 phút)*
1. Trên tab **`Hệ thống`**, bấm **`Bật Luồng Tải Sống (4 req/s)`** → Hội đồng thấy 60 cột nhịp đập nhảy liên tục 3 màu đại diện 3 container, huy hiệu xanh **`SLA: 100.0% · 0 lỗi`**.
2. Ở Terminal bên phải, gõ lệnh giết nóng 1 container giữa lúc tải đang chạy:
   ```bash
   ./scripts/kill-one.sh
   ```
   → Trên màn hình trái: xuất hiện 1 cột màu hổ phách (Nginx tự retry failover sang node sống), thẻ container vừa chết tự đổi thành **`ĐÃ DỪNG · Đã Failover`**, 2 bản sao còn lại tự gánh 100% tải và **`SLA giữ nguyên 100.0% · 0 lỗi`**!
3. Khôi phục cụm về lại 3 replica:
   ```bash
   ./scripts/scale.sh 3
   ```
   → Thẻ container thứ 3 tự sáng xanh **`● ĐANG PHỤC VỤ`** trở lại và chia tải tiếp ngay lập tức.
4. *(Điểm cộng tuyệt đối — Graceful Degradation)* Tắt hẳn container Redis khi Luồng Tải Sống vẫn đang chạy:
   ```bash
   sudo docker compose stop redis
   ```
   → Nút **Redis 7 Cache** trên Sơ đồ cụm tự chuyển hổ phách **`TẠM DỪNG · Suy giảm êm sang PostgreSQL`** nhưng toàn bộ web và Luồng Tải Sống vẫn giữ nguyên **`SLA: 100.0% · 0 lỗi`**. Bật lại bằng `sudo docker compose start redis` → nút Redis xanh trở lại!

---

## Demo Tự động CLI (8 phần) & Các lệnh Kiểm thử lẻ

Script `scripts/demo_baove.sh` tự kiểm chứng trọn bộ 8 phần (mạng `edge`/`data`, 70 sự kiện & SQLi, RBAC 3 vai trò, 12 luồng đặt vé VIP + sửa/xoá đơn hoàn kho ACID, Redis Speedup & Invalidation, tắt nóng Redis, Scale ×3 & Chaos Failover, và 20 bài kiểm thử tự động):

```bash
./scripts/demo_baove.sh          # Chế độ thuyết trình (nhấn Enter qua từng phần)
./scripts/demo_baove.sh --auto   # Chạy tự động toàn bộ 8 phần (~60 giây)
./scripts/demo_baove.sh --menu   # Menu chọn nhanh từng phần khi Giảng viên hỏi đáp
```

Các lệnh chạy kiểm thử lẻ:
```bash
# Chạy trọn bộ 20 bài kiểm thử tự động (API, RBAC, Bookings CRUD, ACID, UX/WCAG)
python3 scripts/test_search.py

# Scale lên 3 replica + reload DNS Nginx + đo cân bằng tải 300 request
./scripts/scale.sh 3
python3 scripts/lb_test.py --url http://localhost:8080 --n 300

# Dừng nóng 1 replica & kiểm tra Failover 0% lỗi
./scripts/kill-one.sh
python3 scripts/lb_test.py --url http://localhost:8080 --n 150

# Đo tăng tốc Redis cache (MISS ~0.5s vs HIT ~5ms)
sudo docker compose exec redis redis-cli FLUSHALL
python3 scripts/cache_test.py --url http://localhost:8080 --n 50

# Dọn sạch dữ liệu kiểm thử tạm & làm trống Redis
./scripts/cleanup-test-data.sh
```

---

## Danh mục đầy đủ API (22 Endpoints)

| Dịch vụ | Phương thức | Đường dẫn | Quyền truy cập & Mô tả |
|---|---|---|---|
| **Gateway** | `GET` | `/healthz` | Công khai — Kiểm tra sức khỏe Nginx API Gateway |
| **User Service** | `GET` | `/api/users/health` | Công khai — Kiểm tra sức khỏe User Service & hostname container |
| **User Service** | `POST` | `/api/users/auth/login` | Công khai — Đăng nhập 2 cổng (`customer` bằng email / `staff` bằng username); cấp Bearer token HMAC-SHA256 |
| **User Service** | `POST` | `/api/users/auth/register` | Công khai — Khách hàng tự đăng ký tài khoản mới và nhận token ngay |
| **User Service** | `GET` / `PUT` | `/api/users/auth/me` | Đã đăng nhập — Xem / cập nhật họ tên và đổi mật khẩu của chính mình |
| **User Service** | `GET` / `POST` | `/api/users/staff` | **Chỉ Admin** — Danh sách / thêm tài khoản nhân viên hoặc quản trị viên |
| **User Service** | `PUT` / `DELETE` | `/api/users/staff/{id}` | **Chỉ Admin** — Sửa vai trò, mật khẩu / xoá nhân sự (chống tự xoá & giữ tối thiểu 1 Admin) |
| **User Service** | `GET` / `POST` | `/api/users` | **Admin & Nhân viên** — Danh sách / thêm hồ sơ khách hàng (`users_db`) |
| **User Service** | `GET` / `PUT` / `DELETE` | `/api/users/{id}` | **Admin & Nhân viên** — Xem chi tiết / sửa / xoá khách hàng |
| **Ticket Service** | `GET` | `/api/tickets/health` | Công khai — Health check nhanh; thêm `?detail=1` để đo trực tiếp độ trễ PostgreSQL (`SELECT 1`) & Redis (`PING`) |
| **Ticket Service** | `GET` | `/api/tickets/whoami` | Công khai — Trả `served_by` (container hostname) phục vụ đo cân bằng tải & Luồng Tải Sống |
| **Ticket Service** | `GET` | `/api/tickets/categories` | Công khai — Danh sách danh mục phân biệt `?q=&limit=` (mặc định 20, tối đa 50) |
| **Ticket Service** | `GET` | `/api/tickets/stats` | Công khai — Truy vấn tổng hợp nặng mô phỏng `pg_sleep(0.5)`, cache Redis 60 s |
| **Ticket Service** | `GET` | `/api/tickets` | Công khai — Danh sách 70 sự kiện kèm hạng vé (cache Redis 30 s khi không truyền tham số); lọc/phân trang `?q=&category=&page=&page_size=` |
| **Ticket Service** | `POST` | `/api/tickets` | **Admin & Nhân viên** — Tạo sự kiện mới kèm tối đa 6 hạng vé (tự xoá cache Redis) |
| **Ticket Service** | `GET` / `PUT` / `DELETE` | `/api/tickets/{id}` | `GET` công khai; `PUT`/`DELETE` yêu cầu **Admin & Nhân viên** (tự xoá cache Redis) |
| **Ticket Service** | `POST` | `/api/tickets/{id}/book` | Đã đăng nhập — Đặt mua vé nguyên tử (`SELECT ... FOR UPDATE`), lưu vào `ticket_bookings`, trả E-Ticket `#BV-...` & xoá cache Redis |
| **Ticket Service** | `GET` | `/api/tickets/bookings/mine` | Đã đăng nhập — Lấy danh sách vé điện tử đã đặt của chính tài khoản hiện tại |
| **Ticket Service** | `GET` | `/api/tickets/bookings` | **Admin & Nhân viên** *(Khách bị chặn `403`)* — Danh sách toàn bộ đơn vé khách hàng đặt + 4 KPI, lọc `?q=&category=&ticket_id=` |
| **Ticket Service** | `PUT` | `/api/tickets/bookings/{id}` | **Admin & Nhân viên** — Sửa tên, email, hạng vé, số lượng đơn đặt vé; tự động trừ/hoàn chênh lệch tồn kho ACID & xoá cache Redis |
| **Ticket Service** | `DELETE` | `/api/tickets/bookings/{id}` | **Admin & Nhân viên** — Huỷ & xoá đơn đặt vé, tự động hoàn trả 100% số vé về kho sự kiện & xoá cache Redis |
| **Ticket Service** | `POST` | `/api/tickets/cache/flush` | Công khai (Demo Lab) — Xoá chủ động khoá `tickets:list` và `tickets:stats` trên Redis để đo `MISS → HIT` từ Web |
| **Ticket Service** | `POST` | `/api/tickets/demo/race-test` | Công khai (Demo Lab) — Chạy mô phỏng `N` luồng đồng thời tranh `K` vé VIP trên PostgreSQL thật rồi tự dọn sạch sự kiện tạm |

---

## Lưu ý kỹ thuật trọng tâm khi bảo vệ

1. **Nginx phân giải DNS một lần khi nạp cấu hình:** Sau khi scale hoặc recreate container (IP thay đổi), phải chạy `nginx -s reload` (đã tích hợp sẵn trong `scripts/scale.sh`).
2. **Passive Health Check & Failover:** Nginx dùng `max_fails=2 fail_timeout=10s`, `proxy_connect_timeout 1s` và `proxy_next_upstream error timeout http_502 http_503 http_504` để tự chuyển tiếp sang replica khoẻ mạnh khi một container chết đột ngột — đảm bảo `SLA 100%` (0 lỗi cho người dùng).
3. **ACID Concurrency khi đặt, sửa và huỷ vé:** Cả 3 thao tác `POST /book`, `PUT /bookings/{id}` và `DELETE /bookings/{id}` đều khoá dòng bằng `SELECT ... FOR UPDATE` trong transaction PostgreSQL và gọi `cache_delete` sau khi commit, chống hoàn toàn lỗi bán lố (Overbooking) và lệch dữ liệu cache giữa 3 replica.
4. **Graceful Degradation:** Khi Redis dừng, `ticket-service` bắt `redis.RedisError` (timeout 1 s), tự chuyển sang đọc PostgreSQL (`HTTP 200 OK`) và tự hồi phục `HIT` khi Redis bật lại mà không cần khởi động lại backend.
5. **Điểm lỗi đơn (SPOF) & Hướng mở rộng Production:** Tầng ứng dụng `ticket-service` đã scale ngang và chịu lỗi, trong khi Gateway, PostgreSQL và Redis hiện chạy đơn nút cho môi trường học thuật; khi triển khai thực tế cần nâng cấp lên **Kubernetes (HPA)**, **PostgreSQL Primary – Read Replica**, **Redis Sentinel/Cluster** và hàng đợi thông điệp (**RabbitMQ / Kafka**).
