package com.nano.clinicbooking.dto.response;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.util.List;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class MyStatisticsResponse {
    // Thông tin period hiện tại
    private String periodType;    // "WEEK" / "MONTH" / "QUARTER" / "YEAR"
    private Integer year;
    private Integer month;        // nếu cần
    private Integer quarter;      // nếu cần
    private Integer week;         // số tuần (tính từ selectedDate)
    private LocalDate selectedDate; // ngày được chọn cho WEEK
    
    private LocalDate fromDate;
    private LocalDate toDate;
    
    // Snapshot
    private long totalAppointments;
    private long completedAppointments;
    private long canceledAppointments;
    private long noShowAppointments;
    private long uniquePatients;
    
    // New vs returning
    private long newPatientsCount;
    private long returningPatientsCount;
    
    // Trend
    private List<TrendPoint> trend;
}

