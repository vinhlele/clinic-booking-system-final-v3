import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Spinner, Button } from "react-bootstrap";
import { Link, useSearchParams } from "react-router-dom";
import { statusLabel, type UiStatus } from "../../components/appointment/AppointmentStatus";
import { fetchMyUpcomingAppointments, type Appointment, checkinAppointment } from "../../api/appointment";
import { http } from "../../api/http";

type GroupedAppointments = Record<UiStatus, Appointment[]>;
type ChipTone = "blue" | "green" | "purple" | "red";

const statusOrder: UiStatus[] = ["PENDING_CONFIRM", "CONFIRMED", "CHECK_IN"];

const STATUS_META: Partial<
  Record<
    UiStatus,
    {
      title: string;
      description?: string;
      tone: ChipTone;
      badge?: string;
      defaultReason?: string;
    }
  >
> = {
  PENDING_CONFIRM: {
    title: "Chờ xác nhận",
    description: "Lịch hẹn đang đợi phòng khám phê duyệt.",
    tone: "blue",
    badge: "Pending confirmation",
    defaultReason: "Khám định kỳ",
  },
  CONFIRMED: {
    title: "Đã xác nhận",
    description: "Phòng khám đã xác nhận thời gian khám.",
    tone: "green",
    badge: "Confirmed",
    defaultReason: "Lịch khám đã xác nhận",
  },
  CHECK_IN: {
    title: "Đã check-in",
    description: "Bạn đã xác nhận có mặt tại phòng khám.",
    tone: "purple",
    badge: "Checked in",
    defaultReason: "Đang chờ khám",
  },
};

