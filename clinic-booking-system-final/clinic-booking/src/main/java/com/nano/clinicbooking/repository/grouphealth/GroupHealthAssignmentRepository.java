package com.nano.clinicbooking.repository.grouphealth;

import com.nano.clinicbooking.model.groupheath.GroupHealthAssignment;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;


public interface GroupHealthAssignmentRepository extends JpaRepository<GroupHealthAssignment, Long> {

    // ✅ Tải luôn request, specialty, shift, doctor để tránh lazy initialization
    @EntityGraph(attributePaths = {"request", "specialty", "shift", "doctor"})
    List<GroupHealthAssignment> findByRequestId(Long requestId);

    boolean existsByRequestId(Long requestId);

    // ✅ Tải luôn request, specialty, shift, doctor để tránh lazy nhiều chỗ
    @EntityGraph(attributePaths = {"request", "specialty", "shift", "doctor"})
    List<GroupHealthAssignment> findByDoctorIdAndShiftDate(Long doctorId, LocalDate date);

    @EntityGraph(attributePaths = {"request", "specialty", "shift", "doctor"})
    List<GroupHealthAssignment> findByRequestIdAndDoctorId(Long requestId, Long doctorId);

    @EntityGraph(attributePaths = {"request", "specialty", "shift", "doctor"})
    List<GroupHealthAssignment> findByRequestIdAndDoctorIdAndPartIndex(Long requestId, Long doctorId, Integer partIndex);

    // ✅ Tìm các GroupHealthAssignment theo shiftId (để kiểm tra slot có bị block bởi group health không)
    @EntityGraph(attributePaths = {"request", "specialty", "shift", "doctor"})
    List<GroupHealthAssignment> findByShiftId(Long shiftId);
}