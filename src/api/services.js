/** Các nhóm API theo chức năng — trang/component chỉ gọi qua đây. */
import { api } from './client.js';

export const authApi = {
  me: () => api.get('/auth/me'),
  login: (username, password) => api.post('/auth/login', { username, password }),
  logout: () => api.post('/auth/logout'),
  changePassword: (currentPassword, newPassword) => api.post('/auth/change-password', { currentPassword, newPassword }),
};

export const planApi = {
  lines: () => api.get('/plan/lines'),
  jos: (line) => api.get(`/plan/lines/${encodeURIComponent(line)}/jos`),
  status: () => api.get('/plan/status'),
  importPlan: (fileName, rows) => api.post('/plan/import', { fileName, rows }),
};

export const cartonSetsApi = {
  byJo: (jo) => api.get(`/carton-sets/jo/${encodeURIComponent(jo)}`),
  status: () => api.get('/carton-sets/status'),
  importFile: (fileName, rows) => api.post('/carton-sets/import', { fileName, rows }),
};

export const requestsApi = {
  create: (data) => api.post('/requests', data),
  mine: (params) => api.get('/requests/mine', params),
  list: (params) => api.get('/requests', params),
  lines: () => api.get('/requests/lines'),
  get: (id) => api.get(`/requests/${id}`),
  update: (id, data) => api.patch(`/requests/${id}`, data),
  remove: (id) => api.del(`/requests/${id}`),
};

export const usersApi = {
  list: () => api.get('/users'),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.patch(`/users/${id}`, data),
  resetPassword: (id, password) => api.post(`/users/${id}/reset-password`, { password }),
};
