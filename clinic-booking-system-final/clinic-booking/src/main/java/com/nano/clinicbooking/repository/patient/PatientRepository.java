package com.nano.clinicbooking.repository.patient;

import com.nano.clinicbooking.model.Patient;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PatientRepository extends JpaRepository<Patient, Long> {
}
