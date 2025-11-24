package com.nano.clinicbooking.service.appointment;

import com.nano.clinicbooking.dto.response.AppointmentDto;
import com.nano.clinicbooking.enums.AppointmentStatus;
import com.nano.clinicbooking.enums.AppointmentType;
import com.nano.clinicbooking.enums.CancelReason;
import com.nano.clinicbooking.enums.SlotStatus;
import com.nano.clinicbooking.enums.ShiftStatus;
import com.nano.clinicbooking.exception.ResourceNotFoundException;
import com.nano.clinicbooking.mapper.AppointmentMapper;
import com.nano.clinicbooking.model.Appointment;
import com.nano.clinicbooking.model.DoctorShift;
import com.nano.clinicbooking.model.User;
import com.nano.clinicbooking.repository.shiftSlot.ShiftSlotRepository;
import com.nano.clinicbooking.repository.appointment.AppointmentRepository;
import com.nano.clinicbooking.repository.prescription.PrescriptionRepository;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import com.nano.clinicbooking.repository.doctor.DoctorShiftRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AppointmentStatusService {

    private final AppointmentRepository appointmentRepo;
    private final UserRepository userRepo;
    private final ShiftSlotRepository slotRepo;
    private final PrescriptionRepository prescriptionRepo;
    private final AppointmentMapper appointmentMapper;
    private final SimpMessagingTemplate messagingTemplate;
    private final DoctorShiftRepository shiftRepo;

    @Transactional
    public AppointmentDto changeStatus(Long appointmentId, AppointmentStatus newStatus, Long actorUserId) {
        return changeStatus(appointmentId, newStatus, actorUserId, null);
    }

    @Transactional
    public AppointmentDto changeStatus(Long appointmentId, AppointmentStatus newStatus, Long actorUserId, CancelReason cancelReason) {
        Appointment appointment = appointmentRepo.findById(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));

        if (newStatus == null)
            throw new IllegalStateException("Invalid status");

        switch (newStatus) {
            case CONFIRMED -> handleConfirm(appointment, actorUserId);
            case CHECKED_IN -> handleCheckIn(appointment);
            case IN_PROGRESS -> handleInProgress(appointment);
            case COMPLETED -> handleComplete(appointment);
            case CANCELLED -> handleCancel(appointment, actorUserId, cancelReason);
            case RESCHEDULED -> appointment.setStatus(AppointmentStatus.RESCHEDULED);
            default -> throw new IllegalStateException("Unsupported status");
        }

        appointmentRepo.save(appointment);
        return appointmentMapper.toDto(appointment);
    }

    private void handleConfirm(Appointment appointment, Long actorUserId) {
        if (appointment.getStatus() != AppointmentStatus.PENDING_CONFIRMATION)
            throw new IllegalStateException("Only pending appointments can be confirmed");

        if (actorUserId != null) {
            User actor = userRepo.findById(actorUserId)
                    .orElseThrow(() -> new ResourceNotFoundException("Actor not found"));
            appointment.setConfirmedBy(actor);
        }

        if (appointment.getType() == AppointmentType.ONLINE && appointment.getMeetingUrl() == null) {
            String code = UUID.randomUUID().toString().substring(0, 8);
            appointment.setJoinCode(code);
            appointment.setMeetingUrl("https://meet.jit.si/clinic-" + code);
        }

        appointment.setStatus(AppointmentStatus.CONFIRMED);
    }

    private void handleCheckIn(Appointment appointment) {
        if (appointment.getStatus() != AppointmentStatus.CONFIRMED && appointment.getStatus() != AppointmentStatus.RESCHEDULED)
            throw new IllegalStateException("Only confirmed or rescheduled appointments can check in");
        
        // Kiểm tra appointment date phải là ngày hiện tại
        if (appointment.getAppointmentDate() == null) {
            throw new IllegalStateException("Appointment date is missing; cannot process check-in");
        }
        LocalDate today = LocalDate.now();
        if (!appointment.getAppointmentDate().equals(today)) {
            throw new IllegalStateException("Can only check-in appointments scheduled for today");
        }
        
        appointment.setStatus(AppointmentStatus.CHECKED_IN);
        appointment.setCheckedIn(true);


        // Gửi thông báo cho doctor khi bệnh nhân check-in
        try {
            if (appointment.getDoctor() != null && appointment.getDoctor().getId() != null) {
                Long doctorId = appointment.getDoctor().getId();
                String patientName = appointment.getPatient() != null
                        ? appointment.getPatient().getFullName()
                        : "Bệnh nhân";
                String appointmentTime = appointment.getAppointmentTime() != null
                        ? appointment.getAppointmentTime().toString()
                        : "";

                Map<String, Object> notification = new HashMap<>();
                notification.put("title", "✅ Bệnh nhân đã check-in");
                notification.put("message", String.format(
                        "Bệnh nhân %s đã check-in cho cuộc hẹn lúc %s. Vui lòng chuẩn bị khám.",
                        patientName, appointmentTime
                ));
                notification.put("icon", "success");
                notification.put("timer", 6000);

                messagingTemplate.convertAndSend("/topic/doctor/" + doctorId, notification);
            }
        } catch (Exception e) {
            System.out.println("⚠️ Failed to send check-in notification to doctor: " + e.getMessage());
        }
    }

    private void handleInProgress(Appointment appointment) {
        if (appointment.getStatus() != AppointmentStatus.CHECKED_IN)
            throw new IllegalStateException("Only checked-in appointments can start");
        appointment.setStatus(AppointmentStatus.IN_PROGRESS);
        appointment.setActualStartTime(LocalTime.now());
    }

    private void handleComplete(Appointment appointment) {
        if (appointment.getStatus() != AppointmentStatus.IN_PROGRESS)
            throw new IllegalStateException("Only appointments in progress can be completed");

//        boolean hasPrescription = prescriptionRepo.existsByAppointmentId(appointment.getId());
//        if (!hasPrescription)
//            throw new IllegalStateException("Appointment must have a prescription before completion");

        appointment.setStatus(AppointmentStatus.COMPLETED);
        appointment.setActualEndTime(LocalTime.now()); // Cập nhật thời gian kết thúc thực tế

        Optional.ofNullable(appointment.getSlot()).ifPresent(slot -> {
            slot.setStatus(SlotStatus.AVAILABLE);
            slot.setAppointment(null);
            slotRepo.save(slot);
            appointment.setSlot(null);
        });
    }

    private void handleCancel(Appointment appointment, Long actorUserId, CancelReason cancelReason) {
        // 1) Không cho hủy lịch đã hoàn tất
        if (appointment.getStatus() == AppointmentStatus.COMPLETED) {
            throw new IllegalStateException("Completed appointments cannot be cancelled");
        }

        // 2) Kiểm tra xem actor có phải là Receptionist không
        boolean isReceptionist = false;
        if (actorUserId != null) {
            User actor = userRepo.findById(actorUserId).orElse(null);
            if (actor != null && "Receptionist".equals(actor.getUserType())) {
                isReceptionist = true;
            }
        }

        // 3) Xác định cancelReason
        if (cancelReason == null) {
            // Nếu không có cancelReason được truyền vào:
            // - Patient tự hủy: PATIENT_SELF
            // - Receptionist hủy: mặc định là CLINIC_REQUEST (nhưng nên yêu cầu chọn)
            if (isReceptionist) {
                throw new IllegalStateException("Receptionist must specify cancel reason");
            } else {
                cancelReason = CancelReason.PATIENT_SELF;
            }
        }
        appointment.setCancelReason(cancelReason);

        // 4) Chặn hủy nếu còn < 48h trước giờ hẹn (chỉ áp dụng cho Patient, không áp dụng cho Receptionist)
        if (!isReceptionist) {
            if (appointment.getAppointmentDate() != null && appointment.getAppointmentTime() != null) {
                LocalDateTime now = LocalDateTime.now();
                LocalDateTime apptDateTime = LocalDateTime.of(
                        appointment.getAppointmentDate(),
                        appointment.getAppointmentTime()
                );
                long hoursUntilAppt = ChronoUnit.HOURS.between(now, apptDateTime);
                if (hoursUntilAppt < 48) {
                    throw new IllegalStateException("Cannot cancel within 48 hours before appointment");
                }
            } else {
                throw new IllegalStateException("Appointment date/time is missing; cannot process cancellation");
            }
        }

        // 5) ĐẾM TRƯỚC KHI SET CANCELLED (để tránh JPA flush làm đếm lệch)
        // Chỉ đếm và khóa tài khoản khi:
        // - Patient tự hủy (PATIENT_SELF)
        // - Receptionist hủy với lý do PATIENT_REQUEST (bệnh nhân yêu cầu, tính vào số lần hủy)
        boolean shouldCountAsPatientCancel = !isReceptionist || cancelReason == CancelReason.PATIENT_REQUEST;
        
        if (shouldCountAsPatientCancel && appointment.getPatient() != null) {
            Long patientId = appointment.getPatient().getId();

            long existingCancels = appointmentRepo.countByPatientIdAndStatus(
                    patientId, AppointmentStatus.CANCELLED
            );

            long totalCancels = existingCancels + 1; // +1 để tính cả lần hủy đang thực hiện
            if (totalCancels >= 3) {
                User patient = appointment.getPatient();
                patient.setIsEnable(false);
                userRepo.save(patient);
                System.out.println("⚠️ User " + patient.getFullName() + " bị khóa vì hủy lịch " + totalCancels + " lần.");
            }
        }

        // 6) Set trạng thái hủy (đặt SAU khi đếm)
        appointment.setStatus(AppointmentStatus.CANCELLED);

        // 7) Trả slot về AVAILABLE
        Optional.ofNullable(appointment.getSlot()).ifPresent(slot -> {
            slot.setStatus(SlotStatus.AVAILABLE);
            slot.setAppointment(null);
            slotRepo.save(slot);
            appointment.setSlot(null);

            // ✅ Nếu shift đang UNAVAILABLE và có slot available → chuyển về ACTIVE
            if (appointment.getShift() != null) {
                DoctorShift shift = appointment.getShift();
                if (shift.getStatus() == ShiftStatus.UNAVAILABLE) {
                    // Kiểm tra xem còn slot available không
                    long availableSlotsCount = shift.getSlots().stream()
                            .filter(s -> s.getStatus() == SlotStatus.AVAILABLE)
                            .count();
                    
                    if (availableSlotsCount > 0) {
                        shift.setStatus(ShiftStatus.ACTIVE);
                        shiftRepo.save(shift);
                    }
                }
            }
        });
    }

}
