package com.nano.clinicbooking.repository.image;

import com.nano.clinicbooking.model.DoctorImage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface DoctorImageRepository extends JpaRepository<DoctorImage, Long> {

    Optional<DoctorImage> findByDoctor_Id(Long doctorId);

    boolean existsByDoctor_Id(Long doctorId);

    void deleteByDoctor_Id(Long doctorId);
}
