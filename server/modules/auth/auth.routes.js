/**
 * /api/auth — đăng nhập bằng JWT lưu trong cookie httpOnly (JavaScript trên trang không
 * đọc được token, tránh bị lấy cắp qua XSS).
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getJwtSecret, isProduction, SESSION_COOKIE, SESSION_HOURS } from '../../config.js';
import { requireAuth } from '../../middleware/auth.js';
import { badRequest, forbidden, unauthorized } from '../../utils/errors.js';
import { requiredString } from '../../utils/validation.js';
import {
  changeOwnPassword, findUserForLogin, findUserWithHashById, toPublicUser,
} from '../users/users.service.js';
import { assertLoginAllowed, clearLoginFailures, recordLoginFailure } from './login-throttle.js';

const router = Router();

// So sánh với hash giả khi sai tên đăng nhập để thời gian phản hồi giống nhau
// (không lộ tên đăng nhập nào tồn tại).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

function cookieOptions() {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_HOURS * 60 * 60 * 1000,
  };
}

/** Cấp cookie phiên. `ver` = session_version lúc cấp; đổi mật khẩu sẽ làm token cũ hết hiệu lực. */
function issueSession(res, row) {
  const token = jwt.sign({ sub: String(row.id), ver: row.session_version ?? 0 }, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: `${SESSION_HOURS}h`,
  });
  res.cookie(SESSION_COOKIE, token, cookieOptions());
}

router.post('/login', async (req, res) => {
  const username = requiredString(req.body?.username, 'Tên đăng nhập', { max: 50 });
  const password = requiredString(req.body?.password, 'Mật khẩu', { max: 100 });

  await assertLoginAllowed(username, req.ip);

  const row = await findUserForLogin(username);
  const passwordOk = await bcrypt.compare(password, row ? row.password_hash : DUMMY_HASH);
  if (!row || !passwordOk) {
    await recordLoginFailure(username, req.ip);
    throw unauthorized('Sai tên đăng nhập hoặc mật khẩu.');
  }
  if (!row.is_active) throw forbidden('Tài khoản đã bị khóa, vui lòng liên hệ Admin.');
  await clearLoginFailures(username);

  issueSession(res, row);
  res.json({ user: toPublicUser(row) });
});

/**
 * Người dùng tự đổi mật khẩu. Phải nhập đúng mật khẩu hiện tại (nhập sai được tính như đăng
 * nhập sai -> dùng chung bộ chống dò). Đổi xong: thiết bị này được cấp phiên mới, các thiết bị
 * khác đang đăng nhập tài khoản này bị đăng xuất.
 * Sai mật khẩu hiện tại trả 400 (không phải 401) để trang không tự đăng xuất.
 */
router.post('/change-password', requireAuth, async (req, res) => {
  const currentPassword = requiredString(req.body?.currentPassword, 'Mật khẩu hiện tại', { max: 100 });
  const newPassword = req.body?.newPassword;
  const { username } = req.user;

  await assertLoginAllowed(username, req.ip);
  const row = await findUserWithHashById(req.user.id);
  if (!row) throw unauthorized('Tài khoản không còn hoạt động, vui lòng liên hệ Admin.');
  if (!(await bcrypt.compare(currentPassword, row.password_hash))) {
    await recordLoginFailure(username, req.ip);
    throw badRequest('Mật khẩu hiện tại không đúng.');
  }
  if (newPassword === currentPassword) throw badRequest('Mật khẩu mới phải khác mật khẩu hiện tại.');

  const updated = await changeOwnPassword(row, newPassword);
  issueSession(res, updated);
  res.json({ ok: true });
});

router.post('/logout', (_req, res) => {
  const { maxAge, ...opts } = cookieOptions();
  res.clearCookie(SESSION_COOKIE, opts);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
