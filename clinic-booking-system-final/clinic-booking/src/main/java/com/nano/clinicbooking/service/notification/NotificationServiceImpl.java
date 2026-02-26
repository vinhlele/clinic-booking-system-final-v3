package com.nano.clinicbooking.service.notification;

import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.service.email.send_register.EmailService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@Slf4j
@RequiredArgsConstructor
public class NotificationServiceImpl implements NotificationService {

    private final EmailService emailService;


    @Override
    public void notifyUserRequestApproved(GroupHealthRequest request) {
        // Bạn có thể thay thế log này bằng gửi email hoặc push notification sau
        log.info("[NOTIFY][USER] ✅ Yêu cầu khám nhóm '{}' (ID={}) đã được duyệt. "
                        + "Ngày khám: {} | SĐT liên hệ: {}",
                request.getGroupName(),
                request.getId(),
                request.getPreferredDate(),
                request.getPhoneNumber());
    }

    @Override
    public void notifyDoctorAssigned(Long doctorId, GroupHealthRequest request) {
        log.info("[NOTIFY][DOCTOR:{}] 👨‍⚕️ Bạn được phân công khám nhóm '{}' vào ngày {}.",
                doctorId,
                request.getGroupName(),
                request.getPreferredDate());
    }

    @Override
    public void notifyUserRequestRejected(GroupHealthRequest req, String reason) {
        log.info("🚫 Group health request [{}] REJECTED for {}. Reason: {}", req.getId(), req.getGroupName(), reason);
    }


    @Override
    public void notifyUserResultsSent(GroupHealthRequest request, String zipFilePath) {
        // Lấy user từ createdBy
        User user = request.getCreatedBy();
        if (user == null) {
            log.warn("Không có createdBy cho request {}, không gửi được email kết quả", request.getId());
            return;
        }

        String subject = "[Clinic Booking] Kết quả khám sức khỏe đoàn - " + request.getGroupName();

        String contentHtml = """
                <p>Chào %s,</p>
                <p>Yêu cầu khám sức khỏe đoàn <b>%s</b> (ID: %d) đã được hoàn tất.</p>
                <p>Vui lòng xem file kết quả đính kèm trong email này.</p>
                <p>Trân trọng,<br/>Phòng khám</p>
                """.formatted(user.getFullName(), request.getGroupName(), request.getId());

        java.io.File attachment = (zipFilePath != null) ? new java.io.File(zipFilePath) : null;

        emailService.sendToUserWithAttachment(user, subject, contentHtml, true, attachment);

        log.info("[NOTIFY][CUSTOMER] Đã gửi email kết quả cho {} (requestId={})", user.getEmail(), request.getId());
    }

    // (Tuỳ chọn) Thông báo nội bộ cho Mentor/Admin khi đã gửi khách hàng
    @Override
    public void notifyMentorResultsApproved(GroupHealthRequest request) {
        log.info("[NOTIFY][MENTOR] 🧾 Kết quả nhóm '{}' (ID={}) đã được admin duyệt và gửi cho khách hàng.",
                request.getGroupName(),
                request.getId());
    }



}