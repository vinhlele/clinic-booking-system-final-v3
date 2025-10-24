package com.nano.clinicbooking.dto.response;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class DoctorDto {
    private Long id;
    private String fullName;
    private String degree;
    private String description;
    private String experience;
    private String specialtyName;
}

