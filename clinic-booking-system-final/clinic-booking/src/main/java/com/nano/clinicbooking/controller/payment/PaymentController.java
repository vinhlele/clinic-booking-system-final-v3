package com.nano.clinicbooking.controller.payment;

import com.nano.clinicbooking.enums.AppointmentStatus;
import com.nano.clinicbooking.enums.SlotStatus;
import com.nano.clinicbooking.model.Appointment;
import com.nano.clinicbooking.model.PaymentTransaction;
import com.nano.clinicbooking.model.ShiftSlot;
import com.nano.clinicbooking.repository.appointment.AppointmentRepository;
import com.nano.clinicbooking.repository.payment.PaymentTransactionRepository;
import com.nano.clinicbooking.repository.shiftSlot.ShiftSlotRepository;
import com.nano.clinicbooking.service.payment.VnpayConfig;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;

import java.time.LocalDateTime;
import java.util.*;

@Controller
@RequestMapping("/payment")
@RequiredArgsConstructor
public class PaymentController {

    private final AppointmentRepository appointmentRepo;
    private final PaymentTransactionRepository paymentRepo;
    private final ShiftSlotRepository slotRepo;

    // ✅ Tạo URL thanh toán
    // ✅ 1. React gọi để tạo link thanh toán
    @Transactional
    @GetMapping("/create")
    public ResponseEntity<Map<String, Object>> createPayment(
            @RequestParam String appointmentNo,
            HttpServletRequest request) {

        Appointment appointment = appointmentRepo.findByAppointmentNo(appointmentNo)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lịch hẹn"));

        // Tính số tiền: consultationFee * số lượng hồ sơ bệnh nhân
        int patientCount = appointment.getPatientInfos() != null ? appointment.getPatientInfos().size() : 1;
        if (patientCount == 0) patientCount = 1; // Đảm bảo ít nhất 1 bệnh nhân
        double consultationFee = appointment.getDoctor().getConsultationFee() != null 
            ? appointment.getDoctor().getConsultationFee() 
            : 200000.0; // Default fallback
        long amount = (long) (consultationFee * patientCount * 100); // VNPay yêu cầu amount tính bằng xu (x100)
        
        Map<String, String> vnp_Params = VnpayConfig.initParams(appointmentNo, amount, request);
        String paymentUrl = VnpayConfig.buildPaymentUrl(vnp_Params);

        Map<String, Object> response = new HashMap<>();
        response.put("paymentUrl", paymentUrl);
        return ResponseEntity.ok(response);
    }

    // ✅ 2. VNPAY gọi callback sau khi thanh toán
    @GetMapping("/vnpay-return")
    @Transactional
    public String vnpayReturn(HttpServletRequest request) {
        Map<String, String> params = new HashMap<>();
        request.getParameterMap().forEach((k, v) -> params.put(k, v[0]));

        String vnp_SecureHash = params.remove("vnp_SecureHash");
        params.remove("vnp_SecureHashType");

        String signValue = VnpayConfig.hashAllFields(params);
        String frontendUrl = VnpayConfig.FRONTEND_URL + "/payment-redirect";
        String txnRef = params.get("vnp_TxnRef");
        String responseCode = params.get("vnp_ResponseCode");

        // Kiểm tra chữ ký
        if (!signValue.equals(vnp_SecureHash)) {
            return "redirect:" + frontendUrl + "?status=invalid&message=Chữ ký không hợp lệ";
        }

        // Tìm appointment bằng appointmentNo (vnp_TxnRef)
        Appointment appointment = appointmentRepo.findByAppointmentNo(txnRef).orElse(null);
        if (appointment == null) {
            return "redirect:" + frontendUrl + "?status=notfound&message=Không tìm thấy thông tin đặt lịch";
        }

        // Lưu payment transaction
        PaymentTransaction trans = new PaymentTransaction();
        trans.setTransactionNo(params.get("vnp_TransactionNo"));
        trans.setOrderInfo(params.get("vnp_OrderInfo"));
        trans.setAmount(params.get("vnp_Amount"));
        trans.setBankCode(params.get("vnp_BankCode"));
        trans.setResponseCode(responseCode);
        trans.setTransactionStatus("00".equals(responseCode) ? "SUCCESS" : "FAILED");
        trans.setPayDate(LocalDateTime.now());
        trans.setAppointment(appointment);
        paymentRepo.save(trans);

        // Xử lý kết quả thanh toán
        if ("00".equals(responseCode)) {
            // Thanh toán thành công: chuyển status từ PENDING_CONFIRMATION sang CONFIRMED
            appointment.setStatus(AppointmentStatus.CONFIRMED);
            if (appointment.getType() == com.nano.clinicbooking.enums.AppointmentType.ONLINE) {
                appointment.setMeetingUrl("https://meet.jit.si/" + appointment.getJoinCode());
            }
            appointmentRepo.save(appointment);
            return "redirect:" + frontendUrl + "?status=success&appointmentNo=" + txnRef;
        } else {
            // Thanh toán thất bại hoặc hủy: xóa appointment và trả lại slot
            String message = "Thanh toán thất bại";
            // ResponseCode "24" là hủy thanh toán
            if ("24".equals(responseCode)) {
                message = "Bạn đã hủy thanh toán. Lịch hẹn đã được hủy.";
            } else {
                message = "Thanh toán thất bại. Lịch hẹn đã được hủy.";
            }
            
            // Trả lại slot về AVAILABLE trước khi xóa appointment
            if (appointment.getSlot() != null) {
                ShiftSlot slot = appointment.getSlot();
                appointment.setSlot(null); // Set null trước để tránh constraint violation
                slot.setStatus(SlotStatus.AVAILABLE);
                slot.setAppointment(null);
                slotRepo.save(slot);
            }
            
            // Xóa payment transaction trước (để tránh foreign key constraint khi xóa appointment)
            // Tìm payment transaction đã lưu và xóa nó
            paymentRepo.delete(trans);
            
            // Xóa appointment (cascade sẽ xóa patientInfos và các liên kết khác)
            appointmentRepo.delete(appointment);
            
            // URL encode message để tránh lỗi khi redirect
            try {
                message = java.net.URLEncoder.encode(message, "UTF-8");
            } catch (Exception e) {
                // Fallback nếu encode lỗi
                message = "Thanh+toan+that+bai";
            }
            return "redirect:" + frontendUrl + "?status=failed&message=" + message;
        }
    }
}
