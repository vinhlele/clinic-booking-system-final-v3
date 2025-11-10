import axios from 'axios';

const base = (import.meta.env.VITE_API_URL);

export const http = axios.create({
  baseURL: base,
  withCredentials: false,
  headers: { 'Content-Type': 'application/json' },
});

http.interceptors.response.use(
  (res) => res,
  (err) => {
    const message =
      err?.response?.data?.message ||
      err?.response?.data?.error ||
      err?.message ||
      'Đã có lỗi xảy ra';
    return Promise.reject(new Error(message));
  }
);

  http.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});