export const ROLES = { ADMIN: 'admin', WORKER: 'worker', STOCK: 'stock' };

export const ROLE_LABELS = {
  admin: 'Admin',
  worker: 'Công nhân',
  stock: 'Stock thùng',
};

/** Trang chủ của từng vai trò sau khi đăng nhập. */
export const HOME_PATH = {
  admin: '/admin/tai-khoan',
  worker: '/cong-nhan',
  stock: '/stock',
};

/** Mọi trạng thái (ô thống kê, bộ lọc). */
export const STATUS_ORDER = ['moi', 'dang_xu_ly', 'hoan_thanh', 'het_thung'];
/** Trạng thái Stock chuyển qua lại bằng nút bấm. "Hết hàng" có nút riêng vì phải ghi lý do. */
export const STATUS_FLOW = ['moi', 'dang_xu_ly', 'hoan_thanh'];
export const OUT_OF_STOCK = 'het_thung';

export const STATUS = {
  moi: { label: 'Mới tiếp nhận', color: 'warning' },
  dang_xu_ly: { label: 'Đang xử lý', color: 'info' },
  hoan_thanh: { label: 'Đã hoàn thành', color: 'success' },
  het_thung: { label: 'Hết hàng', color: 'error' },
};

export const MAX_QUANTITY = 100000;

/**
 * Loại vật tư công nhân đặt được (khớp ITEM_TYPES ở server/config.js).
 * units: gợi ý đơn vị (phần tử đầu là mặc định); thùng carton cố định "thùng".
 */
export const ITEM_TYPE_ORDER = ['thung_carton', 'bang_dinh', 'giay_in', 'tui_bong_khi', 'khac'];
export const DEFAULT_ITEM_TYPE = 'thung_carton';
export const ITEM_TYPES = {
  thung_carton: {
    label: 'Thùng carton', specLabel: 'Kích thùng / Tên thùng', placeholder: 'VD: 60x40x40 hoặc Thùng 5 lớp',
    units: ['thùng'],
  },
  bang_dinh: {
    label: 'Băng dính', specLabel: 'Loại băng dính', placeholder: 'VD: Băng dính trong 5cm',
    units: ['cuộn', 'cây'],
  },
  giay_in: {
    label: 'Giấy in', specLabel: 'Loại / khổ giấy in', placeholder: 'VD: Giấy in tem 100x150',
    units: ['tờ', 'cuộn', 'ram', 'hộp'],
  },
  tui_bong_khi: {
    label: 'Túi bóng khí', specLabel: 'Loại / kích thước túi bóng khí', placeholder: 'VD: 30x40cm',
    units: ['cái', 'cuộn', 'kg'],
  },
  khac: {
    label: 'Khác', specLabel: 'Tên vật tư', placeholder: 'VD: Dây rút, kéo, bút dạ…',
    units: ['cái', 'cuộn', 'hộp', 'bộ', 'kg'],
  },
};

/** Chu kỳ tự tải lại dữ liệu để đồng bộ giữa Công nhân và Stock thùng. */
export const POLL_MS = { stock: 10_000, worker: 15_000 };
