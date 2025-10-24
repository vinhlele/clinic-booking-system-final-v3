import { useAuth } from '../../hooks/useAuth';

export default function Profile() {
  const { user } = useAuth();
  if (!user) return <div>Không tìm thấy thông tin người dùng.</div>;

  return (
    <section style={{padding:'24px'}}>
      <h1>Thông tin của tôi</h1>
      <div><b>Họ tên:</b> {user.fullName}</div>
      <div><b>Email:</b> {user.email}</div>
      <div><b>SĐT:</b> {user.phoneNumber}</div>
    </section>
  );
}
