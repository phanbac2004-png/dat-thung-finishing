/** Lỗi nghiệp vụ có mã HTTP — errorHandler sẽ trả về { error: message } cho client. */
export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message, details) => new ApiError(400, message, details);
export const unauthorized = (message = 'Bạn cần đăng nhập để tiếp tục.') => new ApiError(401, message);
export const forbidden = (message = 'Bạn không có quyền thực hiện thao tác này.') => new ApiError(403, message);
export const notFound = (message = 'Không tìm thấy dữ liệu.') => new ApiError(404, message);
export const conflict = (message) => new ApiError(409, message);
