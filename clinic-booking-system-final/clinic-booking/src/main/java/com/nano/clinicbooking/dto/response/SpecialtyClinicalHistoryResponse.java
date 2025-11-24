package com.nano.clinicbooking.dto.response;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class SpecialtyClinicalHistoryResponse {
    private String periodType; // "QUARTER" hoặc "YEAR"
    private Integer year;
    private Integer quarter; // nếu periodType = QUARTER
    private LocalDate fromDate;
    private LocalDate toDate;
    private Long specialtyId;
    private String specialtyName;
    private List<DoctorClinicalHistoryItem> items; // Danh sách bác sĩ trong chuyên khoa
    
    // Summary totals
    private Long totalDoctors;
    private Long totalConsultations;
    private Long totalUniquePatients;
    private Long totalNewPatients;
    private Long totalGroupPatients;
    private Long totalGroupSessions;
    private Double avgConsultationsPerDoctorPerDay;
    private Double consultationsGrowth;
    
    // Breakdowns
    private Map<String, Long> ageGroupBreakdown; // "0-16" -> count, "16-25" -> count, etc.
    private Map<String, Long> genderBreakdown; // "MALE" -> count, "FEMALE" -> count, etc.
    private Map<String, Long> consultationsByMonth; // "2025-01" -> count, "2025-02" -> count, etc.
}

