import { Outlet } from "react-router-dom";
import DoctorSidebar from "./DoctorSidebar";
import AdminTopbar from "../adminlayouts/AdminTopbar";
import { Container } from "react-bootstrap";
import WebSocketNotification from "../../websocket/WebSocketNotification";
import "../../../styles/layouts.css";

export default function DoctorLayout() {
  const userName = JSON.parse(localStorage.getItem("user") || "{}").fullName || "Doctor";
  const userId = JSON.parse(localStorage.getItem("user") || "{}").id || null;
  
  const onLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  return (
    <div className="admin-wrap admin-theme">
      {/* WebSocket Notification Component - hoạt động trên tất cả các trang trong Doctor layout */}
      <WebSocketNotification 
        userId={userId}
        topic="/topic/doctor/{userId}"
        userType="doctor"
      />
      
      <DoctorSidebar />
      <main className="admin-main">
        <AdminTopbar userName={userName} onLogout={onLogout} />
        <div className="admin-body">
          <Container fluid>
            <Outlet />
          </Container>
        </div>
      </main>
    </div>
  );
}


