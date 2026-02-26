export function getErrorMessage(err: unknown): string {
  // Nếu là Error object, lấy message (đã được xử lý bởi http interceptor)
  if (err instanceof Error && err.message) {
    // Message đã được xử lý bởi http interceptor, sử dụng trực tiếp
    return err.message;
  }
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return 'Đã có lỗi xảy ra';
  }
}
