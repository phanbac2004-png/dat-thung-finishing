/**
 * Hàm kiểm tra dữ liệu đầu vào dùng chung. Backend không tin bất kỳ dữ liệu nào client
 * gửi lên — mọi trường đều được kiểm tra lại ở đây dù Frontend đã kiểm tra trước.
 */
import { badRequest } from './errors.js';

/** Chuỗi bắt buộc: cắt khoảng trắng, kiểm tra độ dài. */
export function requiredString(value, label, { max = 255, min = 1 } = {}) {
  if (typeof value !== 'string') throw badRequest(`${label} không được để trống.`);
  const s = value.trim();
  if (s.length < min) throw badRequest(min > 1 ? `${label} phải có ít nhất ${min} ký tự.` : `${label} không được để trống.`);
  if (s.length > max) throw badRequest(`${label} tối đa ${max} ký tự.`);
  return s;
}

/** Chuỗi không bắt buộc: undefined/null -> chuỗi rỗng. */
export function optionalString(value, label, { max = 255 } = {}) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw badRequest(`${label} không hợp lệ.`);
  const s = value.trim();
  if (s.length > max) throw badRequest(`${label} tối đa ${max} ký tự.`);
  return s;
}

export function positiveInt(value, label, { max = 1_000_000 } = {}) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n <= 0) throw badRequest(`${label} phải là số nguyên lớn hơn 0.`);
  if (n > max) throw badRequest(`${label} tối đa ${max}.`);
  return n;
}

export function oneOf(value, allowed, label) {
  if (!allowed.includes(value)) throw badRequest(`${label} không hợp lệ.`);
  return value;
}

export function idParam(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw badRequest('Mã không hợp lệ.');
  return n;
}

/** Ngày dạng YYYY-MM-DD (input type=date), không bắt buộc. */
export function optionalDate(value, label) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw badRequest(`${label} không hợp lệ.`);
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw badRequest(`${label} không hợp lệ.`);
  return value;
}

/** Mã JO luôn lưu/so sánh dạng chữ in hoa, bỏ khoảng trắng thừa. */
export function normalizeJo(value) {
  return String(value ?? '').trim().toUpperCase();
}
