package com.nano.clinicbooking.service.analytics;

import com.nano.clinicbooking.dto.response.AllDoctorsClinicalHistoryResponse;
import com.nano.clinicbooking.dto.response.DoctorClinicalHistoryItem;
import com.nano.clinicbooking.dto.response.DoctorClinicalHistoryResponse;
import com.nano.clinicbooking.dto.response.GroupHealthRequestDetail;
import com.nano.clinicbooking.dto.response.SpecialtyClinicalHistoryResponse;
import com.nano.clinicbooking.model.Doctor;
import com.nano.clinicbooking.model.Specialty;
import com.nano.clinicbooking.model.groupheath.GroupHealthRequest;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.doctor.DoctorRepository;
import com.nano.clinicbooking.repository.analytics.DoctorClinicalHistoryRepository;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthRequestRepository;
import com.nano.clinicbooking.utils.ExcelParser;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class DoctorClinicalHistoryService {

    private final DoctorClinicalHistoryRepository repository;
    private final DoctorRepository doctorRepository;
    private final SpecialtyRepository specialtyRepository;
    private final GroupHealthRequestRepository groupHealthRequestRepository;

    @Transactional(readOnly = true)
    public DoctorClinicalHistoryResponse getDoctorClinicalHistory(
            Long doctorId,
            String periodType,
            Integer year,
            Integer quarter,
            Integer month
    ) {
        // Validate và convert period
        LocalDate[] dateRange = convertPeriodToDateRange(periodType, year, quarter, month);
        LocalDate fromDate = dateRange[0];
        LocalDate toDate = dateRange[1];

        // Lấy thông tin bác sĩ
        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new IllegalArgumentException("Doctor not found: " + doctorId));

        // Tạo response
        DoctorClinicalHistoryResponse response = new DoctorClinicalHistoryResponse();
        response.setPeriodType(periodType);
        response.setYear(year);
        response.setQuarter(quarter);
        response.setFromDate(fromDate);
        response.setToDate(toDate);
        response.setDoctorId(doctorId);
        response.setDoctorName(doctor.getFullName());
        response.setSpecialtyName(doctor.getSpecialty() != null ? doctor.getSpecialty().getName() : null);

        // ========== CORE CLINICAL METRICS ==========
        Object[] completedStats = repository.getCompletedAppointmentsStats(doctorId, fromDate, toDate);
        Long completedAppointments = completedStats[0] != null ? ((Number) completedStats[0]).longValue() : 0L;
        Long uniquePatients = completedStats[1] != null ? ((Number) completedStats[1]).longValue() : 0L;
        Long onlineBookingCount = completedStats[2] != null ? ((Number) completedStats[2]).longValue() : 0L;
        Long walkInCount = completedStats[3] != null ? ((Number) completedStats[3]).longValue() : 0L;
        // ✅ Tổng cuộc hẹn = COMPLETED + CANCELLED (DOCTOR_REQUEST)
        Long totalAppointmentsIncludingDoctorRequest = completedStats[5] != null ? ((Number) completedStats[5]).longValue() : 0L;

        response.setCompletedAppointments(completedAppointments);
        response.setUniquePatients(uniquePatients);
        response.setOnlineBookingCount(onlineBookingCount);
        response.setWalkInCount(walkInCount);

        // Average consultations per day
        Long daysWithAppointments = repository.getDaysWithAppointments(doctorId, fromDate, toDate);
        if (daysWithAppointments > 0) {
            response.setAverageConsultationsPerDay((double) completedAppointments / daysWithAppointments);
        } else {
            response.setAverageConsultationsPerDay(0.0);
        }

        // Group Health stats - Lấy thống kê tổng
        Object[] groupHealthStats = repository.getGroupHealthStats(doctorId, fromDate, toDate);
        // ✅ Số ca khám nhóm = số shift được booked để khám nhóm
        Long groupHealthShiftsBooked = groupHealthStats[2] != null ? ((Number) groupHealthStats[2]).longValue() : 0L;

        // ✅ Lấy chi tiết từng Group Health Request với số bệnh nhân thực tế từ Excel
        List<GroupHealthRequestDetail> groupHealthRequestDetails = getGroupHealthRequestDetails(
                doctorId, fromDate, toDate
        );
        
        // Tính lại groupPatientsCount từ số bệnh nhân thực tế trong Excel
        int actualGroupPatientsCount = groupHealthRequestDetails.stream()
                .mapToInt(GroupHealthRequestDetail::getTotalPatients)
                .sum();

        response.setGroupSessionsCount(groupHealthShiftsBooked);
        response.setGroupPatientsCount((long) actualGroupPatientsCount);
        // ✅ Tổng cuộc hẹn = COMPLETED + CANCELLED (DOCTOR_REQUEST) + Group Health patients
        response.setTotalConsultations(totalAppointmentsIncludingDoctorRequest + actualGroupPatientsCount);
        response.setGroupHealthRequests(groupHealthRequestDetails);

        // ========== NEW METRICS ==========
        // Tỉ lệ hoàn thành cuộc hẹn: completed / (completed + cancelled DOCTOR_REQUEST)
        Double completionRate = totalAppointmentsIncludingDoctorRequest > 0
                ? (double) completedAppointments / totalAppointmentsIncludingDoctorRequest
                : 0.0;
        response.setCompletionRate(completionRate);

        // Thời gian làm việc: shifts có appointments vs không có appointments
        Object[] shiftsStats = repository.getShiftsStats(doctorId, fromDate, toDate);
        Long shiftsWithAppointments = shiftsStats[0] != null ? ((Number) shiftsStats[0]).longValue() : 0L;
        Long shiftsWithoutAppointments = shiftsStats[1] != null ? ((Number) shiftsStats[1]).longValue() : 0L;
        response.setShiftsWithAppointments(shiftsWithAppointments);
        response.setShiftsWithoutAppointments(shiftsWithoutAppointments);

        // Số ca làm việc mà bác sĩ đã hủy
        Long cancelledShiftsCount = repository.getCancelledShiftsCount(doctorId, fromDate, toDate);
        response.setCancelledShiftsCount(cancelledShiftsCount);

        // ========== PATIENT DEMOGRAPHICS ==========
        // Age group breakdown
        List<Object[]> ageGroupStats = repository.getAgeGroupBreakdownForDoctor(doctorId, fromDate, toDate);
        Map<String, Long> ageGroupBreakdown = new LinkedHashMap<>(); // Dùng LinkedHashMap để giữ thứ tự
        // Khởi tạo với thứ tự: 0-16, 16-25, 25-60, >60
        ageGroupBreakdown.put("0-16", 0L);
        ageGroupBreakdown.put("16-25", 0L);
        ageGroupBreakdown.put("25-60", 0L);
        ageGroupBreakdown.put(">60", 0L);
        
        for (Object[] row : ageGroupStats) {
            String ageGroup = (String) row[0];
            Long count = ((Number) row[1]).longValue();
            ageGroupBreakdown.put(ageGroup, ageGroupBreakdown.getOrDefault(ageGroup, 0L) + count);
        }
        
        // Merge với Group Health age groups
        Map<String, Long> groupHealthAgeGroups = getGroupHealthAgeGroupBreakdown(doctorId, fromDate, toDate);
        for (Map.Entry<String, Long> entry : groupHealthAgeGroups.entrySet()) {
            String ageGroup = entry.getKey();
            ageGroupBreakdown.put(ageGroup, ageGroupBreakdown.getOrDefault(ageGroup, 0L) + entry.getValue());
        }
        
        // Loại bỏ các age group có count = 0 để không hiển thị
        ageGroupBreakdown.entrySet().removeIf(entry -> entry.getValue() == 0);
        response.setAgeGroupBreakdown(ageGroupBreakdown);

        // Gender breakdown
        List<Object[]> genderStats = repository.getGenderBreakdownForDoctor(doctorId, fromDate, toDate);
        Map<String, Long> genderBreakdown = new LinkedHashMap<>(); // Dùng LinkedHashMap để giữ thứ tự
        // Khởi tạo với thứ tự: Male, Female
        genderBreakdown.put("Male", 0L);
        genderBreakdown.put("Female", 0L);
        
        for (Object[] row : genderStats) {
            String gender = normalizeGender((String) row[0]);
            Long count = ((Number) row[1]).longValue();
            genderBreakdown.put(gender, genderBreakdown.getOrDefault(gender, 0L) + count);
        }
        
        // Merge với Group Health gender
        Map<String, Long> groupHealthGenders = getGroupHealthGenderBreakdown(doctorId, fromDate, toDate);
        for (Map.Entry<String, Long> entry : groupHealthGenders.entrySet()) {
            String normalizedGender = normalizeGender(entry.getKey());
            genderBreakdown.put(normalizedGender,
                    genderBreakdown.getOrDefault(normalizedGender, 0L) + entry.getValue());
        }
        response.setGenderBreakdown(genderBreakdown);

        // ========== VISIT TYPE BREAKDOWN ==========
        response.setIndividualConsultationsCount(completedAppointments);
        response.setGroupConsultationsCount((long) actualGroupPatientsCount);

        // New patients
        Long newPatientsCount = repository.getNewPatientsCount(doctorId, fromDate, toDate);
        response.setNewPatientsCount(newPatientsCount);
        response.setReturningPatientsCount(uniquePatients - newPatientsCount);

        // Re-exam count
        Long reExamCount = repository.getReExamCount(doctorId, fromDate, toDate);
        response.setReExamCount(reExamCount);

        // ========== TIME-BASED DETAILS ==========
        // Duration stats
        Object[] durationStats = repository.getConsultationDurationStats(doctorId, fromDate, toDate);
        if (durationStats[0] != null) {
            response.setAvgConsultationDuration(((Number) durationStats[0]).doubleValue());
        }
        if (durationStats[1] != null) {
            response.setMinConsultationDuration(((Number) durationStats[1]).intValue());
        }
        if (durationStats[2] != null) {
            response.setMaxConsultationDuration(((Number) durationStats[2]).intValue());
        }

        // Shift type stats
        Object[] shiftStats = repository.getCompletedByShiftType(doctorId, fromDate, toDate);
        response.setMorningCompletedCount(shiftStats[0] != null ? ((Number) shiftStats[0]).longValue() : 0L);
        response.setAfternoonCompletedCount(shiftStats[1] != null ? ((Number) shiftStats[1]).longValue() : 0L);
        response.setEveningCompletedCount(shiftStats[2] != null ? ((Number) shiftStats[2]).longValue() : 0L);

        // By day of week
        List<Object[]> dayOfWeekStats = repository.getCompletedByDayOfWeek(doctorId, fromDate, toDate);
        Map<String, Long> consultationsByDayOfWeek = new HashMap<>();
        for (Object[] row : dayOfWeekStats) {
            consultationsByDayOfWeek.put((String) row[0], ((Number) row[1]).longValue());
        }
        response.setConsultationsByDayOfWeek(consultationsByDayOfWeek);

        // By month (if periodType = YEAR)
        if ("YEAR".equals(periodType)) {
            List<Object[]> monthStats = repository.getCompletedByMonth(doctorId, fromDate, toDate);
            Map<String, Long> consultationsByMonth = new HashMap<>();
            for (Object[] row : monthStats) {
                consultationsByMonth.put((String) row[0], ((Number) row[1]).longValue());
            }
            response.setConsultationsByMonth(consultationsByMonth);

            List<Object[]> quarterStats = repository.getCompletedByQuarter(doctorId, fromDate, toDate);
            Map<String, Long> consultationsByQuarter = new HashMap<>();
            for (Object[] row : quarterStats) {
                consultationsByQuarter.put((String) row[0], ((Number) row[1]).longValue());
            }
            response.setConsultationsByQuarter(consultationsByQuarter);
        }

        // ========== PATIENT MIX ==========
        if (uniquePatients > 0) {
            response.setAvgVisitsPerPatient((double) completedAppointments / uniquePatients);
        } else {
            response.setAvgVisitsPerPatient(0.0);
        }

        // ✅ Lấy age group và gender breakdown từ appointments (nếu có)
        // Note: Hiện tại DoctorClinicalHistoryResponse không có fields cho age/gender breakdown
        // Có thể thêm vào nếu cần hiển thị trong UI

        // ========== TREND & GROWTH ==========
        // Tính growth rate so với kỳ trước
        LocalDate[] previousPeriod = getPreviousPeriod(periodType, year, quarter, month);
        Long previousCompleted = repository.getCompletedInPreviousPeriod(
                doctorId, previousPeriod[0], previousPeriod[1]
        );
        if (previousCompleted > 0) {
            double growthRate = ((double) (completedAppointments - previousCompleted) / previousCompleted) * 100;
            response.setConsultationGrowthRate(growthRate);
        } else if (completedAppointments > 0) {
            // Nếu kỳ trước = 0 và kỳ này > 0, growth = 100%
            response.setConsultationGrowthRate(100.0);
        } else {
            response.setConsultationGrowthRate(0.0);
        }

        // ========== CONTEXT METRICS ==========
        Object[] contextMetrics = repository.getContextMetrics(doctorId, fromDate, toDate);
        Long noShowCount = contextMetrics[0] != null ? ((Number) contextMetrics[0]).longValue() : 0L;
        Long cancelledAfterConfirm = contextMetrics[1] != null ? ((Number) contextMetrics[1]).longValue() : 0L;
        Long totalConfirmed = contextMetrics[2] != null ? ((Number) contextMetrics[2]).longValue() : 0L;

        response.setNoShowCountForDoctor(noShowCount);
        response.setCancelledAfterConfirmCountForDoctor(cancelledAfterConfirm);

        if (totalConfirmed > 0) {
            response.setNonVisitedRate((double) (noShowCount + cancelledAfterConfirm) / totalConfirmed);
        } else {
            response.setNonVisitedRate(0.0);
        }

        return response;
    }

    /**
     * Convert period type to date range
     */
    private LocalDate[] convertPeriodToDateRange(String periodType, Integer year, Integer quarter, Integer month) {
        LocalDate fromDate;
        LocalDate toDate;

        if ("MONTH".equals(periodType)) {
            if (month == null || month < 1 || month > 12) {
                throw new IllegalArgumentException("Month must be between 1 and 12");
            }
            fromDate = LocalDate.of(year, month, 1);
            toDate = fromDate.withDayOfMonth(fromDate.lengthOfMonth());
        } else if ("QUARTER".equals(periodType)) {
            if (quarter == null || quarter < 1 || quarter > 4) {
                throw new IllegalArgumentException("Quarter must be between 1 and 4");
            }
            // Q1: Jan-Mar, Q2: Apr-Jun, Q3: Jul-Sep, Q4: Oct-Dec
            int startMonth = (quarter - 1) * 3 + 1;
            fromDate = LocalDate.of(year, startMonth, 1);
            toDate = fromDate.plusMonths(3).minusDays(1);
        } else if ("YEAR".equals(periodType)) {
            fromDate = LocalDate.of(year, 1, 1);
            toDate = LocalDate.of(year, 12, 31);
        } else {
            throw new IllegalArgumentException("Invalid periodType: " + periodType);
        }

        return new LocalDate[]{fromDate, toDate};
    }

    /**
     * Get previous period date range
     */
    private LocalDate[] getPreviousPeriod(String periodType, Integer year, Integer quarter, Integer month) {
        if ("MONTH".equals(periodType)) {
            int prevMonth = month - 1;
            int prevYear = year;
            if (prevMonth < 1) {
                prevMonth = 12;
                prevYear = year - 1;
            }
            return convertPeriodToDateRange(periodType, prevYear, null, prevMonth);
        } else if ("QUARTER".equals(periodType)) {
            int prevQuarter = quarter - 1;
            int prevYear = year;
            if (prevQuarter < 1) {
                prevQuarter = 4;
                prevYear = year - 1;
            }
            return convertPeriodToDateRange(periodType, prevYear, prevQuarter, null);
        } else if ("YEAR".equals(periodType)) {
            return convertPeriodToDateRange(periodType, year - 1, null, null);
        }
        throw new IllegalArgumentException("Invalid periodType: " + periodType);
    }

    /**
     * Lấy clinical history cho tất cả bác sĩ
     */
    @Transactional(readOnly = true)
    public AllDoctorsClinicalHistoryResponse getAllDoctorsClinicalHistory(
            String periodType,
            Integer year,
            Integer quarter
    ) {
        LocalDate[] dateRange = convertPeriodToDateRange(periodType, year, quarter, null);
        LocalDate fromDate = dateRange[0];
        LocalDate toDate = dateRange[1];

        // Lấy tất cả bác sĩ
        List<Doctor> doctors = doctorRepository.findAll();

        // Tính toán metrics cho từng bác sĩ
        List<DoctorClinicalHistoryItem> items = doctors.stream()
                .map(doctor -> buildClinicalHistoryItem(doctor, fromDate, toDate, periodType, year, quarter, null))
                .toList();

        // Lấy age group breakdown từ appointments
        List<Object[]> ageGroupStats = repository.getAgeGroupBreakdown(fromDate, toDate);
        Map<String, Long> ageGroupBreakdown = new LinkedHashMap<>(); // Dùng LinkedHashMap để giữ thứ tự
        // Khởi tạo với thứ tự: 0-16, 16-25, 25-60, >60
        ageGroupBreakdown.put("0-16", 0L);
        ageGroupBreakdown.put("16-25", 0L);
        ageGroupBreakdown.put("25-60", 0L);
        ageGroupBreakdown.put(">60", 0L);
        
        for (Object[] row : ageGroupStats) {
            String ageGroup = (String) row[0];
            Long count = ((Number) row[1]).longValue();
            ageGroupBreakdown.put(ageGroup, ageGroupBreakdown.getOrDefault(ageGroup, 0L) + count);
        }

        // ✅ Lấy age group breakdown từ Group Health và merge
        for (Doctor doctor : doctors) {
            Map<String, Long> groupHealthAgeGroups = getGroupHealthAgeGroupBreakdown(
                    doctor.getId(), fromDate, toDate);
            for (Map.Entry<String, Long> entry : groupHealthAgeGroups.entrySet()) {
                String ageGroup = entry.getKey();
                ageGroupBreakdown.put(ageGroup, ageGroupBreakdown.getOrDefault(ageGroup, 0L) + entry.getValue());
            }
        }
        
        // Loại bỏ các age group có count = 0 để không hiển thị
        ageGroupBreakdown.entrySet().removeIf(entry -> entry.getValue() == 0);

        // Lấy gender breakdown từ appointments
        List<Object[]> genderStats = repository.getGenderBreakdown(fromDate, toDate);
        Map<String, Long> genderBreakdown = new LinkedHashMap<>(); // Dùng LinkedHashMap để giữ thứ tự
        // Khởi tạo với thứ tự: Male, Female
        genderBreakdown.put("Male", 0L);
        genderBreakdown.put("Female", 0L);
        
        for (Object[] row : genderStats) {
            String gender = normalizeGender((String) row[0]);
            Long count = ((Number) row[1]).longValue();
            genderBreakdown.put(gender, genderBreakdown.getOrDefault(gender, 0L) + count);
        }

        // ✅ Lấy gender breakdown từ Group Health và merge
        for (Doctor doctor : doctors) {
            Map<String, Long> groupHealthGenders = getGroupHealthGenderBreakdown(
                    doctor.getId(), fromDate, toDate);
            for (Map.Entry<String, Long> entry : groupHealthGenders.entrySet()) {
                String normalizedGender = normalizeGender(entry.getKey());
                genderBreakdown.put(normalizedGender,
                        genderBreakdown.getOrDefault(normalizedGender, 0L) + entry.getValue());
            }
        }

        // Lấy consultationsByMonth
        List<Object[]> monthStats = repository.getConsultationsByMonthForAllDoctors(fromDate, toDate);
        Map<String, Long> consultationsByMonth = new HashMap<>();
        for (Object[] row : monthStats) {
            consultationsByMonth.put((String) row[0], ((Number) row[1]).longValue());
        }

        AllDoctorsClinicalHistoryResponse response = new AllDoctorsClinicalHistoryResponse();
        response.setPeriodType(periodType);
        response.setYear(year);
        response.setQuarter(quarter);
        response.setFromDate(fromDate);
        response.setToDate(toDate);
        response.setItems(items);
        response.setAgeGroupBreakdown(ageGroupBreakdown);
        response.setGenderBreakdown(genderBreakdown);
        response.setConsultationsByMonth(consultationsByMonth);

        return response;
    }

    /**
     * Lấy clinical history theo chuyên khoa
     */
    @Transactional(readOnly = true)
    public SpecialtyClinicalHistoryResponse getSpecialtyClinicalHistory(
            Long specialtyId,
            String periodType,
            Integer year,
            Integer quarter
    ) {
        LocalDate[] dateRange = convertPeriodToDateRange(periodType, year, quarter, null);
        LocalDate fromDate = dateRange[0];
        LocalDate toDate = dateRange[1];

        // Lấy chuyên khoa
        Specialty specialty = specialtyRepository.findById(specialtyId)
                .orElseThrow(() -> new IllegalArgumentException("Specialty not found: " + specialtyId));

        // Lấy tất cả bác sĩ trong chuyên khoa
        List<Doctor> doctors = doctorRepository.findBySpecialtyId(specialtyId);

        // Tính toán metrics cho từng bác sĩ
        List<DoctorClinicalHistoryItem> items = doctors.stream()
                .map(doctor -> buildClinicalHistoryItem(doctor, fromDate, toDate, periodType, year, quarter, null))
                .toList();

        // ✅ Tính tổng hợp summary
        long totalDoctors = items.size();
        long totalConsultations = items.stream().mapToLong(DoctorClinicalHistoryItem::getTotalConsultations).sum();
        long totalUniquePatients = items.stream().mapToLong(DoctorClinicalHistoryItem::getUniquePatients).sum();
        long totalNewPatients = items.stream().mapToLong(DoctorClinicalHistoryItem::getNewPatientsCount).sum();
        long totalGroupPatients = items.stream().mapToLong(item -> item.getGroupPatientsCount() != null ? item.getGroupPatientsCount() : 0L).sum();
        long totalGroupSessions = items.stream().mapToLong(item -> item.getGroupSessionsCount() != null ? item.getGroupSessionsCount() : 0L).sum();
        
        // Tính avg consultations per doctor per day
        long periodDays = java.time.temporal.ChronoUnit.DAYS.between(fromDate, toDate) + 1;
        double avgConsultationsPerDoctorPerDay = totalDoctors > 0 && periodDays > 0
                ? (double) totalConsultations / (periodDays * totalDoctors)
                : 0.0;
        
        // Tính growth rate (weighted average)
        double consultationsGrowth = totalConsultations > 0
                ? items.stream()
                        .mapToDouble(item -> {
                            double weight = (double) item.getTotalConsultations() / totalConsultations;
                            return (item.getConsultationGrowthRate() != null ? item.getConsultationGrowthRate() : 0.0) * weight;
                        })
                        .sum()
                : 0.0;

        // ✅ Lấy age group breakdown từ appointments
        List<Object[]> ageGroupStats = repository.getAgeGroupBreakdown(fromDate, toDate);
        Map<String, Long> ageGroupBreakdown = new LinkedHashMap<>(); // Dùng LinkedHashMap để giữ thứ tự
        // Khởi tạo với thứ tự: 0-16, 16-25, 25-60, >60
        ageGroupBreakdown.put("0-16", 0L);
        ageGroupBreakdown.put("16-25", 0L);
        ageGroupBreakdown.put("25-60", 0L);
        ageGroupBreakdown.put(">60", 0L);
        
        for (Object[] row : ageGroupStats) {
            String ageGroup = (String) row[0];
            Long count = ((Number) row[1]).longValue();
            ageGroupBreakdown.put(ageGroup, ageGroupBreakdown.getOrDefault(ageGroup, 0L) + count);
        }

        // ✅ Lấy age group breakdown từ Group Health và merge (chỉ cho doctors trong specialty)
        for (Doctor doctor : doctors) {
            Map<String, Long> groupHealthAgeGroups = getGroupHealthAgeGroupBreakdown(
                    doctor.getId(), fromDate, toDate);
            for (Map.Entry<String, Long> entry : groupHealthAgeGroups.entrySet()) {
                String ageGroup = entry.getKey();
                ageGroupBreakdown.put(ageGroup, ageGroupBreakdown.getOrDefault(ageGroup, 0L) + entry.getValue());
            }
        }
        
        // Loại bỏ các age group có count = 0 để không hiển thị
        ageGroupBreakdown.entrySet().removeIf(entry -> entry.getValue() == 0);

        // ✅ Lấy gender breakdown từ appointments
        List<Object[]> genderStats = repository.getGenderBreakdown(fromDate, toDate);
        Map<String, Long> genderBreakdown = new LinkedHashMap<>(); // Dùng LinkedHashMap để giữ thứ tự
        // Khởi tạo với thứ tự: Male, Female
        genderBreakdown.put("Male", 0L);
        genderBreakdown.put("Female", 0L);
        
        for (Object[] row : genderStats) {
            String gender = normalizeGender((String) row[0]);
            Long count = ((Number) row[1]).longValue();
            genderBreakdown.put(gender, genderBreakdown.getOrDefault(gender, 0L) + count);
        }

        // ✅ Lấy gender breakdown từ Group Health và merge (chỉ cho doctors trong specialty)
        for (Doctor doctor : doctors) {
            Map<String, Long> groupHealthGenders = getGroupHealthGenderBreakdown(
                    doctor.getId(), fromDate, toDate);
            for (Map.Entry<String, Long> entry : groupHealthGenders.entrySet()) {
                String normalizedGender = normalizeGender(entry.getKey());
                genderBreakdown.put(normalizedGender,
                        genderBreakdown.getOrDefault(normalizedGender, 0L) + entry.getValue());
            }
        }

        // Lấy consultationsByMonth
        List<Object[]> monthStats = repository.getConsultationsByMonthForSpecialty(specialtyId, fromDate, toDate);
        Map<String, Long> consultationsByMonth = new HashMap<>();
        for (Object[] row : monthStats) {
            consultationsByMonth.put((String) row[0], ((Number) row[1]).longValue());
        }

        SpecialtyClinicalHistoryResponse response = new SpecialtyClinicalHistoryResponse();
        response.setPeriodType(periodType);
        response.setYear(year);
        response.setQuarter(quarter);
        response.setFromDate(fromDate);
        response.setToDate(toDate);
        response.setSpecialtyId(specialtyId);
        response.setSpecialtyName(specialty.getName());
        response.setItems(items);
        response.setTotalDoctors(totalDoctors);
        response.setTotalConsultations(totalConsultations);
        response.setTotalUniquePatients(totalUniquePatients);
        response.setTotalNewPatients(totalNewPatients);
        response.setTotalGroupPatients(totalGroupPatients);
        response.setTotalGroupSessions(totalGroupSessions);
        response.setAvgConsultationsPerDoctorPerDay(avgConsultationsPerDoctorPerDay);
        response.setConsultationsGrowth(consultationsGrowth);
        response.setAgeGroupBreakdown(ageGroupBreakdown);
        response.setGenderBreakdown(genderBreakdown);
        response.setConsultationsByMonth(consultationsByMonth);

        return response;
    }

    /**
     * Helper method để build DoctorClinicalHistoryItem từ một doctor
     */
    private DoctorClinicalHistoryItem buildClinicalHistoryItem(
            Doctor doctor,
            LocalDate fromDate,
            LocalDate toDate,
            String periodType,
            Integer year,
            Integer quarter,
            Integer month
    ) {
        Long doctorId = doctor.getId();

        // Core metrics
        Object[] completedStats = repository.getCompletedAppointmentsStats(doctorId, fromDate, toDate);
        Long completedAppointments = completedStats[0] != null ? ((Number) completedStats[0]).longValue() : 0L;
        Long uniquePatients = completedStats[1] != null ? ((Number) completedStats[1]).longValue() : 0L;
        Long onlineBookingCount = completedStats[2] != null ? ((Number) completedStats[2]).longValue() : 0L;
        Long walkInCount = completedStats[3] != null ? ((Number) completedStats[3]).longValue() : 0L;
        Long totalAppointments = completedStats[4] != null ? ((Number) completedStats[4]).longValue() : 0L;
        // ✅ Tổng cuộc hẹn = COMPLETED + CANCELLED (DOCTOR_REQUEST)
        Long totalAppointmentsIncludingDoctorRequest = completedStats[5] != null ? ((Number) completedStats[5]).longValue() : 0L;
        
        // Calculate completed rate
        Double completedRate = totalAppointments > 0
                ? (double) completedAppointments / totalAppointments
                : 0.0;

        Long daysWithAppointments = repository.getDaysWithAppointments(doctorId, fromDate, toDate);
        Double averageConsultationsPerDay = daysWithAppointments > 0
                ? (double) completedAppointments / daysWithAppointments
                : 0.0;

        Object[] groupHealthStats = repository.getGroupHealthStats(doctorId, fromDate, toDate);
        Long groupPatientsCount = groupHealthStats[1] != null ? ((Number) groupHealthStats[1]).longValue() : 0L;
        // ✅ Số ca khám nhóm = số shift được booked để khám nhóm
        Long groupHealthShiftsBooked = groupHealthStats[2] != null ? ((Number) groupHealthStats[2]).longValue() : 0L;
        // ✅ Tổng cuộc hẹn = COMPLETED + CANCELLED (DOCTOR_REQUEST) + Group Health patients
        Long totalConsultations = totalAppointmentsIncludingDoctorRequest + groupPatientsCount;

        // Visit type breakdown
        Long newPatientsCount = repository.getNewPatientsCount(doctorId, fromDate, toDate);
        Long reExamCount = repository.getReExamCount(doctorId, fromDate, toDate);

        // Time-based details
        Object[] durationStats = repository.getConsultationDurationStats(doctorId, fromDate, toDate);
        Double avgConsultationDuration = durationStats[0] != null
                ? ((Number) durationStats[0]).doubleValue()
                : null;

        Object[] shiftStats = repository.getCompletedByShiftType(doctorId, fromDate, toDate);
        Long morningCompletedCount = shiftStats[0] != null ? ((Number) shiftStats[0]).longValue() : 0L;
        Long afternoonCompletedCount = shiftStats[1] != null ? ((Number) shiftStats[1]).longValue() : 0L;
        Long eveningCompletedCount = shiftStats[2] != null ? ((Number) shiftStats[2]).longValue() : 0L;

        // Patient mix
        Double avgVisitsPerPatient = uniquePatients > 0
                ? (double) completedAppointments / uniquePatients
                : 0.0;

        // Growth rate
        LocalDate[] previousPeriod = getPreviousPeriod(periodType, year, quarter, month);
        Long previousCompleted = repository.getCompletedInPreviousPeriod(
                doctorId, previousPeriod[0], previousPeriod[1]
        );
        Double consultationGrowthRate;
        if (previousCompleted > 0) {
            consultationGrowthRate = ((double) (completedAppointments - previousCompleted) / previousCompleted) * 100;
        } else if (completedAppointments > 0) {
            consultationGrowthRate = 100.0;
        } else {
            consultationGrowthRate = 0.0;
        }

        // Context metrics
        Object[] contextMetrics = repository.getContextMetrics(doctorId, fromDate, toDate);
        Long noShowCount = contextMetrics[0] != null ? ((Number) contextMetrics[0]).longValue() : 0L;
        Long cancelledAfterConfirm = contextMetrics[1] != null ? ((Number) contextMetrics[1]).longValue() : 0L;
        Long totalConfirmed = contextMetrics[2] != null ? ((Number) contextMetrics[2]).longValue() : 0L;
        Double nonVisitedRate = totalConfirmed > 0
                ? (double) (noShowCount + cancelledAfterConfirm) / totalConfirmed
                : 0.0;

        DoctorClinicalHistoryItem item = new DoctorClinicalHistoryItem();
        item.setDoctorId(doctorId);
        item.setDoctorName(doctor.getFullName());
        item.setSpecialtyId(doctor.getSpecialty() != null ? doctor.getSpecialty().getId() : null);
        item.setSpecialtyName(doctor.getSpecialty() != null ? doctor.getSpecialty().getName() : null);
        item.setCompletedAppointments(completedAppointments);
        item.setUniquePatients(uniquePatients);
        item.setAverageConsultationsPerDay(averageConsultationsPerDay);
        // ✅ Số ca khám nhóm = số shift được booked (không phải số part)
        item.setGroupSessionsCount(groupHealthShiftsBooked);
        item.setGroupPatientsCount(groupPatientsCount);
        item.setTotalConsultations(totalConsultations);
        item.setNewPatientsCount(newPatientsCount);
        item.setReExamCount(reExamCount);
        item.setIndividualConsultationsCount(completedAppointments);
        item.setGroupConsultationsCount(groupPatientsCount);
        item.setOnlineBookingCount(onlineBookingCount);
        item.setWalkInCount(walkInCount);
        item.setAvgConsultationDuration(avgConsultationDuration);
        item.setMorningCompletedCount(morningCompletedCount);
        item.setAfternoonCompletedCount(afternoonCompletedCount);
        item.setEveningCompletedCount(eveningCompletedCount);
        item.setAvgVisitsPerPatient(avgVisitsPerPatient);
        item.setConsultationGrowthRate(consultationGrowthRate);
        item.setNoShowCountForDoctor(noShowCount);
        item.setCancelledAfterConfirmCountForDoctor(cancelledAfterConfirm);
        item.setNonVisitedRate(nonVisitedRate);
        item.setCompletedRate(completedRate);

        return item;
    }

    /**
     * Lấy chi tiết các Group Health Requests với số bệnh nhân thực tế từ Excel
     */
    private List<GroupHealthRequestDetail> getGroupHealthRequestDetails(
            Long doctorId, LocalDate fromDate, LocalDate toDate) {
        List<Object[]> requestDetails = repository.getGroupHealthRequestDetails(doctorId, fromDate, toDate);
        List<GroupHealthRequestDetail> details = new ArrayList<>();

        for (Object[] row : requestDetails) {
            Long requestId = ((Number) row[0]).longValue();
            String groupName = (String) row[1];
            LocalDate preferredDate = ((java.sql.Date) row[2]).toLocalDate();
            Integer shiftsUsed = ((Number) row[3]).intValue();
            Integer partsCount = ((Number) row[4]).intValue();

            // ✅ Đọc Excel file để lấy số bệnh nhân thực tế
            Integer totalPatients = 0;
            try {
                GroupHealthRequest request = groupHealthRequestRepository.findById(requestId).orElse(null);
                if (request != null && request.getExcelFilePath() != null) {
                    String rootPath = System.getProperty("user.dir");
                    Path excelPath = Paths.get(rootPath, request.getExcelFilePath());
                    if (java.nio.file.Files.exists(excelPath)) {
                        totalPatients = ExcelParser.parseMembers(excelPath.toString()).size();
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to parse Excel file for request {}: {}", requestId, e.getMessage());
                // Fallback: sử dụng capacity_allocated nếu không đọc được Excel
                totalPatients = partsCount * 20; // Giả định mỗi part có 20 người
            }

            details.add(GroupHealthRequestDetail.builder()
                    .requestId(requestId)
                    .groupName(groupName)
                    .preferredDate(preferredDate)
                    .totalPatients(totalPatients)
                    .shiftsUsed(shiftsUsed)
                    .partsCount(partsCount)
                    .build());
        }

        return details;
    }

    /**
     * Lấy age group breakdown từ Group Health Excel files cho một bác sĩ
     * Returns: Map<ageGroup, count>
     */
    private Map<String, Long> getGroupHealthAgeGroupBreakdown(
            Long doctorId, LocalDate fromDate, LocalDate toDate) {
        Map<String, Long> ageGroupMap = new HashMap<>();
        List<Object[]> requestDetails = repository.getGroupHealthRequestDetails(doctorId, fromDate, toDate);

        for (Object[] row : requestDetails) {
            Long requestId = ((Number) row[0]).longValue();
            LocalDate preferredDate = ((java.sql.Date) row[2]).toLocalDate();

            try {
                GroupHealthRequest request = groupHealthRequestRepository.findById(requestId).orElse(null);
                if (request != null && request.getExcelFilePath() != null) {
                    String rootPath = System.getProperty("user.dir");
                    Path excelPath = Paths.get(rootPath, request.getExcelFilePath());
                    if (java.nio.file.Files.exists(excelPath)) {
                        List<com.nano.clinicbooking.dto.response.groupheath.GroupHealthMemberInfo> members =
                                ExcelParser.parseMembers(excelPath.toString());
                        
                        for (var member : members) {
                            // ✅ Chỉ đếm members có đầy đủ thông tin (cả birthYear VÀ gender)
                            if (member.getBirthYear() != null 
                                    && member.getGender() != null 
                                    && !member.getGender().isEmpty()) {
                                int age = preferredDate.getYear() - member.getBirthYear();
                                String ageGroup = calculateAgeGroup(age);
                                ageGroupMap.put(ageGroup, ageGroupMap.getOrDefault(ageGroup, 0L) + 1);
                            }
                        }
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to parse Excel file for age group breakdown, request {}: {}", requestId, e.getMessage());
            }
        }

        return ageGroupMap;
    }

    /**
     * Lấy gender breakdown từ Group Health Excel files cho một bác sĩ
     * Returns: Map<gender, count>
     */
    private Map<String, Long> getGroupHealthGenderBreakdown(
            Long doctorId, LocalDate fromDate, LocalDate toDate) {
        Map<String, Long> genderMap = new HashMap<>();
        List<Object[]> requestDetails = repository.getGroupHealthRequestDetails(doctorId, fromDate, toDate);

        for (Object[] row : requestDetails) {
            Long requestId = ((Number) row[0]).longValue();

            try {
                GroupHealthRequest request = groupHealthRequestRepository.findById(requestId).orElse(null);
                if (request != null && request.getExcelFilePath() != null) {
                    String rootPath = System.getProperty("user.dir");
                    Path excelPath = Paths.get(rootPath, request.getExcelFilePath());
                    if (java.nio.file.Files.exists(excelPath)) {
                        List<com.nano.clinicbooking.dto.response.groupheath.GroupHealthMemberInfo> members =
                                ExcelParser.parseMembers(excelPath.toString());
                        
                        for (var member : members) {
                            // ✅ Chỉ đếm members có đầy đủ thông tin (cả birthYear VÀ gender)
                            String gender = member.getGender();
                            if (gender != null 
                                    && !gender.isEmpty() 
                                    && member.getBirthYear() != null) {
                                String normalizedGender = normalizeGender(gender);
                                genderMap.put(normalizedGender, genderMap.getOrDefault(normalizedGender, 0L) + 1);
                            }
                        }
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to parse Excel file for gender breakdown, request {}: {}", requestId, e.getMessage());
            }
        }

        return genderMap;
    }

    /**
     * Normalize gender string to "Male" or "Female"
     * Handles various formats: "Male", "MALE", "male", "Nam", "nam", "Female", "FEMALE", "female", "Nữ", "nữ", etc.
     * If gender is not "Male" or "Female", it will be grouped into "Female" to ensure correct count display.
     */
    private String normalizeGender(String gender) {
        if (gender == null || gender.trim().isEmpty()) {
            return "Female"; // Group unknown/empty into Female
        }
        String normalized = gender.trim();
        String upper = normalized.toUpperCase();
        
        // Map Vietnamese and English variations to standard values
        if (upper.equals("MALE") || upper.equals("NAM") || upper.equals("M")) {
            return "Male";
        } else if (upper.equals("FEMALE") || upper.equals("NỮ") || upper.equals("NU") || upper.equals("F")) {
            return "Female";
        }
        
        // Default: group everything else (Other, Unknown, etc.) into Female
        return "Female";
    }

    /**
     * Tính age group từ tuổi
     */
    private String calculateAgeGroup(int age) {
        if (age >= 0 && age <= 16) return "0-16";
        if (age >= 17 && age <= 25) return "16-25";
        if (age >= 26 && age <= 60) return "25-60";
        if (age > 60) return ">60";
        return "Unknown";
    }
}

