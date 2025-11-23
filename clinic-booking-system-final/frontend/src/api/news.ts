import { http } from './http';

export interface News {
  id: number;
  title: string;
  content?: string;
  category?: string;
  status?: string; // DRAFT / PUBLISHED / ARCHIVED
  author?: string;
  publishedAt?: string;
  imageUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface NewsRequest {
  title: string;
  content?: string;
  category?: string;
  status?: string;
  author?: string;
  publishedAt?: string;
  imageUrl?: string;
}

export interface NewsPageResponse {
  content: News[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface NewsQueryParams {
  keyword?: string;
  status?: string;
  category?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  size?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

/**
 * Lấy danh sách news với pagination, search, filter
 */
export async function fetchNews(params: NewsQueryParams = {}): Promise<NewsPageResponse> {
  const queryParams = new URLSearchParams();
  
  if (params.keyword) queryParams.append('keyword', params.keyword);
  if (params.status) queryParams.append('status', params.status);
  if (params.category) queryParams.append('category', params.category);
  if (params.fromDate) queryParams.append('fromDate', params.fromDate);
  if (params.toDate) queryParams.append('toDate', params.toDate);
  if (params.page !== undefined) queryParams.append('page', String(params.page));
  if (params.size !== undefined) queryParams.append('size', String(params.size));
  if (params.sortBy) queryParams.append('sortBy', params.sortBy);
  if (params.sortDir) queryParams.append('sortDir', params.sortDir);

  const res = await http.get(`/api/news?${queryParams.toString()}`);
  return res.data;
}

/**
 * Lấy chi tiết news theo ID
 */
export async function fetchNewsById(id: number): Promise<News> {
  const res = await http.get(`/api/news/${id}`);
  return res.data;
}

/**
 * Tạo news mới
 */
export async function createNews(data: NewsRequest): Promise<News> {
  const res = await http.post('/api/news', data);
  return res.data;
}

/**
 * Cập nhật news
 */
export async function updateNews(id: number, data: NewsRequest): Promise<News> {
  const res = await http.put(`/api/news/${id}`, data);
  return res.data;
}

/**
 * Xóa news
 */
export async function deleteNews(id: number): Promise<void> {
  await http.delete(`/api/news/${id}`);
}

/**
 * Xóa tất cả news (Admin only)
 */
export async function deleteAllNews(): Promise<{ message: string; deletedCount: number }> {
  const res = await http.delete('/api/news/all');
  return res.data;
}

/**
 * Upload ảnh lên Cloudinary
 */
export async function uploadNewsImage(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  
  const res = await http.post('/api/news/upload-image', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  
  return res.data.imageUrl;
}

/**
 * Tạo news với file (multipart)
 */
export async function createNewsWithFile(
  data: NewsRequest & { file: File }
): Promise<News> {
  const formData = new FormData();
  formData.append('title', data.title);
  if (data.content) formData.append('content', data.content);
  if (data.category) formData.append('category', data.category);
  if (data.status) formData.append('status', data.status);
  if (data.author) formData.append('author', data.author);
  if (data.publishedAt) formData.append('publishedAt', data.publishedAt);
  formData.append('file', data.file);

  const res = await http.post('/api/news/create-with-file', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  
  return res.data;
}

