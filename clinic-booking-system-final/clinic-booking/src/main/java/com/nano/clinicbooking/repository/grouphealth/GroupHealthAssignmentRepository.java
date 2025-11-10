package com.nano.clinicbooking.repository.grouphealth;


import com.nano.clinicbooking.model.GroupHealthAssignment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;


public interface GroupHealthAssignmentRepository extends JpaRepository<GroupHealthAssignment, Long> {
    List<GroupHealthAssignment> findByRequestId(Long requestId);
    boolean existsByRequestId(Long requestId);
    List<GroupHealthAssignment> findByDoctorIdAndShift_Date(Long doctorId, LocalDate date);
}