export default function PatientAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processingPayment, setProcessingPayment] = useState<string | null>(null);
  const [joiningMeeting, setJoiningMeeting] = useState<number | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const loadAppointments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchMyUpcomingAppointments();
      if (res.ok && res.data) {
        setAppointments(res.data);
        setError(null);
      } else {
        setError(res.error || "Không thể tải danh sách lịch hẹn");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể tải danh sách lịch hẹn";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  // Xử lý thông báo thanh toán thất bại từ PaymentResult
  useEffect(() => {
    const paymentFailed = searchParams.get('paymentFailed');
    const appointmentNo = searchParams.get('appointmentNo');
    const paymentMessage = searchParams.get('message');

    if (paymentFailed === 'true') {
      const baseMessage = paymentMessage 
        ? decodeURIComponent(paymentMessage)
        : appointmentNo 
          ? `Thanh toán thất bại cho lịch hẹn ${appointmentNo}.`
          : 'Thanh toán thất bại.';
      const fullMessage = `${baseMessage} Vui lòng nhấn nút "Thanh toán ngay" bên dưới để thanh toán lại.`;
      setError(fullMessage);
      
      // Xóa query params sau khi hiển thị thông báo
      searchParams.delete('paymentFailed');
      searchParams.delete('appointmentNo');
      searchParams.delete('message');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const grouped: GroupedAppointments = useMemo(() => {
    return appointments.reduce<GroupedAppointments>((acc, item) => {
      const key = item.status;
      if (!acc[key]) acc[key] = [];
      acc[key].push(item);
      return acc;
    }, {} as GroupedAppointments);
  }, [appointments]);

  const formatStatusInfo = (status: UiStatus) => {
    const meta = STATUS_META[status];
    if (meta) {
      return {
        title: meta.title,
        description: meta.description,
        tone: meta.tone,
        badge: meta.badge ?? statusLabel[status],
        defaultReason: meta.defaultReason,
      };
    }
    return {
      title: statusLabel[status],
      description: undefined,
      tone: "blue" as ChipTone,
      badge: statusLabel[status],
      defaultReason: undefined,
    };
  };

  const getPatientsLabel = (appointment: Appointment) => {
    if (appointment.patients?.length) {
      return appointment.patients.map((p) => p.fullName || "").filter(Boolean).join(", ");
    }
    return appointment.patientName || "—";
  };

  const formatDate = (value?: string) => {
    if (!value) return "—";
    try {
      return new Date(value).toLocaleDateString("vi-VN");
    } catch (err) {
      return value;
    }
  };

  const formatTime = (value?: string) => {
    if (!value) return "—";
    if (value.length > 5) return value.slice(0, 5);
    return value;
  };

  const handlePayNow = async (appointmentNo: string) => {
    try {
      setProcessingPayment(appointmentNo);
      const paymentRes = await http.get(`/payment/create`, {
        params: {
          appointmentNo: appointmentNo,
        },
      });

      const paymentUrl = paymentRes.data?.paymentUrl;
      if (!paymentUrl) {
        throw new Error("Không nhận được URL thanh toán từ server");
      }

      // Redirect đến VNPay
      window.location.href = paymentUrl;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể tạo link thanh toán. Vui lòng thử lại.";
      setError(message);
      setProcessingPayment(null);
    }
  };

  const handleJoinMeeting = async (appointmentId: number, meetingUrl?: string) => {
    if (!meetingUrl || !appointmentId) return;
    
    setJoiningMeeting(appointmentId);
    setError(null);
    try {
      // Check-in appointment (chuyển status thành CHECKED_IN)
      const res = await checkinAppointment(appointmentId);
      if (res.ok) {
        // Reload appointments để cập nhật status
        await loadAppointments();
        // Mở meeting URL trong cửa sổ mới
        window.open(meetingUrl, '_blank', 'noopener,noreferrer');
      } else {
        setError(res.error || "Không thể tham gia cuộc họp. Vui lòng thử lại.");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể tham gia cuộc họp. Vui lòng thử lại.";
      setError(message);
    } finally {
      setJoiningMeeting(null);
    }
  };

  return (
    <div className="patient-page">
      <header className="patient-header">
        <div className="d-flex justify-content-between align-items-start flex-wrap gap-3">
          <div>
            <h1>Lịch hẹn của tôi</h1>
            <p>Theo dõi các cuộc hẹn sắp tới và chuẩn bị cho buổi khám.</p>
          </div>
          <Link to="/appointment" className="btn btn-primary">
            Đặt lịch khám mới
          </Link>
        </div>
        {error && !loading && (
          <Alert variant="danger" className="mt-3" onClose={() => setError(null)} dismissible>
            {error}
          </Alert>
        )}
      </header>

      <section className="patient-body">
        {loading ? (
          <div className="patient-card">
            <div className="patient-loading">
              <Spinner animation="border" size="sm" />
              Đang tải lịch hẹn...
            </div>
          </div>
        ) : appointments.length === 0 ? (
          <div className="patient-card">
            <div className="patient-placeholder">
              <strong>Chưa có lịch hẹn nào.</strong>
              Bạn có thể đặt lịch khám mới để bắt đầu quản lý lịch trình.
            </div>
          </div>
        ) : (
          statusOrder.map((status) => {
            const list = grouped[status] ?? [];
            if (!list.length) return null;
            const info = formatStatusInfo(status);
            return (
              <div key={status} className="patient-card">
                <div className="patient-card__header">
                  <div>
                    <h2 className="patient-card__title mb-0">{info.title}</h2>
                    {info.description && <p className="patient-card__subtitle">{info.description}</p>}
                  </div>
                  <div className={`patient-status-chip tone-${info.tone}`}>
                    <span className="patient-status-chip__dot" />
                    {info.badge}
                  </div>
                </div>
                <div className="patient-appointment-list">
                  {list.map((item) => (
                    <div key={item.id} className="patient-appointment-item">
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <div className="patient-appointment-title">
                          {item.reason?.trim() || info.defaultReason || "Khám định kỳ"}
                        </div>
                        {item.type && (
                          <span className={`badge ${item.type === "ONLINE" ? "bg-info" : "bg-secondary"}`}>
                            {item.type === "ONLINE" ? "Online" : "Offline"}
                          </span>
                        )}
                      </div>
                      <div className="patient-appointment-grid">
                        <div className="patient-appointment-field">
                          <span className="patient-appointment-label">Ngày</span>
                          <span className="patient-appointment-value">{formatDate(item.appointmentDate)}</span>
                        </div>
                        <div className="patient-appointment-field">
                          <span className="patient-appointment-label">Giờ</span>
                          <span className="patient-appointment-value">{formatTime(item.appointmentTime)}</span>
                        </div>
                        <div className="patient-appointment-field">
                          <span className="patient-appointment-label">Bác sĩ</span>
                          <span className="patient-appointment-value">{item.doctorName || "—"}</span>
                        </div>
                        <div className="patient-appointment-field">
                          <span className="patient-appointment-label">Bệnh nhân</span>
                          <span className="patient-appointment-value">{getPatientsLabel(item)}</span>
                        </div>
                        <div className="patient-appointment-field">
                          <span className="patient-appointment-label">Chuyên khoa</span>
                          <span className="patient-appointment-value">{item.specialtyName || "—"}</span>
                        </div>
                        {/* Hiển thị join code và button cho appointment ONLINE */}
                        {item.type === "ONLINE" && item.status === "CONFIRMED" && item.joinCode && (
                          <div className="patient-appointment-field">
                            <span className="patient-appointment-label">Mã tham gia</span>
                            <span className="patient-appointment-value">
                              <code style={{ background: '#f0f0f0', padding: '4px 8px', borderRadius: '4px' }}>
                                {item.joinCode}
                              </code>
                            </span>
                          </div>
                        )}
                      </div>
                      {/* Action buttons cho appointment ONLINE */}
                      {item.type === "ONLINE" && (
                        <div className="mt-3 d-flex gap-2">
                          {item.status === "PENDING_CONFIRM" && item.appointmentNo && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handlePayNow(item.appointmentNo!)}
                              disabled={processingPayment === item.appointmentNo}
                            >
                              {processingPayment === item.appointmentNo ? (
                                <>
                                  <Spinner animation="border" size="sm" className="me-2" />
                                  Đang xử lý...
                                </>
                              ) : (
                                "Thanh toán ngay"
                              )}
                            </Button>
                          )}
                          {item.status === "CONFIRMED" && item.meetingUrl && (
                            <Button
                              variant="success"
                              size="sm"
                              onClick={() => handleJoinMeeting(item.id, item.meetingUrl)}
                              disabled={joiningMeeting === item.id}
                            >
                              {joiningMeeting === item.id ? (
                                <>
                                  <Spinner animation="border" size="sm" className="me-2" />
                                  Đang xử lý...
                                </>
                              ) : (
                                "Tham gia cuộc họp"
                              )}
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

