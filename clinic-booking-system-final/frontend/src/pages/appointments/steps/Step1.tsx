import { useEffect, useState } from "react";
import { Card, Col, Form, Row, Spinner } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { useAppt } from "../../../contexts/AppointmentContext";
import { fetchSpecialties, type Specialty } from "../../../api/specialty";
import { fetchDoctorsBySpecialty, type Doctor } from "../../../api/doctor";
import "../../../styles/appointment.css";

function resolveDoctorAvatar(doctor: Doctor): string | undefined {
  return (
    doctor.avatarUrl ??
    doctor.imageUrl ??
    doctor.photoUrl ??
    doctor.profileImage ??
    undefined
  );
}

export default function Step1Select() {
  const { state, dispatch } = useAppt();
  const navigate = useNavigate();
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [loadingSpec, setLoadingSpec] = useState(true);

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loadingDoc, setLoadingDoc] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setSpecialties(await fetchSpecialties());
      } finally {
        setLoadingSpec(false);
      }
    })();
  }, []);

  useEffect(() => {
    setDoctors([]);
    setLoadingDoc(false);
    dispatch({ type: "SET_DOCTOR", id: null });
    if (!state.specialtyId) {
      return;
    }
    setLoadingDoc(true);
    (async () => {
      try {
        const data = await fetchDoctorsBySpecialty(Number(state.specialtyId));
        setDoctors(data);
      } finally {
        setLoadingDoc(false);
      }
    })();
  }, [state.specialtyId]);

  const canNext = !!state.doctorId;

  return (
    <div className="appt-card p-4">
      <div className="appt-bottom justify-content-end">
        <button
          className="btn-register"
          onClick={() => navigate("/group-health")}
        >
          Đăng ký khám sức khỏe tập thể
        </button>
      </div>

      <Card className="appt-inner-card mb-4">
        <Card.Body className="d-flex flex-column flex-lg-row gap-3 align-items-lg-center">
          <div className="flex-grow-1 w-100">
            <Form.Label className="appt-label mb-2">Select Specialty</Form.Label>
            <Form.Select
              value={state.specialtyId ?? ""}
              onChange={(e) =>
                dispatch({
                  type: "SET_SPECIALTY",
                  id: e.target.value ? Number(e.target.value) : null,
                  name: e.target.selectedOptions[0]?.text,
                })
              }
              disabled={loadingSpec}
            >
              <option value="">-- Choose --</option>
              {specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Form.Select>
          </div>
          {loadingSpec && (
            <div className="text-muted small d-flex align-items-center gap-2">
              <Spinner size="sm" /> Đang tải chuyên khoa…
            </div>
          )}
        </Card.Body>
      </Card>

      <Card className="appt-inner-card mb-4">
        <Card.Body>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div className="appt-heading mb-0">Doctors by Specialty</div>
            {state.specialtyName ? (
              <span className="appt-chip-secondary">{state.specialtyName}</span>
            ) : null}
          </div>

          {!state.specialtyId && (
            <div className="appt-empty-state">
              Hãy chọn chuyên khoa để xem danh sách bác sĩ phù hợp.
            </div>
          )}

          {state.specialtyId && loadingDoc && (
            <div className="appt-empty-state">
              <Spinner size="sm" /> Đang tải danh sách bác sĩ…
            </div>
          )}

          {state.specialtyId && !loadingDoc && doctors.length === 0 && (
            <div className="appt-empty-state">
              Không tìm thấy bác sĩ cho chuyên khoa này.
            </div>
          )}

          {state.specialtyId && doctors.length > 0 && (
            <Row className="g-3">
              {doctors.map((d) => {
                const active = state.doctorId === d.id;
                const avatar = resolveDoctorAvatar(d);
                return (
                  <Col md={6} key={d.id}>
                    <Card
                      className={`doctor-card doctor-card--with-avatar ${active ? "active" : ""}`}
                      role="button"
                      onClick={() =>
                        dispatch({
                          type: "SET_DOCTOR",
                          id: Number(d.id),
                          fullName: d.fullName,
                          degree: d.degree,
                          experience: d.experience,
                          avatarUrl: avatar,
                          description: d.description,
                          specialtyName: d.specialtyName,
                        })
                      }
                    >
                      <Card.Body className="d-flex gap-3">
                        <div className="doctor-card__avatar">
                          <img src={avatar || "/assets/logo.png"} alt={d.fullName} />
                        </div>
                        <div className="doctor-card__content">
                          <div className="doctor-name">{d.fullName}</div>
                          <div className="doctor-degree">
                            {d.degree ? `Degree: ${d.degree}` : "Degree: N/A"}
                          </div>
                          <div className="doctor-card__meta">
                            {d.experience || "Kinh nghiệm chưa cập nhật"}
                          </div>
                          {d.description && (
                            <div className="doctor-card__description text-muted small mt-1">
                              {d.description}
                            </div>
                          )}
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                );
              })}
            </Row>
          )}
        </Card.Body>
      </Card>

      <div className="appt-header mb-4 justify-content-end">
        {state.doctorId && (
          <div className="appt-selected-tag">
            Đang chọn&nbsp;
            <strong>
              {state.doctorFullName}
              {state.doctorDegree ? ` · ${state.doctorDegree}` : ""}
            </strong>
          </div>
        )}
      </div>

      <div className="appt-bottom justify-content-end">
        <button
          className="btn-next"
          disabled={!canNext}
          onClick={() => dispatch({ type: "SET_STEP", step: 2 })}
        >
          Tiếp tục
        </button>
      </div>
    </div>
  );
}
