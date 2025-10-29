package com.nano.clinicbooking.service.email;

import com.nano.clinicbooking.model.User;

public interface EmailService {
    void sendToUser(User user, String subject, String content, boolean isHtml);

}
