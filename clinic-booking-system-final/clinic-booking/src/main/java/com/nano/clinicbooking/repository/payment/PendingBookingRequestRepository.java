package com.nano.clinicbooking.repository.payment;

import com.nano.clinicbooking.model.PendingBookingRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PendingBookingRequestRepository extends JpaRepository<PendingBookingRequest, Long> {
    Optional<PendingBookingRequest> findByPaymentReference(String paymentReference);
}

