/**
 * Chống dò mật khẩu: đếm số lần đăng nhập sai gần đây trong CSDL (không đếm trong bộ nhớ
 * vì trên Vercel mỗi request có thể chạy ở một instance khác nhau).
 *  - Theo tên đăng nhập: sai MAX_PER_USER lần trong WINDOW_MINUTES -> tạm khóa tên đó.
 *  - Theo IP: sai MAX_PER_IP lần (mọi tên đăng nhập) trong WINDOW_MINUTES -> tạm chặn IP đó.
 * Cửa sổ trượt: lần sai cũ nhất hết hạn thì được thử lại. Đăng nhập đúng hoặc Admin đặt
 * lại mật khẩu sẽ xóa bộ đếm của tên đăng nhập đó.
 */
import { db } from '../../db/index.js';
import { ApiError } from '../../utils/errors.js';

export const WINDOW_MINUTES = 15;
export const MAX_PER_USER = 5;
// Cả xưởng dùng chung 1 Wi-Fi = chung 1 IP public, nên ngưỡng theo IP phải rộng để công nhân
// gõ nhầm không làm chặn cả xưởng. Lớp bảo vệ chính là ngưỡng theo từng tên đăng nhập.
export const MAX_PER_IP = 50;

const WINDOW = `interval '${WINDOW_MINUTES} minutes'`;

const usernameKey = (username) => String(username).trim().toLowerCase().slice(0, 50);
const ipKey = (ip) => String(ip ?? '').slice(0, 64);

/** Thời điểm được thử lại (Date) nếu đang bị chặn theo cột `column`, null nếu chưa. */
async function blockedUntil(column, value, max) {
  const { rows } = await db.query(
    `SELECT failed_at + ${WINDOW} AS until FROM login_failures
     WHERE ${column} = $1 AND failed_at > now() - ${WINDOW}
     ORDER BY failed_at DESC OFFSET $2 LIMIT 1`,
    [value, max - 1],
  );
  return rows[0] ? new Date(rows[0].until) : null;
}

/** Ném lỗi 429 nếu tên đăng nhập hoặc IP đang bị tạm khóa. Gọi TRƯỚC khi kiểm tra mật khẩu. */
export async function assertLoginAllowed(username, ip) {
  const [byUser, byIp] = await Promise.all([
    blockedUntil('username_key', usernameKey(username), MAX_PER_USER),
    ip ? blockedUntil('ip', ipKey(ip), MAX_PER_IP) : null,
  ]);
  const until = [byUser, byIp].filter(Boolean).sort((a, b) => b - a)[0];
  if (!until) return;
  const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
  throw new ApiError(429, `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${minutes} phút.`);
}

export async function recordLoginFailure(username, ip) {
  await db.query('INSERT INTO login_failures (username_key, ip) VALUES ($1, $2)', [usernameKey(username), ipKey(ip)]);
  // Dọn bản ghi cũ để bảng không phình ra (bảng chỉ chứa lần sai trong ~1 ngày nên rất nhỏ).
  await db.query("DELETE FROM login_failures WHERE failed_at < now() - interval '1 day'");
}

export async function clearLoginFailures(username) {
  await db.query('DELETE FROM login_failures WHERE username_key = $1', [usernameKey(username)]);
}
