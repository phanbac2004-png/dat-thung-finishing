/**
 * Lược đồ CSDL PostgreSQL. Mọi lệnh đều idempotent (IF NOT EXISTS) nên chạy lại
 * bao nhiêu lần cũng an toàn — `migrate()` được gọi khi setup và khi chạy local.
 *
 * Bảng:
 *  - users           : tài khoản (admin / worker = Công nhân / stock = Stock thùng)
 *  - plan_imports    : lịch sử mỗi lần Admin tải file Plan lên
 *  - plan_items      : danh sách Line + JO hiện hành (ghi đè toàn bộ mỗi lần tải Plan)
 *  - carton_requests : yêu cầu đặt thùng của công nhân
 *  - login_failures  : lần đăng nhập sai gần đây (chống dò mật khẩu, tự dọn sau 1 ngày)
 *  - carton_set_imports : lịch sử mỗi lần Admin tải file GhepBoThung (bộ thùng theo JO)
 *  - carton_set_items   : JO -> code thùng + tấm lót/vách hiện hành (ghi đè toàn bộ mỗi lần tải)
 *
 * carton_requests lưu line/jo dạng chữ (không khóa ngoại sang plan_items) để yêu cầu cũ
 * vẫn giữ nguyên khi Plan tuần sau không còn JO đó nữa.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL,
  password_hash TEXT         NOT NULL,
  full_name     VARCHAR(100) NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('admin', 'worker', 'stock')),
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_uq ON users (lower(username));
-- Tăng mỗi khi đổi/đặt lại mật khẩu; token mang số cũ sẽ bị từ chối -> các thiết bị khác bị đăng xuất.
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS plan_imports (
  id            SERIAL PRIMARY KEY,
  file_name     VARCHAR(255) NOT NULL,
  jo_count      INTEGER      NOT NULL,
  line_count    INTEGER      NOT NULL,
  skipped_count INTEGER      NOT NULL DEFAULT 0,
  imported_by   INTEGER      NOT NULL REFERENCES users(id),
  imported_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plan_items (
  line     VARCHAR(20) NOT NULL,
  jo_full  VARCHAR(50) NOT NULL,
  jo_short VARCHAR(50) NOT NULL,
  PRIMARY KEY (line, jo_full)
);
CREATE INDEX IF NOT EXISTS plan_items_line_short_idx ON plan_items (line, jo_short);

CREATE TABLE IF NOT EXISTS carton_requests (
  id                SERIAL PRIMARY KEY,
  jo                VARCHAR(50)  NOT NULL,
  line              VARCHAR(20)  NOT NULL,
  carton_spec       VARCHAR(200) NOT NULL,
  quantity          INTEGER      NOT NULL CHECK (quantity > 0),
  status            VARCHAR(20)  NOT NULL DEFAULT 'moi'
                    CONSTRAINT carton_requests_status_check
                    CHECK (status IN ('moi', 'dang_xu_ly', 'hoan_thanh', 'het_thung')),
  stock_note        VARCHAR(500) NOT NULL DEFAULT '',
  created_by        INTEGER      NOT NULL REFERENCES users(id),
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  status_updated_by INTEGER      REFERENCES users(id),
  status_updated_at TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  updated_by        INTEGER      REFERENCES users(id),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS carton_requests_created_at_idx ON carton_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS carton_requests_status_idx     ON carton_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS carton_requests_created_by_idx ON carton_requests (created_by, created_at DESC);
CREATE INDEX IF NOT EXISTS carton_requests_line_idx       ON carton_requests (line);
-- Xóa mềm: yêu cầu bị xóa được ẩn khỏi mọi màn hình nhưng vẫn giữ lại (ai xóa, lúc nào)
-- để khôi phục được khi xóa nhầm.
ALTER TABLE carton_requests ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
-- FALSE = công nhân tự gõ JO không có trong Plan của Line (Plan đã bỏ JO đó) -> Stock nên kiểm tra lại JO.
ALTER TABLE carton_requests ADD COLUMN IF NOT EXISTS jo_in_plan BOOLEAN NOT NULL DEFAULT TRUE;
-- Loại vật tư (thùng carton, băng dính, giấy in, túi bóng khí, khác) + đơn vị số lượng.
-- Yêu cầu cũ đều là thùng carton, đơn vị "thùng".
ALTER TABLE carton_requests ADD COLUMN IF NOT EXISTS item_type VARCHAR(20) NOT NULL DEFAULT 'thung_carton'
  CONSTRAINT carton_requests_item_type_check
  CHECK (item_type IN ('thung_carton','bang_dinh','giay_in','tui_bong_khi','khac'));
ALTER TABLE carton_requests ADD COLUMN IF NOT EXISTS unit VARCHAR(20) NOT NULL DEFAULT 'thùng';
ALTER TABLE carton_requests ADD COLUMN IF NOT EXISTS deleted_by INTEGER REFERENCES users(id);
-- Thêm trạng thái 'het_thung' (Stock báo hết hàng) cho CSDL tạo trước khi có trạng thái này.
ALTER TABLE carton_requests DROP CONSTRAINT IF EXISTS carton_requests_status_check;
ALTER TABLE carton_requests ADD CONSTRAINT carton_requests_status_check
  CHECK (status IN ('moi', 'dang_xu_ly', 'hoan_thanh', 'het_thung'));

CREATE TABLE IF NOT EXISTS login_failures (
  id           SERIAL PRIMARY KEY,
  username_key VARCHAR(50) NOT NULL,
  ip           VARCHAR(64) NOT NULL DEFAULT '',
  failed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_failures_user_idx ON login_failures (username_key, failed_at DESC);
CREATE INDEX IF NOT EXISTS login_failures_ip_idx   ON login_failures (ip, failed_at DESC);

CREATE TABLE IF NOT EXISTS carton_set_imports (
  id          SERIAL PRIMARY KEY,
  file_name   VARCHAR(255) NOT NULL,
  row_count   INTEGER      NOT NULL,
  jo_count    INTEGER      NOT NULL,
  imported_by INTEGER      NOT NULL REFERENCES users(id),
  imported_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS carton_set_items (
  id                SERIAL PRIMARY KEY,
  jo                VARCHAR(50)  NOT NULL,
  customer          VARCHAR(100) NOT NULL DEFAULT '',
  carton_code       VARCHAR(100) NOT NULL,
  carton_size       VARCHAR(100) NOT NULL DEFAULT '',
  carton_qty        NUMERIC,
  sheet_type        VARCHAR(50)  NOT NULL DEFAULT '',
  sheet_code        VARCHAR(100) NOT NULL DEFAULT '',
  sheet_size        VARCHAR(100) NOT NULL DEFAULT '',
  sheets_per_carton NUMERIC,
  total_sheets      NUMERIC,
  note              VARCHAR(500) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS carton_set_items_jo_idx ON carton_set_items (jo, id);
`;
