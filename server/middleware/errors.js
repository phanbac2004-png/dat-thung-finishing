import { ApiError } from '../utils/errors.js';

/**
 * Chặn CSRF: mọi request ghi dữ liệu phải gửi JSON. Trình duyệt không cho trang web lạ
 * gửi Content-Type application/json sang domain khác mà không qua CORS (đã không mở),
 * kết hợp cookie SameSite=Lax.
 */
export function requireJsonForWrites(req, _res, next) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.is('application/json')) {
    throw new ApiError(415, 'Yêu cầu phải gửi dạng JSON.');
  }
  next();
}

export function noStore(_req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}

export function apiNotFound(_req, _res, next) {
  next(new ApiError(404, 'API không tồn tại.'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Dữ liệu gửi lên quá lớn.' });
  }
  console.error('[API] Lỗi không mong muốn:', err);
  return res.status(500).json({ error: 'Hệ thống đang gặp lỗi, vui lòng thử lại sau.' });
}
