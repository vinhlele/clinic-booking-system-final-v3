import { NavLink, Link } from 'react-router-dom';
import NavDropdown from 'react-bootstrap/NavDropdown';
import logo from '../../assets/logo.png';
import '../../styles/header.css';
import { useAuth } from '../../hooks/useAuth';


export default function Header(){
  const headerClass = 'header';
  const { user, userType, isAuthenticated, logout } = useAuth();

  const linkClass = ({isActive}:{isActive:boolean}) =>
    `navlink ${isActive ? 'active' : ''}`;

  // const fetchSpecialties = async () => {
  //   const res = await fetch('/api/specialties'); // trả về [{id,name,slug}]
  //   if (!res.ok) return [];
  //   return await res.json();
  // };
  // const fetchServices = async () => {
  //   const res = await fetch('/api/services'); // trả về [{id,name,slug}]
  //   if (!res.ok) return [];
  //   return await res.json();
  // };

  return (
    <header className={headerClass} role="banner">
      <div className="header-inner">
        <Link to="/" className="logo-box" aria-label="Trang chủ">
          <img src={logo} alt="Clinic Logo"/>
        </Link>

        <nav className="nav" aria-label="Chính">
          <NavLink to="/" end className={linkClass}>Trang chủ</NavLink>
          <NavDropdown title="Chuyên khoa" id="specialty-dropdown">
              <NavDropdown.Item href="/specialties/action3.1">Nội Tổng quát</NavDropdown.Item>
              <NavDropdown.Item href="/specialties/action3.2">Hô hấp - Tim mạch</NavDropdown.Item>
              <NavDropdown.Item href="/specialties/action3.3">Xét nghiệm</NavDropdown.Item>
              <NavDropdown.Item href="/specialties/action3.4">Chẩn đoán hình ảnh</NavDropdown.Item>
              <NavDropdown.Item href="/specialties/action3.4">Mắt – Tai mũi họng</NavDropdown.Item>
            </NavDropdown>

          <NavLink to="/doctors" end className={linkClass}>Bác sĩ</NavLink>
            {/* <NavDropdown label="Dịch vụ" fetcher={fetchServices} /> */}
          <NavDropdown title="Dịch vụ" id="services-dropdown">
              <NavDropdown.Item href="/">Nội Tổng quát</NavDropdown.Item>
              <NavDropdown.Item href="#action/3.2">Hô hấp - Tim mạch</NavDropdown.Item>
              <NavDropdown.Item href="#action/3.3">Xét nghiệm</NavDropdown.Item>
              <NavDropdown.Item href="#action/3.4">Chẩn đoán hình ảnh</NavDropdown.Item>
              <NavDropdown.Item href="#action/3.4">Mắt – Tai mũi họng</NavDropdown.Item>
            </NavDropdown>

          <NavLink to="/about" end className={linkClass}>Giới thiệu</NavLink>
        </nav>

        <div className="login-wrap">
          {!isAuthenticated || userType === 'Guest' ? (
            <>
              <NavLink to="/appointment" className="btn login">Đặt lịch khám</NavLink>
              <NavLink to="/login" className="btn login login--ghost">Đăng nhập</NavLink>
            </>
          ) : (
            <>
            <NavLink to="/appointment" className="btn login">Đặt lịch khám</NavLink>
            <NavDropdown className="btn login login--ghost" title={user?.fullName || 'User'} id="user-dropdown">
              <NavDropdown.Item as={Link} to="/users/me">Xem thông tin</NavDropdown.Item>
              <NavDropdown.Item as={Link} to="/vouchers">Xem voucher</NavDropdown.Item>
              <NavDropdown.Divider />
              <NavDropdown.Item onClick={() => { logout(); }}>Đăng xuất</NavDropdown.Item>
            </NavDropdown>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
