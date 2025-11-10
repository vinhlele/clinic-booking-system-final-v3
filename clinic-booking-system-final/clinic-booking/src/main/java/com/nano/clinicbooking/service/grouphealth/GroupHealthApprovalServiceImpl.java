package com.nano.clinicbooking.service.grouphealth;

import com.nano.clinicbooking.dto.request.GroupApproveRequest;
import com.nano.clinicbooking.dto.request.GroupAssignmentItem;
import com.nano.clinicbooking.dto.response.GroupApprovalSummaryResponse;
import com.nano.clinicbooking.dto.response.GroupAssignmentView;
import com.nano.clinicbooking.enums.ShiftStatus;
import com.nano.clinicbooking.model.Doctor;
import com.nano.clinicbooking.model.DoctorShift;
import com.nano.clinicbooking.model.GroupHealthAssignment;
import com.nano.clinicbooking.model.GroupHealthRequest;
import com.nano.clinicbooking.repository.GroupHealthRequestRepository;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.appointment.AppointmentRepository;
import com.nano.clinicbooking.repository.doctor.DoctorRepository;
import com.nano.clinicbooking.repository.doctor.DoctorShiftRepository;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthAssignmentRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class GroupHealthApprovalServiceImpl implements GroupHealthApprovalService {

    private final GroupHealthRequestRepository groupHealthRequestRepository;
    private final SpecialtyRepository specialtyRepository; // (chưa dùng ở bản này, có thể giữ)
    private final DoctorRepository doctorRepository;
    private final DoctorShiftRepository doctorShiftRepository;
    private final AppointmentRepository appointmentRepository;
    private final GroupHealthAssignmentRepository assignmentRepository;
    private final NotificationService notificationService;

    @Override
    @Transactional
    public GroupApprovalSummaryResponse approve(Long requestId, GroupApproveRequest requestBody) {
        GroupHealthRequest req = groupHealthRequestRepository.findById(requestId)
                .orElseThrow(() -> new IllegalArgumentException("Request not found"));

        if (req.getStatus() != GroupHealthRequest.RequestStatus.PENDING) {
            throw new IllegalStateException("Request must be PENDING to approve");
        }

        List<GroupAssignmentItem> items = Optional.ofNullable(requestBody.getAssignments())
                .orElse(Collections.emptyList());
        if (items.isEmpty()) {
            throw new IllegalArgumentException("assignments must not be empty");
        }

        // --- 1) Load & validate từng item, đồng thời gom capacity theo shift ---
        Map<Long, Integer> capacityByShift = new HashMap<>(); // shiftId -> tổng capacity yêu cầu
        List<GroupHealthAssignment> toSave = new ArrayList<>();

        for (GroupAssignmentItem it : items) {
            if (it.getDoctorId() == null || it.getShiftId() == null) {
                throw new IllegalArgumentException("doctorId/shiftId must not be null");
            }
            int capacity = Optional.ofNullable(it.getCapacityAllocated()).orElse(0);
            if (capacity <= 0) {
                throw new IllegalArgumentException("capacityAllocated must be >= 1");
            }

            Doctor doctor = doctorRepository.findById(it.getDoctorId())
                    .orElseThrow(() -> new IllegalArgumentException("Doctor not found: " + it.getDoctorId()));
            DoctorShift shift = doctorShiftRepository.findById(it.getShiftId())
                    .orElseThrow(() -> new IllegalArgumentException("Shift not found: " + it.getShiftId()));

            if (shift.getStatus() != ShiftStatus.ACTIVE) {
                throw new IllegalArgumentException("Shift must be ACTIVE");
            }
            if (!Objects.equals(shift.getDoctor().getId(), doctor.getId())) {
                throw new IllegalArgumentException("Shift does not belong to the given doctor");
            }
            if (req.getPreferredDate() != null && shift.getDate() != null
                    && !shift.getDate().equals(req.getPreferredDate())) {
                throw new IllegalArgumentException("Shift date must equal request preferredDate");
            }

            // cộng dồn capacity theo shiftId để chút nữa so với slot trống
            capacityByShift.merge(shift.getId(), capacity, Integer::sum);

            // chuẩn bị entity để lưu
            GroupHealthAssignment a = GroupHealthAssignment.builder()
                    .request(req)
                    .specialty(doctor.getSpecialty())
                    .doctor(doctor)
                    .shift(shift)
                    .capacityAllocated(capacity)
                    .note(requestBody.getNote())
                    .build();
            toSave.add(a);
        }

        // --- 2) Validate tổng capacity từng shift không vượt slot trống ---
        for (Map.Entry<Long, Integer> e : capacityByShift.entrySet()) {
            Long shiftId = e.getKey();
            int requested = e.getValue();

            DoctorShift shift = doctorShiftRepository.findById(shiftId)
                    .orElseThrow(() -> new IllegalArgumentException("Shift not found: " + shiftId));

            long booked = appointmentRepository.countByShiftId(shiftId);
            int available = Math.max(0, shift.getMaxPatients() - (int) booked);

            if (requested > available) {
                throw new IllegalArgumentException(
                        "Requested capacity (" + requested + ") exceeds available slots (" + available + ") of shift " + shiftId
                );
            }
        }

        // --- 3) Lưu assignments & cập nhật trạng thái ---
        assignmentRepository.saveAll(toSave);

        req.setStatus(GroupHealthRequest.RequestStatus.APPROVED);
        groupHealthRequestRepository.save(req);

        // --- 4) Notify (best-effort) ---
        try {
            notificationService.notifyUserRequestApproved(req);
            toSave.stream()
                    .map(a -> a.getDoctor().getId())
                    .distinct()
                    .forEach(doctorId -> notificationService.notifyDoctorAssigned(doctorId, req));
        } catch (Exception ex) {
            log.warn("Notify failed: {}", ex.getMessage());
        }

        // --- 5) Build response ---
        List<GroupAssignmentView> views = toSave.stream().map(a -> GroupAssignmentView.builder()
                        .assignmentId(a.getId())
                        .specialtyId(a.getSpecialty().getId())
                        .specialtyName(a.getSpecialty().getName())
                        .doctorId(a.getDoctor().getId())
                        .doctorName(a.getDoctor().getFullName())
                        .shiftId(a.getShift().getId())
                        .shiftDate(a.getShift().getDate())
                        .shiftType(a.getShift().getShift().name())
                        .capacityAllocated(a.getCapacityAllocated())
                        .note(a.getNote())
                        .build())
                .collect(Collectors.toList());

        return GroupApprovalSummaryResponse.builder()
                .requestId(req.getId())
                .status(req.getStatus().name())
                .groupName(req.getGroupName())
                .departments(req.getDepartments())
                .preferredDate(req.getPreferredDate())
                .assignments(views)
                .build();
    }
}
