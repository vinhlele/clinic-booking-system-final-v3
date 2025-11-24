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
public class AllDoctorsClinicalHistoryResponse {
    private String periodType; // "QUARTER" hoặc "YEAR"
    private Integer year;
    private Integer quarter; // nếu periodType = QUARTER
    private LocalDate fromDate;
    private LocalDate toDate;
    private List<DoctorClinicalHistoryItem> items;
    private Map<String, Long> ageGroupBreakdown; // "0-16" -> count, "16-25" -> count, "25-60" -> count, ">60" -> count
    private Map<String, Long> genderBreakdown; // "Male" -> count, "Female" -> count, etc.
    private Map<String, Long> consultationsByMonth; // "2025-01" -> count, "2025-02" -> count, etc.
}

