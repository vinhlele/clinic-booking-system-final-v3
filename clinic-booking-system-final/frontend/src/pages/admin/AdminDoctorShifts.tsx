import { useEffect, useMemo, useState } from "react";
import { Card, Col, Dropdown, DropdownButton, Form, Row, Spinner } from "react-bootstrap";
import { fetchShiftsInWeek, type AdminShift } from "../../api/shift";
import { fetchSpecialties, type Specialty } from "../../api/specialty";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const slotOrder = ["MORNING", "AFTERNOON", "EVENING"] as const;

function getISOWeekStart(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day; // Monday as start
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}
function toISO(date: Date) { return date.toISOString().slice(0, 10); }
function formatDM(date: Date) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}

export default function AdminDoctorShifts() {
  const [dateStr, setDateStr] = useState<string>(toISO(new Date()));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [items, setItems] = useState<AdminShift[]>([]);
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [currentSpecId, setCurrentSpecId] = useState<number | null>(null);

  useEffect(() => { fetchSpecialties().then(setSpecialties).catch(() => {}); }, []);

  const monday = useMemo(() => getISOWeekStart(new Date(dateStr)), [dateStr]);
  const headers = useMemo(() => {
    const list: { iso: string; label: string }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      list.push({ iso: toISO(d), label: `${days[i]} ${formatDM(d)}` });
    }
    return list;
  }, [monday]);
  const rangeLabel = useMemo(() => {
    const s = new Date(monday); const e = new Date(monday); e.setDate(monday.getDate() + 6);
    return `${formatDM(s)} - ${formatDM(e)}`;
  }, [monday]);

  useEffect(() => {
    const sISO = headers[0]?.iso; const eISO = headers[6]?.iso;
    if (!sISO || !eISO) return;
    setLoading(true); setError("");
    fetchShiftsInWeek(sISO, eISO)
      .then(setItems)
      .catch((e) => setError(String(e?.message || e)))
      .finally(() => setLoading(false));
  }, [headers]);

  const filtered = useMemo(() => {
    if (!currentSpecId) return items;
    const specName = specialties.find(s => s.id === currentSpecId)?.name;
    if (!specName) return items;
    return items.filter(it => (it.specialtyName || "") === specName);
  }, [items, currentSpecId, specialties]);

  const grid = useMemo(() => {
    const map: Record<string, Record<string, AdminShift[]>> = { MORNING: {}, AFTERNOON: {}, EVENING: {} } as any;
    for (const it of filtered) {
      const date = it.date; const slot = it.shiftType as any;
      if (!map[slot][date]) map[slot][date] = [];
      map[slot][date].push(it);
    }
    return map;
  }, [filtered]);

  return (
    <>
      <Row className="align-items-center mb-3">
        <Col>
          <h5 className="mb-1">Shifts by Week</h5>
          <div className="text-muted small">{rangeLabel}</div>
        </Col>
        <Col className="d-flex justify-content-end align-items-center gap-2 flex-wrap">
          <Form.Control type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} style={{ maxWidth: 170 }} />
          <DropdownButton id="filter-spec" title={currentSpecId ? (specialties.find(s => s.id === currentSpecId)?.name || "By specialty") : "All specialties"} variant="light">
            <Dropdown.Item active={!currentSpecId} onClick={() => setCurrentSpecId(null)}>All</Dropdown.Item>
            <Dropdown.Divider />
            {specialties.map(s => (
              <Dropdown.Item key={s.id} active={currentSpecId===s.id} onClick={() => setCurrentSpecId(s.id)}>{s.name}</Dropdown.Item>
            ))}
          </DropdownButton>
        </Col>
      </Row>

      {error && <Card body className="border-danger-subtle text-danger mb-3">{error}</Card>}
      {loading ? (
        <div className="d-flex align-items-center gap-2"><Spinner animation="border" size="sm" /><span>Loading…</span></div>
      ) : (
        <div className="table-responsive">
          <table className="table table-bordered align-middle">
            <thead>
              <tr>
                <th style={{width:120}}>Shift</th>
                {headers.map(h => (<th key={h.iso}>{h.label}</th>))}
              </tr>
            </thead>
            <tbody>
              {slotOrder.map(slot => (
                <tr key={slot}>
                  <td className="fw-semibold">{slot}</td>
                  {headers.map(h => {
                    const list = grid[slot][h.iso] || [];
                    return (
                      <td key={h.iso}>
                        {list.length === 0 ? (
                          <span className="text-muted small">—</span>
                        ) : (
                          <div className="d-flex flex-column gap-1">
                            {list.map((it, idx) => (
                              <div key={idx} className="small">
                                <span className="fw-semibold">{it.doctorName || `#${it.doctorId}`}</span>
                                {it.specialtyName ? <span className="text-muted"> · {it.specialtyName}</span> : null}
                              </div>
                            ))}
                          </div>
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
    </>
  );
}



