package com.nano.clinicbooking.dto.response;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class DoctorClinicalHistoryItem {
    private Long doctorId;
    private String doctorName;
    private Long specialtyId;
    private String specialtyName;
    
    // Core Clinical Metrics
    private Long completedAppointments;
    private Long uniquePatients;
    private Double averageConsultationsPerDay;
    private Long groupSessionsCount;
    private Long groupPatientsCount;
    private Long totalConsultations;
    
    // Visit Type Breakdown
    private Long newPatientsCount;
    private Long reExamCount;
    private Long individualConsultationsCount;
    private Long groupConsultationsCount;
    private Long onlineBookingCount;
    private Long walkInCount;
    
    // Time-based Details
    private Double avgConsultationDuration;
    private Long morningCompletedCount;
    private Long afternoonCompletedCount;
    private Long eveningCompletedCount;
    
    // Patient Mix
    private Double avgVisitsPerPatient;
    
    // Trend & Growth
    private Double consultationGrowthRate;
    
    // Context Metrics
    private Long noShowCountForDoctor;
    private Long cancelledAfterConfirmCountForDoctor;
    private Double nonVisitedRate;
    
    // Completion Rate
    private Double completedRate; // completedAppointments / totalAppointments
}

