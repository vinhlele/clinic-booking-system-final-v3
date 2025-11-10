package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.model.GroupHealthRequest;
import com.nano.clinicbooking.service.grouphealth.NotificationService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class NotificationServiceImpl implements NotificationService {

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
}
