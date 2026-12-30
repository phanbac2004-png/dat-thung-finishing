/** Cấu hình đọc từ biến môi trường (đọc lúc dùng, không đọc lúc import). */
export const ROLES = Object.freeze({ ADMIN: 'admin', WORKER: 'worker', STOCK: 'stock' });
export const ALL_ROLES = Object.values(ROLES);

// OUT_OF_STOCK: Stock báo hết hàng (bắt buộc ghi lý do) -> yêu cầu trả về công nhân, hiện màu đỏ.
export const REQUEST_STATUS = Object.freeze({
  NEW: 'moi', PROCESSING: 'dang_xu_ly', DONE: 'hoan_thanh', OUT_OF_STOCK: 'het_thung',
});
export const ALL_REQUEST_STATUSES = Object.values(REQUEST_STATUS);

/** Loại vật tư công nhân đặt được, kèm đơn vị mặc định (khi client không gửi đơn vị). */
export const ITEM_TYPES = Object.freeze({
  thung_carton: { label: 'Thùng carton', unit: 'thùng' },
  bang_dinh: { label: 'Băng dính', unit: 'cuộn' },
  giay_in: { label: 'Giấy in', unit: 'tờ' },
  tui_bong_khi: { label: 'Túi bóng khí', unit: 'cái' },
  khac: { label: 'Khác', unit: 'cái' },
});
export const ALL_ITEM_TYPES = Object.keys(ITEM_TYPES);
export const DEFAULT_ITEM_TYPE = 'thung_carton';

/** Ngày đặt được hiểu theo giờ Việt Nam khi lọc theo ngày. */
export const TIME_ZONE = 'Asia/Ho_Chi_Minh';

export const SESSION_COOKIE = 'dt_session';
export const SESSION_HOURS = 12;

export function isProduction() {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET chưa được cấu hình hoặc quá ngắn (tối thiểu 32 ký tự).');
  }
  return secret;
}
