package com.nano.clinicbooking.controller.admin;

import com.nano.clinicbooking.dto.response.AllDoctorsClinicalHistoryResponse;
import com.nano.clinicbooking.dto.response.ApiResponse;
import com.nano.clinicbooking.dto.response.DoctorClinicalHistoryResponse;
import com.nano.clinicbooking.dto.response.SpecialtyClinicalHistoryResponse;
import com.nano.clinicbooking.service.analytics.DoctorClinicalHistoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/statistics/clinical-history")
@RequiredArgsConstructor
public class DoctorClinicalHistoryController {

    private final DoctorClinicalHistoryService service;

    /**
     * GET /admin/statistics/clinical-history?doctorId=1&periodType=MONTH&year=2025&month=3
     * GET /admin/statistics/clinical-history?doctorId=1&periodType=QUARTER&year=2025&quarter=1
     * GET /admin/statistics/clinical-history?doctorId=1&periodType=YEAR&year=2025
     */
    @PreAuthorize("hasAuthority('Admin')")
    @GetMapping
    public ResponseEntity<ApiResponse> getDoctorClinicalHistory(
            @RequestParam Long doctorId,
            @RequestParam String periodType,
            @RequestParam Integer year,
            @RequestParam(required = false) Integer quarter,
            @RequestParam(required = false) Integer month
    ) {
        // Validate
        if (!"MONTH".equals(periodType) && !"QUARTER".equals(periodType) && !"YEAR".equals(periodType)) {
            return ResponseEntity.badRequest()
                    .body(new ApiResponse("Invalid periodType. Must be MONTH, QUARTER or YEAR", null));
        }

        if ("QUARTER".equals(periodType) && (quarter == null || quarter < 1 || quarter > 4)) {
            return ResponseEntity.badRequest()
                    .body(new ApiResponse("Quarter must be between 1 and 4", null));
        }

        if ("MONTH".equals(periodType) && (month == null || month < 1 || month > 12)) {
            return ResponseEntity.badRequest()
                    .body(new ApiResponse("Month must be between 1 and 12", null));
        }

        DoctorClinicalHistoryResponse response = service.getDoctorClinicalHistory(
                doctorId, periodType, year, quarter, month
        );

        return ResponseEntity.ok(new ApiResponse("Success", response));
    }

    /**
     * GET /admin/statistics/clinical-history/all?periodType=QUARTER&year=2025&quarter=1
     * GET /admin/statistics/clinical-history/all?periodType=YEAR&year=2025
     */
    @PreAuthorize("hasAuthority('Admin')")
    @GetMapping("/all")
    public ResponseEntity<ApiResponse> getAllDoctorsClinicalHistory(
            @RequestParam String periodType,
            @RequestParam Integer year,
            @RequestParam(required = false) Integer quarter
    ) {
        // Validate
        if (!"QUARTER".equals(periodType) && !"YEAR".equals(periodType)) {
            return ResponseEntity.badRequest()
                    .body(new ApiResponse("Invalid periodType. Must be QUARTER or YEAR", null));
        }

        if ("QUARTER".equals(periodType) && (quarter == null || quarter < 1 || quarter > 4)) {
            return ResponseEntity.badRequest()
                    .body(new ApiResponse("Quarter must be between 1 and 4", null));
        }

        AllDoctorsClinicalHistoryResponse response = service.getAllDoctorsClinicalHistory(
                periodType, year, quarter
        );

        return ResponseEntity.ok(new ApiResponse("Success", response));
    }

    /**
     * GET /admin/statistics/clinical-history/specialty?specialtyId=1&periodType=QUARTER&year=2025&quarter=1
     * GET /admin/statistics/clinical-history/specialty?specialtyId=1&periodType=YEAR&year=2025
     */
    @PreAuthorize("hasAuthority('Admin')")
    @GetMapping("/specialty")
    public ResponseEntity<ApiResponse> getSpecialtyClinicalHistory(
            @RequestParam Long specialtyId,
            @RequestParam String periodType,
            @RequestParam Integer year,
            @RequestParam(required = false) Integer quarter
    ) {
        // Validate
        if (!"QUARTER".equals(periodType) && !"YEAR".equals(periodType)) {
            return ResponseEntity.badRequest()
                    .body(new ApiResponse("Invalid periodType. Must be QUARTER or YEAR", null));
        }

        if ("QUARTER".equals(periodType) && (quarter == null || quarter < 1 || quarter > 4)) {
            return ResponseEntity.badRequest()
                    .body(new ApiResponse("Quarter must be between 1 and 4", null));
        }

        SpecialtyClinicalHistoryResponse response = service.getSpecialtyClinicalHistory(
                specialtyId, periodType, year, quarter
        );

        return ResponseEntity.ok(new ApiResponse("Success", response));
    }
}

