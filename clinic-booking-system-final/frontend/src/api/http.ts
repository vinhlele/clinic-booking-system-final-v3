import axios from 'axios';

export const base: string | undefined = import.meta.env.VITE_API_URL;

// Debug: Log base URL để kiểm tra
console.log('API Base URL:', base);

export const http = axios.create({
  baseURL: base,
  withCredentials: false,
  headers: { 'Content-Type': 'application/json' },
});

interface AxiosErrorWithResponse extends Error {
  response?: unknown;
  status?: number;
}

http.interceptors.response.use(
  (res) => res,
  (err: unknown) => {
    const axiosError = err as { 
      config?: { responseType?: string };
      response?: { 
        data?: any; 
        status?: number;
      }; 
      message?: string;
    };
    
    // Skip error transformation for blob responses - let caller handle it
    if (axiosError?.config?.responseType === 'blob') {
      return Promise.reject(err);
    }
    
    // Extract error message từ nhiều định dạng response khác nhau
    let message = 'Đã có lỗi xảy ra';
    const status = axiosError?.response?.status;
    
    if (axiosError?.response?.data) {
      const data = axiosError.response.data;
      
      // Trường hợp 1: Response là string
      if (typeof data === 'string' && data.trim()) {
        // Chỉ thay thế message authentication khi thực sự là lỗi 401/403
        if ((status === 401 || status === 403) && data.includes('Full authentication is required')) {
          message = status === 401 
            ? 'Bạn cần đăng nhập để thực hiện thao tác này'
            : 'Bạn không có quyền thực hiện thao tác này';
        } else {
          // Giữ nguyên message từ backend cho tất cả các lỗi khác
          message = data;
        }
      }
      // Trường hợp 2: Response là object
      else if (typeof data === 'object' && data !== null) {
        // Ưu tiên 1: ApiResponse format: { message: "...", data: ... }
        if (typeof data.message === 'string' && data.message.trim()) {
          // Chỉ thay thế message authentication khi thực sự là lỗi 401/403
          if ((status === 401 || status === 403) && data.message.includes('Full authentication is required')) {
            // Nếu có error code, sử dụng error code để tạo message thân thiện
            if (typeof data.error === 'string' && data.error.trim()) {
              const errorCode = data.error;
              if (errorCode === 'unauthorized') {
                message = 'Bạn cần đăng nhập để thực hiện thao tác này';
              } else if (errorCode === 'forbidden') {
                message = 'Bạn không có quyền thực hiện thao tác này';
              } else {
                // Nếu có error code khác, vẫn ưu tiên message từ backend
                message = data.message;
              }
            } else {
              // Fallback về status code chỉ khi là lỗi authentication
              if (status === 401) {
                message = 'Bạn cần đăng nhập để thực hiện thao tác này';
              } else if (status === 403) {
                message = 'Bạn không có quyền thực hiện thao tác này';
              } else {
                // Giữ nguyên message từ backend
                message = data.message;
              }
            }
          } else {
            // Message hợp lệ từ backend (không phải authentication error), sử dụng trực tiếp
            message = data.message;
          }
        }
        // Ưu tiên 2: Spring Security format: { error: "...", message: "..." }
        else if (typeof data.error === 'string' && data.error.trim()) {
          const errorCode = data.error;
          // Chỉ thay thế khi thực sự là lỗi authentication
          if (errorCode === 'unauthorized' && (status === 401 || status === undefined)) {
            message = 'Bạn cần đăng nhập để thực hiện thao tác này';
          } else if (errorCode === 'forbidden' && (status === 403 || status === undefined)) {
            message = 'Bạn không có quyền thực hiện thao tác này';
          } else {
            // Nếu có message từ backend, ưu tiên message đó
            if (typeof data.message === 'string' && data.message.trim()) {
              message = data.message;
            } else {
              message = errorCode;
            }
          }
        }
      }
    }
    
    // Fallback: Chỉ tạo message mặc định khi không có message từ backend
    // VÀ chỉ áp dụng cho các status code cụ thể
    if (message === 'Đã có lỗi xảy ra') {
      if (status === 401) {
        message = 'Bạn cần đăng nhập để thực hiện thao tác này';
      } else if (status === 403) {
        message = 'Bạn không có quyền thực hiện thao tác này';
      } else if (status === 404) {
        message = 'Không tìm thấy tài nguyên';
      } else if (status === 500) {
        message = 'Lỗi máy chủ. Vui lòng thử lại sau';
      } else if (status) {
        message = `Lỗi ${status}. Vui lòng thử lại`;
      }
    }
    
    // Create error object with status code for better error handling
    const error: AxiosErrorWithResponse = new Error(message);
    error.response = axiosError?.response;
    error.status = axiosError?.response?.status;
    return Promise.reject(error);
  }
);

  http.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});