package com.nano.clinicbooking.service.appointment;

import com.nano.clinicbooking.dto.response.AppointmentDto;
import com.nano.clinicbooking.enums.AppointmentStatus;
import com.nano.clinicbooking.enums.SlotStatus;
import com.nano.clinicbooking.enums.ShiftStatus;
import com.nano.clinicbooking.exception.ResourceNotFoundException;
import com.nano.clinicbooking.mapper.AppointmentMapper;
import com.nano.clinicbooking.model.Appointment;
import com.nano.clinicbooking.model.DoctorShift;
import com.nano.clinicbooking.model.ShiftSlot;
import com.nano.clinicbooking.repository.appointment.AppointmentRepository;
import com.nano.clinicbooking.repository.doctor.DoctorShiftRepository;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthAssignmentRepository;
import com.nano.clinicbooking.model.groupheath.GroupHealthAssignment;
import com.nano.clinicbooking.repository.shiftSlot.ShiftSlotRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AppointmentRescheduleService {

    private final AppointmentRepository appointmentRepo;
    private final DoctorShiftRepository shiftRepo;
    private final ShiftSlotRepository slotRepo;
    private final GroupHealthAssignmentRepository groupHealthAssignmentRepository;
    private final AppointmentMapper appointmentMapper;

    @Transactional
    public AppointmentDto rescheduleAppointment(Long appointmentId, Long newShiftId) {
        Appointment appointment = appointmentRepo.findById(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment not found"));

        DoctorShift newShift = shiftRepo.findById(newShiftId)
                .orElseThrow(() -> new ResourceNotFoundException("Shift not found"));

        // ✅ Giải phóng slot cũ
        DoctorShift oldShift = appointment.getShift();
        if (appointment.getSlot() != null) {
            ShiftSlot oldSlot = appointment.getSlot();
            appointment.setSlot(null); // Set null trước
            oldSlot.setStatus(SlotStatus.AVAILABLE);
            oldSlot.setAppointment(null);
            slotRepo.save(oldSlot);

            // ✅ Nếu shift cũ đang UNAVAILABLE và có slot available → chuyển về ACTIVE
            if (oldShift != null && oldShift.getStatus() == ShiftStatus.UNAVAILABLE) {
                List<ShiftSlot> oldShiftSlots = slotRepo.findByShiftIdOrderBySlotNumberAsc(oldShift.getId());
                long availableSlotsCount = oldShiftSlots.stream()
                        .filter(s -> s.getStatus() == SlotStatus.AVAILABLE)
                        .count();
                
                if (availableSlotsCount > 0) {
                    oldShift.setStatus(ShiftStatus.ACTIVE);
                    shiftRepo.save(oldShift);
                }
            }
        }

        // ✅ Kiểm tra shift status: chỉ cho reschedule nếu ACTIVE
        if (newShift.getStatus() != ShiftStatus.ACTIVE) {
            String statusMessage = switch (newShift.getStatus()) {
                case UNAVAILABLE -> "Tất cả slot trong ca đã được đặt";
                case BOOKED -> "Ca khám này đã được phân công cho khám nhóm";
                case CANCELLED -> "Ca khám này đã bị hủy";
                default -> "Ca khám không khả dụng";
            };
            throw new IllegalStateException("❌ " + statusMessage + ". Vui lòng chọn ca khác.");
        }

        // ✅ Kiểm tra xem shift mới có bị block bởi Group Health Assignment không
        List<GroupHealthAssignment> groupHealthAssignments = groupHealthAssignmentRepository.findByShiftId(newShiftId);
        if (!groupHealthAssignments.isEmpty()) {
            throw new IllegalStateException(
                    "❌ Ca khám mới đã được phân công cho khám nhóm. " +
                            "Vui lòng chọn ca khác."
            );
        }

        // ✅ Tìm slot mới AVAILABLE (chưa có appointment)
        ShiftSlot newSlot = slotRepo.findFirstByShiftIdAndStatusOrderBySlotNumberAsc(newShiftId, SlotStatus.AVAILABLE)
                .orElse(null);

        // Nếu không tìm thấy slot AVAILABLE, kiểm tra lại bằng cách xem slot nào chưa có appointment
        if (newSlot == null) {
            // Lấy tất cả appointments của shift mới để kiểm tra slot nào đã được sử dụng
            List<Appointment> existingAppointments = appointmentRepo.findByShiftIdAndStatusIn(
                    newShiftId,
                    Arrays.asList(
                            AppointmentStatus.PENDING_CONFIRMATION,
                            AppointmentStatus.CONFIRMED,
                            AppointmentStatus.COMPLETED,
                            AppointmentStatus.RESCHEDULED
                    )
            );

            // Tạo Set các slot_id đã được sử dụng
            Set<Long> usedSlotIds = existingAppointments.stream()
                    .filter(a -> a.getSlot() != null && !Objects.equals(a.getId(), appointmentId))
                    .map(a -> a.getSlot().getId())
                    .collect(Collectors.toSet());

            // Tìm slot chưa có appointment
            List<ShiftSlot> allSlots = slotRepo.findByShiftIdOrderBySlotNumberAsc(newShiftId);
            for (ShiftSlot slot : allSlots) {
                if (!usedSlotIds.contains(slot.getId())) {
                    newSlot = slot;
                    break;
                }
            }
        }

        if (newSlot == null) {
            throw new IllegalStateException("❌ Tất cả slot trong ca mới đã được đặt. Vui lòng chọn ca khác.");
        }

        // ✅ Gán slot mới cho appointment
        // KHÔNG set appointment vào slot (vì OneToOne, chỉ cần set slot vào appointment)
        newSlot.setStatus(SlotStatus.BOOKED);
        slotRepo.save(newSlot);

        appointment.setShift(newShift);
        appointment.setSlot(newSlot);
        // Cập nhật ngày và giờ từ slot mới
        appointment.setAppointmentDate(newShift.getDate());
        appointment.setAppointmentTime(newSlot.getStartTime());
        appointment.setStatus(AppointmentStatus.RESCHEDULED);

        appointmentRepo.save(appointment);

        // ✅ Kiểm tra nếu tất cả slot đã được booked → chuyển shift sang UNAVAILABLE
        List<ShiftSlot> allSlots = slotRepo.findByShiftIdOrderBySlotNumberAsc(newShift.getId());
        long bookedSlotsCount = allSlots.stream()
                .filter(s -> s.getStatus() == SlotStatus.BOOKED)
                .count();
        
        if (bookedSlotsCount == allSlots.size() && newShift.getStatus() == ShiftStatus.ACTIVE) {
            newShift.setStatus(ShiftStatus.UNAVAILABLE);
            shiftRepo.save(newShift);
        }

        return appointmentMapper.toDto(appointment);
    }
}
