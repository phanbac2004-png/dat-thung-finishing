import bcrypt from 'bcryptjs';
import { db } from '../../db/index.js';
import { ALL_ROLES, ROLES } from '../../config.js';
import { badRequest, conflict, notFound } from '../../utils/errors.js';
import { oneOf, requiredString } from '../../utils/validation.js';
import { clearLoginFailures } from '../auth/login-throttle.js';

const BCRYPT_ROUNDS = 10;
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,50}$/;
const PASSWORD_MIN = 6;

const PUBLIC_COLUMNS = 'id, username, full_name, role, is_active, created_at';

export function toPublicUser(row) {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);

function validateUsername(value) {
  const username = requiredString(value, 'Tên đăng nhập', { max: 50 });
  if (!USERNAME_RE.test(username)) {
    throw badRequest('Tên đăng nhập chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới, gạch ngang (3–50 ký tự).');
  }
  return username;
}

function validatePassword(value) {
  if (typeof value !== 'string' || value.length < PASSWORD_MIN) {
    throw badRequest(`Mật khẩu phải có ít nhất ${PASSWORD_MIN} ký tự.`);
  }
  if (value.length > 100) throw badRequest('Mật khẩu tối đa 100 ký tự.');
  // Màn đăng nhập cắt khoảng trắng đầu/cuối, nên mật khẩu có khoảng trắng ở đó sẽ không đăng nhập được.
  if (value !== value.trim()) throw badRequest('Mật khẩu không được có khoảng trắng ở đầu hoặc cuối.');
  return value;
}

/** Dùng cho middleware xác thực: user đang hoạt động + session_version để so với token. */
export async function findSessionUser(id) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, session_version FROM users WHERE id = $1 AND is_active = TRUE`,
    [id],
  );
  return rows[0] ? { user: toPublicUser(rows[0]), sessionVersion: rows[0].session_version } : null;
}

/** Dùng cho đăng nhập — trả về cả password_hash và session_version. */
export async function findUserForLogin(username) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash, session_version FROM users WHERE lower(username) = lower($1)`,
    [username],
  );
  return rows[0] || null;
}

/** Dùng cho tự đổi mật khẩu — đọc theo id (kèm password_hash). */
export async function findUserWithHashById(id) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password_hash, session_version FROM users WHERE id = $1 AND is_active = TRUE`,
    [id],
  );
  return rows[0] || null;
}

/**
 * Người dùng tự đổi mật khẩu (đã kiểm tra mật khẩu hiện tại ở route). Chỉ cập nhật nếu hash
 * vẫn là hash vừa kiểm tra, tránh 2 lần đổi chạy chồng nhau. Tăng session_version để đăng xuất
 * các thiết bị khác; trả về dòng mới để cấp lại phiên cho thiết bị đang dùng.
 */
export async function changeOwnPassword(current, newPassword) {
  const password = validatePassword(newPassword);
  const passwordHash = await hashPassword(password);
  const { rows } = await db.query(
    `UPDATE users SET password_hash = $3, session_version = session_version + 1, updated_at = now()
     WHERE id = $1 AND password_hash = $2 RETURNING ${PUBLIC_COLUMNS}, session_version`,
    [current.id, current.password_hash, passwordHash],
  );
  if (!rows.length) throw conflict('Mật khẩu vừa được thay đổi ở nơi khác, vui lòng đăng nhập lại.');
  await clearLoginFailures(rows[0].username);
  return rows[0];
}

export async function listUsers() {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS} FROM users
     ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'stock' THEN 1 ELSE 2 END, lower(username)`,
  );
  return rows.map(toPublicUser);
}

export async function createUser(input) {
  const username = validateUsername(input?.username);
  const password = validatePassword(input?.password);
  const fullName = requiredString(input?.fullName, 'Họ tên', { max: 100 });
  const role = oneOf(input?.role, ALL_ROLES, 'Vai trò');

  const existing = await db.query('SELECT 1 FROM users WHERE lower(username) = lower($1)', [username]);
  if (existing.rows.length) throw conflict(`Tên đăng nhập "${username}" đã tồn tại.`);

  const passwordHash = await hashPassword(password);
  try {
    const { rows } = await db.query(
      `INSERT INTO users (username, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4) RETURNING ${PUBLIC_COLUMNS}`,
      [username, passwordHash, fullName, role],
    );
    return toPublicUser(rows[0]);
  } catch (err) {
    if (err?.code === '23505') throw conflict(`Tên đăng nhập "${username}" đã tồn tại.`);
    throw err;
  }
}

/** Sửa họ tên / vai trò / khóa-mở khóa. Admin không được tự khóa hoặc tự hạ quyền mình. */
export async function updateUser(actor, id, input) {
  const { rows } = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id]);
  const current = rows[0];
  if (!current) throw notFound('Không tìm thấy tài khoản.');

  const fullName = input?.fullName !== undefined
    ? requiredString(input.fullName, 'Họ tên', { max: 100 })
    : current.full_name;
  const role = input?.role !== undefined ? oneOf(input.role, ALL_ROLES, 'Vai trò') : current.role;
  if (input?.isActive !== undefined && typeof input.isActive !== 'boolean') throw badRequest('Trạng thái không hợp lệ.');
  const isActive = input?.isActive !== undefined ? input.isActive : current.is_active;

  if (actor.id === id) {
    if (!isActive) throw badRequest('Không thể tự khóa tài khoản đang đăng nhập.');
    if (role !== ROLES.ADMIN) throw badRequest('Không thể tự đổi vai trò của tài khoản đang đăng nhập.');
  }

  const updated = await db.query(
    `UPDATE users SET full_name = $2, role = $3, is_active = $4, updated_at = now()
     WHERE id = $1 RETURNING ${PUBLIC_COLUMNS}`,
    [id, fullName, role, isActive],
  );
  return toPublicUser(updated.rows[0]);
}

export async function resetPassword(id, input) {
  const password = validatePassword(input?.password);
  const passwordHash = await hashPassword(password);
  const { rows } = await db.query(
    // Tăng session_version: mọi thiết bị đang đăng nhập tài khoản này phải đăng nhập lại.
    `UPDATE users SET password_hash = $2, session_version = session_version + 1, updated_at = now()
     WHERE id = $1 RETURNING username`,
    [id, passwordHash],
  );
  if (!rows.length) throw notFound('Không tìm thấy tài khoản.');
  // Mở khóa luôn nếu tài khoản đang bị tạm khóa vì nhập sai nhiều lần.
  await clearLoginFailures(rows[0].username);
}

/** Tạo tài khoản Admin đầu tiên nếu CSDL chưa có Admin nào (chạy khi setup). */
export async function ensureInitialAdmin({ username, password, fullName = 'Quản trị hệ thống' }) {
  const { rows } = await db.query("SELECT count(*)::int AS n FROM users WHERE role = 'admin'");
  if (rows[0].n > 0) return { created: false };
  if (!username || !password) return { created: false, missingEnv: true };
  const user = await createUser({ username, password, fullName, role: ROLES.ADMIN });
  return { created: true, user };
}
