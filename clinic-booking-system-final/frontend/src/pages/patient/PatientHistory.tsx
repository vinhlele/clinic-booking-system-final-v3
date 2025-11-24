import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Button, Modal, Spinner, Card, Row, Col } from "react-bootstrap";
import { statusLabel, type UiStatus } from "../../components/appointment/AppointmentStatus";
import { fetchMyHistoryAppointments, type Appointment } from "../../api/appointment";
import { getPrescriptionsByAppointment, type Prescription } from "../../api/prescription";
import Paging from "../../components/common/Paging";

const historyStatusOrder: UiStatus[] = ["COMPLETED", "CANCELLED", "NO_SHOW", "EXPIRED"];
type ChipTone = "blue" | "green" | "purple" | "red";

const HISTORY_STATUS_META: Partial<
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
  COMPLETED: {
    title: "Đã hoàn thành",
    description: "Tổng hợp các lịch hẹn đã khám xong.",
    tone: "green",
    badge: "Completed",
    defaultReason: "Khám đã hoàn thành",
  },
  CANCELLED: {
    title: "Đã hủy",
    description: "Các lịch hẹn đã bị hủy.",
    tone: "red",
    badge: "Cancelled",
    defaultReason: "Lịch hẹn đã hủy",
  },
  NO_SHOW: {
    title: "Không đến",
    description: "Các lịch hẹn đã xác nhận nhưng bệnh nhân không đến.",
    tone: "purple",
    badge: "No Show",
    defaultReason: "Không đến khám",
  },
  EXPIRED: {
    title: "Hết hạn",
    description: "Các lịch hẹn đã hết hạn do chưa được xác nhận kịp thời.",
    tone: "blue",
    badge: "Expired",
    defaultReason: "Lịch hẹn hết hạn",
  },
};

