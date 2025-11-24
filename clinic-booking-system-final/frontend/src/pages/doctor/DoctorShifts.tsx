import { useEffect, useMemo, useState } from "react";
import { Button, Card, Form, Spinner, Modal } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { fetchMyShifts, type DoctorShift, cancelShift } from "../../api/shift";
import { http } from "../../api/http";
import Swal from "sweetalert2";
import "../../styles/shift.css";

/** ====== Constants ====== */
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const slotOrder = ["MORNING", "AFTERNOON", "EVENING"] as const;
const slotLabel: Record<typeof slotOrder[number], string> = {
  MORNING: "Morning (08:00 - 12:00)",
  AFTERNOON: "Afternoon (13:00 - 17:00)",
  EVENING: "Evening (18:00 - 21:00)",
};

/** ====== Date helpers (tuần bắt đầu từ Thứ 2) ====== */
// Parse ISO date string (yyyy-mm-dd) to local Date object (tránh timezone issues)
function parseISODate(isoStr: string): Date {
  const [year, month, day] = isoStr.split('-').map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

function getISOWeekStart(date: Date | string = new Date()) {
  const d = typeof date === 'string' ? parseISODate(date) : new Date(date);
  const day = d.getDay(); // 0..Sun, 1..Mon, ..., 6..Sat
  // Tính số ngày cần lùi để về thứ 2
  // Nếu là Chủ nhật (0): lùi 6 ngày
  // Nếu là Thứ 2 (1): không lùi (0)
  // Nếu là Thứ 3 (2): lùi 1 ngày
  // ...
  // Nếu là Thứ 7 (6): lùi 5 ngày
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDM(date: Date) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}

function toISO(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** ====== Types (nội bộ) ====== */
type AppointmentItem = { id: number; time?: string; patient?: string; status?: string };
type SlotKey = typeof slotOrder[number];
type ShiftGrid = Record<SlotKey, Record<string, DoctorShift | undefined>>;
type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === "object" && value !== null;

/** ====== Component ====== */
export default function DoctorShifts() {
  const navigate = useNavigate();

  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [allItems, setAllItems] = useState<DoctorShift[]>([]);
  const [shiftIdToApps, setShiftIdToApps] = useState<Record<string, AppointmentItem[]>>({});

  // Filter theo tuần: dùng 1 ngày mốc thuộc tuần đó
  const [dateStr, setDateStr] = useState<string>(toISO(new Date()));

  // State cho cancel shift modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedShift, setSelectedShift] = useState<DoctorShift | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [canceling, setCanceling] = useState(false);

  // Load tất cả shift của bác sĩ (để linh hoạt filter tuần ở client)
  useEffect(() => {
    setLoading(true);
    setError("");
    fetchMyShifts(undefined)
      .then(setAllItems)
      .catch((e) => setError(String(e?.message || e)))
      .finally(() => setLoading(false));
  }, []);

  // Tính header 7 ngày (Thứ 2 → CN)
  // Parse dateStr trực tiếp để tránh timezone issues
  const monday = useMemo(() => getISOWeekStart(dateStr), [dateStr]);

  const headers = useMemo(() => {
    const list: { iso: string; label: string }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      list.push({ iso: toISO(d), label: `${days[i]} ${formatDM(d)}` });
    }
    return list;
  }, [monday]);

  const weekRangeLabel = useMemo(() => {
    const start = new Date(monday);
    const end = new Date(monday);
    end.setDate(monday.getDate() + 6);
    return `${formatDM(start)} - ${formatDM(end)}`;
  }, [monday]);

  // Lập lưới shifts theo tuần (slot x day)
  const grid = useMemo(() => {
    const map: ShiftGrid = {
      MORNING: {},
      AFTERNOON: {},
      EVENING: {},
    };

    const startISO = headers[0]?.iso;
    const endISO = headers[6]?.iso;

    for (const it of allItems) {
      const date = it.date; // yyyy-mm-dd
      if (!startISO || !endISO) continue;
      if (date < startISO || date > endISO) continue;

      const slot = it.shift as (typeof slotOrder)[number]; // MORNING/AFTERNOON/EVENING
      if (!map[slot]) map[slot] = {};
      map[slot][date] = it;
    }
    return map;
  }, [allItems, headers]);

  // Helper function to determine slot based on appointment time
  const getSlotFromTime = (timeStr: string | undefined): typeof slotOrder[number] | null => {
    if (!timeStr) return null;
    const time = timeStr.slice(0, 5); // HH:mm
    const [hours, minutes] = time.split(":").map(Number);
    const totalMinutes = hours * 60 + minutes;
    
    // Morning: 08:00 - 12:00 (480 - 720 minutes)
    if (totalMinutes >= 480 && totalMinutes < 720) return "MORNING";
    // Afternoon: 13:00 - 17:00 (780 - 1020 minutes)
    if (totalMinutes >= 780 && totalMinutes < 1020) return "AFTERNOON";
    // Evening: 18:00 - 21:00 (1080 - 1260 minutes)
    if (totalMinutes >= 1080 && totalMinutes < 1260) return "EVENING";
    
    return null;
  };

  // Tải appointments cho các shift đang hiển thị trong tuần
  // Nhưng phân loại lại theo appointmentTime thực tế, không phải shift type
  useEffect(() => {
    const visible: DoctorShift[] = [];
    for (const slot of slotOrder) {
      for (const h of headers) {
        const it = grid[slot][h.iso];
        if (it) visible.push(it);
      }
    }
    if (!visible.length) {
      setShiftIdToApps({});
      return;
    }

    let cancelled = false;
    (async () => {
      const pairs = await Promise.all(
        visible.map(async (s) => {
          try {
            const res = await http.get(`/appointments/by-shift/${s.id}`);
            const raw = Array.isArray(res.data?.data)
              ? res.data.data
              : Array.isArray(res.data)
              ? res.data
              : [];
            const arr = Array.isArray(raw) ? (raw as unknown[]) : [];
            // map & sort theo time
            const items: AppointmentItem[] = [];
            for (const entry of arr) {
              if (!isRecord(entry)) continue;
              const patientSource = entry.patient;
              const patientName =
                typeof entry.patientName === "string"
                  ? entry.patientName
                  : typeof patientSource === "string"
                  ? patientSource
                  : (isRecord(patientSource) && typeof patientSource.fullName === "string"
                      ? patientSource.fullName
                      : undefined);
              const timeValue =
                typeof entry.appointmentTime === "string"
                  ? entry.appointmentTime
                  : typeof entry.time === "string"
                  ? entry.time
                  : "";
              items.push({
                id: Number(entry.id ?? 0),
                time: timeValue.slice(0, 5),
                patient: patientName,
                status: typeof entry.status === "string" ? entry.status : undefined,
              });
            }
            items.sort((a, b) => (a.time || "").localeCompare(b.time || ""));
            return [String(s.id), items] as [string, AppointmentItem[]];
          } catch {
            return [String(s.id), []] as [string, AppointmentItem[]];
          }
        })
      );
      if (!cancelled) {
        // Reorganize appointments by actual appointmentTime and date
        // Key format: "slot-date" (e.g., "MORNING-2025-11-04")
        const reorganized: Record<string, AppointmentItem[]> = {};
        
        for (const [shiftId, items] of pairs) {
          // Find the shift to get its date
          const shift = visible.find(s => String(s.id) === shiftId);
          if (!shift) continue;
          
          for (const item of items) {
            const slot = getSlotFromTime(item.time);
            if (!slot) continue; // Skip if time doesn't match any slot
            
            const key = `${slot}-${shift.date}`;
            if (!reorganized[key]) {
              reorganized[key] = [];
            }
            reorganized[key].push(item);
          }
        }
        
        // Also keep the original mapping for backward compatibility if needed
        const originalMap: Record<string, AppointmentItem[]> = {};
        for (const [k, v] of pairs) originalMap[k] = v;
        
        // Use reorganized mapping
        setShiftIdToApps(reorganized);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [headers, grid]);

  /** ====== Render ====== */
  return (
    <div className="shift-wrap">
      {/* Filter Bar */}
      <div className="shift-filterbar">
        <div className="left">
          <h5 className="title">My Shift</h5>
          <span className="week-range">Week: {weekRangeLabel}</span>
        </div>

        <div className="right">
          <div className="week-picker">
            <Form.Control
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="date-input"
            />
          </div>

          <Button onClick={() => navigate("/doctor/shift/create")} className="btn-register">
            Đăng ký lịch
          </Button>
        </div>
      </div>

      {/* Error / Loading */}
      {error && (
        <Card body className="border-danger-subtle text-danger mb-3">
          {error}
        </Card>
      )}
      {loading ? (
        <div className="loading-inline">
          <Spinner animation="border" size="sm" />
          <span>Đang tải…</span>
        </div>
      ) : (
        <div className="shift-table-responsive">
          <table className="shift-table table table-bordered align-middle">
            <thead>
              <tr>
                <th className="col-shift">Shift</th>
                {headers.map((h) => (
                  <th key={h.iso} className="col-day">
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slotOrder.map((slot) => (
                <tr key={slot}>
                  <td className="fw-semibold col-shift sticky">
                    {slotLabel[slot]}
                  </td>
                  {headers.map((h) => {
                    const it = grid[slot][h.iso];
                    // Get appointments by slot and date (based on appointmentTime)
                    const appsKey = `${slot}-${h.iso}`;
                    const apps = shiftIdToApps[appsKey] || [];
                    return (
                      <td key={h.iso} className="cell">
                        {it ? (
                          <div className="cell-inner">
                            <ShiftChip 
                              shift={it} 
                              appointments={apps}
                              onCancel={() => {
                                setSelectedShift(it);
                                setShowCancelModal(true);
                                setCancelReason("");
                              }}
                            />
                          </div>
                        ) : (
                          <span className="cell-empty">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Cancel Shift Modal */}
      <Modal show={showCancelModal} onHide={() => !canceling && setShowCancelModal(false)} centered>
        <Modal.Header closeButton={!canceling}>
          <Modal.Title>Hủy ca làm việc</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedShift && (
            <>
              <div className="mb-3">
                <strong>Thông tin ca làm việc:</strong>
                <ul className="mb-0 mt-2">
                  <li>Ngày: {formatDM(parseISODate(selectedShift.date))}</li>
                  <li>Ca: {slotLabel[selectedShift.shift]}</li>
                  <li>Thời gian: {selectedShift.startTime?.slice(0, 5) || "—"} - {selectedShift.endTime?.slice(0, 5) || "—"}</li>
                </ul>
              </div>
              <Form.Group>
                <Form.Label>
                  <strong>Lý do hủy <span className="text-danger">*</span></strong>
                </Form.Label>
                <Form.Control
                  as="textarea"
                  rows={4}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Vui lòng nhập lý do hủy ca làm việc..."
                  disabled={canceling}
                />
                <Form.Text className="text-muted">
                  Lưu ý: Chỉ có thể hủy ca làm việc từ ngày hiện tại trở về sau và không có lịch hẹn nào.
                </Form.Text>
              </Form.Group>
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button 
            variant="secondary" 
            onClick={() => setShowCancelModal(false)} 
            disabled={canceling}
          >
            Hủy
          </Button>
          <Button 
            variant="danger" 
            onClick={handleCancelShift}
            disabled={canceling || !cancelReason.trim()}
          >
            {canceling ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Đang xử lý...
              </>
            ) : (
              "Xác nhận hủy"
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );

  // Handler để hủy shift
  async function handleCancelShift() {
    if (!selectedShift || !cancelReason.trim()) return;

    setCanceling(true);
    try {
      await cancelShift(selectedShift.id, cancelReason.trim());
      await Swal.fire({
        icon: "success",
        title: "Thành công",
        text: "Yêu cầu hủy ca làm việc đã được gửi. Vui lòng chờ phòng khám xét duyệt.",
        confirmButtonText: "OK",
      });
      setShowCancelModal(false);
      setCancelReason("");
      setSelectedShift(null);
      // Reload shifts
      setLoading(true);
      fetchMyShifts(undefined)
        .then(setAllItems)
        .catch((e) => setError(String(e?.message || e)))
        .finally(() => setLoading(false));
    } catch (err: any) {
      const errorMessage = err?.response?.data?.message || err?.message || "Không thể hủy ca làm việc";
      await Swal.fire({
        icon: "error",
        title: "Lỗi",
        text: errorMessage,
        confirmButtonText: "OK",
      });
    } finally {
      setCanceling(false);
    }
  }
}

/** ====== Small atom ====== */
function ShiftChip({ 
  shift, 
  appointments,
  onCancel 
}: { 
  shift: DoctorShift; 
  appointments: AppointmentItem[];
  onCancel: () => void;
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const shiftDate = parseISODate(shift.date);
  shiftDate.setHours(0, 0, 0, 0);
  
  // Kiểm tra có thể hủy: không có appointments và ngày >= hôm nay
  const canCancel = appointments.length === 0 && shiftDate >= today;

  return (
    <div className="shift-chip">
      <div className="shift-chip-header">
        <span className="shift-chip-badge">Đã đăng ký</span>
        <div className="shift-chip-meta">
          {canCancel && (
            <Button
              variant="outline-danger"
              size="sm"
              className="ms-2"
              onClick={(e) => {
                e.stopPropagation();
                onCancel();
              }}
              style={{ fontSize: "0.75rem", padding: "0.125rem 0.5rem" }}
              title="Hủy ca làm việc"
            >
              Hủy
            </Button>
          )}
        </div>
        {shift.note && <span className="shift-chip-note">{shift.note}</span>}
      </div>
      <div className="shift-chip-body">
        {appointments.length > 0 ? (
          appointments.map((a) => (
            <AppointmentChip
              key={a.id}
              time={a.time}
              patient={a.patient}
              status={a.status}
            />
          ))
        ) : (
          <span className="cell-placeholder">Chưa có lịch hẹn</span>
        )}
      </div>
    </div>
  );
}

function AppointmentChip({
  time,
  patient,
  status,
}: {
  time?: string;
  patient?: string;
  status?: string;
}) {
  const s = String(status || "").toLowerCase().replace(/_/g, "-");
  const cls = s ? `appt appt-${s}` : "appt appt-default";
  return (
    <div className={cls} title={status || ""}>
      <span className="appt-left">
        <span className="time">{(time || "--:--").slice(0, 5)}</span>
        <span className="patient">{patient || "Patient"}</span>
      </span>
      <span className="status">{status || "-"}</span>
    </div>
  );
}