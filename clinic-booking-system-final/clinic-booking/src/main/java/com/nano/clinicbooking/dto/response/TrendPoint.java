package com.nano.clinicbooking.dto.response;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class TrendPoint {
    private String label;        // "2025-01", "2025-W01", "Q1-2025", ...
    private LocalDate fromDate;
    private LocalDate toDate;
    
    private long totalAppointments;
    private long completedAppointments;
    private long canceledAppointments;
    private long noShowAppointments;
}

