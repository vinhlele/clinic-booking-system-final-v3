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
public class DoctorClinicalHistoryResponse {
    // Thông tin period
    private String periodType; // "MONTH", "QUARTER" hoặc "YEAR"
    private Integer year;
    private Integer quarter; // nếu periodType = QUARTER
    private Integer month; // nếu periodType = MONTH
    private LocalDate fromDate;
    private LocalDate toDate;

    // Thông tin bác sĩ
    private Long doctorId;
    private String doctorName;
    private String specialtyName;

    // ========== CORE CLINICAL METRICS ==========
    // Individual consultations
    private Long completedAppointments; // Tổng số ca khám cá nhân đã hoàn tất
    private Long uniquePatients; // Số lượng bệnh nhân khác nhau đã khám
    private Double averageConsultationsPerDay; // completedAppointments / số ngày bác sĩ có lịch

    // Group health
    private Long groupSessionsCount; // Số part Group Health mà bác sĩ đã xử lý
    private Long groupPatientsCount; // Tổng số bệnh nhân trong tất cả parts
    private Long totalConsultations; // completedAppointments + groupPatientsCount

    // ========== VISIT TYPE BREAKDOWN ==========
    // Theo mục đích khám
    private Long newPatientsCount; // Bệnh nhân hoàn toàn mới
    private Long reExamCount; // Lượt khám tái khám

    // Theo loại dịch vụ
    private Long individualConsultationsCount; // = completedAppointments
    private Long groupConsultationsCount; // = groupPatientsCount

    // Theo kênh đặt lịch
    private Long onlineBookingCount;
    private Long walkInCount;

    // ========== TIME-BASED DETAILS ==========
    // Thời lượng khám
    private Double avgConsultationDuration; // phút
    private Integer minConsultationDuration; // phút
    private Integer maxConsultationDuration; // phút

    // Theo ca làm việc
    private Long morningCompletedCount;
    private Long afternoonCompletedCount;
    private Long eveningCompletedCount;

    // Theo tháng (nếu periodType = YEAR)
    private Map<String, Long> consultationsByMonth; // "2025-01" -> count

    // Theo quý (nếu periodType = YEAR)
    private Map<String, Long> consultationsByQuarter; // "Q1-2025" -> count

    // Theo ngày trong tuần
    private Map<String, Long> consultationsByDayOfWeek; // "MONDAY" -> count

    // ========== PATIENT MIX ==========
    private Double avgVisitsPerPatient; // completedAppointments / uniquePatients
    private Long returningPatientsCount; // uniquePatients - newPatientsCount

    // ========== TREND & GROWTH ==========
    private Double consultationGrowthRate; // So với kỳ trước (%)

    // ========== CONTEXT METRICS (không tính vào clinical) ==========
    private Long noShowCountForDoctor; // Số lịch NO_SHOW
    private Long cancelledAfterConfirmCountForDoctor; // Lịch đã CONFIRMED nhưng hủy
    private Double nonVisitedRate; // (noShow + cancelledAfterConfirm) / tổng lịch đã confirm

    // ========== GROUP HEALTH DETAILS ==========
    private List<GroupHealthRequestDetail> groupHealthRequests; // Danh sách chi tiết các request khám nhóm
    
    // ========== NEW METRICS ==========
    // Tỉ lệ hoàn thành cuộc hẹn: completed / (completed + cancelled DOCTOR_REQUEST)
    private Double completionRate; // 0.0 - 1.0
    
    // Thời gian làm việc
    private Long shiftsWithAppointments; // Tổng số ca có appointment
    private Long shiftsWithoutAppointments; // Tổng số ca đã đăng ký nhưng không có appointment
    
    // Số ca làm việc mà bác sĩ đã hủy
    private Long cancelledShiftsCount;
    
    // ========== PATIENT DEMOGRAPHICS ==========
    private Map<String, Long> ageGroupBreakdown; // "0-16" -> count, "16-25" -> count, etc.
    private Map<String, Long> genderBreakdown; // "Male" -> count, "Female" -> count, etc.
}

