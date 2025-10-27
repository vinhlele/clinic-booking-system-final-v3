package com.nano.clinicbooking.service.appointment;

import com.nano.clinicbooking.enums.AppointmentStatus;
import com.nano.clinicbooking.enums.SlotStatus;
import com.nano.clinicbooking.exception.ResourceNotFoundException;
import com.nano.clinicbooking.model.*;
import com.nano.clinicbooking.repository.shiftSlot.ShiftSlotRepository;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.appointment.*;
import com.nano.clinicbooking.repository.doctor.DoctorRepository;
import com.nano.clinicbooking.repository.doctor.DoctorShiftRepository;
import com.nano.clinicbooking.repository.patient_info.PatientInformationRepository;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import com.nano.clinicbooking.dto.request.BookAppointmentRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AppointmentCreationService {

    private final AppointmentRepository appointmentRepo;
    private final UserRepository userRepo;
    private final DoctorRepository doctorRepo;
    private final SpecialtyRepository specialtyRepo;
    private final DoctorShiftRepository shiftRepo;
    private final ShiftSlotRepository slotRepo;
    private final PatientInformationRepository patientInfoRepo;

    @Transactional
    public Appointment createAppointment(BookAppointmentRequest request, Long patientId, Long doctorId, Long specialtyId) {
        User patient = userRepo.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));
        Specialty specialty = specialtyRepo.findById(specialtyId)
                .orElseThrow(() -> new ResourceNotFoundException("Specialty not found"));

        Appointment appointment = new Appointment();
        appointment.setPatient(patient);
        appointment.setSpecialty(specialty);
        appointment.setStatus(AppointmentStatus.PENDING_CONFIRMATION);
        appointment.generateAppointmentNo();

        if (doctorId != null) {
            Doctor doctor = doctorRepo.findById(doctorId)
                    .orElseThrow(() -> new ResourceNotFoundException("Doctor not found"));
            appointment.setDoctor(doctor);
        }

        if (request.getShiftId() != null) {
            DoctorShift shift = shiftRepo.findById(request.getShiftId())
                    .orElseThrow(() -> new ResourceNotFoundException("Shift not found"));

            ShiftSlot slot = slotRepo.findFirstByShiftIdAndStatusOrderBySlotNumberAsc(shift.getId(), SlotStatus.AVAILABLE)
                    .orElseThrow(() -> new IllegalStateException("No available slot"));
            slot.setStatus(SlotStatus.BOOKED);
            slot.setAppointment(appointment);
            slotRepo.save(slot);

            appointment.setShift(shift);
            appointment.setSlot(slot);
            appointment.setAppointmentDate(shift.getDate());
            appointment.setAppointmentTime(slot.getStartTime());
        }

        List<PatientInformation> infos = request.getPatients().stream()
                .map(i -> mapPatientInfo(i, appointment, patient))
                .collect(Collectors.toList());

        appointment.setPatientInfos(infos);
        return appointmentRepo.save(appointment);
    }

    private PatientInformation mapPatientInfo(PatientInformation info, Appointment appointment, User owner) {
        PatientInformation entity;
        if (info.getId() != null) {
            entity = patientInfoRepo.findById(info.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Patient info not found"));
        } else {
            entity = new PatientInformation();
            entity.setFullName(info.getFullName());
            entity.setGender(info.getGender());
            entity.setPhoneNumber(info.getPhoneNumber());
            entity.setAddress(info.getAddress());
            entity.setDob(info.getDob());
            entity.setRelationship(info.getRelationship());
            entity.setOwner(owner);
        }
        entity.setAppointment(appointment);
        return entity;
    }
}
