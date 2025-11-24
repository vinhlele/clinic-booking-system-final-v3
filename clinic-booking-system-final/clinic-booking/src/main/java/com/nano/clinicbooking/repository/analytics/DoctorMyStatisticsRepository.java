package com.nano.clinicbooking.repository.analytics;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public class DoctorMyStatisticsRepository {

    @PersistenceContext
    private EntityManager em;

    /**
     * Query snapshot statistics cho một doctor trong khoảng thời gian
     */
    public Object[] getSnapshotStatistics(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                COUNT(a.id) AS totalAppointments,
                SUM(CASE WHEN a.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN a.status = 'CANCELLED' THEN 1 ELSE 0 END) AS canceled,
                SUM(CASE WHEN a.status = 'NO_SHOW' THEN 1 ELSE 0 END) AS noShow,
                COUNT(DISTINCT a.patient_id) AS uniquePatients
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.appointment_date BETWEEN :fromDate AND :toDate
        """;

        Object[] result = (Object[]) em.createNativeQuery(sql)
                .setParameter("doctorId", doctorId)
                .setParameter("fromDate", fromDate)
                .setParameter("toDate", toDate)
                .getSingleResult();
        
        // Đảm bảo không null
        if (result == null) {
            return new Object[]{0L, 0L, 0L, 0L, 0L};
        }
        return result;
    }

    /**
     * Query new vs returning patients
     * New = patient có appointment đầu tiên với doctor này trong period
     * Returning = patient đã có appointment trước period
     */
    public Object[] getNewVsReturningPatients(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        String sql = """
            SELECT 
                COUNT(DISTINCT CASE 
                    WHEN first_appt.first_appointment_date BETWEEN :fromDate AND :toDate 
                    THEN a.patient_id 
                END) AS newPatients,
                COUNT(DISTINCT CASE 
                    WHEN first_appt.first_appointment_date < :fromDate 
                    THEN a.patient_id 
                END) AS returningPatients
            FROM appointments a
            INNER JOIN (
                SELECT 
                    patient_id,
                    doctor_id,
                    MIN(appointment_date) AS first_appointment_date
                FROM appointments
                WHERE doctor_id = :doctorId
                GROUP BY patient_id, doctor_id
            ) first_appt ON a.patient_id = first_appt.patient_id 
                AND a.doctor_id = first_appt.doctor_id
            WHERE a.doctor_id = :doctorId
                AND a.appointment_date BETWEEN :fromDate AND :toDate
        """;

        Object[] result = (Object[]) em.createNativeQuery(sql)
                .setParameter("doctorId", doctorId)
                .setParameter("fromDate", fromDate)
                .setParameter("toDate", toDate)
                .getSingleResult();
        
        // Đảm bảo không null
        if (result == null || result[0] == null || result[1] == null) {
            return new Object[]{0L, 0L};
        }
        return result;
    }

    /**
     * Query trend data theo từng segment (tuần/tháng/quý)
     */
    public List<Object[]> getTrendData(Long doctorId, LocalDate fromDate, LocalDate toDate, String granularity) {
        String dateGrouping;
        String labelFormat;
        
        switch (granularity.toUpperCase()) {
            case "WEEK" -> {
                dateGrouping = "YEAR(a.appointment_date), WEEK(a.appointment_date, 1)";
                labelFormat = "CONCAT(YEAR(a.appointment_date), '-W', LPAD(WEEK(a.appointment_date, 1), 2, '0'))";
            }
            case "MONTH" -> {
                dateGrouping = "YEAR(a.appointment_date), MONTH(a.appointment_date)";
                labelFormat = "CONCAT(YEAR(a.appointment_date), '-', LPAD(MONTH(a.appointment_date), 2, '0'))";
            }
            case "QUARTER" -> {
                dateGrouping = "YEAR(a.appointment_date), QUARTER(a.appointment_date)";
                labelFormat = "CONCAT('Q', QUARTER(a.appointment_date), '-', YEAR(a.appointment_date))";
            }
            case "DAY" -> {
                dateGrouping = "YEAR(a.appointment_date), MONTH(a.appointment_date), DAY(a.appointment_date)";
                labelFormat = "DATE_FORMAT(a.appointment_date, '%Y-%m-%d')";
            }
            default -> {
                dateGrouping = "YEAR(a.appointment_date), MONTH(a.appointment_date)";
                labelFormat = "CONCAT(YEAR(a.appointment_date), '-', LPAD(MONTH(a.appointment_date), 2, '0'))";
            }
        }

        // GROUP BY phải bao gồm cả label expression để tuân thủ only_full_group_by
        String sql = String.format("""
            SELECT 
                %s AS label,
                MIN(a.appointment_date) AS fromDate,
                MAX(a.appointment_date) AS toDate,
                COUNT(a.id) AS totalAppointments,
                SUM(CASE WHEN a.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN a.status = 'CANCELLED' THEN 1 ELSE 0 END) AS canceled,
                SUM(CASE WHEN a.status = 'NO_SHOW' THEN 1 ELSE 0 END) AS noShow
            FROM appointments a
            WHERE a.doctor_id = :doctorId
                AND a.appointment_date BETWEEN :fromDate AND :toDate
            GROUP BY %s, %s
            ORDER BY MIN(a.appointment_date) ASC
        """, labelFormat, dateGrouping, labelFormat);

        @SuppressWarnings("unchecked")
        List<Object[]> results = em.createNativeQuery(sql)
                .setParameter("doctorId", doctorId)
                .setParameter("fromDate", fromDate)
                .setParameter("toDate", toDate)
                .getResultList();
        return results;
    }
}

