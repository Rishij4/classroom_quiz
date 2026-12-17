import axios from 'axios';
import { clearTeacherToken, getTeacherToken } from '../utils/storage.js';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getTeacherToken();
  if (token && !config.headers.Authorization && !config.skipAuth) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.skipAuthRedirect) {
      const currentPath = window.location.pathname;
      if (
        currentPath.startsWith('/teacher') &&
        !currentPath.includes('/login') &&
        !currentPath.includes('/register')
      ) {
        clearTeacherToken();
      }
    }
    return Promise.reject(error);
  }
);

export function warmUpServer() {
  api.get('/health', { skipAuth: true, skipAuthRedirect: true, timeout: 60000 }).catch(() => {});
}

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.code === 'ECONNABORTED' || error?.message === 'Network Error') {
    return 'Cannot reach the server yet (it may be waking up or redeploying). Please wait a few seconds and try again.';
  }
  return error?.message || fallback;
}

export default api;
