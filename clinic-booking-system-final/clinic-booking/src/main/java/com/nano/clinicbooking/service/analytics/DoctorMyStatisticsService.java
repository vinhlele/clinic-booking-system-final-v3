package com.nano.clinicbooking.service.analytics;

import com.nano.clinicbooking.dto.response.MyStatisticsResponse;
import com.nano.clinicbooking.dto.response.TrendPoint;
import com.nano.clinicbooking.enums.PeriodType;
import com.nano.clinicbooking.repository.analytics.DoctorMyStatisticsRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DoctorMyStatisticsService {

    private final DoctorMyStatisticsRepository repository;

    /**
     * Lấy thống kê cho doctor hiện tại
     */
    public MyStatisticsResponse getMyStatistics(
            Long doctorId,
            PeriodType periodType,
            Integer year,
            Integer month,
            Integer quarter,
            String date) {

        // Convert period type → fromDate, toDate
        LocalDate[] dateRange = convertPeriodToDateRange(periodType, year, month, quarter, date);
        LocalDate fromDate = dateRange[0];
        LocalDate toDate = dateRange[1];

        // Xác định granularity cho trend
        String granularity = determineGranularity(periodType);

        // Query snapshot statistics
        Object[] snapshot = repository.getSnapshotStatistics(doctorId, fromDate, toDate);
        long totalAppointments = snapshot[0] != null ? ((Number) snapshot[0]).longValue() : 0L;
        long completed = snapshot[1] != null ? ((Number) snapshot[1]).longValue() : 0L;
        long canceled = snapshot[2] != null ? ((Number) snapshot[2]).longValue() : 0L;
        long noShow = snapshot[3] != null ? ((Number) snapshot[3]).longValue() : 0L;
        long uniquePatients = snapshot[4] != null ? ((Number) snapshot[4]).longValue() : 0L;

        // Query new vs returning patients
        Object[] newVsReturning = repository.getNewVsReturningPatients(doctorId, fromDate, toDate);
        long newPatients = newVsReturning[0] != null ? ((Number) newVsReturning[0]).longValue() : 0L;
        long returningPatients = newVsReturning[1] != null ? ((Number) newVsReturning[1]).longValue() : 0L;

        // Query trend data
        List<Object[]> trendData = repository.getTrendData(doctorId, fromDate, toDate, granularity);
        List<TrendPoint> trend = trendData.stream()
                .map(row -> {
                    String label = row[0] != null ? (String) row[0] : "";
                    LocalDate trendFromDate = row[1] != null 
                        ? ((java.sql.Date) row[1]).toLocalDate() 
                        : fromDate;
                    LocalDate trendToDate = row[2] != null 
                        ? ((java.sql.Date) row[2]).toLocalDate() 
                        : toDate;
                    long trendTotal = row[3] != null ? ((Number) row[3]).longValue() : 0L;
                    long trendCompleted = row[4] != null ? ((Number) row[4]).longValue() : 0L;
                    long trendCanceled = row[5] != null ? ((Number) row[5]).longValue() : 0L;
                    long trendNoShow = row[6] != null ? ((Number) row[6]).longValue() : 0L;

                    return new TrendPoint(
                            label,
                            trendFromDate,
                            trendToDate,
                            trendTotal,
                            trendCompleted,
                            trendCanceled,
                            trendNoShow
                    );
                })
                .collect(Collectors.toList());

        // Build response
        MyStatisticsResponse response = new MyStatisticsResponse();
        response.setPeriodType(periodType.name());
        response.setYear(year);
        response.setMonth(month);
        response.setQuarter(quarter);
        // For WEEK, set week number from the date
        if (periodType == PeriodType.WEEK && date != null) {
            LocalDate selectedDate = LocalDate.parse(date);
            java.time.temporal.WeekFields weekFields = java.time.temporal.WeekFields.ISO;
            response.setWeek(selectedDate.get(weekFields.weekOfWeekBasedYear()));
            response.setSelectedDate(selectedDate);
        }
        response.setFromDate(fromDate);
        response.setToDate(toDate);
        response.setTotalAppointments(totalAppointments);
        response.setCompletedAppointments(completed);
        response.setCanceledAppointments(canceled);
        response.setNoShowAppointments(noShow);
        response.setUniquePatients(uniquePatients);
        response.setNewPatientsCount(newPatients);
        response.setReturningPatientsCount(returningPatients);
        response.setTrend(trend);

        return response;
    }

    /**
     * Convert period type + params → fromDate, toDate
     */
    private LocalDate[] convertPeriodToDateRange(
            PeriodType periodType,
            Integer year,
            Integer month,
            Integer quarter,
            String date) {

        LocalDate fromDate;
        LocalDate toDate;

        switch (periodType) {
            case WEEK -> {
                // Tính tuần từ ngày được chọn (mặc định là hôm nay nếu không có)
                LocalDate selectedDate;
                if (date != null && !date.isEmpty()) {
                    selectedDate = LocalDate.parse(date);
                } else {
                    selectedDate = LocalDate.now();
                }
                
                // Tìm thứ 2 đầu tuần (ISO week starts on Monday)
                java.time.temporal.WeekFields weekFields = java.time.temporal.WeekFields.ISO;
                int dayOfWeek = selectedDate.get(weekFields.dayOfWeek());
                fromDate = selectedDate.minusDays(dayOfWeek - 1); // Thứ 2
                toDate = fromDate.plusDays(6); // Chủ nhật
            }
            case MONTH -> {
                fromDate = LocalDate.of(year, month, 1);
                toDate = fromDate.withDayOfMonth(fromDate.lengthOfMonth());
            }
            case QUARTER -> {
                switch (quarter) {
                    case 1 -> {
                        fromDate = LocalDate.of(year, 1, 1);
                        toDate = LocalDate.of(year, 3, 31);
                    }
                    case 2 -> {
                        fromDate = LocalDate.of(year, 4, 1);
                        toDate = LocalDate.of(year, 6, 30);
                    }
                    case 3 -> {
                        fromDate = LocalDate.of(year, 7, 1);
                        toDate = LocalDate.of(year, 9, 30);
                    }
                    case 4 -> {
                        fromDate = LocalDate.of(year, 10, 1);
                        toDate = LocalDate.of(year, 12, 31);
                    }
                    default -> throw new IllegalArgumentException("Invalid quarter: " + quarter);
                }
            }
            case YEAR -> {
                fromDate = LocalDate.of(year, 1, 1);
                toDate = LocalDate.of(year, 12, 31);
            }
            default -> throw new IllegalArgumentException("Unsupported period type: " + periodType);
        }

        return new LocalDate[]{fromDate, toDate};
    }

    /**
     * Xác định granularity cho trend dựa trên period type
     */
    private String determineGranularity(PeriodType periodType) {
        return switch (periodType) {
            case WEEK -> "DAY";
            case MONTH -> "WEEK";
            case QUARTER -> "WEEK";
            case YEAR -> "MONTH";
        };
    }
}

