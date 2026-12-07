-- Database-per-service: mỗi dịch vụ sở hữu một database riêng biệt
CREATE DATABASE users_db;
CREATE DATABASE tickets_db;

\connect users_db
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash TEXT,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE staff (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  full_name     VARCHAR(100) NOT NULL,
  role          VARCHAR(10)  NOT NULL CHECK (role IN ('admin', 'staff')),
  password_hash TEXT         NOT NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

INSERT INTO users (name, email, created_at) VALUES
  ('Nguyễn Minh Quân',   'quan.nguyen@vietticket.vn',     now() - interval '14 days'),
  ('Trần Thu Thảo',      'thuthao.tran@gmail.com',        now() - interval '11 days'),
  ('Lê Hoàng Nam',       'hoangnam.le@outlook.com',       now() - interval '9 days'),
  ('Phạm Khánh Linh',    'khanhlinh.pham@gmail.com',      now() - interval '7 days'),
  ('Võ Đức Trọng',       'ductrong.vo@techcorp.vn',       now() - interval '5 days'),
  ('Đặng Ngọc Ánh',      'ngocanh.dang@gmail.com',        now() - interval '3 days'),
  ('Bùi Tuấn Kiệt',      'tuankiet.bui@stu.edu.vn',       now() - interval '2 days'),
  ('Hoàng Mai Phương',   'maiphuong.hoang@vietticket.vn', now() - interval '6 hours');

\connect tickets_db
CREATE TABLE tickets (
  id         SERIAL PRIMARY KEY,
  event      VARCHAR(150) NOT NULL,
  price      NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  quantity   INTEGER NOT NULL CHECK (quantity >= 0),
  category   VARCHAR(100) NOT NULL DEFAULT 'Khac',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tickets_category ON tickets(category);

INSERT INTO tickets (event, price, quantity, category, created_at) VALUES
  ('Live Concert: Những Thành Phố Mơ Màng 2026 - TP.HCM',           850000, 320, 'Âm nhạc',   now() - interval '12 days'),
  ('Đêm nhạc Acoustic: Chuyện Của Mùa Đông - Hà Nội',               450000,  85, 'Âm nhạc',   now() - interval '11 days'),
  ('Vietnam Cloud & Microservices Summit 2026',                     350000, 200, 'Công nghệ', now() - interval '10 days'),
  ('Giải chạy VnExpress Marathon Midnight Hà Nội - Cự ly 21km',     790000, 450, 'Thể thao',  now() - interval '9 days'),
  ('Triển lãm Nghệ thuật Tương tác Đa giác quan Van Gogh',          380000, 190, 'Triển lãm', now() - interval '8 days'),
  ('Vở kịch: Ngày Xửa Ngày Xưa 36 - Nhà hát Bến Thành',             650000,  42, 'Sân khấu',  now() - interval '8 days'),
  ('Google DevFest Vietnam: AI & Hệ Phân Tán Hiện Đại',             150000, 280, 'Công nghệ', now() - interval '7 days'),
  ('Indie Night: Vũ. & Chillies Live Session',                      620000,   8, 'Âm nhạc',   now() - interval '6 days'),
  ('Stand-up Comedy: Sài Gòn Tếu - Đêm Hài Độc Thoại',              320000,   6, 'Sân khấu',  now() - interval '6 days'),
  ('Vé Cáp treo & Công viên Sun World Bà Nà Hills Đà Nẵng',         900000, 380, 'Giải trí',  now() - interval '5 days'),
  ('Chung kết Giải Bóng rổ VBA 2026 - Nhà thi đấu Hồ Xuân Hương',   420000,  95, 'Thể thao',  now() - interval '4 days'),
  ('Workshop Làm Gốm Thủ Công Bát Tràng Cuối Tuần',                 280000,  14, 'Workshop',  now() - interval '4 days'),
  ('Hoà nhạc Giao hưởng Ghibli & Anime - Nhà hát Lớn Hà Nội',       1200000, 54, 'Âm nhạc',   now() - interval '3 days'),
  ('V.League: Hà Nội FC vs Công An Hà Nội - Khán đài A',            250000, 160, 'Thể thao',  now() - interval '3 days'),
  ('Hội thảo Kiến trúc Hệ thống Chịu tải Cao cho Startup',          490000,  75, 'Công nghệ', now() - interval '2 days'),
  ('Tour Đêm Hoàng Thành Thăng Long - Giải mã Hoàng cung',          300000,  48, 'Giải trí',  now() - interval '2 days'),
  ('Workshop Pha chế Cà phê Specialty & Latte Art Cơ bản',          340000,   9, 'Workshop',  now() - interval '1 day'),
  ('Múa rối nước Thăng Long - Suất diễn đặc biệt tối Thứ Bảy',      200000,  90, 'Sân khấu',  now() - interval '12 hours'),
  ('Đại nhạc hội EDM Countdown 2027 - Phố đi bộ Nguyễn Huệ TP.HCM', 990000, 600, 'Âm nhạc',   now() - interval '11 hours'),
  ('AWS Community Day Vietnam 2026 - TP.HCM',                       200000, 300, 'Công nghệ', now() - interval '10 hours'),
  ('Workshop Kubernetes & Docker Thực chiến - Hà Nội',              450000,  60, 'Công nghệ', now() - interval '9 hours'),
  ('Giải Bóng chuyền Nữ Quốc tế VTV Cup - Hà Nội',                  180000, 220, 'Thể thao',  now() - interval '8 hours'),
  ('Giải Quần vợt Vietnam Open - Sân Lan Anh TP.HCM',               350000, 140, 'Thể thao',  now() - interval '7 hours'),
  ('Nhạc kịch Những Người Khốn Khổ - Nhà hát Hoà Bình TP.HCM',      750000, 120, 'Sân khấu',  now() - interval '6 hours'),
  ('Triển lãm Ánh sáng Lumière Sài Gòn - TP.HCM',                   250000, 300, 'Triển lãm', now() - interval '5 hours'),
  ('Triển lãm Di sản Áo dài Việt Nam - Bảo tàng Phụ nữ Hà Nội',     120000, 200, 'Triển lãm', now() - interval '4 hours'),
  ('Triển lãm Công nghệ AI & Robot Tương lai - Đà Nẵng',            150000, 260, 'Triển lãm', now() - interval '3 hours'),
  ('Workshop Vẽ Tranh Sơn Dầu Cho Người Mới - Hà Nội',              390000,  18, 'Workshop',  now() - interval '2 hours'),
  ('Workshop Làm Nến Thơm & Hoa Khô - TP.HCM',                      260000,  20, 'Workshop',  now() - interval '90 minutes'),
  ('Vé VinWonders Nam Hội An - Trọn gói Ngày',                      650000, 500, 'Giải trí',  now() - interval '60 minutes'),
  ('Show Thực cảnh Ký Ức Hội An - Ghế ngồi',                        600000, 240, 'Giải trí',  now() - interval '30 minutes'),
  ('Đêm nhạc Acoustic Trên Mây: Lululola Show - Đà Lạt',            520000, 110, 'Âm nhạc',   now() - interval '29 minutes'),
  ('Live Concert Anh Trai Vượt Ngàn Chông Gai - TP.HCM',            1100000, 480, 'Âm nhạc',  now() - interval '28 minutes'),
  ('Đêm nhạc Jazz & Saxophone Trịnh Công Sơn - Huế',                480000,  90, 'Âm nhạc',   now() - interval '27 minutes'),
  ('RockStorm trở lại: Đêm Lửa Cảng - Sân Lạch Tray Hải Phòng',     390000, 350, 'Âm nhạc',   now() - interval '26 minutes'),
  ('Hoà nhạc Acoustic Sunset By The Bay - Vịnh Hạ Long',            680000, 140, 'Âm nhạc',   now() - interval '25 minutes'),
  ('À Ố Show - Xiếc Tre Nghệ thuật tại Nhà hát Thành phố TP.HCM',   700000, 130, 'Sân khấu',  now() - interval '24 minutes'),
  ('Kịch tâm lý: Dế Mèn Phiêu Lưu Ký - Sân khấu IDECAF TP.HCM',     350000, 160, 'Sân khấu',  now() - interval '23 minutes'),
  ('Vở Vũ kịch Khổng Tước - Nhà hát Hồ Gươm Hà Nội',                950000,  85, 'Sân khấu',  now() - interval '22 minutes'),
  ('Đêm Cải lương Kinh điển: Tiếng Trống Mê Linh - TP.HCM',         280000, 150, 'Sân khấu',  now() - interval '21 minutes'),
  ('Kịch Kinh dị Đêm Trăng Máu - Sân khấu Thế Giới Trẻ TP.HCM',     240000,   9, 'Sân khấu',  now() - interval '20 minutes'),
  ('Show Tinh Hoa Bắc Bộ - Sân khấu Thực cảnh Mặt nước Hà Nội',     550000, 220, 'Sân khấu',  now() - interval '19 minutes'),
  ('Giải chạy Trail Đà Lạt Ultra Marathon 2026 - Cự ly 42km',       890000, 320, 'Thể thao',  now() - interval '18 minutes'),
  ('IRONMAN 70.3 Việt Nam - Ba môn Phối hợp Biển Đà Nẵng',          1450000, 180, 'Thể thao', now() - interval '17 minutes'),
  ('Chung kết VCS Liên Minh Huyền Thoại 2026 - Nhà thi đấu Phú Thọ TP.HCM', 290000, 400, 'Thể thao', now() - interval '16 minutes'),
  ('Đêm Võ thuật MMA Lion Championship 20 - Cung Quần Ngựa Hà Nội', 450000, 190, 'Thể thao',  now() - interval '15 minutes'),
  ('Giải Bơi - Chạy Aquaman Vietnam 2026 - Bãi Dài Nha Trang',      650000, 250, 'Thể thao',  now() - interval '14 minutes'),
  ('Vietnam Cyber Security & Zero-Trust Conference 2026 - Hà Nội',  420000, 210, 'Công nghệ', now() - interval '13 minutes'),
  ('Vietnam AI & Data Engineering Day 2026 - Đà Nẵng',              250000, 260, 'Công nghệ', now() - interval '12 minutes'),
  ('PyCon Vietnam 2026: Python, Backend & AI Agents - TP.HCM',      300000, 240, 'Công nghệ', now() - interval '11 minutes'),
  ('Diễn đàn FinTech & Open Banking Việt Nam 2026 - TP.HCM',        550000, 150, 'Công nghệ', now() - interval '10 minutes'),
  ('DevOps & Site Reliability Engineering Bootcamp - Hà Nội',       380000,  70, 'Công nghệ', now() - interval '9 minutes'),
  ('Triển lãm Đa giác quan Monet & Những Khu Vườn Nước - TP.HCM',   360000, 240, 'Triển lãm', now() - interval '8 minutes'),
  ('Vietnam Motor Show 2026 - Trung tâm SECC TP.HCM',               150000, 500, 'Triển lãm', now() - interval '7 minutes'),
  ('Triển lãm Nhiếp ảnh Di sản Cố đô - Đại Nội Huế',                120000, 180, 'Triển lãm', now() - interval '6 minutes'),
  ('Triển lãm Kiến trúc Xanh & Không gian Đương đại - Hà Nội',      160000, 210, 'Triển lãm', now() - interval '5 minutes'),
  ('Triển lãm Vũ trụ & Thiên văn Khám phá Ngân Hà - TP.HCM',        220000, 280, 'Triển lãm', now() - interval '4 minutes'),
  ('Triển lãm Gốm Cổ & Mỹ thuật Đông Dương - Bảo tàng Mỹ thuật Hà Nội', 110000, 160, 'Triển lãm', now() - interval '3 minutes'),
  ('Workshop Điều chế Nước hoa Cá nhân hoá - Quận 1 TP.HCM',        480000,  16, 'Workshop',  now() - interval '2 minutes'),
  ('Workshop Cắm hoa Nghệ thuật Ikebana Nhật Bản - Hà Nội',         420000,  15, 'Workshop',  now() - interval '110 seconds'),
  ('Workshop Làm Bánh Ngọt Pháp Croissant & Tart - TP.HCM',         370000,  12, 'Workshop',  now() - interval '100 seconds'),
  ('Workshop Khắc dấu Cao su & In tranh Linocut - Đà Lạt',          290000,  20, 'Workshop',  now() - interval '90 seconds'),
  ('Workshop Terrarium Khu vườn Thu nhỏ Trong Bình Thủy tinh - Hà Nội', 330000, 7, 'Workshop', now() - interval '80 seconds'),
  ('Workshop Chế tác Đồ da Thủ công Ví & Thắt lưng - Đà Nẵng',      450000,  18, 'Workshop',  now() - interval '70 seconds'),
  ('Vé VinWonders & Safari Phú Quốc - Combo Khám phá Trọn ngày',    950000, 420, 'Giải trí',  now() - interval '60 seconds'),
  ('Vé Cáp treo Hòn Thơm & Công viên Nước Aquatopia - Phú Quốc',    650000, 360, 'Giải trí',  now() - interval '50 seconds'),
  ('Vé Thủy cung Lotte World Aquarium Hà Nội - Trọn gói',           320000, 300, 'Giải trí',  now() - interval '40 seconds'),
  ('Du thuyền Ngắm Hoàng hôn & Ăn tối Trên Vịnh Hạ Long',           850000, 110, 'Giải trí',  now() - interval '30 seconds'),
  ('Vé VinWonders Nha Trang - Cáp treo Vượt biển & Nhạc nước',      800000, 380, 'Giải trí',  now() - interval '20 seconds'),
  ('Tour Khám phá Chợ nổi Cái Răng & Miệt vườn Sông nước - Cần Thơ', 290000, 95, 'Giải trí',  now() - interval '10 seconds');
