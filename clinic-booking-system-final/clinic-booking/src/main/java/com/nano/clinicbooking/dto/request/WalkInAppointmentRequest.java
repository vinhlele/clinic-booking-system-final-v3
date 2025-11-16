package com.nano.clinicbooking.dto.request;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class WalkInAppointmentRequest {
    private String patientName;
    private String patientPhone;
    private String patientEmail;
    private String patientGender;
    private String patientDob;
    
    private String reason;
    private Long shiftId;
}

