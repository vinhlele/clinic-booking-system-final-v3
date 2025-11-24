package com.nano.clinicbooking.controller.admin;

import com.nano.clinicbooking.dto.response.AllDoctorsClinicalHistoryResponse;
import com.nano.clinicbooking.dto.response.DoctorClinicalHistoryResponse;
import com.nano.clinicbooking.dto.response.SpecialtyClinicalHistoryResponse;
import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.service.analytics.DoctorClinicalHistoryService;
import com.nano.clinicbooking.service.pdf.PdfExportService;
import com.nano.clinicbooking.service.user.UserService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;


@RestController
@RequestMapping("/admin/statistics/clinical-history/pdf")
@RequiredArgsConstructor
@Slf4j
public class ClinicalHistoryPdfController {

    private final DoctorClinicalHistoryService clinicalHistoryService;
    private final PdfExportService pdfExportService;
    private final UserService userService;

    /**
     * Export Overview PDF
     * GET /admin/statistics/clinical-history/pdf/overview?periodType=QUARTER&year=2025&quarter=1
     */
    @PreAuthorize("hasAuthority('Admin')")
    @GetMapping("/overview")
    public ResponseEntity<byte[]> exportOverviewPdf(
            @RequestParam String periodType,
            @RequestParam Integer year,
            @RequestParam(required = false) Integer quarter,
            HttpServletRequest request
    ) {
        try {
            AllDoctorsClinicalHistoryResponse data = clinicalHistoryService.getAllDoctorsClinicalHistory(
                    periodType, year, quarter
            );
            
            // Get current user info
            Long userId = (Long) request.getAttribute("userId");
            User currentUser = userId != null ? userService.findById(userId) : null;
            String createdBy = currentUser != null && currentUser.getFullName() != null 
                    ? currentUser.getFullName() : "Admin";
            
            byte[] pdfBytes = pdfExportService.generateOverviewPdf(data, createdBy);
            
            String filename = "Lich-su-kham-benh-Tong-quan_" + 
                    (periodType.equals("QUARTER") ? "Q" + quarter + "-" + year : year) + ".pdf";
            
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                    .contentType(MediaType.APPLICATION_PDF)
                    .body(pdfBytes);
        } catch (Exception e) {
            log.error("Error exporting overview PDF: periodType={}, year={}, quarter={}", periodType, year, quarter, e);
            e.printStackTrace();
            return ResponseEntity.status(500)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(("{\"error\":\"" + (e.getMessage() != null ? e.getMessage().replace("\"", "\\\"") : "Unknown error") + "\"}").getBytes());
        }
    }

    /**
     * Export Specialty PDF
     * GET /admin/statistics/clinical-history/pdf/specialty?specialtyId=1&periodType=QUARTER&year=2025&quarter=1
     */
    @PreAuthorize("hasAuthority('Admin')")
    @GetMapping("/specialty")
    public ResponseEntity<byte[]> exportSpecialtyPdf(
            @RequestParam Long specialtyId,
            @RequestParam String periodType,
            @RequestParam Integer year,
            @RequestParam(required = false) Integer quarter,
            HttpServletRequest request
    ) {
        try {
            SpecialtyClinicalHistoryResponse data = clinicalHistoryService.getSpecialtyClinicalHistory(
                    specialtyId, periodType, year, quarter
            );
            
            // Get current user info
            Long userId = (Long) request.getAttribute("userId");
            User currentUser = userId != null ? userService.findById(userId) : null;
            String createdBy = currentUser != null && currentUser.getFullName() != null 
                    ? currentUser.getFullName() : "Admin";
            
            byte[] pdfBytes = pdfExportService.generateSpecialtyPdf(data, createdBy);
            
            String filename = "Lich-su-kham-benh-" + data.getSpecialtyName().replaceAll("\\s+", "-") + "_" +
                    (periodType.equals("QUARTER") ? "Q" + quarter + "-" + year : year) + ".pdf";
            
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                    .contentType(MediaType.APPLICATION_PDF)
                    .body(pdfBytes);
        } catch (Exception e) {
            log.error("Error exporting overview PDF: periodType={}, year={}, quarter={}", periodType, year, quarter, e);
            e.printStackTrace();
            return ResponseEntity.status(500)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(("{\"error\":\"" + (e.getMessage() != null ? e.getMessage().replace("\"", "\\\"") : "Unknown error") + "\"}").getBytes());
        }
    }

    /**
     * Export Doctor PDF
     * GET /admin/statistics/clinical-history/pdf/doctor?doctorId=1&periodType=MONTH&year=2025&month=3
     */
    @PreAuthorize("hasAuthority('Admin')")
    @GetMapping("/doctor")
    public ResponseEntity<byte[]> exportDoctorPdf(
            @RequestParam Long doctorId,
            @RequestParam String periodType,
            @RequestParam Integer year,
            @RequestParam(required = false) Integer quarter,
            @RequestParam(required = false) Integer month,
            HttpServletRequest request
    ) {
        try {
            DoctorClinicalHistoryResponse data = clinicalHistoryService.getDoctorClinicalHistory(
                    doctorId, periodType, year, quarter, month
            );
            
            // Get current user info
            Long userId = (Long) request.getAttribute("userId");
            User currentUser = userId != null ? userService.findById(userId) : null;
            String createdBy = currentUser != null && currentUser.getFullName() != null 
                    ? currentUser.getFullName() : "Admin";
            
            byte[] pdfBytes = pdfExportService.generateDoctorPdf(data, createdBy);
            
            String periodStr = periodType.equals("YEAR") ? String.valueOf(year)
                    : periodType.equals("QUARTER") ? "Q" + quarter + "-" + year
                    : month + "-" + year;
            String filename = "Lich-su-kham-benh-" + data.getDoctorName().replaceAll("\\s+", "-") + "_" + periodStr + ".pdf";
            
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                    .contentType(MediaType.APPLICATION_PDF)
                    .body(pdfBytes);
        } catch (Exception e) {
            log.error("Error exporting overview PDF: periodType={}, year={}, quarter={}", periodType, year, quarter, e);
            e.printStackTrace();
            return ResponseEntity.status(500)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(("{\"error\":\"" + (e.getMessage() != null ? e.getMessage().replace("\"", "\\\"") : "Unknown error") + "\"}").getBytes());
        }
    }
}

