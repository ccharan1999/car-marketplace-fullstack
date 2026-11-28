/**
 * One small function per API endpoint (spec §8). Components never build URLs themselves.
 * Every function returns response data (not the axios response).
 */
import { apiClient } from './axiosClient';

const data = (promise) => promise.then((r) => r.data);

export const authApi = {
  register: (payload) => data(apiClient.post('/auth/register/', payload)),
  verifyEmail: (token) => data(apiClient.post('/auth/verify-email/', { token })),
  resendVerification: (email) => data(apiClient.post('/auth/resend-verification/', { email })),
  login: (credentials) => data(apiClient.post('/auth/login/', credentials)),
  logout: (refresh) => data(apiClient.post('/auth/logout/', { refresh })),
  requestPasswordReset: (email) => data(apiClient.post('/auth/password-reset/', { email })),
  confirmPasswordReset: (payload) => data(apiClient.post('/auth/password-reset/confirm/', payload)),
  changePassword: (payload) => data(apiClient.post('/auth/change-password/', payload)),
};

export const usersApi = {
  me: () => data(apiClient.get('/users/me/')),
  updateMe: (payload) => data(apiClient.patch('/users/me/', payload)),
  uploadAvatar: (file) => {
    const form = new FormData();
    form.append('avatar', file);
    return data(apiClient.post('/users/me/avatar/', form));
  },
  myListings: (params) => data(apiClient.get('/users/me/listings/', { params })),
  recentlyViewed: () => data(apiClient.get('/users/me/recently-viewed/')),
  dashboard: () => data(apiClient.get('/users/me/dashboard/')),
};

export const catalogApi = {
  meta: () => data(apiClient.get('/meta/')),
  brands: () => data(apiClient.get('/brands/')),
  models: (brandId) => data(apiClient.get(`/brands/${brandId}/models/`)),
};

export const carsApi = {
  list: (params, config) => data(apiClient.get('/cars/', { params, ...config })),
  featured: () => data(apiClient.get('/cars/featured/')),
  get: (id, config) => data(apiClient.get(`/cars/${id}/`, config)),
  similar: (id) => data(apiClient.get(`/cars/${id}/similar/`)),
  create: (payload) => data(apiClient.post('/cars/', payload)),
  update: (id, payload) => data(apiClient.patch(`/cars/${id}/`, payload)),
  remove: (id) => data(apiClient.delete(`/cars/${id}/`)),
  submit: (id) => data(apiClient.post(`/cars/${id}/submit/`)),
  deactivate: (id) => data(apiClient.post(`/cars/${id}/deactivate/`)),
  reactivate: (id) => data(apiClient.post(`/cars/${id}/reactivate/`)),
  markSold: (id) => data(apiClient.post(`/cars/${id}/mark-sold/`)),
  uploadImages: (id, files, onUploadProgress) => {
    const form = new FormData();
    files.forEach((file) => form.append('images', file));
    return data(apiClient.post(`/cars/${id}/images/`, form, { onUploadProgress }));
  },
  deleteImage: (id, imageId) => data(apiClient.delete(`/cars/${id}/images/${imageId}/`)),
  orderImages: (id, order) => data(apiClient.put(`/cars/${id}/images/order/`, { order })),
  compare: (ids) => data(apiClient.get('/cars/compare/', { params: { ids: ids.join(',') } })),
  report: (id, payload) => data(apiClient.post(`/cars/${id}/report/`, payload)),
};

export const favoritesApi = {
  list: (params) => data(apiClient.get('/favorites/', { params })),
  ids: () => data(apiClient.get('/favorites/ids/')),
  add: (carId) => data(apiClient.post('/favorites/', { car_id: carId })),
  remove: (carId) => data(apiClient.delete(`/favorites/${carId}/`)),
};

export const enquiriesApi = {
  list: (box, params) => data(apiClient.get('/enquiries/', { params: { box, ...params } })),
  create: (carId, message) => data(apiClient.post('/enquiries/', { car_id: carId, message })),
  get: (id) => data(apiClient.get(`/enquiries/${id}/`)),
  messages: (id) => data(apiClient.get(`/enquiries/${id}/messages/`)),
  send: (id, body) => data(apiClient.post(`/enquiries/${id}/messages/`, { body })),
  markRead: (id) => data(apiClient.post(`/enquiries/${id}/read/`)),
  close: (id) => data(apiClient.post(`/enquiries/${id}/close/`)),
  reopen: (id) => data(apiClient.post(`/enquiries/${id}/reopen/`)),
};

export const notificationsApi = {
  list: (params) => data(apiClient.get('/notifications/', { params })),
  unreadCount: () => data(apiClient.get('/notifications/unread-count/')),
  markRead: (id) => data(apiClient.post(`/notifications/${id}/read/`)),
  markAllRead: () => data(apiClient.post('/notifications/read-all/')),
};

export const adminApi = {
  stats: () => data(apiClient.get('/admin/stats/')),
  cars: (params) => data(apiClient.get('/admin/cars/', { params })),
  car: (id) => data(apiClient.get(`/admin/cars/${id}/`)),
  approve: (id) => data(apiClient.post(`/admin/cars/${id}/approve/`)),
  reject: (id, reason) => data(apiClient.post(`/admin/cars/${id}/reject/`, { reason })),
  deactivate: (id, reason) => data(apiClient.post(`/admin/cars/${id}/deactivate/`, { reason })),
  removeCar: (id, reason) => data(apiClient.post(`/admin/cars/${id}/remove/`, { reason })),
  toggleFeatured: (id) => data(apiClient.post(`/admin/cars/${id}/feature/`)),
  users: (params) => data(apiClient.get('/admin/users/', { params })),
  block: (id, reason) => data(apiClient.post(`/admin/users/${id}/block/`, { reason })),
  unblock: (id) => data(apiClient.post(`/admin/users/${id}/unblock/`)),
  setRole: (id, role) => data(apiClient.patch(`/admin/users/${id}/`, { role })),
  brands: () => data(apiClient.get('/admin/brands/')),
  createBrand: (payload) => data(apiClient.post('/admin/brands/', payload)),
  updateBrand: (id, payload) => data(apiClient.patch(`/admin/brands/${id}/`, payload)),
  models: (brandId) => data(apiClient.get('/admin/models/', { params: { brand: brandId } })),
  createModel: (payload) => data(apiClient.post('/admin/models/', payload)),
  updateModel: (id, payload) => data(apiClient.patch(`/admin/models/${id}/`, payload)),
  reports: (params) => data(apiClient.get('/admin/reports/', { params })),
  resolveReport: (id, note) => data(apiClient.post(`/admin/reports/${id}/resolve/`, { note })),
  dismissReport: (id, note) => data(apiClient.post(`/admin/reports/${id}/dismiss/`, { note })),
  enquiries: (params) => data(apiClient.get('/admin/enquiries/', { params })),
  enquiry: (id) => data(apiClient.get(`/admin/enquiries/${id}/`)),
  activity: (params) => data(apiClient.get('/admin/activity/', { params })),
  analytics: (params) => data(apiClient.get('/admin/analytics/', { params })),
  /** Download a CSV ("users" | "cars" | "enquiries" | "activity") with the table's current filters. */
  exportCsv: async (resource, params) => {
    const response = await apiClient.get(`/admin/${resource}/export/`, { params, responseType: 'blob' });
    const match = /filename="([^"]+)"/.exec(response.headers['content-disposition'] ?? '');
    return { blob: response.data, filename: match?.[1] ?? `${resource}.csv` };
  },
};
