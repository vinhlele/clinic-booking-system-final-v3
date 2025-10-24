package com.nano.clinicbooking.service.Appointment;

import com.nano.clinicbooking.dto.response.AppointmentDto;
import com.nano.clinicbooking.enums.AppointmentStatus;
import com.nano.clinicbooking.enums.SlotStatus;
import com.nano.clinicbooking.exception.ResourceNotFoundException;
import com.nano.clinicbooking.model.*;
import com.nano.clinicbooking.repository.ShiftSlotRepository;
import com.nano.clinicbooking.repository.appointment.*;
import com.nano.clinicbooking.repository.doctor.*;
import com.nano.clinicbooking.repository.prescription.PrescriptionRepository;
import com.nano.clinicbooking.repository.search_user.*;
import com.nano.clinicbooking.mocks.UserRepositoryMock;
import com.nano.clinicbooking.mocks.SlotRepositoryMock;
import com.nano.clinicbooking.mocks.PrescriptionRepositoryMock;
import com.nano.clinicbooking.service.appointment.AppointmentStatusService;
import org.assertj.core.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.modelmapper.ModelMapper;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * ✅ Unit Test for AppointmentStatusService.changeStatus()
 * Using Mockito + AssertJ + external mock packages.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AppointmentStatusServiceTest {

    @Mock private AppointmentRepository appointmentRepo;
    @Mock private UserRepository userRepo;
    @Mock private ShiftSlotRepository slotRepo;
    @Mock private PrescriptionRepository prescriptionRepo;
    @Mock private ModelMapper mapper;

    @InjectMocks private AppointmentStatusService service;

    private Appointment appointment;
    private ShiftSlot slot;

    @BeforeEach
    void setup() {
        // Mock slot data
        slot = SlotRepositoryMock.sampleSlot();

        // Appointment mock base
        appointment = new Appointment();
        appointment.setId(1L);
        appointment.setStatus(AppointmentStatus.PENDING_CONFIRMATION);
        appointment.setSlot(slot);

        // Mapper mock logic
        when(mapper.map(any(), any())).thenAnswer(inv -> {
            Appointment a = inv.getArgument(0);
            AppointmentDto dto = new AppointmentDto();
            dto.setId(a.getId());
            dto.setStatus(a.getStatus());
            return dto;
        });
    }

    // =====================================
    // ========== CONFIRM TESTS ============
    // =====================================

    @Test
    void shouldConfirmPendingAppointment() {
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
        when(userRepo.findById(2L)).thenReturn(UserRepositoryMock.mockDoctor(2L));
        when(appointmentRepo.save(any())).thenReturn(appointment);

        AppointmentDto result = service.changeStatus(1L, AppointmentStatus.CONFIRMED, 2L);

        Assertions.assertThat(result.getStatus()).isEqualTo(AppointmentStatus.CONFIRMED);
        verify(appointmentRepo).save(any());
    }

    @Test
    void shouldThrowWhenConfirmNotPending() {
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));

        Assertions.assertThatThrownBy(() ->
                service.changeStatus(1L, AppointmentStatus.CONFIRMED, 2L)
        ).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void shouldThrowWhenActorNotFound() {
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
        when(userRepo.findById(2L)).thenReturn(UserRepositoryMock.emptyUser());

        Assertions.assertThatThrownBy(() ->
                service.changeStatus(1L, AppointmentStatus.CONFIRMED, 2L)
        ).isInstanceOf(ResourceNotFoundException.class);
    }

    // =====================================
    // ========== CHECK-IN TESTS ===========
    // =====================================

    @Test
    void shouldCheckInConfirmedAppointment() {
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
        when(appointmentRepo.save(any())).thenReturn(appointment);

        AppointmentDto result = service.changeStatus(1L, AppointmentStatus.CHECKED_IN, null);

        Assertions.assertThat(result.getStatus()).isEqualTo(AppointmentStatus.CHECKED_IN);
        Assertions.assertThat(appointment.getCheckedIn()).isTrue();
    }

    @Test
    void shouldThrowWhenCheckInNotConfirmed() {
        appointment.setStatus(AppointmentStatus.PENDING_CONFIRMATION);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));

        Assertions.assertThatThrownBy(() ->
                service.changeStatus(1L, AppointmentStatus.CHECKED_IN, null)
        ).isInstanceOf(IllegalStateException.class);
    }

    // =====================================
    // ========== IN-PROGRESS TESTS =========
    // =====================================

    @Test
    void shouldStartConsultationWhenCheckedIn() {
        appointment.setStatus(AppointmentStatus.CHECKED_IN);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
        when(appointmentRepo.save(any())).thenReturn(appointment);

        AppointmentDto dto = service.changeStatus(1L, AppointmentStatus.IN_PROGRESS, null);

        Assertions.assertThat(dto.getStatus()).isEqualTo(AppointmentStatus.IN_PROGRESS);
        Assertions.assertThat(appointment.getActualStartTime()).isNotNull();
    }

    @Test
    void shouldThrowWhenStartWithoutCheckIn() {
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));

        Assertions.assertThatThrownBy(() ->
                service.changeStatus(1L, AppointmentStatus.IN_PROGRESS, null)
        ).isInstanceOf(IllegalStateException.class);
    }

    // =====================================
    // ========== COMPLETE TESTS ===========
    // =====================================

    @Test
    void shouldCompleteWhenInProgressWithPrescription() {
        appointment.setStatus(AppointmentStatus.IN_PROGRESS);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
        when(prescriptionRepo.existsByAppointmentId(1L))
                .thenReturn(PrescriptionRepositoryMock.hasPrescription());
        when(appointmentRepo.save(any())).thenReturn(appointment);

        AppointmentDto result = service.changeStatus(1L, AppointmentStatus.COMPLETED, null);

        Assertions.assertThat(result.getStatus()).isEqualTo(AppointmentStatus.COMPLETED);
        verify(slotRepo).save(any());
    }

    @Test
    void shouldThrowWhenCompleteWithoutPrescription() {
        appointment.setStatus(AppointmentStatus.IN_PROGRESS);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
        when(prescriptionRepo.existsByAppointmentId(1L))
                .thenReturn(PrescriptionRepositoryMock.noPrescription());

        Assertions.assertThatThrownBy(() ->
                service.changeStatus(1L, AppointmentStatus.COMPLETED, null)
        ).isInstanceOf(IllegalStateException.class);
    }

    // =====================================
    // ========== CANCEL TESTS =============
    // =====================================

    @Test
    void shouldCancelConfirmedAppointmentAndReleaseSlot() {
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
        when(appointmentRepo.save(any())).thenReturn(appointment);

        AppointmentDto result = service.changeStatus(1L, AppointmentStatus.CANCELLED, null);

        Assertions.assertThat(result.getStatus()).isEqualTo(AppointmentStatus.CANCELLED);
        Assertions.assertThat(slot.getStatus()).isEqualTo(SlotStatus.AVAILABLE);
        verify(slotRepo).save(any());
    }

    @Test
    void shouldCancelConfirmedAppointmentWithoutSlot() {
        appointment.setSlot(null);
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));
        when(appointmentRepo.save(any())).thenReturn(appointment);

        AppointmentDto dto = service.changeStatus(1L, AppointmentStatus.CANCELLED, null);

        Assertions.assertThat(dto.getStatus()).isEqualTo(AppointmentStatus.CANCELLED);
        verify(slotRepo, never()).save(any());
    }

    @Test
    void shouldThrowWhenCancelCompletedAppointment() {
        appointment.setStatus(AppointmentStatus.COMPLETED);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));

        Assertions.assertThatThrownBy(() ->
                service.changeStatus(1L, AppointmentStatus.CANCELLED, null)
        ).isInstanceOf(IllegalStateException.class);
    }

    // =====================================
    // ========== OTHER TESTS ==============
    // =====================================

    @Test
    void shouldRescheduleAppointmentStatus() {
        appointment.setStatus(AppointmentStatus.CONFIRMED);
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));

        AppointmentDto result = service.changeStatus(1L, AppointmentStatus.RESCHEDULED, null);

        Assertions.assertThat(result.getStatus()).isEqualTo(AppointmentStatus.RESCHEDULED);
    }

    @Test
    void shouldThrowWhenInvalidStatus() {
        when(appointmentRepo.findById(1L)).thenReturn(Optional.of(appointment));

        Assertions.assertThatThrownBy(() ->
                service.changeStatus(1L, null, null)
        ).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void shouldThrowWhenAppointmentNotFound() {
        when(appointmentRepo.findById(99L)).thenReturn(Optional.empty());

        Assertions.assertThatThrownBy(() ->
                service.changeStatus(99L, AppointmentStatus.CONFIRMED, null)
        ).isInstanceOf(ResourceNotFoundException.class);
    }
}
