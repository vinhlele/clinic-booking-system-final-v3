package com.nano.clinicbooking.controller.doctor;

import com.nano.clinicbooking.dto.response.MyStatisticsResponse;
import com.nano.clinicbooking.enums.PeriodType;
import com.nano.clinicbooking.service.analytics.DoctorMyStatisticsService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/doctor/statistics")
@RequiredArgsConstructor
public class DoctorStatisticsController {

    private final DoctorMyStatisticsService service;

    /**
     * GET /doctor/statistics/me?periodType=MONTH&year=2025&month=3
     * GET /doctor/statistics/me?periodType=QUARTER&year=2025&quarter=1
     * GET /doctor/statistics/me?periodType=YEAR&year=2025
     * GET /doctor/statistics/me?periodType=WEEK&date=2025-03-15
     */
    @PreAuthorize("hasAuthority('Doctor')")
    @GetMapping("/me")
    public ResponseEntity<MyStatisticsResponse> getMyStatistics(
            HttpServletRequest req,
            @RequestParam String periodType,
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer quarter,
            @RequestParam(required = false) String date) {

        // Lấy doctorId từ token
        Long doctorId = (Long) req.getAttribute("userId");

        // Validate periodType
        PeriodType type;
        try {
            type = PeriodType.valueOf(periodType.toUpperCase());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }

        // Validate params theo periodType
        if (type == PeriodType.WEEK) {
            if (date == null || date.isEmpty()) {
                return ResponseEntity.badRequest().build();
            }
            try {
                java.time.LocalDate.parse(date);
            } catch (Exception e) {
                return ResponseEntity.badRequest().build();
            }
        } else {
            if (year == null || year < 2000 || year > 2100) {
                return ResponseEntity.badRequest().build();
            }
            if (type == PeriodType.MONTH && (month == null || month < 1 || month > 12)) {
                return ResponseEntity.badRequest().build();
            }
            if (type == PeriodType.QUARTER && (quarter == null || quarter < 1 || quarter > 4)) {
                return ResponseEntity.badRequest().build();
            }
        }

        MyStatisticsResponse response = service.getMyStatistics(
                doctorId, type, year, month, quarter, date);
        return ResponseEntity.ok(response);
    }
}

