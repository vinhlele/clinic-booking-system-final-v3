package com.nano.clinicbooking.enums;

public enum ShiftStatus {
    ACTIVE,        // Ca đang hoạt động, có thể đặt lịch
    UNAVAILABLE,   // Tất cả slot đã được booked
    BOOKED,        // Đã được assign cho group health
    CANCELLED      // Đã bị hủy bởi bác sĩ
}
