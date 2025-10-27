package com.nano.clinicbooking.repository.doctor;

import com.nano.clinicbooking.model.DoctorShift;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface DoctorShiftRepository extends JpaRepository<DoctorShift, Long> {

    List<DoctorShift> findByDoctorId(Long doctorId);

    List<DoctorShift> findByDoctorIdAndDate(Long doctorId, LocalDate date);

    List<DoctorShift> findByDate(LocalDate date);

    @EntityGraph(attributePaths = {"doctor", "doctor.specialty"})
    List<DoctorShift> findByDateBetween(LocalDate start, LocalDate end);
}

