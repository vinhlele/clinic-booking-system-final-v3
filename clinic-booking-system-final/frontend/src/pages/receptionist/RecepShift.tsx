import { useEffect, useMemo, useState } from "react";
import { Card, Form, Spinner } from "react-bootstrap";
import Button from "../../components/common/Button";
import { http } from "../../api/http";
import { fetchDoctorsAll, type Doctor } from "../../api/doctor";
import "../../styles/shift.css";

type ShiftType = "MORNING" | "AFTERNOON" | "EVENING" | string;
type UnknownRecord = Record<string, unknown>;

type ShiftItem = {
  id: number;
  date: string; // yyyy-mm-dd
  shift: ShiftType;
  doctorId: number;
  doctorName: string;
  specialtyName?: string;
};

type DoctorInShift = {
  shiftId: number;
  doctorId?: number;
  doctorName: string;
};

type TableRow = {
  key: string;
  shiftLabel: string;
  shiftType: string;
  shiftDate: string;
  specialtyName: string;
  doctors: DoctorInShift[];
  showShiftCell: boolean;
  shiftRowSpan: number;
};

const SHIFT_LABEL: Record<string, string> = {
  MORNING: "Morning",
  AFTERNOON: "Afternoon",
  EVENING: "Evening",
};

function toISODateInput(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

export default function RecepShift() {
  const [date, setDate] = useState<string>(() => toISODateInput(new Date()));
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [shifts, setShifts] = useState<ShiftItem[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("");

  async function loadAllByDate(targetDate: string) {
    setLoading(true);
    setError("");
    try {
      const res = await http.get(`/shifts/by-date?date=${encodeURIComponent(targetDate)}`);
      const raw = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
        ? res.data
        : [];
      const data = Array.isArray(raw) ? (raw as unknown[]) : [];
      const normalized = data.map(normalizeShiftItem);
      setShifts(normalized);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load shifts";
      setError(message);
      setShifts([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadByDoctor(doctorId: number, targetDate: string) {
    setLoading(true);
    setError("");
    try {
      const res = await http.get(`/shifts/by-doctor/${doctorId}?date=${encodeURIComponent(targetDate)}`);
      const raw = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
        ? res.data
        : [];
      const data = Array.isArray(raw) ? (raw as unknown[]) : [];
      const normalized = data.map(normalizeShiftItem);
      setShifts(normalized);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load shifts by doctor";
      setError(message);
      setShifts([]);
    } finally {
      setLoading(false);
    }
  }


  function normalizeShiftItem(raw: unknown): ShiftItem {
    const source = isRecord(raw) ? raw : {};
    const doctorSource = isRecord(source.doctor) ? source.doctor : undefined;
    const specialtySource = isRecord(source.specialty) ? source.specialty : undefined;
    const specialtyName =
      (typeof source.specialtyName === "string" && source.specialtyName) ||
      (specialtySource && typeof specialtySource["name"] === "string" && (specialtySource["name"] as string)) ||
      (doctorSource && typeof doctorSource["specialtyName"] === "string" && (doctorSource["specialtyName"] as string)) ||
      undefined;

    return {
      id: Number(source.id ?? 0),
      date:
        (typeof source.date === "string" && source.date) ||
        (typeof source.shiftDate === "string" && source.shiftDate) ||
        "",
      shift:
        (typeof source.shift === "string" && source.shift) ||
        (typeof source.shiftType === "string" && source.shiftType) ||
        (typeof source.type === "string" && source.type) ||
        "",
      doctorId: Number(
        typeof source.doctorId === "number"
          ? source.doctorId
          : doctorSource && typeof doctorSource["id"] === "number"
          ? (doctorSource["id"] as number)
          : 0
      ),
      doctorName:
        (typeof source.doctorName === "string" && source.doctorName) ||
        (doctorSource && typeof doctorSource["fullName"] === "string" && (doctorSource["fullName"] as string)) ||
        (doctorSource && typeof doctorSource["name"] === "string" && (doctorSource["name"] as string)) ||
        "",
      specialtyName,
    };
  }

  // Load doctors and initial data
  useEffect(() => {
    fetchDoctorsAll().then(setDoctors).catch(() => {});
    loadAllByDate(date);
  }, []);

  // Auto-filter when date changes
  useEffect(() => {
    if (selectedDoctorId) {
      loadByDoctor(Number(selectedDoctorId), date);
    } else {
      loadAllByDate(date);
    }
  }, [date]);

  // Auto-filter when doctor selection changes
  useEffect(() => {
    if (selectedDoctorId) {
      loadByDoctor(Number(selectedDoctorId), date);
    } else {
      loadAllByDate(date);
    }
  }, [selectedDoctorId]);

  const onClearDoctorFilter = () => {
    setSelectedDoctorId("");
    // This will trigger the useEffect to reload all
  };

  const tableRows = useMemo(() => {
    type SpecialtyGroup = { name: string; doctors: DoctorInShift[] };
    type ShiftGroup = {
      key: string;
      shiftType: string;
      shiftLabel: string;
      date: string;
      specialties: Map<string, SpecialtyGroup>;
    };

    const shiftMap = new Map<string, ShiftGroup>();

    shifts.forEach((shift) => {
      const shiftType = shift.shift || "UNKNOWN";
      const key = `${shift.date || ""}__${shiftType}`;
      let shiftGroup = shiftMap.get(key);
      if (!shiftGroup) {
        shiftGroup = {
          key,
          shiftType,
          shiftLabel: SHIFT_LABEL[shiftType] ?? shiftType,
          date: shift.date,
          specialties: new Map<string, SpecialtyGroup>(),
        };
        shiftMap.set(key, shiftGroup);
      }

      const specialtyName = shift.specialtyName || "—";
      let specialtyGroup = shiftGroup.specialties.get(specialtyName);
      if (!specialtyGroup) {
        specialtyGroup = { name: specialtyName, doctors: [] };
        shiftGroup.specialties.set(specialtyName, specialtyGroup);
      }

      specialtyGroup.doctors.push({
        shiftId: shift.id,
        doctorId: shift.doctorId,
        doctorName: shift.doctorName || "—",
      });
    });

    const rows: TableRow[] = [];

    shiftMap.forEach((group) => {
      const specialties = Array.from(group.specialties.values()).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      const totalRows = specialties.length || 1;

      let isFirstRowOfShift = true;

      specialties.forEach((spec) => {
        const doctors = spec.doctors.length
          ? spec.doctors
          : [{ shiftId: -1, doctorName: "—" }];
        
        rows.push({
          key: `${group.key}-${spec.name}`,
          shiftLabel: group.shiftLabel,
          shiftType: group.shiftType,
          shiftDate: group.date,
          specialtyName: spec.name,
          doctors,
          showShiftCell: isFirstRowOfShift,
          shiftRowSpan: isFirstRowOfShift ? totalRows : 0,
        });

        isFirstRowOfShift = false;
      });
    });

    return rows;
  }, [shifts]);

  return (
    <div className="shift-wrap">
      {/* Filter Bar */}
      <div className="shift-filterbar">
        <div className="left">
          <h5 className="title">Daily Shifts</h5>
        </div>

        <div className="right d-flex flex-column flex-md-row gap-2">
          <Form.Control
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="date-input"
          />

          <Form.Select
            value={selectedDoctorId}
            onChange={(e) => setSelectedDoctorId(e.target.value)}
          >
            <option value="">-- All doctors --</option>
            {doctors.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.fullName} {d.specialtyName ? `- ${d.specialtyName}` : ""}
              </option>
            ))}
          </Form.Select>

          <Button variant="outline-secondary" size="md" onClick={onClearDoctorFilter} disabled={loading}>
            Reset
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
                <th className="col-spec">Specialty</th>
                <th className="col-doctor">Doctors</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.length === 0 && (
                <tr>
                  <td colSpan={3} className="text-center">
                    {loading ? "Loading..." : "No data"}
                  </td>
                </tr>
              )}
              {tableRows.map((row) => {
                return (
                  <tr key={row.key}>
                    {row.showShiftCell && (
                      <td rowSpan={row.shiftRowSpan} className="align-middle">
                        <div className="fw-semibold text-uppercase">{row.shiftLabel}</div>
                        <div className="text-muted small">{row.shiftDate}</div>
                      </td>
                    )}
                    <td className="align-middle">{row.specialtyName}</td>
                    <td>
                      <div className="cell-inner">
                        <div className="appt-list">
                          {row.doctors.length > 0 ? (
                            row.doctors.map((doctor) => (
                              <DoctorChip
                                key={doctor.shiftId}
                                doctorName={doctor.doctorName}
                                specialtyName={row.specialtyName}
                              />
                            ))
                          ) : (
                            <span className="cell-empty">—</span>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** ====== Doctor Chip Component ====== */
function DoctorChip({
  doctorName,
  specialtyName,
}: {
  doctorName: string;
  specialtyName?: string;
}) {
  return (
    <div className="appt appt-default" style={{ justifyContent: "flex-start" }}>
      <span className="appt-left">
        <span className="doctor-name" style={{ fontWeight: 600 }}>{doctorName}</span>
        {specialtyName && <span className="specialty-name text-muted" style={{ fontSize: "11px" }}> · {specialtyName}</span>}
      </span>
    </div>
  );
}
