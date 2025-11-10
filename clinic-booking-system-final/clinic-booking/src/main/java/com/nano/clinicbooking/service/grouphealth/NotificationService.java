package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.model.GroupHealthRequest;

public interface NotificationService {

    // Gửi thông báo cho User khi Admin duyệt yêu cầu khám nhóm
    void notifyUserRequestApproved(GroupHealthRequest request);

    // Gửi thông báo cho từng Doctor được phân công trong nhóm
    void notifyDoctorAssigned(Long doctorId, GroupHealthRequest request);
}
