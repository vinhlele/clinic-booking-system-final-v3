package com.nano.clinicbooking.enums;

public enum CancelReason {
    PATIENT_SELF,        // Bệnh nhân tự hủy
    PATIENT_REQUEST,     // Bệnh nhân yêu cầu (qua Receptionist, tính vào số lần hủy)
    CLINIC_REQUEST,      // Hệ thống phòng khám (vấn đề khách quan)
    DOCTOR_REQUEST       // Bác sĩ yêu cầu (việc bận đột xuất)
}

