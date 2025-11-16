package com.nano.clinicbooking.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Table(name = "pending_booking_requests")
public class PendingBookingRequest {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    @Column(name = "payment_reference", unique = true, nullable = false, length = 100)
    private String paymentReference; // Dùng làm vnp_TxnRef
    
    @Column(name = "patient_id", nullable = false)
    private Long patientId;
    
    @Column(name = "doctor_id")
    private Long doctorId;
    
    @Column(name = "specialty_id", nullable = false)
    private Long specialtyId;
    
    @Column(name = "shift_id")
    private Long shiftId;
    
    @Column(name = "appointment_type", length = 20)
    private String appointmentType; // ONLINE hoặc OFFLINE
    
    @Column(name = "reason", columnDefinition = "TEXT")
    private String reason;
    
    @Column(name = "booking_data", columnDefinition = "TEXT")
    private String bookingData; // JSON string chứa thông tin patients và các thông tin khác
    
    @Column(name = "amount")
    private Long amount; // Số tiền thanh toán (đã nhân 100)
    
    @Column(name = "status", length = 20)
    private String status; // PENDING, COMPLETED, EXPIRED, FAILED
    
    @CreationTimestamp
    @Column(name = "created_at")
    private LocalDateTime createdAt;
    
    @Column(name = "expires_at")
    private LocalDateTime expiresAt;
}

