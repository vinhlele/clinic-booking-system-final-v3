package com.nano.clinicbooking.repository.analytics;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public class DoctorClinicalHistoryRepository {

    @PersistenceContext
    private EntityManager entityManager;

    /**
     * Lấy thống kê cơ bản về completed appointments của bác sĩ
     * Returns: [completedCount, uniquePatientsCount, onlineBookingCount, walkInCount, totalAppointments, totalAppointmentsIncludingDoctorRequest]
     * Note: 
     * - onlineBookingCount = đặt lịch trên website (patient.email NOT LIKE '%@walkin.local')
     * - walkInCount = đặt lịch trực tiếp (patient.email LIKE '%@walkin.local')
     * - totalAppointmentsIncludingDoctorRequest = COMPLETED + CANCELLED (DOCTOR_REQUEST)
     */
    public Object[] getCompletedAppointmentsStats(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                COUNT(DISTINCT CASE WHEN a.status = 'COMPLETED' THEN a.id END) AS completedCount,
                COUNT(DISTINCT CASE WHEN a.status = 'COMPLETED' THEN a.patient_id END) AS uniquePatientsCount,
                SUM(CASE WHEN a.status = 'COMPLETED' AND (p.email IS NULL OR p.email NOT LIKE '%@walkin.local') THEN 1 ELSE 0 END) AS onlineBookingCount,
                SUM(CASE WHEN a.status = 'COMPLETED' AND p.email LIKE '%@walkin.local' THEN 1 ELSE 0 END) AS walkInCount,
                COUNT(DISTINCT a.id) AS totalAppointments,
                COUNT(DISTINCT CASE 
                    WHEN a.status = 'COMPLETED' 
                        OR (a.status = 'CANCELLED' AND a.cancel_reason = 'DOCTOR_REQUEST')
                    THEN a.id 
                END) AS totalAppointmentsIncludingDoctorRequest
            FROM appointments a
            INNER JOIN users p ON a.patient_id = p.id
            WHERE a.doctor_id = :doctorId
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        return (Object[]) query.getSingleResult();
    }

    /**
     * Lấy thống kê theo ca làm việc (MORNING/AFTERNOON/EVENING)
     * Returns: [morningCount, afternoonCount, eveningCount]
     */
    public Object[] getCompletedByShiftType(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                SUM(CASE WHEN ds.shift = 'MORNING' THEN 1 ELSE 0 END) AS morningCount,
                SUM(CASE WHEN ds.shift = 'AFTERNOON' THEN 1 ELSE 0 END) AS afternoonCount,
                SUM(CASE WHEN ds.shift = 'EVENING' THEN 1 ELSE 0 END) AS eveningCount
            FROM appointments a
            INNER JOIN doctor_shifts ds ON a.shift_id = ds.id
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        return (Object[]) query.getSingleResult();
    }

    /**
     * Lấy thống kê theo ngày trong tuần
     * Returns: List<[dayOfWeek, count]>
     * Note: WEEKDAY() returns 0=Monday, 1=Tuesday, ..., 6=Sunday
     */
    public List<Object[]> getCompletedByDayOfWeek(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                DAYNAME(a.appointment_date) AS dayOfWeek,
                COUNT(*) AS count
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            GROUP BY DAYNAME(a.appointment_date), WEEKDAY(a.appointment_date)
            ORDER BY WEEKDAY(a.appointment_date)
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }

    /**
     * Lấy thống kê theo tháng (nếu periodType = YEAR)
     * Returns: List<[yearMonth, count]>
     */
    public List<Object[]> getCompletedByMonth(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                DATE_FORMAT(a.appointment_date, '%Y-%m') AS yearMonth,
                COUNT(*) AS count
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            GROUP BY DATE_FORMAT(a.appointment_date, '%Y-%m')
            ORDER BY yearMonth ASC
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }

    /**
     * Lấy thống kê theo quý (nếu periodType = YEAR)
     * Returns: List<[quarter, count]>
     */
    public List<Object[]> getCompletedByQuarter(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                CONCAT('Q', QUARTER(a.appointment_date), '-', YEAR(a.appointment_date)) AS quarter,
                COUNT(*) AS count
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            GROUP BY QUARTER(a.appointment_date), YEAR(a.appointment_date)
            ORDER BY YEAR(a.appointment_date), QUARTER(a.appointment_date)
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }

    /**
     * Lấy thống kê thời lượng khám (duration)
     * Returns: [avgDuration, minDuration, maxDuration] (phút)
     */
    public Object[] getConsultationDurationStats(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                AVG(TIMESTAMPDIFF(MINUTE, 
                    CONCAT(a.appointment_date, ' ', COALESCE(a.actual_start_time, a.appointment_time)),
                    CONCAT(a.appointment_date, ' ', COALESCE(a.actual_end_time, ADDTIME(COALESCE(a.actual_start_time, a.appointment_time), '00:45:00')))
                )) AS avgDuration,
                MIN(TIMESTAMPDIFF(MINUTE, 
                    CONCAT(a.appointment_date, ' ', COALESCE(a.actual_start_time, a.appointment_time)),
                    CONCAT(a.appointment_date, ' ', COALESCE(a.actual_end_time, ADDTIME(COALESCE(a.actual_start_time, a.appointment_time), '00:45:00')))
                )) AS minDuration,
                MAX(TIMESTAMPDIFF(MINUTE, 
                    CONCAT(a.appointment_date, ' ', COALESCE(a.actual_start_time, a.appointment_time)),
                    CONCAT(a.appointment_date, ' ', COALESCE(a.actual_end_time, ADDTIME(COALESCE(a.actual_start_time, a.appointment_time), '00:45:00')))
                )) AS maxDuration
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
                AND a.actual_start_time IS NOT NULL
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        return (Object[]) query.getSingleResult();
    }

    /**
     * Đếm số bệnh nhân mới (lần đầu khám với bác sĩ này trong period)
     * Returns: count
     */
    public Long getNewPatientsCount(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT COUNT(DISTINCT a.patient_id) AS newPatientsCount
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
                AND a.patient_id NOT IN (
                    SELECT DISTINCT a2.patient_id
                    FROM appointments a2
                    WHERE a2.doctor_id = :doctorId
                        AND a2.status = 'COMPLETED'
                        AND a2.appointment_date < :fromDate
                )
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        Object result = query.getSingleResult();
        return result != null ? ((Number) result).longValue() : 0L;
    }

    /**
     * Đếm số lượt tái khám (có parentAppointmentId hoặc appointmentType = RE_EXAM)
     * Note: Hiện tại Appointment không có parentAppointmentId, nên chỉ đếm theo logic khác nếu có
     * Returns: count
     */
    public Long getReExamCount(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        // Tạm thời return 0 vì không có trường parentAppointmentId
        // Có thể tính bằng cách: đếm các appointment mà patient đã có appointment COMPLETED trước đó với cùng doctor
        String sql = """
            SELECT COUNT(*) AS reExamCount
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
                AND EXISTS (
                    SELECT 1
                    FROM appointments a2
                    WHERE a2.patient_id = a.patient_id
                        AND a2.doctor_id = :doctorId
                        AND a2.status = 'COMPLETED'
                        AND a2.appointment_date < a.appointment_date
                )
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        Object result = query.getSingleResult();
        return result != null ? ((Number) result).longValue() : 0L;
    }

    /**
     * Lấy số ngày bác sĩ có lịch (để tính averageConsultationsPerDay)
     * Returns: count
     */
    public Long getDaysWithAppointments(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT COUNT(DISTINCT a.appointment_date) AS daysCount
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        Object result = query.getSingleResult();
        return result != null ? ((Number) result).longValue() : 0L;
    }

    /**
     * Lấy thống kê Group Health
     * Returns: [sessionsCount, patientsCount, shiftsBookedCount]
     * Note: 
     * - sessionsCount = số part Group Health đã completed
     * - patientsCount = tổng số dòng Excel trong tất cả parts đã completed
     * - shiftsBookedCount = số shift được booked để khám nhóm (số shift unique)
     */
    public Object[] getGroupHealthStats(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                COUNT(DISTINCT CONCAT(gha.request_id, '-', gha.part_index)) AS sessionsCount,
                SUM(gha.capacity_allocated) AS patientsCount,
                COUNT(DISTINCT gha.shift_id) AS shiftsBookedCount
            FROM group_health_assignments gha
            INNER JOIN doctor_shifts ds ON gha.shift_id = ds.id
            WHERE gha.doctor_id = :doctorId
                AND gha.is_completed = true
                AND gha.result_status = 'APPROVED'
                AND ds.date BETWEEN :fromDate AND :toDate
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        return (Object[]) query.getSingleResult();
    }

    // Note: Age group và gender breakdown từ Group Health được tính trong service
    // bằng cách parse Excel files, không cần query SQL

    /**
     * Lấy danh sách Group Health Requests với số shift được sử dụng
     * Returns: List<[requestId, groupName, preferredDate, shiftsUsed, partsCount]>
     */
    @SuppressWarnings("unchecked")
    public List<Object[]> getGroupHealthRequestDetails(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                ghr.id AS requestId,
                ghr.group_name AS groupName,
                ghr.preferred_date AS preferredDate,
                COUNT(DISTINCT gha.shift_id) AS shiftsUsed,
                COUNT(DISTINCT CONCAT(gha.request_id, '-', gha.part_index)) AS partsCount
            FROM group_health_assignments gha
            INNER JOIN doctor_shifts ds ON gha.shift_id = ds.id
            INNER JOIN group_health_request ghr ON gha.request_id = ghr.id
            WHERE gha.doctor_id = :doctorId
                AND gha.is_completed = true
                AND gha.result_status = 'APPROVED'
                AND ds.date BETWEEN :fromDate AND :toDate
            GROUP BY ghr.id, ghr.group_name, ghr.preferred_date
            ORDER BY ghr.preferred_date DESC, ghr.id DESC
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        return query.getResultList();
    }

    /**
     * Lấy context metrics (NO_SHOW, CANCELLED sau khi CONFIRMED)
     * Returns: [noShowCount, cancelledAfterConfirmCount, totalConfirmed]
     * Note: cancelledAfterConfirmCount = các appointment CANCELLED (giả định đã từng CONFIRMED)
     */
    public Object[] getContextMetrics(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                SUM(CASE WHEN a.status = 'NO_SHOW' THEN 1 ELSE 0 END) AS noShowCount,
                SUM(CASE WHEN a.status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelledAfterConfirmCount,
                COUNT(CASE WHEN a.status IN ('CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED') THEN 1 END) AS totalConfirmed
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        return (Object[]) query.getSingleResult();
    }

    /**
     * Lấy số completed appointments trong kỳ trước (để tính growth rate)
     * Returns: count
     */
    public Long getCompletedInPreviousPeriod(Long doctorId, LocalDate previousFromDate, LocalDate previousToDate) {
        String sql = """
            SELECT COUNT(*) AS count
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", previousFromDate);
        query.setParameter("toDate", previousToDate);

        Object result = query.getSingleResult();
        return result != null ? ((Number) result).longValue() : 0L;
    }

    /**
     * Lấy thống kê theo độ tuổi (age groups) cho tất cả bác sĩ
     * Returns: List<[ageGroup, count]>
     * Age groups: "0-16", "16-25", "25-60", ">60"
     * Note: Đếm DISTINCT patients để đảm bảo consistency với gender breakdown
     */
    public List<Object[]> getAgeGroupBreakdown(LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                CASE
                    WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 0 AND 16 THEN '0-16'
                    WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 17 AND 25 THEN '16-25'
                    WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 26 AND 60 THEN '25-60'
                    WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) > 60 THEN '>60'
                    ELSE 'Unknown'
                END AS ageGroup,
                COUNT(DISTINCT a.patient_id) AS count
            FROM appointments a
            INNER JOIN patient_information pi ON pi.appointment_id = a.id
            WHERE a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
                AND pi.dob IS NOT NULL
                AND pi.dob != ''
                AND STR_TO_DATE(pi.dob, '%Y-%m-%d') IS NOT NULL
                AND pi.gender IS NOT NULL
                AND pi.gender != ''
            GROUP BY ageGroup
            ORDER BY 
                CASE ageGroup
                    WHEN '0-16' THEN 1
                    WHEN '16-25' THEN 2
                    WHEN '25-60' THEN 3
                    WHEN '>60' THEN 4
                    ELSE 5
                END
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }

    /**
     * Lấy thống kê theo độ tuổi (age groups) cho một bác sĩ cụ thể
     * Returns: List<[ageGroup, count]>
     * Note: Đếm DISTINCT patients để đảm bảo consistency với gender breakdown
     */
    public List<Object[]> getAgeGroupBreakdownForDoctor(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                CASE
                    WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 0 AND 16 THEN '0-16'
                    WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 17 AND 25 THEN '16-25'
                    WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) BETWEEN 26 AND 60 THEN '25-60'
                    WHEN TIMESTAMPDIFF(YEAR, STR_TO_DATE(pi.dob, '%Y-%m-%d'), a.appointment_date) > 60 THEN '>60'
                    ELSE 'Unknown'
                END AS ageGroup,
                COUNT(DISTINCT a.patient_id) AS count
            FROM appointments a
            INNER JOIN patient_information pi ON pi.appointment_id = a.id
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
                AND pi.dob IS NOT NULL
                AND pi.dob != ''
                AND STR_TO_DATE(pi.dob, '%Y-%m-%d') IS NOT NULL
                AND pi.gender IS NOT NULL
                AND pi.gender != ''
            GROUP BY ageGroup
            ORDER BY 
                CASE ageGroup
                    WHEN '0-16' THEN 1
                    WHEN '16-25' THEN 2
                    WHEN '25-60' THEN 3
                    WHEN '>60' THEN 4
                    ELSE 5
                END
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }

    public List<Object[]> getGenderBreakdown(LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                COALESCE(pi.gender, 'Unknown') AS gender,
                COUNT(DISTINCT a.patient_id) AS count
            FROM appointments a
            INNER JOIN patient_information pi ON pi.appointment_id = a.id
            WHERE a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
                AND pi.gender IS NOT NULL
                AND pi.gender != ''
                AND pi.dob IS NOT NULL
                AND pi.dob != ''
                AND STR_TO_DATE(pi.dob, '%Y-%m-%d') IS NOT NULL
            GROUP BY pi.gender
            ORDER BY 
                CASE COALESCE(pi.gender, 'Unknown')
                    WHEN 'Male' THEN 1
                    WHEN 'Female' THEN 2
                    WHEN 'Other' THEN 3
                    ELSE 4
                END
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }

    /**
     * Lấy thống kê theo giới tính cho một bác sĩ cụ thể
     * Returns: List<[gender, count]>
     * Note: Đếm DISTINCT patients để đảm bảo consistency với age group breakdown
     */
    public List<Object[]> getGenderBreakdownForDoctor(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                COALESCE(pi.gender, 'Unknown') AS gender,
                COUNT(DISTINCT a.patient_id) AS count
            FROM appointments a
            INNER JOIN patient_information pi ON pi.appointment_id = a.id
            WHERE a.doctor_id = :doctorId
                AND a.status = 'COMPLETED'
                AND a.appointment_date BETWEEN :fromDate AND :toDate
                AND pi.gender IS NOT NULL
                AND pi.gender != ''
                AND pi.dob IS NOT NULL
                AND pi.dob != ''
                AND STR_TO_DATE(pi.dob, '%Y-%m-%d') IS NOT NULL
            GROUP BY pi.gender
            ORDER BY 
                CASE COALESCE(pi.gender, 'Unknown')
                    WHEN 'Male' THEN 1
                    WHEN 'Female' THEN 2
                    WHEN 'Other' THEN 3
                    ELSE 4
                END
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }

    /**
     * Lấy thống kê về shifts: có appointments vs không có appointments
     * Returns: [shiftsWithAppointments, shiftsWithoutAppointments]
     */
    public Object[] getShiftsStats(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                COUNT(DISTINCT CASE WHEN EXISTS (
                    SELECT 1 FROM appointments a 
                    WHERE a.shift_id = ds.id 
                    AND a.status IN ('COMPLETED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'CANCELLED', 'NO_SHOW')
                ) THEN ds.id END) AS shiftsWithAppointments,
                COUNT(DISTINCT CASE WHEN NOT EXISTS (
                    SELECT 1 FROM appointments a 
                    WHERE a.shift_id = ds.id 
                    AND a.status IN ('COMPLETED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'CANCELLED', 'NO_SHOW')
                ) AND ds.status != 'CANCELLED' THEN ds.id END) AS shiftsWithoutAppointments
            FROM doctor_shifts ds
            WHERE ds.doctor_id = :doctorId
                AND ds.date BETWEEN :fromDate AND :toDate
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        return (Object[]) query.getSingleResult();
    }

    /**
     * Lấy số ca làm việc mà bác sĩ đã hủy (shifts với status CANCELLED)
     * Returns: [cancelledShiftsCount]
     */
    public Long getCancelledShiftsCount(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT COUNT(DISTINCT ds.id)
            FROM doctor_shifts ds
            WHERE ds.doctor_id = :doctorId
                AND ds.date BETWEEN :fromDate AND :toDate
                AND ds.status = 'CANCELLED'
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("doctorId", doctorId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        Object result = query.getSingleResult();
        return result != null ? ((Number) result).longValue() : 0L;
    }

    /**
     * Lấy thống kê consultations theo tháng cho tất cả bác sĩ (Overview)
     * Returns: List<[yearMonth, count]>
     * Note: Tính COMPLETED + CANCELLED (DOCTOR_REQUEST) + Group Health patients
     */
    public List<Object[]> getConsultationsByMonthForAllDoctors(LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                yearMonth,
                SUM(count) AS count
            FROM (
                -- Appointments (COMPLETED + CANCELLED DOCTOR_REQUEST)
                SELECT 
                    DATE_FORMAT(a.appointment_date, '%Y-%m') AS yearMonth,
                    COUNT(DISTINCT CASE 
                        WHEN a.status = 'COMPLETED' 
                            OR (a.status = 'CANCELLED' AND a.cancel_reason = 'DOCTOR_REQUEST')
                        THEN a.id 
                    END) AS count
                FROM appointments a
                WHERE a.appointment_date BETWEEN :fromDate AND :toDate
                GROUP BY DATE_FORMAT(a.appointment_date, '%Y-%m')
                
                UNION ALL
                
                -- Group Health patients (tính theo số patients, không phải số sessions)
                SELECT 
                    DATE_FORMAT(ds.date, '%Y-%m') AS yearMonth,
                    SUM(gha.capacity_allocated) AS count
                FROM group_health_assignments gha
                INNER JOIN doctor_shifts ds ON gha.shift_id = ds.id
                WHERE gha.is_completed = true
                    AND gha.result_status = 'APPROVED'
                    AND ds.date BETWEEN :fromDate AND :toDate
                GROUP BY DATE_FORMAT(ds.date, '%Y-%m')
            ) AS combined
            GROUP BY yearMonth
            ORDER BY yearMonth ASC
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }

    /**
     * Lấy thống kê consultations theo tháng cho một chuyên khoa (Specialty)
     * Returns: List<[yearMonth, count]>
     * Note: Tính COMPLETED + CANCELLED (DOCTOR_REQUEST) + Group Health patients
     */
    public List<Object[]> getConsultationsByMonthForSpecialty(Long specialtyId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                yearMonth,
                SUM(count) AS count
            FROM (
                -- Appointments (COMPLETED + CANCELLED DOCTOR_REQUEST)
                SELECT 
                    DATE_FORMAT(a.appointment_date, '%Y-%m') AS yearMonth,
                    COUNT(DISTINCT CASE 
                        WHEN a.status = 'COMPLETED' 
                            OR (a.status = 'CANCELLED' AND a.cancel_reason = 'DOCTOR_REQUEST')
                        THEN a.id 
                    END) AS count
                FROM appointments a
                INNER JOIN doctor d ON a.doctor_id = d.doctor_id
                WHERE d.specialty_id = :specialtyId
                    AND a.appointment_date BETWEEN :fromDate AND :toDate
                GROUP BY DATE_FORMAT(a.appointment_date, '%Y-%m')
                
                UNION ALL
                
                -- Group Health patients (tính theo số patients, không phải số sessions)
                SELECT 
                    DATE_FORMAT(ds.date, '%Y-%m') AS yearMonth,
                    SUM(gha.capacity_allocated) AS count
                FROM group_health_assignments gha
                INNER JOIN doctor_shifts ds ON gha.shift_id = ds.id
                INNER JOIN doctor d ON gha.doctor_id = d.doctor_id
                WHERE d.specialty_id = :specialtyId
                    AND gha.is_completed = true
                    AND gha.result_status = 'APPROVED'
                    AND ds.date BETWEEN :fromDate AND :toDate
                GROUP BY DATE_FORMAT(ds.date, '%Y-%m')
            ) AS combined
            GROUP BY yearMonth
            ORDER BY yearMonth ASC
            """;

        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("specialtyId", specialtyId);
        query.setParameter("fromDate", fromDate);
        query.setParameter("toDate", toDate);

        @SuppressWarnings("unchecked")
        List<Object[]> result = query.getResultList();
        return result;
    }
}

