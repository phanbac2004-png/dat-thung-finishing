/**
 * Xác thực + phân quyền ở BACKEND. Mỗi request đều đọc lại user từ CSDL (không tin role
 * trong token), nên khi Admin khóa tài khoản hoặc đổi vai trò thì có hiệu lực ngay.
 */
import jwt from 'jsonwebtoken';
import { getJwtSecret, ROLES, SESSION_COOKIE } from '../config.js';
import { forbidden, unauthorized } from '../utils/errors.js';
import { findSessionUser } from '../modules/users/users.service.js';

export async function requireAuth(req, _res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) throw unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  } catch {
    throw unauthorized('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
  }

  const found = await findSessionUser(Number(payload.sub));
  if (!found) throw unauthorized('Tài khoản không còn hoạt động, vui lòng liên hệ Admin.');
  // Token cũ (trước khi đổi/đặt lại mật khẩu) mang session_version cũ -> bắt đăng nhập lại.
  // Token phát hành trước khi có cột này không có `ver` -> coi là 0 (khớp mặc định).
  if ((payload.ver ?? 0) !== found.sessionVersion) {
    throw unauthorized('Mật khẩu đã được thay đổi, vui lòng đăng nhập lại.');
  }
  req.user = found.user;
  next();
}

/** Chỉ cho các vai trò được liệt kê. Admin luôn được qua: Admin có tất cả chức năng. */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) throw unauthorized();
    if (req.user.role !== ROLES.ADMIN && !roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
