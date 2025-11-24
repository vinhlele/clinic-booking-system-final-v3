import { Nav } from "react-bootstrap";
import { NavLink } from "react-router-dom";
import "../../../styles/layouts.css";
import logo from '../../../assets/logo.png';

const Icon = {
  overview: (<svg width="18" height="18" viewBox="0 0 24 24"><path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" fill="currentColor"/></svg>),
  calendar: (<svg width="18" height="18" viewBox="0 0 24 24"><path d="M7 10h5v5H7z" fill="currentColor"/><path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 00-2 2v12a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2zm0 14H5V9h14v9z" fill="currentColor"/></svg>),
  users: (<svg width="18" height="18" viewBox="0 0 24 24"><path d="M16 11a3 3 0 100-6 3 3 0 000 6zM8 11a3 3 0 100-6 3 3 0 000 6zm0 2c-2.67 0-8 1.34-8 4v3h16v-3c0-2.66-5.33-4-8-4zm8 0c-.33 0-.68.02-1.03.06C16.83 14.13 18 15.35 18 17v3h6v-3c0-2.66-5.33-4-8-4z" fill="currentColor"/></svg>),
  group: (<svg width="18" height="18" viewBox="0 0 24 24"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" fill="currentColor"/></svg>),
  statistics: (
    <svg width="18" height="18" viewBox="0 0 24 24"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z" fill="currentColor"/></svg>
  ),
};

export default function DoctorSidebar() {
  return (
    <aside className="admin-sidebar">
      <div className="brand">
        <img src={logo} alt="Clinic Booking" />
        <span>Clinic Booking</span>
      </div>
      <div>
        <Nav className="menu">
          <Nav.Link as={NavLink} to="/doctor/dashboard" end className="item">
            <span className="icon">{Icon.overview}</span>
            Overview
          </Nav.Link>
          <Nav.Link as={NavLink} to="/doctor/appointments" className="item">
            <span className="icon">{Icon.calendar}</span>
            Appointment
          </Nav.Link>
          <Nav.Link as={NavLink} to="/doctor/patients" className="item">
            <span className="icon">{Icon.users}</span>
            Patient
          </Nav.Link>
          <Nav.Link as={NavLink} to="/doctor/shifts" className="item">
            <span className="icon">{Icon.calendar}</span>
            Shift
          </Nav.Link>
          <Nav.Link as={NavLink} to="/doctor/group-health" className="item">
            <span className="icon">{Icon.group}</span>
            Group Health
          </Nav.Link>
          <Nav.Link as={NavLink} to="/doctor/statistics" className="item">
            <span className="icon">{Icon.statistics}</span>
            Thống kê
          </Nav.Link>
        </Nav>
      </div>
    </aside>
  );
}


