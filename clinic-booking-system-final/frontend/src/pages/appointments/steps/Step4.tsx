import { useMemo, useState } from "react";
import { Alert, Card, Col, Row, Spinner } from "react-bootstrap";
import { useAppt } from "../../../contexts/AppointmentContext";
import { bookAppointment, type Appointment } from "../../../api/appointment";

type PaymentMethod = "VNPAY" | "MOMO" | "CREDIT";

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
  description: string;
}> = [
  {
    value: "VNPAY",
    label: "VNPay QR",
    description: "Quét QR với ứng dụng ngân hàng hỗ trợ VNPay.",
  },
  {
    value: "MOMO",
    label: "Ví MoMo",
    description: "Thanh toán nhanh qua ví điện tử MoMo.",
  },
  {
    value: "CREDIT",
    label: "Thẻ tín dụng/Ghi nợ",
    description: "Visa, Mastercard, JCB, Napas hỗ trợ 3-D Secure.",
  },
];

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
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("VNPAY");
  const [paymentStatus, setPaymentStatus] = useState<"IDLE" | "PROCESSING" | "SUCCESS" | "FAILED">(
    "IDLE"
  );
  const [transactionCode, setTransactionCode] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);

  const patientCount = state.patientSelections.length;
  const billedPatients = Math.max(1, patientCount);
  const baseFeePerPatient = 200_000;
  const onlineSurchargePerPatient = state.appointmentType === "ONLINE" ? 50_000 : 0;
  const subtotal = baseFeePerPatient * billedPatients;
  const surcharge = onlineSurchargePerPatient * billedPatients;
  const totalAmount = subtotal + surcharge;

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
      state.appointmentType === "ONLINE" ? "ONLINE" : "OFFLINE";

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
      // Mô phỏng độ trễ xử lý thanh toán
      await new Promise((resolve) => setTimeout(resolve, 900));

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

      const syntheticCode =
        res.data.appointmentNo || `CF${Date.now().toString().slice(-8)}`;

      setTransactionCode(syntheticCode);
      setConfirmedAppointment({ ...res.data, status: "CONFIRMED" });
      setMessage("Thanh toán thành công! Lịch hẹn đã được xác nhận (Confirmed).");
      setPaymentStatus("SUCCESS");
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : "Không thể hoàn tất thanh toán. Vui lòng thử lại.";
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
                <img
                  src={state.doctorAvatarUrl || "/placeholder-avatar.png"}
                  alt={state.doctorFullName || "Doctor"}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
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
                <Col sm={6}>
                  <div className="text-muted small">Hình thức</div>
                  <div className="fw-semibold">
                    {state.appointmentType === "ONLINE"
                      ? "Khám trực tuyến"
                      : "Khám trực tiếp"}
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

        <Card className="p-3 mb-3">
          <h5 className="mb-3">Thanh toán</h5>
          <div className="payment-method-grid mb-4">
            {PAYMENT_OPTIONS.map((option) => (
              <label
                key={option.value}
                htmlFor={`payment-${option.value}`}
                className={[
                  "payment-method-card",
                  paymentMethod === option.value ? "active" : "",
                  paymentStatus === "SUCCESS" ? "completed" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <input
                  id={`payment-${option.value}`}
                  className="payment-method-card__input"
                  type="radio"
                  name="paymentMethod"
                  value={option.value}
                  checked={paymentMethod === option.value}
                  onChange={() => {
                    if (paymentStatus !== "SUCCESS") {
                      setPaymentMethod(option.value);
                    }
                  }}
                  disabled={paymentStatus === "SUCCESS"}
                />
                <span
                  aria-hidden="true"
                  className={[
                    "payment-method-card__check",
                    paymentMethod === option.value ? "checked" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                />
                <div className="payment-method-card__body">
                  <div className="payment-method-card__label">{option.label}</div>
                  <div className="payment-method-card__desc">{option.description}</div>
                </div>
              </label>
            ))}
          </div>

          <div className="payment-summary mb-3">
            <div className="payment-summary__row">
              <span>Phí khám cơ bản</span>
              <span>{formatCurrency(baseFeePerPatient)} x {billedPatients}</span>
            </div>
            {state.appointmentType === "ONLINE" && (
              <div className="payment-summary__row">
                <span>Phụ phí khám trực tuyến</span>
                <span>{formatCurrency(onlineSurchargePerPatient)} x {billedPatients}</span>
              </div>
            )}
            <div className="payment-summary__row">
              <span>Số bệnh nhân</span>
              <span>{patientCount}</span>
            </div>
            <div className="payment-summary__total">
              <span>Tổng thanh toán</span>
              <span>{totalLabel}</span>
            </div>
          </div>

          {transactionCode && (
            <Alert variant="info" className="mb-3">
              Mã giao dịch: <strong>{transactionCode}</strong> · Phương thức:{" "}
              <strong>{PAYMENT_OPTIONS.find((opt) => opt.value === paymentMethod)?.label}</strong>
            </Alert>
          )}

        </Card>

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
            vào ngày <strong>{formatDate(confirmedAppointment.appointmentDate ?? state.dateISO)}</strong>{" "}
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
              <Spinner animation="border" size="sm" /> Đang thanh toán...
            </span>
          ) : paymentStatus === "SUCCESS" ? (
            "Đã thanh toán"
          ) : (
            "Thanh toán & Đặt lịch"
          )}
        </button>
      </div>
    </div>
  );
}

