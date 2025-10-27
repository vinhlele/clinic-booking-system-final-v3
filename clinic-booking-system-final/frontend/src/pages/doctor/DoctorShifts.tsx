import { useEffect, useMemo, useState } from "react";
import { Button, Card, Col, Form, Row, Spinner } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { fetchMyShifts, type DoctorShift } from "../../api/shift";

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

function formatDM(date: Date) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}
function toISO(date: Date) {
  return date.toISOString().slice(0, 10);
}
// (quarter helpers removed)

export default function DoctorShifts() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [allItems, setAllItems] = useState<DoctorShift[]>([]);

  // Week-only filter by a chosen date
  const [dateStr, setDateStr] = useState<string>(toISO(new Date()));

  useEffect(() => {
    setLoading(true);
    setError("");
    // fetch all to allow flexible client-side filtering
    fetchMyShifts(undefined)
      .then(setAllItems)
      .catch((e) => setError(String(e?.message || e)))
      .finally(() => setLoading(false));
  }, []);

  const baseDate = useMemo(() => new Date(dateStr), [dateStr]);

  const monday = useMemo(() => getISOWeekStart(baseDate), [baseDate]);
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

  const grid = useMemo(() => {
    const map: Record<string, Record<string, DoctorShift | undefined>> = {};
    for (const slot of slotOrder) map[slot] = {} as any;
    // only include shifts in this week range
    const startISO = headers[0]?.iso;
    const endISO = headers[6]?.iso;
    const startDate = startISO ? new Date(startISO) : undefined;
    const endDate = endISO ? new Date(endISO) : undefined;
    for (const it of allItems) {
      const date = it.date; // yyyy-mm-dd
      const d = new Date(date);
      if (startDate && endDate && (d < startDate || d > endDate)) continue;
      const slot = it.shift as any;
      map[slot][date] = it;
    }
    return map;
  }, [allItems, headers]);

  return (
    <>
      <Row className="align-items-center mb-3">
        <Col><h5 className="mb-0">My Shifts</h5></Col>
        <Col className="d-flex justify-content-end align-items-center gap-2 flex-wrap">
          <Form.Control type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} style={{ maxWidth: 170 }} />
          <span className="text-muted small">({weekRangeLabel})</span>
          <Button onClick={() => navigate("/shifts/create")}>Đăng ký lịch</Button>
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
                <th style={{width: 120}}>Shift</th>
                {headers.map((h) => (
                  <th key={h.iso}>{h.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slotOrder.map((slot) => (
                <tr key={slot}>
                  <td className="fw-semibold">{slot}</td>
                  {headers.map((h) => {
                    const it = grid[slot][h.iso];
                    return (
                      <td key={h.iso} style={{height: 72}}>
                        {it ? (
                          <div className="small">
                            <div>{it.startTime?.slice(0,5)} - {it.endTime?.slice(0,5)}</div>
                            <div>Max: {it.maxPatients ?? 10}</div>
                            {it.note && <div className="text-muted">{it.note}</div>}
                          </div>
                        ) : (
                          <span className="text-muted small">—</span>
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


