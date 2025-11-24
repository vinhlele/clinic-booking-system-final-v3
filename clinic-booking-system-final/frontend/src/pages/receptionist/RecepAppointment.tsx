import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Stack,
  Table,
} from "react-bootstrap";
import Button from "../../components/common/Button";
import type { Appointment } from "../../api/appointment";
import {
  fetchByStatusAndDate,
  fetchAllByDate,
  toISODateInput,
  deriveSpecialties,
  applyClientFilters,
  paginate,
  confirmAppointment,
  checkinAppointment,
  cancelAppointment,
  rescheduleAppointment,
  bookWalkInAppointment,
  type WalkInAppointmentPayload,
  type CancelReason,
} from "../../api/appointment";

import AppointmentStatus from "../../components/appointment/AppointmentStatus";
import type { UiStatus } from "../../components/appointment/AppointmentStatus";
import { STATUS_OPTIONS, statusLabel, statusTone } from "../../components/appointment/AppointmentStatus";
import {
  fetchAllShiftsByDate,
  fetchShiftsByDoctorAndDate,
  type DoctorShift,
  type DoctorShiftSlot,
} from "../../api/shift";
import { fetchSpecialties, type Specialty } from "../../api/specialty";
import { fetchDoctorsBySpecialty, type Doctor } from "../../api/doctor";
import Paging from "../../components/common/Paging";
import "../../styles/appointmentlist.css";

/* ----------------------------- TYPES ----------------------------- */
type DoctorShiftWithSlots = DoctorShift & {
  availableSlotsCount?: number;
};

/* ----------------------------- HELPER FUNCTIONS ----------------------------- */
// Helper function to check if a shift can be booked based on current time
function isShiftBookable(shift: DoctorShift, targetDate: string): boolean {
  const today = toISODateInput(new Date());
  
  // Nếu đặt ngày mai trở đi, cho phép đặt tất cả shifts
  if (targetDate > today) {
    return true;
  }
  
  // Nếu đặt ngày hôm nay, chỉ cho đặt shift sau thời gian hiện tại
  if (targetDate === today) {
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTimeInMinutes = currentHour * 60 + currentMinute;
    
    // Lấy shift type từ shift
    const shiftType = (shift.shift || shift.shiftType || shift.name || "").toUpperCase();
    
    // Lấy start time từ shift (có thể từ startTime, start, hoặc start_time)
    const startTimeStr = shift.startTime || shift.start || shift.start_time || "";
    
    if (startTimeStr) {
      // Parse start time (format: "HH:mm" hoặc "HH:mm:ss")
      const timeParts = startTimeStr.split(":");
      if (timeParts.length >= 2) {
        const shiftStartHour = parseInt(timeParts[0], 10);
        const shiftStartMinute = parseInt(timeParts[1], 10);
        const shiftStartTimeInMinutes = shiftStartHour * 60 + shiftStartMinute;
        
        // Chỉ cho đặt nếu shift start time > current time
        return shiftStartTimeInMinutes > currentTimeInMinutes;
      }
    }
    
    // Fallback: dựa vào shift type nếu không có startTime
    if (shiftType === "MORNING") {
      // MORNING: 08:00 - 12:00, chỉ cho đặt nếu hiện tại < 08:00
      return currentTimeInMinutes < 8 * 60; // 480 minutes
    } else if (shiftType === "AFTERNOON") {
      // AFTERNOON: 13:00 - 17:00, chỉ cho đặt nếu hiện tại < 13:00
      return currentTimeInMinutes < 13 * 60; // 780 minutes
    } else if (shiftType === "EVENING") {
      // EVENING: 18:00 - 21:00, chỉ cho đặt nếu hiện tại < 18:00
      return currentTimeInMinutes < 18 * 60; // 1080 minutes
    }
  }
  
  // Nếu đặt ngày quá khứ, không cho đặt
  return false;
}

