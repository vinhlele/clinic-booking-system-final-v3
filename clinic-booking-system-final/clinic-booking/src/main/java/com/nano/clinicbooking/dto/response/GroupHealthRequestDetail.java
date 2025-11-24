package com.nano.clinicbooking.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

/**
 * Chi tiết về một Group Health Request trong lịch sử khám của bác sĩ
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class GroupHealthRequestDetail {
    private Long requestId;
    private String groupName;
    private LocalDate preferredDate;
    private Integer totalPatients; // Số bệnh nhân thực tế từ Excel file
    private Integer shiftsUsed; // Số shift được sử dụng cho request này
    private Integer partsCount; // Số parts (sessions) của request này
}

