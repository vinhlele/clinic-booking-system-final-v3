import { useEffect } from "react";
import { Container } from "react-bootstrap";
import { useSearchParams } from "react-router-dom";
import { useAppt } from "../../contexts/AppointmentContext";
import Step1 from "./steps/Step1";
import Step2 from "./steps/Step2";
import Step3 from "./steps/Step3";
import Step4 from "./steps/Step4";

export default function Appointment() {
  const { state, dispatch } = useAppt();
  const [sp, setSp] = useSearchParams();

  // đọc step từ URL
  useEffect(() => {
    const s = Number(sp.get("step") || 1) as 1|2|3|4;
    if (s !== state.step) dispatch({ type: "SET_STEP", step: s });
  }, [sp]);

  // ghi step ra URL khi đổi
  useEffect(() => {
    const current = Number(sp.get("step") || 1);
    if (current !== state.step) {
      sp.set("step", String(state.step));
      setSp(sp, { replace: true });
    }
  }, [state.step]);

  return (
    <Container className="appt-wrap py-4">
      {/* Stepper… (giống Step 1, đánh active theo state.step) */}
      {state.step === 1 && <Step1 />}
      {state.step === 2 && <Step2 />}
      {state.step === 3 && <Step3 />}
      {state.step === 4 && <Step4 />}
    </Container>
  );
}