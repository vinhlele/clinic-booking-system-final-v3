import { useMemo, useState, useEffect } from "react";
import { Alert, Card, Col, Row, Spinner } from "react-bootstrap";
import { useSearchParams } from "react-router-dom";
import { useAppt } from "../../../contexts/AppointmentContext";
import { bookAppointment, type Appointment } from "../../../api/appointment";
import { http } from "../../../api/http";
import { fetchDoctorById } from "../../../api/doctor";
import { useAuth } from "../../../hooks/useAuth";
import { getDoctorImagePathWithFallback } from "../../../utils/doctorImage";

type PaymentMethod = "VNPAY";

const VNPAY_OPTION = {
  value: "VNPAY" as PaymentMethod,
  label: "VNPay",
  description: "Thanh toán qua VNPay - Hỗ trợ quét QR hoặc thanh toán trực tuyến qua ứng dụng ngân hàng.",
};

const formatCurrency = (value: number) =>
  value.toLocaleString("vi-VN", { style: "currency", currency: "VND" });

function formatDate(dateISO?: string) {
  if (!dateISO) return "";
  const date = new Date(dateISO);
  return date.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function Step4Review() {
  const { state, dispatch } = useAppt();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<"IDLE" | "PROCESSING" | "SUCCESS" | "FAILED">(
    "IDLE"
  );
  const [transactionCode, setTransactionCode] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);
  const [pendingAppointmentNo, setPendingAppointmentNo] = useState<string | null>(null);
  const [consultationFee, setConsultationFee] = useState<number | null>(null);
  const [loadingFee, setLoadingFee] = useState(false);

  // Xử lý kết quả thanh toán từ PaymentResult
  useEffect(() => {
    const paymentSuccess = searchParams.get('paymentSuccess');
    const paymentFailed = searchParams.get('paymentFailed');
    const appointmentNo = searchParams.get('appointmentNo');
    const paymentMessage = searchParams.get('message');

    if (paymentSuccess === 'true') {
      setMessage('Thanh toán thành công! Lịch hẹn của bạn đã được xác nhận.');
      setPaymentStatus('SUCCESS');
      if (appointmentNo) {
        setTransactionCode(appointmentNo);
      }
      // Xóa query params sau khi xử lý
      searchParams.delete('paymentSuccess');
      searchParams.delete('appointmentNo');
      setSearchParams(searchParams, { replace: true });
    } else if (paymentFailed === 'true') {
      setError(paymentMessage || 'Thanh toán thất bại. Vui lòng thử lại.');
      setPaymentStatus('FAILED');
      if (appointmentNo) {
        setPendingAppointmentNo(appointmentNo);
        setTransactionCode(appointmentNo);
      }
      // Xóa query params sau khi xử lý
      searchParams.delete('paymentFailed');
      searchParams.delete('appointmentNo');
      searchParams.delete('message');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Lấy consultationFee từ backend
  useEffect(() => {
    if (state.doctorId && state.appointmentType === "ONLINE") {
      setLoadingFee(true);
      fetchDoctorById(state.doctorId)
        .then((doctor) => {
          if (doctor.consultationFee) {
            setConsultationFee(doctor.consultationFee);
          } else {
            setConsultationFee(200_000); // Default fallback
          }
        })
        .catch((err) => {
          console.error("Failed to fetch consultation fee:", err);
          setConsultationFee(200_000); // Default fallback
        })
        .finally(() => {
          setLoadingFee(false);
        });
    }
  }, [state.doctorId, state.appointmentType]);

  const patientCount = state.patientSelections.length;
  const billedPatients = Math.max(1, patientCount);
  // Tính số tiền: consultationFee * số lượng hồ sơ bệnh nhân
  const baseFeePerPatient = consultationFee ?? 200_000; // Fallback nếu chưa load được
  const totalAmount = baseFeePerPatient * billedPatients;

  const shiftSummaryText =
    state.shiftLabel || state.shiftName || "Chưa chọn ca khám";

  const totalLabel = useMemo(
    () => formatCurrency(totalAmount),
    [totalAmount]
  );

  const canSubmit =
    !submitting &&
    paymentStatus !== "SUCCESS" &&
    state.specialtyId &&
    state.doctorId &&
    state.shiftId &&
    state.dateISO &&
    patientCount > 0;

  const handlePaymentAndConfirm = async () => {
    if (!state.specialtyId || !state.doctorId) {
      setError("Thiếu thông tin bác sĩ hoặc chuyên khoa. Vui lòng quay lại bước 1.");
      return;
    }
    if (!state.dateISO) {
      setError("Vui lòng chọn ngày khám.");
      return;
    }
    if (!state.shiftId) {
      setError("Vui lòng chọn ca khám.");
      return;
    }
    if (patientCount === 0) {
      setError("Hãy thêm ít nhất một bệnh nhân vào danh sách.");
      return;
    }

    setError(null);
    setMessage(null);
    setSubmitting(true);
    setPaymentStatus("PROCESSING");

    const appointmentType =
      state.appointmentType === "ONLINE" ? "ONLINE" : "OFFLINE"; // Backend expects "OFFLINE" but context uses "ONSITE"

    const appointmentReason =
      state.patientSelections
        .map((p) => p.reason?.trim())
        .filter(Boolean)
        .join("; ") || undefined;

    const patientsPayload = state.patientSelections.map((p) =>
      p.patientInfoId
        ? { id: p.patientInfoId }
        : {
            fullName: p.fullName,
            gender: p.gender,
            phoneNumber: p.phoneNumber,
            dob: p.dob,
            relationship: p.relationship,
          }
    );

    try {
      const patientId = user?.id ? Number(user.id) : null;
      if (!patientId) {
        throw new Error("Không tìm thấy thông tin người dùng. Vui lòng đăng nhập lại.");
      }

      // 1. Nếu là OFFLINE (ONSITE): tạo appointment trực tiếp, không cần thanh toán
      if (appointmentType === "OFFLINE" || state.appointmentType === "ONSITE") {
        const res = await bookAppointment(
          {
            appointment: {
              reason: appointmentReason,
              type: appointmentType,
            },
            shiftId: state.shiftId ?? undefined,
            patients: patientsPayload,
          },
          {
            specialtyId: state.specialtyId,
            doctorId: state.doctorId,
          }
        );

        if (!res.ok || !res.data) {
          throw new Error(res.error || "Đặt lịch thất bại");
        }

        const appointmentNo = res.data.appointmentNo;
        if (!appointmentNo) {
          throw new Error("Không nhận được mã lịch hẹn từ server");
        }

        setTransactionCode(appointmentNo);
        setConfirmedAppointment({ ...res.data, status: "CONFIRMED" });
        setMessage("Đặt lịch thành công! Lịch hẹn đã được xác nhận.");
        setPaymentStatus("SUCCESS");
        setSubmitting(false);
        return;
      }

      // 2. Nếu là ONLINE: tạo appointment với status PENDING_CONFIRMATION trước, sau đó tạo payment URL
      if (appointmentType === "ONLINE") {
        try {
          let appointmentNo = pendingAppointmentNo;

          // Nếu chưa có appointment (chưa thanh toán lần nào), tạo mới
          if (!appointmentNo) {
            const res = await bookAppointment(
              {
                appointment: {
                  reason: appointmentReason,
                  type: appointmentType,
                },
                shiftId: state.shiftId ?? undefined,
                patients: patientsPayload,
              },
              {
                specialtyId: state.specialtyId,
                doctorId: state.doctorId,
              }
            );

            if (!res.ok || !res.data) {
              throw new Error(res.error || "Đặt lịch thất bại");
            }

            const newAppointmentNo = res.data.appointmentNo;
            if (!newAppointmentNo) {
              throw new Error("Không nhận được mã lịch hẹn từ server");
            }
            appointmentNo = newAppointmentNo;
            setPendingAppointmentNo(newAppointmentNo);
          }

          // Tạo payment URL với appointmentNo (mới hoặc đã có)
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
          // Sau khi thanh toán, VNPay sẽ gọi callback về backend
          // Backend sẽ update status thành CONFIRMED nếu thanh toán thành công
          window.location.href = paymentUrl;
        } catch (paymentErr: unknown) {
          const paymentMessage =
            paymentErr instanceof Error
              ? paymentErr.message
              : "Không thể tạo link thanh toán. Vui lòng thử lại.";
          setError(paymentMessage);
          setPaymentStatus("FAILED");
          setSubmitting(false);
        }
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Không thể hoàn tất đặt lịch. Vui lòng thử lại.";
      setError(message);
      setPaymentStatus("FAILED");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="appt-card p-4">
      <div className="mb-4">
        <Card className="p-3 mb-3">
          <Row className="g-3 align-items-center">
            <Col md={4} className="text-center">
              <div
                className="rounded-circle overflow-hidden bg-light mx-auto"
                style={{ width: 88, height: 88 }}
              >
                {getDoctorImagePathWithFallback(state.doctorFullName) ? (
                  <img
                    src={getDoctorImagePathWithFallback(state.doctorFullName)!}
                    alt={state.doctorFullName || "Doctor"}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.style.display = 'none';
                      const placeholder = target.parentElement?.querySelector('.doctor-avatar-placeholder');
                      if (placeholder) {
                        (placeholder as HTMLElement).style.display = 'flex';
                      }
                    }}
                  />
                ) : null}
                <div 
                  className="doctor-avatar-placeholder"
                  style={{ 
                    display: getDoctorImagePathWithFallback(state.doctorFullName) ? 'none' : 'flex',
                    width: '88px',
                    height: '88px',
                    backgroundColor: '#e9ecef',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#6c757d',
                    fontSize: '32px',
                    fontWeight: 'bold',
                    borderRadius: '50%'
                  }}
                >
                  {state.doctorFullName?.charAt(0)?.toUpperCase() || 'BS'}
                </div>
              </div>
              <div className="fw-semibold mt-3">
                {state.doctorFullName}
                {state.doctorDegree ? ` - ${state.doctorDegree}` : ""}
              </div>
              <div className="text-primary">{state.specialtyName}</div>
            </Col>
            <Col md={8}>
              <Row className="g-3">
                <Col sm={6}>
                  <div className="text-muted small">Ngày khám</div>
                  <div className="fw-semibold">{formatDate(state.dateISO)}</div>
                </Col>
                <Col sm={6}>
                  <div className="text-muted small">Ca khám</div>
                  <div className="fw-semibold">{shiftSummaryText}</div>
                </Col>
                {confirmedAppointment?.appointmentTime && (
                  <Col sm={6}>
                    <div className="text-muted small">Giờ khám</div>
                    <div className="fw-semibold">{confirmedAppointment.appointmentTime}</div>
                  </Col>
                )}llllllllllllllllllllllllllllllll
                <Col sm={6}>
                  <div className="text-muted small">Hình thức</div>
                  <div className="fw-semibold">
                    {state.appointmentType === "ONLINE"
                      ? "Khám trực tuyến"
                      : state.appointmentType === "ONSITE"
                      ? "Khám trực tiếp"
                      : "Chưa chọn"}
                  </div>
                </Col>
                <Col sm={6}>
                  <div className="text-muted small">Số bệnh nhân</div>
                  <div className="fw-semibold">{patientCount}</div>
                </Col>
              </Row>
            </Col>
          </Row>
        </Card>

        <Card className="p-3 mb-3">
          <h5>Danh sách bệnh nhân</h5>
          {state.patientSelections.length === 0 ? (
            <div className="text-muted">
              Chưa có bệnh nhân nào được chọn.
            </div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {state.patientSelections.map((patient, index) => (
                <div
                  key={`${patient.patientInfoId ?? "manual"}-${index}`}
                  className="border rounded-3 p-3"
                >
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <div className="fw-semibold">{patient.fullName}</div>
                      <div className="text-muted small">
                        {patient.gender}
                        {patient.dob ? ` · ${patient.dob}` : ""}
                      </div>
                      <div className="text-muted small">
                        {patient.phoneNumber}
                      </div>
                      <div className="text-muted small">
                        {patient.relationship || "Mối quan hệ chưa cập nhật"}
                      </div>
                    </div>
                    <span className="badge bg-light text-dark">
                      {patient.patientInfoId ? "Hồ sơ đã lưu" : "Nhập thủ công"}
                    </span>
                  </div>
                  {patient.reason && (
                    <div className="mt-2">
                      <div className="text-muted small">Lý do khám</div>
                      <div>{patient.reason}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Chỉ hiển thị phần thanh toán nếu là khám trực tuyến (ONLINE) */}
        {state.appointmentType === "ONLINE" ? (
          <Card className="p-3 mb-3">
            <h5 className="mb-3">Thanh toán</h5>
            <div className="mb-4">
              <div
                className={[
                  "payment-method-card",
                  paymentStatus === "SUCCESS" ? "completed" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{ maxWidth: "500px" }}
              >
                <div className="payment-method-card__body" style={{ width: "100%" }}>
                  <div className="payment-method-card__label">{VNPAY_OPTION.label}</div>
                  <div className="payment-method-card__desc">{VNPAY_OPTION.description}</div>
                </div>
              </div>
            </div>

            <div className="payment-summary mb-3">
              {loadingFee ? (
                <div className="text-center py-3">
                  <Spinner size="sm" className="me-2" />
                  Đang tải thông tin phí khám...
                </div>
              ) : (
                <>
                  <div className="payment-summary__row">
                    <span>Phí khám ({billedPatients} {billedPatients === 1 ? 'bệnh nhân' : 'bệnh nhân'})</span>
                    <span>{formatCurrency(baseFeePerPatient)} x {billedPatients}</span>
                  </div>
                  <div className="payment-summary__total">
                    <span>Tổng thanh toán</span>
                    <span>{totalLabel}</span>
                  </div>
                </>
              )}
            </div>

            {transactionCode && (
              <Alert variant="info" className="mb-3">
                Mã giao dịch: <strong>{transactionCode}</strong> · Phương thức:{" "}
                <strong>{VNPAY_OPTION.label}</strong>
              </Alert>
            )}
          </Card>
        ) : (
          /* Hiển thị thông báo cho khám trực tiếp (ONSITE/OFFLINE) */
          <Card className="p-3 mb-3">
            <h5 className="mb-3">Thông tin thanh toán</h5>
            <Alert variant="info" className="mb-0">
              <strong>Khám trực tiếp:</strong> Bạn sẽ thanh toán trực tiếp tại phòng khám khi đến khám.
              Không cần thanh toán trước.
            </Alert>
          </Card>
        )}

        {message && (
          <Alert variant="success" className="mb-3">
            {message}
          </Alert>
        )}
        {error && (
          <Alert variant="danger" className="mb-3">
            {error}
          </Alert>
        )}
        {paymentStatus === "SUCCESS" && confirmedAppointment && (
          <Alert variant="success" className="mb-0">
            Lịch hẹn của bạn với bác sĩ <strong>{confirmedAppointment.doctorName ?? state.doctorFullName}</strong>{" "}
            vào ngày <strong>{formatDate(confirmedAppointment.appointmentDate ?? state.dateISO)}</strong>
            {confirmedAppointment.appointmentTime && (
              <> lúc <strong>{confirmedAppointment.appointmentTime}</strong></>
            )}{" "}
            đã được xác nhận.
          </Alert>
        )}
      </div>

      <div className="appt-bottom">
        <button
          className="btn-back"
          onClick={() => dispatch({ type: "SET_STEP", step: 3 })}
        >
          Quay lại
        </button>
        <button
          className="btn-next"
          onClick={handlePaymentAndConfirm}
          disabled={!canSubmit}
        >
          {submitting || paymentStatus === "PROCESSING" ? (
            <span className="d-inline-flex align-items-center gap-2">
              <Spinner animation="border" size="sm" /> 
              {state.appointmentType === "ONLINE" ? "Đang xử lý thanh toán..." : "Đang đặt lịch..."}
            </span>
          ) : paymentStatus === "SUCCESS" ? (
            state.appointmentType === "ONLINE" ? "Đã thanh toán" : "Đã đặt lịch"
          ) : (
            state.appointmentType === "ONLINE" ? "Thanh toán & Đặt lịch" : "Xác nhận đặt lịch"
          )}
        </button>
      </div>
    </div>
  );
}

