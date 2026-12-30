/**
 * Gọi Backend API. Cookie phiên (httpOnly) được trình duyệt tự gửi kèm vì cùng origin;
 * Frontend không bao giờ đọc/giữ token.
 */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let unauthorizedHandler = null;
/** AuthContext đăng ký hàm này để tự đưa về màn đăng nhập khi phiên hết hạn. */
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

function toQuery(params) {
  if (!params) return '';
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login' && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(res.status, data?.error || `Lỗi máy chủ (${res.status}).`);
  }
  return data;
}

export const api = {
  get: (path, params) => request('GET', `${path}${toQuery(params)}`),
  post: (path, body = {}) => request('POST', path, body),
  patch: (path, body) => request('PATCH', path, body),
  // Gửi kèm {} để có Content-Type JSON (server chặn mọi request ghi không phải JSON — chống CSRF).
  del: (path) => request('DELETE', path, {}),
};
