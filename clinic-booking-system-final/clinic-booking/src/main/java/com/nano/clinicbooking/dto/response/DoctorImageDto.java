package com.nano.clinicbooking.dto.response;
import lombok.*;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class DoctorImageDto {
    private Long id;
    private String fileName;
    private String contentType;
    private Long size;
    private Long doctorId;
}