/* ----------------------------- MAIN COMPONENT ----------------------------- */
export default function RecepAppointment() {
  /* ----- STATE ----- */
  const [date, setDate] = useState<string>(() => toISODateInput(new Date()));
  const [status, setStatus] = useState<UiStatus | "ALL">("ALL");
  const [specialty, setSpecialty] = useState<string>("ALL");
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [search, setSearch] = useState<string>("");

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [viewItem, setViewItem] = useState<Appointment | null>(null);

  // Reschedule modal state
  const [showRescheduleModal, setShowRescheduleModal] = useState<boolean>(false);
  const [rescheduleAppointmentId, setRescheduleAppointmentId] = useState<number | null>(null);
  const [rescheduleDoctorId, setRescheduleDoctorId] = useState<number | null>(null); // Lưu doctorId để lọc shifts
  const [availableShifts, setAvailableShifts] = useState<DoctorShiftWithSlots[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState<number | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>(() => toISODateInput(new Date()));
  const [loadingShifts, setLoadingShifts] = useState<boolean>(false);

  // Cancel modal state
  const [showCancelModal, setShowCancelModal] = useState<boolean>(false);
  const [cancelAppointmentId, setCancelAppointmentId] = useState<number | null>(null);
  const [selectedCancelReason, setSelectedCancelReason] = useState<CancelReason | "">("");

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const [page, setPage] = useState<number>(1);
  const pageSize = 10;

  // Book appointment modal state (chỉ cho bệnh nhân mới)
  const [showBookModal, setShowBookModal] = useState<boolean>(false);
  
  // Appointment booking form
  const [bookSpecialtyId, setBookSpecialtyId] = useState<string>("");
  const [bookDoctorId, setBookDoctorId] = useState<string>("");
  const [bookDate, setBookDate] = useState<string>(() => toISODateInput(new Date()));
  const [bookShiftId, setBookShiftId] = useState<number | null>(null);
  const [bookReason, setBookReason] = useState<string>("");
  const [bookPatientName, setBookPatientName] = useState<string>("");
  const [bookPatientGender, setBookPatientGender] = useState<string>("");
  const [bookPatientPhone, setBookPatientPhone] = useState<string>("");
  const [bookPatientEmail, setBookPatientEmail] = useState<string>("");
  const [bookPatientDob, setBookPatientDob] = useState<string>("");
  
  const [bookSpecialties, setBookSpecialties] = useState<Specialty[]>([]);
  const [bookDoctors, setBookDoctors] = useState<Doctor[]>([]);
  const [bookShifts, setBookShifts] = useState<DoctorShiftWithSlots[]>([]);
  const [loadingBookShifts, setLoadingBookShifts] = useState<boolean>(false);
  const [submittingBooking, setSubmittingBooking] = useState<boolean>(false);

  /* ----- LOAD DATA ----- */
  useEffect(() => {
    loadAppointments(status, date);
  }, [status, date]);

  // Load specialties when book modal opens
  useEffect(() => {
    if (showBookModal) {
      fetchSpecialties().then(setBookSpecialties).catch(() => setBookSpecialties([]));
    }
  }, [showBookModal]);

  // Load doctors when specialty changes
  useEffect(() => {
    if (bookSpecialtyId) {
      fetchDoctorsBySpecialty(Number(bookSpecialtyId))
        .then(setBookDoctors)
        .catch(() => setBookDoctors([]));
      setBookDoctorId("");
      setBookShiftId(null); // Reset shift khi thay đổi specialty
    } else {
      setBookDoctors([]);
      setBookDoctorId("");
      setBookShiftId(null);
    }
  }, [bookSpecialtyId]);

  // Load shifts when doctor and date change - chỉ load khi đã chọn bác sĩ
  useEffect(() => {
    if (bookDate && bookDoctorId) {
      loadBookShifts(bookDate, Number(bookDoctorId));
    } else {
      setBookShifts([]);
      setBookShiftId(null);
    }
  }, [bookDoctorId, bookDate]);

  async function loadAppointments(st: UiStatus | "ALL", d: string) {
    setLoading(true);
    setError("");
    const res = st === "ALL" 
      ? await fetchAllByDate(d)
      : await fetchByStatusAndDate(st, d);
    if (res.ok && res.data) {
      setAppointments(res.data);
      setSpecialties(deriveSpecialties(res.data));
      setPage(1);
    } else {
      setAppointments([]);
      setError(res.error || "Failed to load data");
    }
    setLoading(false);
  }

  /* ----- ACTIONS ----- */
  const handleConfirm = async (id: number) => {
    setLoading(true);
    const res = await confirmAppointment(id);
    if (res.ok) await loadAppointments(status, date);
    else setError(res.error || "Confirm failed");
    setViewItem(null);
    setLoading(false);
  };

  const handleCheckin = async (id: number) => {
    if (!viewItem) {
      setError("Không tìm thấy thông tin appointment");
      return;
    }

    // Kiểm tra appointment date phải là ngày hiện tại
    const today = toISODateInput(new Date());
    if (viewItem.appointmentDate !== today) {
      setError("Chỉ có thể check-in cho các appointment trong ngày hôm nay");
      return;
    }

    setLoading(true);
    setError("");
    const res = await checkinAppointment(id);
    if (res.ok) await loadAppointments(status, date);
    else setError(res.error || "Check-in failed");
    setViewItem(null);
    setLoading(false);
  };

  const handleOpenCancel = (id: number) => {
    setCancelAppointmentId(id);
    setSelectedCancelReason("");
    setShowCancelModal(true);
  };

  const handleCancel = async () => {
    if (!cancelAppointmentId || !selectedCancelReason) {
      setError("Vui lòng chọn lý do hủy lịch hẹn");
      return;
    }

    setLoading(true);
    setError("");
    const res = await cancelAppointment(cancelAppointmentId, selectedCancelReason as CancelReason);
    if (res.ok) {
      await loadAppointments(status, date);
      setShowCancelModal(false);
      setCancelAppointmentId(null);
      setSelectedCancelReason("");
      setViewItem(null);
    } else {
      setError(res.error || "Cancel failed");
    }
    setLoading(false);
  };

  // Load available shifts for reschedule (filtered by the same doctor)
  const loadAvailableShifts = async (targetDate: string, doctorId?: number) => {
    setLoadingShifts(true);
    setError("");
    try {
      let shifts: DoctorShift[];
      
      // If doctorId is provided, use the endpoint that fetches shifts by doctor and date
      // This ensures we get all shifts for that doctor, even if no appointments exist yet
      if (doctorId) {
        shifts = await fetchShiftsByDoctorAndDate(doctorId, targetDate);
      } else {
        // Fallback: if no doctorId, get all shifts (shouldn't happen in normal flow)
        shifts = await fetchAllShiftsByDate(targetDate);
      }
      
      // Hiển thị tất cả shifts (kể cả khi chưa có slots - backend sẽ tự động tạo khi reschedule)
      const shiftsWithAvailableSlots = shifts.map((s) => {
        const rawSlots = Array.isArray(s.slots) ? (s.slots as DoctorShiftSlot[]) : [];
        const availableCount = rawSlots.filter((slot) => {
          const status = (slot.status ?? slot.slotStatus ?? "").toUpperCase();
          return status === "AVAILABLE" || status === "FREE";
        }).length;
        return {
          ...s,
          slots: rawSlots,
          availableSlotsCount: availableCount,
        };
      });
      // Không filter - hiển thị tất cả shifts, backend sẽ tự động tạo slots nếu cần
      
      setAvailableShifts(shiftsWithAvailableSlots as DoctorShiftWithSlots[]);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load available shifts";
      setError(message);
      setAvailableShifts([]);
    } finally {
      setLoadingShifts(false);
    }
  };

  // Open reschedule modal and load available shifts
  const handleOpenReschedule = async (id: number) => {
    setError(""); // Clear previous errors
    
    // Mở modal ngay để user thấy UI
    setRescheduleAppointmentId(id);
    setSelectedShiftId(null);
    setRescheduleDate(date); // Default to current filter date
    setShowRescheduleModal(true);
    
    setLoading(true);
    
    try {
      // Luôn fetch detail để đảm bảo có đầy đủ thông tin (đặc biệt là doctorId)
      const { fetchDetail } = await import("../../api/appointment");
      const detailRes = await fetchDetail(id);
      
      if (!detailRes.ok || !detailRes.data) {
        setError(detailRes.error || "Không thể tải thông tin appointment");
        setLoading(false);
        return;
      }
      
      const appointmentDetail = detailRes.data;
      
      // Lấy doctorId từ detail (có thể từ doctorId trực tiếp hoặc từ shift.doctor)
      let doctorId = appointmentDetail.doctorId;
      
      // Nếu vẫn không có doctorId, thử tìm từ appointment trong list
      if (!doctorId) {
        const appointment = appointments.find(a => a.id === id);
        doctorId = appointment?.doctorId;
      }
      
      // Nếu vẫn không có, thử lấy từ raw response data
      if (!doctorId && detailRes.data) {
        const rawData = detailRes.data as { shift?: { doctor?: { id?: number }; doctorId?: number }; doctor?: { id?: number } };
        // Thử các cách khác để lấy doctorId
        if (rawData.shift?.doctor?.id) {
          doctorId = rawData.shift.doctor.id;
        } else if (rawData.shift?.doctorId) {
          doctorId = rawData.shift.doctorId;
        } else if (rawData.doctor?.id) {
          doctorId = rawData.doctor.id;
        }
      }
      
      // Nếu vẫn không có, hiển thị lỗi nhưng vẫn giữ modal mở
      if (!doctorId) {
        setError("Không thể xác định bác sĩ cho appointment này. Vui lòng kiểm tra lại thông tin appointment.");
        setLoading(false);
        return;
      }
      
      setRescheduleDoctorId(doctorId);
      
      // Load shifts filtered by the same doctor
      await loadAvailableShifts(date, doctorId);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Không thể tải thông tin appointment";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // Execute reschedule with selected shift
  const handleReschedule = async () => {
    if (!rescheduleAppointmentId || !selectedShiftId) {
      setError("Please select a shift");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await rescheduleAppointment(rescheduleAppointmentId, selectedShiftId);
        if (res.ok) {
          await loadAppointments(status, date);
          setShowRescheduleModal(false);
          setViewItem(null);
          setRescheduleAppointmentId(null);
          setSelectedShiftId(null);
          setRescheduleDoctorId(null);
        } else {
        setError(res.error || "Reschedule failed");
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Reschedule failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // Load shifts for booking by doctor
  const loadBookShifts = async (targetDate: string, doctorId: number) => {
    setLoadingBookShifts(true);
    try {
      const shifts = await fetchShiftsByDoctorAndDate(doctorId, targetDate);
      // ✅ Chỉ lấy shift có status = ACTIVE
      const activeShifts = shifts.filter((s) => s.status === "ACTIVE");
      // Filter shifts based on current time (only allow shifts after current time for today)
      const bookableShifts = activeShifts.filter((s) => isShiftBookable(s, targetDate));
      
      const shiftsWithAvailableSlots = bookableShifts.map((s) => {
        const rawSlots = Array.isArray(s.slots) ? (s.slots as DoctorShiftSlot[]) : [];
        const availableCount = rawSlots.filter((slot) => {
          const status = (slot.status ?? slot.slotStatus ?? "").toUpperCase();
          return status === "AVAILABLE" || status === "FREE";
        }).length;
        return {
          ...s,
          slots: rawSlots,
          availableSlotsCount: availableCount,
        };
      });
      setBookShifts(shiftsWithAvailableSlots as DoctorShiftWithSlots[]);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load shifts");
      setBookShifts([]);
    } finally {
      setLoadingBookShifts(false);
    }
  };



  // Handle book appointment (chỉ cho bệnh nhân mới)
  const handleBookAppointment = async () => {
    if (!bookSpecialtyId || !bookShiftId || !bookPatientName.trim()) {
      setError("Vui lòng điền đầy đủ thông tin: chuyên khoa, ca khám và tên bệnh nhân");
      return;
    }

    // Kiểm tra các trường bắt buộc
    if (!bookPatientGender) {
      setError("Vui lòng chọn giới tính");
      return;
    }
    if (!bookPatientPhone || !bookPatientPhone.trim()) {
      setError("Vui lòng nhập số điện thoại");
      return;
    }
    if (!bookPatientEmail || !bookPatientEmail.trim()) {
      setError("Vui lòng nhập email");
      return;
    }
    if (!bookPatientDob) {
      setError("Vui lòng nhập ngày sinh");
      return;
    }
    // Validate ngày sinh phải trước hôm nay
    const dobDate = new Date(bookPatientDob);
    const todayForDob = new Date();
    todayForDob.setHours(0, 0, 0, 0);
    dobDate.setHours(0, 0, 0, 0);
    if (dobDate >= todayForDob) {
      setError("Ngày sinh phải trước ngày hôm nay");
      return;
    }

    // Kiểm tra đã chọn bác sĩ
    if (!bookDoctorId) {
      setError("Vui lòng chọn bác sĩ");
      return;
    }

    // Kiểm tra đã chọn ca khám
    if (!bookShiftId) {
      setError("Vui lòng chọn ca khám");
      return;
    }

    // Kiểm tra ngày phải là hôm nay (walk-in appointment chỉ cho phép đặt ngày hiện tại)
    const today = toISODateInput(new Date());
    if (bookDate !== today) {
      setError("Chỉ có thể đặt lịch cho ngày hôm nay");
      return;
    }

    // Kiểm tra shift có thể đặt được không (dựa trên thời gian hiện tại)
    const selectedShift = bookShifts.find((s) => s.id === bookShiftId);
    if (selectedShift && !isShiftBookable(selectedShift, bookDate)) {
      setError("Không thể đặt lịch cho ca khám này. Vui lòng chọn ca khám sau thời gian hiện tại.");
      return;
    }

    setSubmittingBooking(true);
    setError("");
    try {
      // Bệnh nhân mới - dùng endpoint walk-in
      const walkInPayload: WalkInAppointmentPayload = {
        patientName: bookPatientName,
        patientPhone: bookPatientPhone || undefined,
        patientEmail: bookPatientEmail || undefined,
        patientGender: bookPatientGender || undefined,
        patientDob: bookPatientDob || undefined,
        reason: bookReason || undefined,
        shiftId: bookShiftId!,
      };
      
      const res = await bookWalkInAppointment(walkInPayload, {
        specialtyId: Number(bookSpecialtyId),
        doctorId: bookDoctorId ? Number(bookDoctorId) : null,
      });

      if (res.ok) {
        await loadAppointments(status, date);
        // Reset form
        setShowBookModal(false);
        setBookSpecialtyId("");
        setBookDoctorId("");
        setBookDate(toISODateInput(new Date()));
        setBookShiftId(null);
        setBookReason("");
        setBookPatientName("");
        setBookPatientGender("");
        setBookPatientPhone("");
        setBookPatientEmail("");
        setBookPatientDob("");
      } else {
        setError(res.error || "Đặt lịch thất bại");
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Đặt lịch thất bại");
    } finally {
      setSubmittingBooking(false);
    }
  };

  /* ----- CLIENT FILTERS & PAGING ----- */
  const filtered = useMemo(
    () => applyClientFilters(appointments, { specialty, search }),
    [appointments, specialty, search]
  );
  const paged = useMemo(
    () => paginate(filtered, page, pageSize),
    [filtered, page]
  );

  /* ----------------------------- RENDER ----------------------------- */
  return (
    <div className="recep-wrap">
      {/* ---------- FILTER BAR ---------- */}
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
          <Form.Label>Specialty</Form.Label>
          <Form.Select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
          >
            <option value="ALL">All specialties</option>
            {specialties.map((sp) => (
              <option key={sp} value={sp}>
                {sp}
              </option>
            ))}
          </Form.Select>
        </Col>

        <Col lg={3} md={6}>
          <Form.Label>Date</Form.Label>
          <Form.Control
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Col>

        <Col lg={3} md={6}>
          <Form.Label>Search</Form.Label>
          <InputGroup>
            <Form.Control
              placeholder="Search by patient or doctor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button variant="outline-secondary" size="md" onClick={() => setSearch("")}>
              Clear
            </Button>
          </InputGroup>
        </Col>
      </Row>

      {error && <div className="text-danger mt-2">{error}</div>}

        <div className="legend justify-content-end mt-2">
          {STATUS_OPTIONS.map((s) => (
            <LegendDot key={s} tone={statusTone[s]} label={statusLabel[s]} />
          ))}
        </div>

      {/* ---------- TABLE ---------- */}
      <div className="table-card">
        <div className="table-title d-flex flex-column flex-md-row justify-content-between align-items-start align-items-md-center gap-2">
          <h6>Appointments List</h6>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setShowBookModal(true);
              setError("");
              // Reset form về trạng thái ban đầu
              setBookSpecialtyId("");
              setBookDoctorId("");
              setBookDate(toISODateInput(new Date()));
              setBookShiftId(null);
              setBookReason("");
              setBookPatientName("");
              setBookPatientGender("");
              setBookPatientPhone("");
              setBookPatientEmail("");
              setBookPatientDob("");
            }}
          >
            + Đặt lịch trực tiếp
          </Button>
        </div>

        <Table responsive hover className="appt-table align-middle">
          <thead>
            <tr>
              <th>DATE - TIME</th>
              <th>PATIENT</th>
              <th className="d-none d-md-table-cell">DOCTOR</th>
              <th className="d-none d-lg-table-cell">SPECIALTY</th>
              <th>STATUS</th>
              <th>ACTION</th>
            </tr>
          </thead>

          <tbody>
            {loading && (
              <tr>
                <td colSpan={6}>Loading...</td>
              </tr>
            )}

            {!loading && paged.length === 0 && (
              <tr>
                <td colSpan={6}>No appointments found</td>
              </tr>
            )}

            {paged.map((a) => (
              <tr key={a.id}>
                <td>
                  {a.appointmentDate} {a.appointmentTime}
                </td>
                <td>{a.patientName || "N/A"}</td>
                <td className="d-none d-md-table-cell">{a.doctorName || "N/A"}</td>
                <td className="d-none d-lg-table-cell">{a.specialtyName || "-"}</td>
                <td>
                  <AppointmentStatus status={a.status} withBadge />
                </td>
                <td>
                  <Button
                    size="sm"
                    variant="outline-primary"
                    onClick={() => setViewItem(a)}
                  >
                    View
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>

        <Paging
          total={filtered.length}
          page={page}
          pageSize={pageSize}
          onChange={setPage}
        />
      </div>

      {/* ---------- MODAL ---------- */}
      <Modal show={!!viewItem} onHide={() => setViewItem(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>
            Appointment #{viewItem?.appointmentNo || viewItem?.id}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {viewItem && (
            <div className="detail-grid">
              <Detail label="Date">
                {viewItem.appointmentDate} {viewItem.appointmentTime}
              </Detail>
              <Detail label="Patient">{viewItem.patientName}</Detail>
              <Detail label="Doctor">{viewItem.doctorName}</Detail>
              <Detail label="Specialty">{viewItem.specialtyName}</Detail>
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
                <AppointmentStatus status={viewItem.status} withBadge={false} />
              </Detail>
              {viewItem.reason && (
                <Detail label="Reason">{viewItem.reason}</Detail>
              )}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Stack direction="horizontal" gap={2} className="ms-auto flex-wrap">
            {viewItem?.status === "PENDING_CONFIRM" && (
              <>
                <Button variant="primary" size="md" onClick={() => handleConfirm(viewItem.id)}>
                  Confirm
                </Button>
                <Button
                  variant="outline-danger"
                  size="md"
                  onClick={() => handleOpenCancel(viewItem.id)}
                >
                  Cancel
                </Button>
              </>
            )}

            {viewItem?.status === "CONFIRMED" && (
              <>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => handleCheckin(viewItem.id)}
                  disabled={viewItem.appointmentDate !== toISODateInput(new Date())}
                  title={viewItem.appointmentDate !== toISODateInput(new Date()) ? "Chỉ có thể check-in cho appointment trong ngày hôm nay" : ""}
                >
                  Check in
                </Button>
                <Button
                  variant="outline-secondary"
                  size="md"
                  onClick={() => handleOpenReschedule(viewItem.id)}
                >
                  Reschedule
                </Button>
                <Button
                  variant="outline-danger"
                  size="md"
                  onClick={() => handleOpenCancel(viewItem.id)}
                >
                  Cancel
                </Button>
              </>
            )}

            {viewItem?.status === "RESCHEDULED" && (
              <>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => handleCheckin(viewItem.id)}
                  disabled={viewItem.appointmentDate !== toISODateInput(new Date())}
                  title={viewItem.appointmentDate !== toISODateInput(new Date()) ? "Chỉ có thể check-in cho appointment trong ngày hôm nay" : ""}
                >
                  Check in
                </Button>
                <Button
                  variant="outline-secondary"
                  size="md"
                  onClick={() => handleOpenReschedule(viewItem.id)}
                >
                  Reschedule
                </Button>
                <Button
                  variant="outline-danger"
                  size="md"
                  onClick={() => handleOpenCancel(viewItem.id)}
                >
                  Cancel
                </Button>
              </>
            )}

            {viewItem?.status === "CANCELLED" && (
              <>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => handleOpenReschedule(viewItem.id)}
                >
                  Reschedule
                </Button>
              </>
            )}
          </Stack>
        </Modal.Footer>
      </Modal>

      {/* ---------- CANCEL MODAL ---------- */}
      <Modal
        show={showCancelModal}
        onHide={() => {
          if (!loading) {
            setShowCancelModal(false);
            setCancelAppointmentId(null);
            setSelectedCancelReason("");
            setError("");
          }
        }}
        centered
      >
        <Modal.Header closeButton={!loading}>
          <Modal.Title>Hủy lịch hẹn</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && (
            <div className="alert alert-danger mb-3" role="alert">
              {error}
            </div>
          )}
          {(() => {
            const appointment = appointments.find(a => a.id === cancelAppointmentId);
            return appointment && (
              <div className="mb-3">
                <p><strong>Thông tin lịch hẹn:</strong></p>
                <ul>
                  <li><strong>Bệnh nhân:</strong> {appointment.patientName || "—"}</li>
                  <li><strong>Bác sĩ:</strong> {appointment.doctorName || "—"}</li>
                  <li><strong>Ngày:</strong> {appointment.appointmentDate || "—"}</li>
                  <li><strong>Giờ:</strong> {appointment.appointmentTime || "—"}</li>
                </ul>
              </div>
            );
          })()}
          <Form.Group>
            <Form.Label>
              <strong>Lý do hủy <span className="text-danger">*</span></strong>
            </Form.Label>
            <Form.Select
              value={selectedCancelReason}
              onChange={(e) => setSelectedCancelReason(e.target.value as CancelReason | "")}
              disabled={loading}
            >
              <option value="">-- Chọn lý do hủy --</option>
              <option value="PATIENT_REQUEST">
                Bệnh nhân yêu cầu
              </option>
              <option value="CLINIC_REQUEST">
                Hệ thống phòng khám
              </option>
              <option value="DOCTOR_REQUEST">
                Bác sĩ yêu cầu
              </option>
            </Form.Select>
            <Form.Text className="text-muted">
              <div className="mt-2">
                <strong>Lưu ý:</strong>
                <ul className="mb-0" style={{ fontSize: "0.9rem" }}>
                  <li><strong>Bệnh nhân yêu cầu:</strong> Sẽ tính vào số lần hủy của bệnh nhân. Nếu hủy quá 3 lần, tài khoản sẽ bị khóa.</li>
                  <li><strong>Hệ thống phòng khám:</strong> Không tính vào số lần hủy của bệnh nhân.</li>
                  <li><strong>Bác sĩ yêu cầu:</strong> Sẽ tính vào số lần hủy của bác sĩ.</li>
                </ul>
              </div>
            </Form.Text>
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            onClick={() => {
              setShowCancelModal(false);
              setCancelAppointmentId(null);
              setSelectedCancelReason("");
              setError("");
            }}
            disabled={loading}
          >
            Hủy
          </Button>
          <Button
            variant="danger"
            onClick={handleCancel}
            disabled={loading || !selectedCancelReason}
          >
            {loading ? "Đang xử lý..." : "Xác nhận hủy"}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* ---------- RESCHEDULE MODAL ---------- */}
      <Modal
        show={showRescheduleModal}
        onHide={() => {
          setShowRescheduleModal(false);
          setSelectedShiftId(null);
          setRescheduleAppointmentId(null);
          setRescheduleDoctorId(null);
        }}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title>Reschedule Appointment</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && (
            <div className="alert alert-danger mb-3" role="alert">
              {error}
            </div>
          )}
          <div className="mb-3">
            {(() => {
              const appointment = appointments.find(a => a.id === rescheduleAppointmentId);
              return appointment?.doctorName && (
                <div className="alert alert-info mb-3">
                  <strong>Doctor:</strong> {appointment.doctorName} - Only shifts for this doctor will be shown.
                </div>
              );
            })()}
            <Form.Group className="mb-3">
              <Form.Label>
                <strong>Select date for new shift:</strong>
              </Form.Label>
              <Form.Control
                type="date"
                value={rescheduleDate}
                min={toISODateInput(new Date())}
                onChange={(e) => {
                  const newDate = e.target.value;
                  setRescheduleDate(newDate);
                  setSelectedShiftId(null);
                  // Sử dụng doctorId đã lưu trong state
                  if (rescheduleDoctorId) {
                    loadAvailableShifts(newDate, rescheduleDoctorId);
                  }
                }}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>
                <strong>Select a new shift:</strong>
              </Form.Label>
              {loadingShifts && <div>Loading available shifts...</div>}
              {!loadingShifts && availableShifts.length === 0 && (
                <div className="text-warning">
                  No available shifts found for the same doctor on {rescheduleDate}. Please select another date.
                </div>
              )}
              {!loadingShifts && availableShifts.length > 0 && (
                <Form.Select
                  value={selectedShiftId || ""}
                  onChange={(e) => setSelectedShiftId(Number(e.target.value) || null)}
                >
                  <option value="">-- Select a shift --</option>
                  {availableShifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shift.doctorName || "N/A"} - {shift.shift} ({shift.startTime} - {shift.endTime})
                      {shift.availableSlotsCount !== undefined && shift.availableSlotsCount > 0 
                        ? ` - ${shift.availableSlotsCount} slot(s) available`
                        : ""}
                    </option>
                  ))}
                </Form.Select>
              )}
            </Form.Group>

            {selectedShiftId && (
              <div className="mt-3 p-3 bg-light rounded">
                <div>
                  <strong>Selected shift:</strong>
                </div>
                <div className="mt-2">
                  <div>
                    <strong>Doctor:</strong> {availableShifts.find((s) => s.id === selectedShiftId)?.doctorName || "N/A"}
                  </div>
                  <div>
                    <strong>Shift:</strong> {availableShifts.find((s) => s.id === selectedShiftId)?.shift}
                  </div>
                  <div>
                    <strong>Time:</strong> {availableShifts.find((s) => s.id === selectedShiftId)?.startTime} - {availableShifts.find((s) => s.id === selectedShiftId)?.endTime}
                  </div>
                  <div>
                    <strong>Date:</strong> {availableShifts.find((s) => s.id === selectedShiftId)?.date}
                  </div>
                  <div>
                    <strong>Available slots:</strong> {
                      (() => {
                        const selectedShift = availableShifts.find((s) => s.id === selectedShiftId);
                        const count = selectedShift?.availableSlotsCount;
                        if (count !== undefined && count > 0) {
                          return `${count} slot(s) available`;
                        } else {
                          return "0";
                        }
                      })()
                    }
                  </div>
                </div>
              </div>
            )}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Stack direction="horizontal" gap={2} className="ms-auto flex-wrap">
              <Button
              variant="outline-secondary"
              size="md"
              onClick={() => {
                setShowRescheduleModal(false);
                setSelectedShiftId(null);
                setRescheduleAppointmentId(null);
                setRescheduleDoctorId(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handleReschedule}
              disabled={!selectedShiftId || loading}
            >
              Confirm Reschedule
            </Button>
          </Stack>
        </Modal.Footer>
      </Modal>

      {/* ---------- BOOK APPOINTMENT MODAL ---------- */}
      <Modal
        show={showBookModal}
        onHide={() => {
          setShowBookModal(false);
          setBookSpecialtyId("");
          setBookDoctorId("");
          setBookDate(toISODateInput(new Date()));
          setBookShiftId(null);
          setBookReason("");
          setBookPatientName("");
          setBookPatientGender("");
          setBookPatientPhone("");
          setBookPatientDob("");
          setError("");
        }}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title>Đặt lịch trực tiếp</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && (
            <div className="alert alert-danger mb-3" role="alert">
              {error}
            </div>
          )}

          <div className="alert alert-info mb-3">
            <strong>Lưu ý:</strong> Chức năng này chỉ dành cho bệnh nhân mới đến trực tiếp phòng khám. 
            Chỉ có thể đặt lịch cho ngày hôm nay. Chỉ có thể đặt các ca sau thời gian hiện tại.
          </div>

          {/* Appointment Details */}
          <>
            <h6 className="mb-3">Thông tin đặt lịch</h6>

              <Row className="g-3">
                <Col md={6}>
                  <Form.Group>
                    <Form.Label>Chuyên khoa <span className="text-danger">*</span></Form.Label>
                    <Form.Select
                      value={bookSpecialtyId}
                      onChange={(e) => setBookSpecialtyId(e.target.value)}
                    >
                      <option value="">-- Chọn chuyên khoa --</option>
                      {bookSpecialties.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.name}
                        </option>
                      ))}
                    </Form.Select>
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group>
                    <Form.Label>Bác sĩ <span className="text-danger">*</span></Form.Label>
                    <Form.Select
                      value={bookDoctorId}
                      onChange={(e) => {
                        setBookDoctorId(e.target.value);
                        setBookShiftId(null); // Reset shift khi thay đổi bác sĩ
                      }}
                      disabled={!bookSpecialtyId}
                    >
                      <option value="">-- Chọn bác sĩ --</option>
                      {bookDoctors.map((d) => (
                        <option key={d.id} value={String(d.id)}>
                          {d.fullName}
                        </option>
                      ))}
                    </Form.Select>
                    <Form.Text className="text-muted">
                      Vui lòng chọn bác sĩ
                    </Form.Text>
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group>
                    <Form.Label>Ngày khám <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="date"
                      value={bookDate}
                      min={toISODateInput(new Date())}
                      max={toISODateInput(new Date())}
                      onChange={(e) => {
                        const selectedDate = e.target.value;
                        const today = toISODateInput(new Date());
                        if (selectedDate !== today) {
                          setError("Chỉ có thể đặt lịch cho ngày hôm nay");
                          setBookDate(today);
                        } else {
                          setBookDate(selectedDate);
                          setBookShiftId(null);
                          setError("");
                        }
                      }}
                      readOnly
                      style={{ backgroundColor: "#e9ecef", cursor: "not-allowed" }}
                    />
                    <Form.Text className="text-muted">
                      Chỉ có thể đặt lịch cho ngày hôm nay. Chỉ có thể đặt các ca sau thời gian hiện tại.
                    </Form.Text>
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group>
                    <Form.Label>Ca khám <span className="text-danger">*</span></Form.Label>
                    {loadingBookShifts ? (
                      <div>Đang tải ca khám...</div>
                    ) : !bookDoctorId ? (
                      <Form.Select disabled>
                        <option value="">-- Vui lòng chọn bác sĩ trước --</option>
                      </Form.Select>
                    ) : bookShifts.length === 0 ? (
                      <Form.Select disabled>
                        <option value="">-- Không có ca khám khả dụng --</option>
                      </Form.Select>
                    ) : (
                      <Form.Select
                        value={bookShiftId || ""}
                        onChange={(e) => setBookShiftId(Number(e.target.value) || null)}
                        disabled={!bookDate || !bookDoctorId}
                      >
                        <option value="">-- Chọn ca khám --</option>
                        {bookShifts.map((shift) => (
                          <option key={shift.id} value={shift.id}>
                            {shift.doctorName || "N/A"} - {shift.shift} ({shift.startTime} - {shift.endTime})
                            {shift.availableSlotsCount !== undefined && shift.availableSlotsCount > 0
                              ? ` - ${shift.availableSlotsCount} slot(s) available`
                              : ""}
                          </option>
                        ))}
                      </Form.Select>
                    )}
                    {!bookDoctorId && (
                      <Form.Text className="text-muted">
                        Vui lòng chọn bác sĩ trước để xem các ca khám khả dụng
                      </Form.Text>
                    )}
                  </Form.Group>
                </Col>

                <Col md={12}>
                  <Form.Group>
                    <Form.Label>Lý do khám (tùy chọn)</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={2}
                      value={bookReason}
                      onChange={(e) => setBookReason(e.target.value)}
                      placeholder="Nhập lý do khám..."
                    />
                  </Form.Group>
                </Col>
              </Row>

              <hr />
              <h6 className="mb-3">Thông tin bệnh nhân</h6>

              <Row className="g-3">
                <Col md={4}>
                  <Form.Group>
                    <Form.Label>Họ và tên <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="text"
                      value={bookPatientName}
                      onChange={(e) => setBookPatientName(e.target.value)}
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group>
                    <Form.Label>Số điện thoại <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="tel"
                      value={bookPatientPhone}
                      onChange={(e) => setBookPatientPhone(e.target.value)}
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group>
                    <Form.Label>Giới tính <span className="text-danger">*</span></Form.Label>
                    <Form.Select
                      value={bookPatientGender}
                      onChange={(e) => setBookPatientGender(e.target.value)}
                      required
                    >
                      <option value="">-- Chọn --</option>
                      <option value="MALE">Nam</option>
                      <option value="FEMALE">Nữ</option>
                      <option value="OTHER">Khác</option>
                    </Form.Select>
                  </Form.Group>
                </Col>

                

                <Col md={6}>
                  <Form.Group>
                    <Form.Label>Email <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="email"
                      value={bookPatientEmail}
                      onChange={(e) => setBookPatientEmail(e.target.value)}
                      placeholder="email@example.com"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group>
                    <Form.Label>Ngày sinh <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="date"
                      value={bookPatientDob}
                      max={(() => {
                        const yesterday = new Date();
                        yesterday.setDate(yesterday.getDate() - 1);
                        return toISODateInput(yesterday);
                      })()}
                      onChange={(e) => {
                        const selectedDate = new Date(e.target.value);
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        selectedDate.setHours(0, 0, 0, 0);
                        if (selectedDate >= today) {
                          setError("Ngày sinh phải trước ngày hôm nay");
                          return;
                        }
                        setError("");
                        setBookPatientDob(e.target.value);
                      }}
                      required
                    />
                  </Form.Group>
                </Col>
              </Row>
          </>
        </Modal.Body>
        <Modal.Footer>
          <Stack direction="horizontal" gap={2} className="ms-auto flex-wrap">
            <Button
              variant="outline-secondary"
              size="md"
              onClick={() => {
                setShowBookModal(false);
                setBookSpecialtyId("");
                setBookDoctorId("");
                setBookDate(toISODateInput(new Date()));
                setBookShiftId(null);
                setBookReason("");
                setBookPatientName("");
                setBookPatientGender("");
                setBookPatientPhone("");
                setBookPatientDob("");
                setError("");
              }}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handleBookAppointment}
              disabled={
                !bookSpecialtyId || 
                !bookShiftId || 
                !bookPatientName.trim() || 
                !bookPatientGender || 
                !bookPatientPhone.trim() || 
                !bookPatientEmail.trim() || 
                !bookPatientDob || 
                submittingBooking
              }
            >
              {submittingBooking ? "Đang đặt lịch..." : "Đặt lịch"}
            </Button>
          </Stack>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

/* ----------------------------- MINI COMPONENTS ----------------------------- */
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