export default function PatientHistory() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [detailAppointment, setDetailAppointment] = useState<Appointment | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [currentPages, setCurrentPages] = useState<Partial<Record<UiStatus, number>>>({});
  const itemsPerPage = 9; // 3 rows x 3 columns = 9 items per page

  const loadHistory = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchMyHistoryAppointments();
      if (res.ok && res.data) {
        setAppointments(res.data);
        setError(null);
      } else {
        setError(res.error || "Không thể tải lịch sử khám");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể tải lịch sử khám";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Group appointments by status và sort
  const groupedAppointments = useMemo(() => {
    const grouped: Record<UiStatus, Appointment[]> = {} as Record<UiStatus, Appointment[]>;
    
    appointments.forEach((item) => {
      if (!grouped[item.status]) {
        grouped[item.status] = [];
      }
      grouped[item.status].push(item);
    });

    // Sort mỗi group theo date và time (mới nhất trước)
    Object.keys(grouped).forEach((status) => {
      grouped[status as UiStatus].sort((a, b) => {
        if (a.appointmentDate && b.appointmentDate) {
          const dateCompare = b.appointmentDate.localeCompare(a.appointmentDate); // Reverse để mới nhất trước
          if (dateCompare !== 0) return dateCompare;
          if (a.appointmentTime && b.appointmentTime) {
            return b.appointmentTime.localeCompare(a.appointmentTime); // Reverse
          }
        }
        return 0;
      });
    });

    return grouped;
  }, [appointments]);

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
    const meta = HISTORY_STATUS_META[status];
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
      tone: "green" as ChipTone,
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

  const getPatientsLabel = (appointment: Appointment) => {
    if (appointment.patients?.length) {
      return appointment.patients
        .map((p) => `${p.fullName || "—"}${p.relationship ? ` (${p.relationship})` : ""}`)
        .join(", ");
    }
    return appointment.patientName || "—";
  };

  const openDetail = useCallback(
    async (appointment: Appointment) => {
      setDetailAppointment(appointment);
      setShowDetail(true);
      setDetailLoading(true);
      setDetailError(null);
      setPrescriptions([]);
      try {
        const res = await getPrescriptionsByAppointment(appointment.id);
        if (res.ok && res.data) {
          setPrescriptions(res.data);
        } else {
          setDetailError(res.error || "Không thể tải đơn thuốc.");
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Không thể tải đơn thuốc.";
        setDetailError(message);
      } finally {
        setDetailLoading(false);
      }
    },
    []
  );

  const closeDetail = () => {
    setShowDetail(false);
    setDetailAppointment(null);
    setDetailError(null);
    setPrescriptions([]);
  };

  return (
    <>
      <div className="patient-page">
        <header className="patient-header">
          <h1>Lịch sử khám</h1>
          <p>Tra cứu các lịch hẹn đã hoàn thành hoặc đã hủy.</p>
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
                Đang tải lịch sử khám...
              </div>
            </div>
          ) : appointments.length === 0 ? (
            <div className="patient-card">
              <div className="patient-placeholder">
                <strong>Chưa có lịch sử khám.</strong>
                Các lịch hẹn đã hoàn thành hoặc hủy sẽ hiển thị tại đây.
              </div>
            </div>
          ) : (
            historyStatusOrder.map((status) => {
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
                                     info.tone === 'red' ? '#f8d7da' :
                                     '#e2d9f3',
                      borderBottom: `3px solid ${
                        info.tone === 'blue' ? '#0d6efd' : 
                        info.tone === 'green' ? '#198754' : 
                        info.tone === 'red' ? '#dc3545' :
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
                    <span className={`badge bg-${info.tone === 'blue' ? 'primary' : info.tone === 'green' ? 'success' : info.tone === 'red' ? 'danger' : 'info'}`}>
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
                                info.tone === 'red' ? '#dc3545' :
                                '#6f42c1'
                              }`
                            }}
                          >
                            <Card.Body className="d-flex flex-column p-3">
                              {/* Title */}
                              <h6 className="mb-2 fw-bold" style={{ fontSize: '0.95rem', lineHeight: '1.3' }}>
                                {item.reason?.trim() || info.defaultReason || "Lịch hẹn"}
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
                                {item.patients?.length ? (
                                  <div className="mt-2 pt-2 border-top">
                                    <small className="text-muted d-block mb-1">Hồ sơ khám:</small>
                                    <small className="d-block">{getPatientsLabel(item)}</small>
                                  </div>
                                ) : null}
                              </div>

                              {/* Action button */}
                              <div className="mt-auto pt-2 border-top">
                                <Button 
                                  variant="outline-primary" 
                                  size="sm" 
                                  onClick={() => openDetail(item)}
                                  className="w-100"
                                  style={{ fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                                >
                                  Xem chi tiết
                                </Button>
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

      <Modal show={showDetail} onHide={closeDetail} centered size="lg">
        <Modal.Header closeButton={!detailLoading}>
          <Modal.Title>
            {detailAppointment ? `Chi tiết lịch hẹn #${detailAppointment.appointmentNo || detailAppointment.id}` : "Chi tiết lịch hẹn"}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {detailAppointment ? (
            <>
              <div className="patient-detail-grid mb-3">
                <div>
                  <strong>Ngày:</strong> {formatDate(detailAppointment.appointmentDate)}
                </div>
                <div>
                  <strong>Giờ:</strong> {formatTime(detailAppointment.appointmentTime)}
                </div>
                <div>
                  <strong>Bác sĩ:</strong> {detailAppointment.doctorName || "—"}
                </div>
                <div>
                  <strong>Chuyên khoa:</strong> {detailAppointment.specialtyName || "—"}
                </div>
                <div>
                  <strong>Lý do khám:</strong>{" "}
                  {detailAppointment.reason?.trim() || "Không có"}
                </div>
                <div>
                  <strong>Trạng thái:</strong> {statusLabel[detailAppointment.status]}
                </div>
              </div>

              {detailAppointment.patients?.length ? (
                <div className="patient-appointment-extra mb-3">
                  <strong>Hồ sơ khám:</strong> {getPatientsLabel(detailAppointment)}
                </div>
              ) : null}

              <div>
                <h5>Đơn thuốc</h5>
                {detailLoading ? (
                  <div className="d-flex align-items-center gap-2">
                    <Spinner animation="border" size="sm" />
                    Đang tải đơn thuốc...
                  </div>
                ) : detailError ? (
                  <Alert variant="danger" className="mt-2">
                    {detailError}
                  </Alert>
                ) : prescriptions.length === 0 ? (
                  <div className="text-muted">Không có đơn thuốc.</div>
                ) : (
                  <div className="patient-prescription-list">
                    {prescriptions.map((prescription) => (
                      <div key={prescription.id} className="patient-prescription-item">
                        <div>
                          <strong>Thuốc:</strong> {prescription.medicineName || "—"}
                        </div>
                        <div>
                          <strong>Liều lượng:</strong> {prescription.dosage || "—"}
                        </div>
                        <div>
                          <strong>Thời gian:</strong> {prescription.duration || "—"}
                        </div>
                        {prescription.instructions && (
                          <div>
                            <strong>Hướng dẫn:</strong> {prescription.instructions}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="d-flex align-items-center gap-2">
              <Spinner animation="border" size="sm" />
              Đang tải chi tiết...
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={closeDetail} disabled={detailLoading}>
            Đóng
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}

