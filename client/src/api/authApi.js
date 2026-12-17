import api from './axios.js';

export async function registerTeacher(payload) {
  const { data } = await api.post('/auth/register', payload, { skipAuth: true, skipAuthRedirect: true });
  return data;
}

export async function loginTeacher(payload) {
  const { data } = await api.post('/auth/login', payload, { skipAuth: true, skipAuthRedirect: true });
  return data;
}

export async function fetchCurrentTeacher() {
  const { data } = await api.get('/auth/me');
  return data;
}
