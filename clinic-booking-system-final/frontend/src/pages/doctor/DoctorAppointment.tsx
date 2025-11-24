// src/pages/doctor/DoctorAppointment.tsx
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Stack,
  Table,
} from "react-bootstrap";

import {
  toISODateInput,
  paginate,
  type Appointment,
  fetchByShifts,
  fetchDetail,
  startAppointment as apiStartAppointment,
  completeAppointment as apiCompleteAppointment,
  createFollowUpAppointment,
} from "../../api/appointment";
import { getPrescriptionsByAppointment, type Prescription as PrescriptionType } from "../../api/prescription";

import AppointmentStatus from "../../components/appointment/AppointmentStatus";
import type { UiStatus } from "../../components/appointment/AppointmentStatus";
import { normStatus, STATUS_OPTIONS, statusLabel, statusTone } from "../../components/appointment/AppointmentStatus";

import { fetchMyShifts, fetchShiftsByDoctorAndDate, type DoctorShift } from "../../api/shift";
import "../../styles/appointmentlist.css";
import Paging from "../../components/common/Paging";

/* ============================== Component ============================== */
export default function DoctorAppointment() {
  const navigate = useNavigate();
  
  // Filters
  const [date, setDate] = useState<string>(() => toISODateInput(new Date()));
  const [status, setStatus] = useState<UiStatus | "ALL">("ALL");
  const [search, setSearch] = useState<string>("");

  // Data
  const [shifts, setShifts] = useState<DoctorShift[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  // Modal
  const [viewItem, setViewItem] = useState<Appointment | null>(null);
  const [addedPrescription, setAddedPrescription] = useState<boolean>(false);
  const [prescriptions, setPrescriptions] = useState<PrescriptionType[]>([]);
  
  // Follow-up appointment modal
  const [showFollowUpModal, setShowFollowUpModal] = useState<boolean>(false);
  const [followUpDate, setFollowUpDate] = useState<string>(() => toISODateInput(new Date()));
  const [availableShifts, setAvailableShifts] = useState<DoctorShift[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<number | null>(null);
  const [loadingShifts, setLoadingShifts] = useState<boolean>(false);

  // Paging (nếu muốn hiển thị nhiều trang, bạn có thể bật Paging bên dưới)
  const [page, setPage] = useState<number>(1);
  const pageSize = 10;

  // Doctor id (lấy từ localStorage user)
  const doctorId = useMemo(() => {
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u?.id;
    } catch {
      return undefined;
    }
  }, []);

  /* ---- Load shifts theo ngày ---- */
  useEffect(() => {
    (async () => {
      try {
        // Prefer using doctorId if available (for admin viewing doctor's appointments)
        // Otherwise use fetchMyShifts which uses authenticated doctor from token
        const list = doctorId
          ? (await fetchShiftsByDoctorAndDate(doctorId, date)).filter((s) => s.status === "ACTIVE")
          : await fetchMyShifts();
        setShifts(list || []);
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : "Failed to load shifts";
        setError(message);
        setShifts([]);
      }
    })();
  }, [doctorId, date]);

  /* ---- Load appointments theo shifts trong ngày ---- */
  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        if (!shifts || shifts.length === 0) {
          setAppointments([]);
          setLoading(false);
          return;
        }
        const shiftIds = shifts.map((s) => s.id);
        const res = await fetchByShifts(shiftIds);
        if (res.ok && res.data) {
          setAppointments(res.data);
          setPage(1);
        } else {
          setError(res.error || "Failed to load appointments");
          setAppointments([]);
        }
      } catch (e: unknown) {
        const message =
          e instanceof Error ? e.message : "Failed to load appointments";
        setError(message);
        setAppointments([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [shifts]);

  /* ---- Reload prescriptions when viewItem modal is opened ---- */
  useEffect(() => {
    if (viewItem) {
      // Reload prescriptions when modal is opened (in case prescriptions were added from AddPrescription page)
      (async () => {
        const presRes = await getPrescriptionsByAppointment(viewItem.id);
        if (presRes.ok && presRes.data) {
          setPrescriptions(presRes.data);
          setAddedPrescription(presRes.data.length > 0);
        }
      })();
    }
  }, [viewItem]);

  /* ---- Client filters ---- */
  const filtered = useMemo(() => {
    let list = [...appointments];

    if (status !== "ALL") {
      list = list.filter((x) => normStatus(x.status) === status);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((x) => (x.patientName || "").toLowerCase().includes(q));
    }
    return list;
  }, [appointments, status, search]);

  const paged = useMemo(() => paginate(filtered, page, pageSize), [filtered, page]);

  /* ---- Actions in modal ---- */
  const openPrescriptionModal = (isEdit: boolean = false) => {
    if (!viewItem) return;
    // Navigate to AddPrescription page
    const url = isEdit 
      ? `/doctor/appointment/${viewItem.id}/prescription?edit=true`
      : `/doctor/appointment/${viewItem.id}/prescription`;
    navigate(url);
  };

  const completeAppointment = async (id: number) => {
    setLoading(true);
    setError("");
    try {
      const res = await apiCompleteAppointment(id);
      if (res.ok) {
        await reloadAfterAction();
        setViewItem(null);
      } else {
        setError(res.error || "Failed to complete appointment");
      }
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "Failed to complete appointment";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const reloadAfterAction = async () => {
    // reload toàn bộ danh sách theo ngày hiện tại
    if (!shifts || shifts.length === 0) return;
    setLoading(true);
    try {
      const shiftIds = shifts.map((s) => s.id);
      const res = await fetchByShifts(shiftIds);
      if (res.ok && res.data) {
        setAppointments(res.data);
      }
    } finally {
      setLoading(false);
    }
  };

  const startAppointment = async (appointmentId: number) => {
    setLoading(true);
    setError("");
    try {
      const res = await apiStartAppointment(appointmentId);
      if (res.ok) {
        // Reload appointment để có status mới nhất
        const detailRes = await fetchDetail(appointmentId);
        if (detailRes.ok && detailRes.data) {
          setViewItem(detailRes.data);
          // Reset prescription flag khi start appointment mới
          setAddedPrescription(false);
        }
        // Reload danh sách appointments
        await reloadAfterAction();
      } else {
        setError(res.error || "Không thể bắt đầu cuộc hẹn. Vui lòng thử lại.");
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Không thể bắt đầu cuộc hẹn. Vui lòng thử lại.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinMeeting = async (appointmentId: number, meetingUrl?: string, currentStatus?: string) => {
    if (!meetingUrl || !appointmentId) return;
    
    setLoading(true);
    setError("");
    try {
      const normalizedStatus = currentStatus ? normStatus(currentStatus) : null;
      
      // Nếu đang là CHECKED_IN, start appointment (chuyển status thành IN_PROGRESS)
      if (normalizedStatus === "CHECK_IN") {
        const res = await apiStartAppointment(appointmentId);
        if (res.ok) {
          // Reload appointment để có status mới nhất
          const detailRes = await fetchDetail(appointmentId);
          if (detailRes.ok && detailRes.data) {
            setViewItem(detailRes.data);
            // Reset prescription flag khi start appointment mới
            setAddedPrescription(false);
          }
          // Reload danh sách appointments
          await reloadAfterAction();
        } else {
          setError(res.error || "Không thể bắt đầu cuộc hẹn. Vui lòng thử lại.");
          setLoading(false);
          return;
        }
      }
      
      // Mở meeting URL trong cửa sổ mới (cho cả CHECKED_IN và IN_PROGRESS)
      window.open(meetingUrl, '_blank', 'noopener,noreferrer');
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Không thể tham gia cuộc họp. Vui lòng thử lại.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // Load available shifts for follow-up appointment
  const loadAvailableShiftsForFollowUp = async (targetDate: string) => {
    if (!doctorId) return;
    setLoadingShifts(true);
    setError("");
    try {
      const allShifts = await fetchShiftsByDoctorAndDate(doctorId, targetDate);
      // ✅ Chỉ lấy shift có status = ACTIVE
      const shifts = allShifts.filter((s) => s.status === "ACTIVE");
      // Filter shifts that have available slots
      const shiftsWithAvailableSlots = shifts.filter((s) => {
        const rawSlots = Array.isArray(s.slots) ? s.slots : [];
        const availableCount = rawSlots.filter((slot: any) => {
          const status = (slot.status ?? slot.slotStatus ?? "").toUpperCase();
          return status === "AVAILABLE" || status === "FREE";
        }).length;
        return availableCount > 0;
      });
      setAvailableShifts(shiftsWithAvailableSlots);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load available shifts";
      setError(message);
      setAvailableShifts([]);
    } finally {
      setLoadingShifts(false);
    }
  };

  // Open follow-up modal
  const openFollowUpModal = () => {
    if (!viewItem) return;
    setShowFollowUpModal(true);
    setFollowUpDate(toISODateInput(new Date()));
    setSelectedShiftId(null);
    loadAvailableShiftsForFollowUp(toISODateInput(new Date()));
  };

  // Handle follow-up date change
  const handleFollowUpDateChange = (newDate: string) => {
    setFollowUpDate(newDate);
    setSelectedShiftId(null);
    loadAvailableShiftsForFollowUp(newDate);
  };

  // Create follow-up appointment
  const handleCreateFollowUp = async () => {
    if (!viewItem || !selectedShiftId) {
      setError("Vui lòng chọn ca khám");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await createFollowUpAppointment(viewItem.id, selectedShiftId);
      if (res.ok) {
        setShowFollowUpModal(false);
        setViewItem(null);
        await reloadAfterAction();
        // Reload shifts for current date
        if (doctorId) {
          const allShifts = await fetchShiftsByDoctorAndDate(doctorId, date);
          // ✅ Chỉ lấy shift có status = ACTIVE
          const list = allShifts.filter((s) => s.status === "ACTIVE");
          setShifts(list || []);
        }
      } else {
        setError(res.error || "Không thể tạo lịch tái khám");
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Không thể tạo lịch tái khám";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  /* ============================== Render ============================== */
  return (
    <div className="recep-wrap">
      {/* ---- Filter Bar ---- */}
      <Row className="filters g-2">
        <Col lg={3} md={6}>
          <Form.Label>Status</Form.Label>
          <Form.Select
            value={status}
            onChange={(e) => setStatus(e.target.value as UiStatus | "ALL")}
          >
            <option value="ALL">All</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {statusLabel[s]}
              </option>
            ))}
          </Form.Select>
        </Col>

        <Col lg={3} md={6}>
          <Form.Label>Date</Form.Label>
          <Form.Control type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Col>

        <Col lg={6} md={12}>
          <Form.Label>Search</Form.Label>
          <InputGroup>
            <Form.Control
              placeholder="Search by patient name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button variant="outline-secondary" onClick={() => setSearch("")}>
              Clear
            </Button>
          </InputGroup>
        </Col>
      </Row>

      {error && <div className="text-danger mt-2 mb-2">{error}</div>}

      {/* ---- Legend ---- */}
      <div className="legend justify-content-end mt-2">
        {STATUS_OPTIONS.map((s) => (
          <LegendDot key={s} tone={statusTone[s]} label={statusLabel[s]} />
        ))}
      </div>

      {/* ---- Table ---- */}
      <div className="table-card">
        <div className="table-title">
          <h6>My Appointments</h6>
        </div>

        <Table responsive hover className="appt-table align-middle">
          <thead>
            <tr>
              <th>DATE</th>
              <th>TIME</th>
              <th>PATIENT</th>
              <th>STATUS</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={5}>Loading...</td>
              </tr>
            )}
            {!loading && paged.length === 0 && (
              <tr>
                <td colSpan={5}>No appointments</td>
              </tr>
            )}
            {paged.map((a) => (
              <tr key={a.id} className="row-item">
                <td>{a.appointmentDate}</td>
                <td>{a.appointmentTime}</td>
                <td>{a.patientName || "N/A"}</td>
                <td>
                  <AppointmentStatus status={normStatus(a.status)} withBadge />
                </td>
                <td>
                  <Button
                    size="sm"
                    variant="outline-primary"
                    onClick={async () => {
                      setAddedPrescription(false);
                      setViewItem(a);
                      // Check if appointment already has prescription
                      const presRes = await getPrescriptionsByAppointment(a.id);
                      if (presRes.ok && presRes.data) {
                        setPrescriptions(presRes.data);
                        setAddedPrescription(presRes.data.length > 0);
                      }
                    }}
                  >
                    View
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>

        <Paging total={filtered.length} page={page} pageSize={pageSize} onChange={setPage} />
       
      </div>

      {/* ---- Modal (Detail + Actions) ---- */}
      <Modal show={!!viewItem} onHide={() => setViewItem(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>Appointment #{viewItem?.appointmentNo || viewItem?.id}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {viewItem && (
            <div className="detail-grid">
              <Detail label="Date">{viewItem.appointmentDate}</Detail>
              <Detail label="Time">{viewItem.appointmentTime}</Detail>
              <Detail label="Patient">{viewItem.patientName}</Detail>
              <Detail label="Type">
                {viewItem.type ? (
                  <span className={`badge ${viewItem.type === "ONLINE" ? "bg-info" : "bg-secondary"}`}>
                    {viewItem.type === "ONLINE" ? "Online" : "Offline"}
                  </span>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail label="Status">
                <AppointmentStatus status={normStatus(viewItem.status)} withBadge={false} />
              </Detail>
              {viewItem.reason && <Detail label="Reason">{viewItem.reason}</Detail>}
              
              {/* Hiển thị join code và meeting info cho appointment ONLINE */}
              {viewItem.type === "ONLINE" && viewItem.status === "CONFIRMED" && (
                <>
                  {viewItem.joinCode && (
                    <Detail label="Mã tham gia">
                      <code style={{ background: '#f0f0f0', padding: '4px 8px', borderRadius: '4px' }}>
                        {viewItem.joinCode}
                      </code>
                    </Detail>
                  )}
                </>
              )}
              
              {/* Display prescriptions if any */}
              {prescriptions.length > 0 && (
                <div className="mt-3">
                  <h6>Prescription(s):</h6>
                  {prescriptions.map((prescription, idx) => (
                    <div key={prescription.id || idx} className="border rounded p-3 mb-2">
                      <div><strong>Medicine:</strong> {prescription.medicineName || "-"}</div>
                      {prescription.dosage && <div><strong>Dosage:</strong> {prescription.dosage}</div>}
                      {prescription.duration && <div><strong>Duration:</strong> {prescription.duration}</div>}
                      {prescription.instructions && (
                        <div><strong>Instructions:</strong> {prescription.instructions}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Stack direction="horizontal" gap={2} className="ms-auto">
            {/* Button Start Appointment cho CHECK_IN: hiển thị cho cả ONLINE và OFFLINE */}
            {viewItem && normStatus(viewItem.status) === "CHECK_IN" && (
              <>
                {/* Nếu là ONLINE và có meetingUrl -> hiển thị "Tham gia cuộc họp" */}
                {viewItem.type === "ONLINE" && viewItem.meetingUrl ? (
                  <Button
                    variant="success"
                    onClick={() => handleJoinMeeting(viewItem.id, viewItem.meetingUrl, viewItem.status)}
                    disabled={loading}
                  >
                    {loading ? "Đang xử lý..." : "Tham gia cuộc họp"}
                  </Button>
                ) : (
                  /* Nếu là OFFLINE hoặc ONLINE không có meetingUrl -> hiển thị "Bắt đầu khám" */
                  <Button
                    variant="success"
                    onClick={() => startAppointment(viewItem.id)}
                    disabled={loading}
                  >
                    {loading ? "Đang xử lý..." : "Bắt đầu khám"}
                  </Button>
                )}
              </>
            )}

            {/* Button Join Meeting cho appointment ONLINE đang IN_PROGRESS */}
            {viewItem && 
             viewItem.type === "ONLINE" && 
             viewItem.meetingUrl &&
             normStatus(viewItem.status) === "IN_PROGRESS" && (
              <Button
                variant="info"
                onClick={() => handleJoinMeeting(viewItem.id, viewItem.meetingUrl, viewItem.status)}
                disabled={loading}
              >
                Tham gia cuộc họp
              </Button>
            )}
            
            {/* Only show actions if appointment is not completed */}
            {viewItem && normStatus(viewItem.status) !== "COMPLETED" && (
              <>
                {/* IN_PROGRESS -> Add/Edit Prescription -> Complete */}
                {normStatus(viewItem.status) === "IN_PROGRESS" && (
                  <>
                    {addedPrescription ? (
                      <Button
                        variant="outline-primary"
                        onClick={() => openPrescriptionModal(true)}
                      >
                        Edit Prescription
                      </Button>
                    ) : (
                      <Button
                        variant="outline-secondary"
                        onClick={() => openPrescriptionModal(false)}
                      >
                        Add Prescription
                      </Button>
                    )}
                    <Button
                      variant="success"
                      onClick={() => completeAppointment(viewItem.id)}
                    >
                      Complete
                    </Button>
                  </>
                )}
              </>
            )}
            
            {/* If completed, show follow-up button */}
            {viewItem && normStatus(viewItem.status) === "COMPLETED" && (
              <Button
                variant="primary"
                onClick={openFollowUpModal}
              >
                Hẹn tái khám
              </Button>
            )}
          </Stack>
        </Modal.Footer>
      </Modal>

      {/* Follow-up Appointment Modal */}
      <Modal show={showFollowUpModal} onHide={() => setShowFollowUpModal(false)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>Hẹn tái khám</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {viewItem && (
            <div>
              <div className="mb-3">
                <Form.Label>Thông tin bệnh nhân</Form.Label>
                <div className="p-3 bg-light rounded">
                  <div><strong>Bệnh nhân:</strong> {viewItem.patientName}</div>
                  {viewItem.reason && <div><strong>Lý do:</strong> {viewItem.reason}</div>}
                </div>
              </div>

              <div className="mb-3">
                <Form.Label>Chọn ngày</Form.Label>
                <Form.Control
                  type="date"
                  value={followUpDate}
                  onChange={(e) => handleFollowUpDateChange(e.target.value)}
                  min={toISODateInput(new Date())}
                />
              </div>

              <div className="mb-3">
                <Form.Label>Chọn ca khám</Form.Label>
                {loadingShifts ? (
                  <div className="text-center p-3">Đang tải...</div>
                ) : availableShifts.length === 0 ? (
                  <div className="text-muted p-3">Không có ca khám trống trong ngày này</div>
                ) : (
                  <div className="d-flex flex-wrap gap-2">
                    {availableShifts.map((shift) => {
                      const rawSlots = Array.isArray(shift.slots) ? shift.slots : [];
                      const availableCount = rawSlots.filter((slot: any) => {
                        const status = (slot.status ?? slot.slotStatus ?? "").toUpperCase();
                        return status === "AVAILABLE" || status === "FREE";
                      }).length;
                      const shiftName = shift.shift || shift.shiftType || shift.name || "MORNING";
                      const shiftLabel = shiftName === "MORNING" ? "Sáng" : shiftName === "AFTERNOON" ? "Chiều" : "Tối";
                      const isSelected = selectedShiftId === shift.id;
                      
                      return (
                        <Button
                          key={shift.id}
                          variant={isSelected ? "primary" : "outline-primary"}
                          onClick={() => setSelectedShiftId(shift.id)}
                          className="mb-2"
                        >
                          {shiftLabel} ({availableCount} slot trống)
                          {shift.startTime && shift.endTime && (
                            <div className="small">
                              {shift.startTime.slice(0, 5)} - {shift.endTime.slice(0, 5)}
                            </div>
                          )}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowFollowUpModal(false)}>
            Hủy
          </Button>
          <Button
            variant="primary"
            onClick={handleCreateFollowUp}
            disabled={!selectedShiftId || loading}
          >
            {loading ? "Đang xử lý..." : "Tạo lịch tái khám"}
          </Button>
        </Modal.Footer>
      </Modal>

    </div>
  );
}

/* ============================== Small Presentational ============================== */
function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="detail-item">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{children}</div>
    </div>
  );
}

function LegendDot({
  tone,
  label,
}: {
  tone: "green" | "blue" | "purple" | "teal" | "red" | "gray";
  label: string;
}) {
  return (
    <div className="legend-item">
      <span className={`status-dot ${tone}`} />
      <span className="legend-text">{label}</span>
    </div>
  );
}