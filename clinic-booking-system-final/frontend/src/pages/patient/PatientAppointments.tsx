import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Spinner, Button, Card, Row, Col } from "react-bootstrap";
import { Link, useSearchParams } from "react-router-dom";
import { statusLabel, type UiStatus } from "../../components/appointment/AppointmentStatus";
import { fetchMyUpcomingAppointments, type Appointment, checkinAppointment, cancelAppointment } from "../../api/appointment";
import { http } from "../../api/http";
import Swal from "sweetalert2";
import Paging from "../../components/common/Paging";

type ChipTone = "blue" | "green" | "purple" | "red";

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
  const [cancelingAppointment, setCancelingAppointment] = useState<number | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [currentPages, setCurrentPages] = useState<Partial<Record<UiStatus, number>>>({});
  const itemsPerPage = 9; // 3 rows x 3 columns = 9 items per page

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

  // Group appointments by status và sort
  const groupedAppointments = useMemo(() => {
    const grouped: Record<UiStatus, Appointment[]> = {} as Record<UiStatus, Appointment[]>;
    
    appointments.forEach((item) => {
      if (!grouped[item.status]) {
        grouped[item.status] = [];
      }
      grouped[item.status].push(item);
    });

    // Sort mỗi group theo date và time
    Object.keys(grouped).forEach((status) => {
      grouped[status as UiStatus].sort((a, b) => {
        if (a.appointmentDate && b.appointmentDate) {
          const dateCompare = a.appointmentDate.localeCompare(b.appointmentDate);
          if (dateCompare !== 0) return dateCompare;
          if (a.appointmentTime && b.appointmentTime) {
            return a.appointmentTime.localeCompare(b.appointmentTime);
          }
        }
        return 0;
      });
    });

    return grouped;
  }, [appointments]);

  // Thứ tự hiển thị status
  const statusOrder: UiStatus[] = ["CONFIRMED", "PENDING_CONFIRM", "CHECK_IN"];

  // Pagination cho mỗi status group
  const getPaginatedAppointments = (appointmentList: Appointment[], page: number, pageSize: number) => {
    const totalPages = Math.ceil(appointmentList.length / pageSize);
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return {
      items: appointmentList.slice(startIndex, endIndex),
      totalPages,
      currentPage: page,
    };
  };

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

  // Kiểm tra xem appointment có thể hủy không
  const canCancelAppointment = (appointment: Appointment): boolean => {
    // Chỉ cho phép hủy các appointment có status PENDING_CONFIRM hoặc CONFIRMED
    if (appointment.status !== "PENDING_CONFIRM" && appointment.status !== "CONFIRMED") {
      return false;
    }

    // Kiểm tra xem còn > 48h trước giờ hẹn không
    if (appointment.appointmentDate && appointment.appointmentTime) {
      try {
        const appointmentDateTime = new Date(`${appointment.appointmentDate}T${appointment.appointmentTime}`);
        const now = new Date();
        const hoursUntilAppt = (appointmentDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);
        
        if (hoursUntilAppt < 48) {
          return false;
        }
      } catch (err) {
        // Nếu không parse được date/time, không cho hủy
        return false;
      }
    }

    return true;
  };

  const handleCancelAppointment = async (appointment: Appointment) => {
    // Confirmation dialog với cảnh báo rõ ràng
    const result = await Swal.fire({
      title: '⚠️ Cảnh báo: Hủy lịch hẹn',
      html: `
        <div class="text-start">
          <p class="mb-3"><strong>Bạn có chắc chắn muốn hủy lịch hẹn này?</strong></p>
          <div class="border rounded p-3 mb-3 bg-light">
            <p class="mb-1"><strong>Ngày:</strong> ${formatDate(appointment.appointmentDate)}</p>
            <p class="mb-1"><strong>Giờ:</strong> ${formatTime(appointment.appointmentTime)}</p>
            <p class="mb-0"><strong>Bác sĩ:</strong> ${appointment.doctorName || "—"}</p>
          </div>
          <div class="alert alert-warning mb-0" style="font-size: 0.9rem;">
            <strong>⚠️ Lưu ý quan trọng:</strong>
            <ul class="mb-0 mt-2" style="padding-left: 1.2rem;">
              <li>Bạn chỉ có thể hủy lịch hẹn trước <strong>48 giờ</strong> so với giờ hẹn.</li>
              <li>Nếu hủy quá <strong>3 lần</strong>, tài khoản của bạn sẽ bị <strong>khóa vĩnh viễn</strong>.</li>
              <li>Vui lòng cân nhắc kỹ trước khi hủy lịch hẹn.</li>
            </ul>
          </div>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Có, tôi chắc chắn muốn hủy',
      cancelButtonText: 'Không, giữ lại lịch hẹn',
      reverseButtons: true,
      width: '600px',
    });

    if (!result.isConfirmed) {
      return;
    }

    setCancelingAppointment(appointment.id);
    setError(null);

    try {
      // Patient tự hủy: gán PATIENT_SELF
      const res = await cancelAppointment(appointment.id, "PATIENT_SELF");
      if (res.ok) {
        await Swal.fire({
          title: 'Đã hủy lịch hẹn',
          text: 'Lịch hẹn của bạn đã được hủy thành công.',
          icon: 'success',
          confirmButtonText: 'OK',
        });
        // Reload appointments
        await loadAppointments();
      } else {
        // Parse error message từ backend
        let errorMessage = res.error || "Không thể hủy lịch hẹn. Vui lòng thử lại.";
        
        // Xử lý các error messages cụ thể
        if (errorMessage.includes("48 hours")) {
          errorMessage = "Không thể hủy lịch hẹn trong vòng 48 giờ trước giờ hẹn. Vui lòng liên hệ phòng khám để được hỗ trợ.";
        } else if (errorMessage.includes("Completed")) {
          errorMessage = "Không thể hủy lịch hẹn đã hoàn thành.";
        }

        await Swal.fire({
          title: 'Không thể hủy lịch hẹn',
          text: errorMessage,
          icon: 'error',
          confirmButtonText: 'OK',
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể hủy lịch hẹn. Vui lòng thử lại.";
      await Swal.fire({
        title: 'Lỗi',
        text: message,
        icon: 'error',
        confirmButtonText: 'OK',
      });
    } finally {
      setCancelingAppointment(null);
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
            const statusAppointments = groupedAppointments[status] || [];
            if (statusAppointments.length === 0) return null;

            const info = formatStatusInfo(status);
            const currentPage = currentPages[status] || 1;
            const { items: paginatedItems, totalPages } = getPaginatedAppointments(
              statusAppointments,
              currentPage,
              itemsPerPage
            );

            return (
              <Card key={status} className="patient-card mb-4">
                <Card.Header 
                  className="d-flex justify-content-between align-items-center"
                  style={{
                    backgroundColor: info.tone === 'blue' ? '#e7f1ff' : 
                                   info.tone === 'green' ? '#d1e7dd' : 
                                   '#e2d9f3',
                    borderBottom: `3px solid ${
                      info.tone === 'blue' ? '#0d6efd' : 
                      info.tone === 'green' ? '#198754' : 
                      '#6f42c1'
                    }`
                  }}
                >
                  <div>
                    <h5 className="mb-1 fw-bold">{info.title}</h5>
                    {info.description && (
                      <small className="text-muted">{info.description}</small>
                    )}
                  </div>
                  <span className={`badge bg-${info.tone === 'blue' ? 'primary' : info.tone === 'green' ? 'success' : 'info'}`}>
                    {info.badge} ({statusAppointments.length})
                  </span>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    {paginatedItems.map((item) => (
                      <Col key={item.id} xs={12} sm={6} lg={4}>
                        <Card 
                          className="h-100 shadow-sm appointment-card" 
                          style={{ 
                            borderLeft: `4px solid ${
                              info.tone === 'blue' ? '#0d6efd' : 
                              info.tone === 'green' ? '#198754' : 
                              '#6f42c1'
                            }`
                          }}
                        >
                          <Card.Body className="d-flex flex-column p-3">
                            {/* Header: Type badge */}
                            {item.type && (
                              <div className="mb-2">
                                <span className={`badge ${item.type === "ONLINE" ? "bg-info" : "bg-secondary"}`} style={{ fontSize: '0.7rem' }}>
                                  {item.type === "ONLINE" ? "Online" : "Offline"}
                                </span>
                              </div>
                            )}

                            {/* Title */}
                            <h6 className="mb-2 fw-bold" style={{ fontSize: '0.95rem', lineHeight: '1.3' }}>
                              {item.reason?.trim() || info.defaultReason || "Khám định kỳ"}
                            </h6>

                            {/* Info Grid - Compact */}
                            <div className="mb-2 flex-grow-1" style={{ fontSize: '0.85rem' }}>
                              <div className="d-flex justify-content-between mb-1">
                                <span className="text-muted">Ngày:</span>
                                <strong>{formatDate(item.appointmentDate)}</strong>
                              </div>
                              <div className="d-flex justify-content-between mb-1">
                                <span className="text-muted">Giờ:</span>
                                <strong>{formatTime(item.appointmentTime)}</strong>
                              </div>
                              <div className="d-flex justify-content-between mb-1">
                                <span className="text-muted">Bác sĩ:</span>
                                <strong className="text-end" style={{ maxWidth: '60%' }}>{item.doctorName || "—"}</strong>
                              </div>
                              {item.specialtyName && (
                                <div className="d-flex justify-content-between mb-1">
                                  <span className="text-muted">Chuyên khoa:</span>
                                  <strong className="text-end" style={{ maxWidth: '60%' }}>{item.specialtyName}</strong>
                                </div>
                              )}
                              {item.type === "ONLINE" && item.status === "CONFIRMED" && item.joinCode && (
                                <div className="mt-2 pt-2 border-top">
                                  <small className="text-muted d-block mb-1">Mã tham gia:</small>
                                  <code style={{ 
                                    background: '#f0f0f0', 
                                    padding: '3px 6px', 
                                    borderRadius: '4px', 
                                    fontSize: '0.8rem',
                                    display: 'block',
                                    textAlign: 'center',
                                    fontWeight: 'bold'
                                  }}>
                                    {item.joinCode}
                                  </code>
                                </div>
                              )}
                            </div>

                            {/* Action buttons - Compact */}
                            <div className="d-flex gap-1 flex-wrap mt-auto pt-2 border-top">
                              {item.type === "ONLINE" && item.status === "PENDING_CONFIRM" && item.appointmentNo && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => handlePayNow(item.appointmentNo!)}
                                  disabled={processingPayment === item.appointmentNo}
                                  className="flex-grow-1"
                                  style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                                >
                                  {processingPayment === item.appointmentNo ? (
                                    <>
                                      <Spinner animation="border" size="sm" className="me-1" style={{ width: '0.8rem', height: '0.8rem' }} />
                                      <span>Đang xử lý...</span>
                                    </>
                                  ) : (
                                    "Thanh toán"
                                  )}
                                </Button>
                              )}
                              {item.type === "ONLINE" && item.status === "CONFIRMED" && item.meetingUrl && (
                                <Button
                                  variant="success"
                                  size="sm"
                                  onClick={() => handleJoinMeeting(item.id, item.meetingUrl)}
                                  disabled={joiningMeeting === item.id}
                                  className="flex-grow-1"
                                  style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                                >
                                  {joiningMeeting === item.id ? (
                                    <>
                                      <Spinner animation="border" size="sm" className="me-1" style={{ width: '0.8rem', height: '0.8rem' }} />
                                      <span>Đang xử lý...</span>
                                    </>
                                  ) : (
                                    "Tham gia"
                                  )}
                                </Button>
                              )}
                              {canCancelAppointment(item) && (
                                <Button
                                  variant="outline-danger"
                                  size="sm"
                                  onClick={() => handleCancelAppointment(item)}
                                  disabled={cancelingAppointment === item.id}
                                  className="flex-grow-1"
                                  style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                                >
                                  {cancelingAppointment === item.id ? (
                                    <>
                                      <Spinner animation="border" size="sm" className="me-1" style={{ width: '0.8rem', height: '0.8rem' }} />
                                      <span>Đang xử lý...</span>
                                    </>
                                  ) : (
                                    "Hủy"
                                  )}
                                </Button>
                              )}
                            </div>
                          </Card.Body>
                        </Card>
                      </Col>
                    ))}
                  </Row>

                  {/* Pagination cho từng status group */}
                  {totalPages > 1 && (
                    <div className="mt-3">
                      <Paging
                        total={statusAppointments.length}
                        page={currentPage}
                        pageSize={itemsPerPage}
                        onChange={(page) => {
                          setCurrentPages((prev) => ({
                            ...prev,
                            [status]: page,
                          }));
                        }}
                      />
                    </div>
                  )}
                </Card.Body>
              </Card>
            );
          })
        )}
      </section>
    </div>
  );
}

