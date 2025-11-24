package com.nano.clinicbooking.service.appointment;

import com.nano.clinicbooking.dto.request.BookAppointmentRequest;
import com.nano.clinicbooking.dto.request.WalkInAppointmentRequest;
import com.nano.clinicbooking.enums.AppointmentStatus;
import com.nano.clinicbooking.enums.AppointmentType;
import com.nano.clinicbooking.enums.SlotStatus;
import com.nano.clinicbooking.enums.ShiftStatus;
import com.nano.clinicbooking.exception.ResourceNotFoundException;
import com.nano.clinicbooking.mapper.AppointmentMapper;
import com.nano.clinicbooking.model.*;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.appointment.AppointmentRepository;
import com.nano.clinicbooking.repository.doctor.DoctorRepository;
import com.nano.clinicbooking.repository.doctor.DoctorShiftRepository;
import com.nano.clinicbooking.repository.grouphealth.GroupHealthAssignmentRepository;
import com.nano.clinicbooking.model.groupheath.GroupHealthAssignment;
import com.nano.clinicbooking.repository.patient_info.PatientInformationRepository;
import com.nano.clinicbooking.repository.patient.PatientRepository;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import com.nano.clinicbooking.repository.shiftSlot.ShiftSlotRepository;
import com.nano.clinicbooking.service.payment.VnpayConfig;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AppointmentCreationService {

    private final AppointmentRepository appointmentRepo;
    private final UserRepository userRepo;
    private final PatientRepository patientRepo;
    private final DoctorRepository doctorRepo;
    private final SpecialtyRepository specialtyRepo;
    private final DoctorShiftRepository shiftRepo;
    private final ShiftSlotRepository slotRepo;
    private final PatientInformationRepository patientInfoRepo;
    private final AppointmentMapper appointmentMapper;
    private final SimpMessagingTemplate messagingTemplate;
    private final GroupHealthAssignmentRepository groupHealthAssignmentRepository;


    @Transactional
    public Appointment createAppointment(BookAppointmentRequest request, Long patientId, Long doctorId, Long specialtyId) {

        // 🔹 1. Lấy thông tin bệnh nhân & chuyên khoa
        User patient = userRepo.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));
        Specialty specialty = specialtyRepo.findById(specialtyId)
                .orElseThrow(() -> new ResourceNotFoundException("Specialty not found"));

        // 🔹 2. Khởi tạo Appointment
        Appointment reqApp = request.getAppointment();
        Appointment appointment = new Appointment();

        appointment.setPatient(patient);
        appointment.setSpecialty(specialty);
        appointment.setStatus(AppointmentStatus.PENDING_CONFIRMATION);

        // 🔹 3. Gán reason và type
        AppointmentType appointmentType = AppointmentType.OFFLINE;
        if (reqApp != null) {
            appointment.setReason(reqApp.getReason());
            appointmentType = reqApp.getType() != null ? reqApp.getType() : AppointmentType.OFFLINE;
            appointment.setType(appointmentType);
        } else {
            appointment.setType(AppointmentType.OFFLINE);
        }

        // ✅ Sinh mã cuộc hẹn duy nhất — tránh trùng
        String prefix = (appointmentType == AppointmentType.ONLINE) ? "ONL" : "OFF";
        String unique = UUID.randomUUID().toString().substring(0, 10).toUpperCase();
        appointment.setAppointmentNo(prefix + unique);

        // 🔹 4. Gán bác sĩ
        if (doctorId != null) {
            Doctor doctor = doctorRepo.findById(doctorId)
                    .orElseThrow(() -> new ResourceNotFoundException("Doctor not found"));
            appointment.setDoctor(doctor);
        }

        // 🔹 5. Gán ca khám và slot
        // ⚠️ LƯU Ý: Quan hệ OneToOne giữa Appointment và ShiftSlot
        // Mỗi slot chỉ có thể có một appointment duy nhất
        if (request.getShiftId() != null) {
            DoctorShift shift = shiftRepo.findById(request.getShiftId())
                    .orElseThrow(() -> new ResourceNotFoundException("Shift not found"));

            // ✅ Kiểm tra shift status: chỉ cho đặt nếu ACTIVE
            if (shift.getStatus() != ShiftStatus.ACTIVE) {
                String statusMessage = switch (shift.getStatus()) {
                    case UNAVAILABLE -> "Tất cả slot trong ca đã được đặt";
                    case BOOKED -> "Ca khám này đã được phân công cho khám nhóm";
                    case CANCELLED -> "Ca khám này đã bị hủy";
                    default -> "Ca khám không khả dụng";
                };
                throw new IllegalStateException("❌ " + statusMessage + ". Vui lòng chọn ca khác.");
            }

            // ✅ Kiểm tra xem shift có bị block bởi Group Health Assignment không
            List<GroupHealthAssignment> groupHealthAssignments = groupHealthAssignmentRepository.findByShiftId(shift.getId());
            if (!groupHealthAssignments.isEmpty()) {
                throw new IllegalStateException(
                        "❌ Ca khám này đã được phân công cho khám nhóm. " +
                                "Vui lòng chọn ca khác."
                );
            }

            // ✅ Tìm slot AVAILABLE đầu tiên (chưa có appointment)
            // Sử dụng repository method để tìm slot có status AVAILABLE
            ShiftSlot targetSlot = slotRepo.findFirstByShiftIdAndStatusOrderBySlotNumberAsc(
                    shift.getId(), 
                    SlotStatus.AVAILABLE
            ).orElse(null);

            // Nếu không tìm thấy slot AVAILABLE, kiểm tra lại bằng cách xem slot nào chưa có appointment
            if (targetSlot == null) {
                List<ShiftSlot> allSlots = slotRepo.findByShiftIdOrderBySlotNumberAsc(shift.getId());
                if (allSlots.isEmpty()) {
                    throw new IllegalStateException("Ca khám này chưa có slot nào!");
                }

                // ✅ Tối ưu: Lấy tất cả appointments của shift một lần
                List<Appointment> existingAppointments = appointmentRepo.findByShiftIdAndStatusIn(
                        shift.getId(), 
                        Arrays.asList(
                                AppointmentStatus.PENDING_CONFIRMATION,
                                AppointmentStatus.CONFIRMED,
                                AppointmentStatus.COMPLETED
                        )
                );

                // Tạo Set các slot_id đã được sử dụng
                Set<Long> usedSlotIds = existingAppointments.stream()
                        .filter(a -> a.getSlot() != null)
                        .map(a -> a.getSlot().getId())
                        .collect(Collectors.toSet());

                // Tìm slot chưa có appointment
                for (ShiftSlot slot : allSlots) {
                    if (!usedSlotIds.contains(slot.getId())) {
                        targetSlot = slot;
                        break;
                    }
                }
            }

            if (targetSlot == null) {
                throw new IllegalStateException(
                        "❌ Tất cả slot trong ca đã được đặt. " +
                                "Vui lòng chọn ca khác."
                );
            }

            // ✅ Gán slot này cho appointment
            // KHÔNG set appointment vào slot (vì OneToOne, chỉ cần set slot vào appointment)
            targetSlot.setStatus(SlotStatus.BOOKED);
            slotRepo.save(targetSlot);

            appointment.setShift(shift);
            appointment.setSlot(targetSlot);
            appointment.setAppointmentDate(shift.getDate());
            appointment.setAppointmentTime(targetSlot.getStartTime());

            // ✅ Kiểm tra nếu tất cả slot đã được booked → chuyển shift sang UNAVAILABLE
            List<ShiftSlot> allSlots = slotRepo.findByShiftIdOrderBySlotNumberAsc(shift.getId());
            long bookedSlotsCount = allSlots.stream()
                    .filter(s -> s.getStatus() == SlotStatus.BOOKED)
                    .count();
            
            if (bookedSlotsCount == allSlots.size() && shift.getStatus() == ShiftStatus.ACTIVE) {
                shift.setStatus(ShiftStatus.UNAVAILABLE);
                shiftRepo.save(shift);
            }
        }


        // 🔹 6. Gắn danh sách bệnh nhân phụ
        if (request.getPatients() != null && !request.getPatients().isEmpty()) {
            List<PatientInformation> infos = request.getPatients().stream()
                    .map(i -> mapPatientInfo(i, appointment, patient))
                    .collect(Collectors.toList());
            appointment.setPatientInfos(infos);
        }

        // 🔹 7. Nếu là ONLINE → tạo link thanh toán VNPAY
        if (appointment.getType() == AppointmentType.ONLINE) {
            String txnRef = appointment.getAppointmentNo();
            long amount = (long) (appointment.getDoctor().getConsultationFee() * 100);

            // ✅ Dùng config có sẵn, fallback nếu không có request
            Map<String, String> vnp_Params = VnpayConfig.initParams(txnRef, amount, null);
            vnp_Params.put("vnp_IpAddr", "127.0.0.1");

            // ✅ Encode trước khi hash (theo chuẩn VNPAY)
            List<String> fieldNames = new ArrayList<>(vnp_Params.keySet());
            Collections.sort(fieldNames);

            StringBuilder hashData = new StringBuilder();
            StringBuilder query = new StringBuilder();

            for (String fieldName : fieldNames) {
                String fieldValue = vnp_Params.get(fieldName);
                if (fieldValue != null && !fieldValue.isEmpty()) {
                    if (hashData.length() > 0) hashData.append('&');

                    // 🔥 Encode giá trị trước khi hash (rất quan trọng!)
                    String encodedValue = URLEncoder.encode(fieldValue, StandardCharsets.US_ASCII).replace("+", "%20");

                    hashData.append(fieldName).append('=').append(encodedValue);

                    query.append(URLEncoder.encode(fieldName, StandardCharsets.US_ASCII))
                            .append('=')
                            .append(encodedValue)
                            .append('&');
                }
            }

            // ✅ Tạo chữ ký
            String secureHash = VnpayConfig.hmacSHA512(VnpayConfig.secretKey, hashData.toString());

            // ✅ Hoàn thành URL
            String paymentUrl = VnpayConfig.buildPaymentUrl(vnp_Params);
            appointment.setMeetingUrl(paymentUrl);


            // ✅ Log ra để kiểm tra
            System.out.println("💰 Doctor fee = " + appointment.getDoctor().getConsultationFee());
            System.out.println("💰 Final vnp_Amount = " + vnp_Params.get("vnp_Amount"));
            System.out.println("🔑 HASH DATA = " + hashData);
            System.out.println("🔑 SIGNATURE = " + secureHash);
            System.out.println("✅ FINAL VNPAY URL = " + paymentUrl);

            // ✅ Lưu link thanh toán
            appointment.setMeetingUrl(paymentUrl);
            appointment.setJoinCode(UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        }




        // 🔹 8. Lưu vào DB
        Appointment saved = appointmentRepo.save(appointment);

        System.out.println("✅ Created appointmentNo = " + saved.getAppointmentNo()
                + " | Type = " + saved.getType()
                + " | Status = " + saved.getStatus());

        // ✅ 🔥 Gửi thông báo real-time cho lễ tân
        try {
            String msg = "🩺 Bệnh nhân " + patient.getFullName()
                    + " vừa đặt lịch tại khoa " + specialty.getName()
                    + " (" + saved.getAppointmentDate() + " - " + saved.getAppointmentTime() + ")";
            messagingTemplate.convertAndSend("/topic/reception", msg);
        } catch (Exception e) {
            System.out.println("⚠️ WebSocket send failed: " + e.getMessage());
        }

        return saved;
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

    /**
     * Tạo appointment cho bệnh nhân walk-in (chưa có tài khoản)
     * Tự động tạo user tạm thời nếu chưa có trong hệ thống
     */
    @Transactional
    public Appointment createWalkInAppointment(WalkInAppointmentRequest request, Long specialtyId, Long doctorId) {
        // 🔹 1. Tìm hoặc tạo user cho bệnh nhân walk-in
        User patient = findOrCreateWalkInPatient(request);

        // 🔹 2. Tạo BookAppointmentRequest từ WalkInAppointmentRequest
        BookAppointmentRequest bookRequest = new BookAppointmentRequest();
        
        // Tạo Appointment object
        Appointment appointmentObj = new Appointment();
        appointmentObj.setReason(request.getReason());
        appointmentObj.setType(AppointmentType.OFFLINE);
        bookRequest.setAppointment(appointmentObj);
        
        // Tạo PatientInformation từ thông tin walk-in
        PatientInformation patientInfo = new PatientInformation();
        patientInfo.setFullName(request.getPatientName());
        patientInfo.setPhoneNumber(request.getPatientPhone());
        patientInfo.setGender(request.getPatientGender());
        patientInfo.setDob(request.getPatientDob());
        bookRequest.setPatients(List.of(patientInfo));
        bookRequest.setShiftId(request.getShiftId());

        // 🔹 3. Gọi method createAppointment hiện có
        return createAppointment(bookRequest, patient.getId(), doctorId, specialtyId);
    }

    /**
     * Tạo follow-up appointment từ appointment đã completed
     * Lấy thông tin từ appointment cũ và tạo appointment mới với shift mới
     */
    @Transactional
    public Appointment createFollowUpAppointment(Long originalAppointmentId, Long newShiftId) {
        // 🔹 1. Lấy appointment cũ (phải là COMPLETED)
        Appointment originalAppointment = appointmentRepo.findWithAllById(originalAppointmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Original appointment not found"));
        
        if (originalAppointment.getStatus() != AppointmentStatus.COMPLETED) {
            throw new IllegalStateException("Chỉ có thể tạo lịch tái khám từ appointment đã hoàn thành");
        }

        // 🔹 2. Lấy thông tin từ appointment cũ
        User patient = originalAppointment.getPatient();
        if (patient == null) {
            throw new ResourceNotFoundException("Patient not found in original appointment");
        }
        
        Specialty specialty = originalAppointment.getSpecialty();
        if (specialty == null) {
            throw new ResourceNotFoundException("Specialty not found in original appointment");
        }
        
        Doctor doctor = originalAppointment.getDoctor();
        if (doctor == null) {
            throw new ResourceNotFoundException("Doctor not found in original appointment");
        }

        // 🔹 3. Lấy shift mới
        DoctorShift newShift = shiftRepo.findById(newShiftId)
                .orElseThrow(() -> new ResourceNotFoundException("Shift not found"));

        // 🔹 4. Tạo appointment mới
        Appointment newAppointment = new Appointment();
        newAppointment.setPatient(patient);
        newAppointment.setSpecialty(specialty);
        newAppointment.setDoctor(doctor);
        newAppointment.setStatus(AppointmentStatus.PENDING_CONFIRMATION);
        newAppointment.setType(originalAppointment.getType()); // Giữ nguyên type (ONLINE/OFFLINE)
        newAppointment.setReason(originalAppointment.getReason() != null 
            ? "Tái khám: " + originalAppointment.getReason() 
            : "Tái khám");

        // ✅ Sinh mã cuộc hẹn duy nhất
        String prefix = (newAppointment.getType() == AppointmentType.ONLINE) ? "ONL" : "OFF";
        String unique = UUID.randomUUID().toString().substring(0, 10).toUpperCase();
        newAppointment.setAppointmentNo(prefix + unique);

        // 🔹 5. Tìm slot AVAILABLE trong shift mới
        ShiftSlot targetSlot = slotRepo.findFirstByShiftIdAndStatusOrderBySlotNumberAsc(
                newShift.getId(), 
                SlotStatus.AVAILABLE
        ).orElse(null);

        // Nếu không tìm thấy slot AVAILABLE, kiểm tra lại
        if (targetSlot == null) {
            List<ShiftSlot> allSlots = slotRepo.findByShiftIdOrderBySlotNumberAsc(newShift.getId());
            if (allSlots.isEmpty()) {
                throw new IllegalStateException("Ca khám này chưa có slot nào!");
            }

            List<Appointment> existingAppointments = appointmentRepo.findByShiftIdAndStatusIn(
                    newShift.getId(), 
                    Arrays.asList(
                            AppointmentStatus.PENDING_CONFIRMATION,
                            AppointmentStatus.CONFIRMED,
                            AppointmentStatus.COMPLETED
                    )
            );

            Set<Long> usedSlotIds = existingAppointments.stream()
                    .filter(a -> a.getSlot() != null)
                    .map(a -> a.getSlot().getId())
                    .collect(Collectors.toSet());

            for (ShiftSlot slot : allSlots) {
                if (!usedSlotIds.contains(slot.getId())) {
                    targetSlot = slot;
                    break;
                }
            }
        }

        if (targetSlot == null) {
            throw new IllegalStateException(
                    "❌ Tất cả slot trong ca đã được đặt. Vui lòng chọn ca khác."
            );
        }

        // ✅ Kiểm tra shift status: chỉ cho tạo follow-up nếu ACTIVE
        if (newShift.getStatus() != ShiftStatus.ACTIVE) {
            String statusMessage = switch (newShift.getStatus()) {
                case UNAVAILABLE -> "Tất cả slot trong ca đã được đặt";
                case BOOKED -> "Ca khám này đã được phân công cho khám nhóm";
                case CANCELLED -> "Ca khám này đã bị hủy";
                default -> "Ca khám không khả dụng";
            };
            throw new IllegalStateException("❌ " + statusMessage + ". Vui lòng chọn ca khác.");
        }

        // ✅ Kiểm tra xem shift có bị block bởi Group Health Assignment không
        List<GroupHealthAssignment> groupHealthAssignments = groupHealthAssignmentRepository.findByShiftId(newShift.getId());
        if (!groupHealthAssignments.isEmpty()) {
            throw new IllegalStateException(
                    "❌ Ca khám này đã được phân công cho khám nhóm. " +
                            "Vui lòng chọn ca khác."
            );
        }

        // ✅ Gán slot cho appointment mới
        targetSlot.setStatus(SlotStatus.BOOKED);
        slotRepo.save(targetSlot);

        newAppointment.setShift(newShift);
        newAppointment.setSlot(targetSlot);
        newAppointment.setAppointmentDate(newShift.getDate());
        newAppointment.setAppointmentTime(targetSlot.getStartTime());

        // ✅ Kiểm tra nếu tất cả slot đã được booked → chuyển shift sang UNAVAILABLE
        List<ShiftSlot> allSlots = slotRepo.findByShiftIdOrderBySlotNumberAsc(newShift.getId());
        long bookedSlotsCount = allSlots.stream()
                .filter(s -> s.getStatus() == SlotStatus.BOOKED)
                .count();
        
        if (bookedSlotsCount == allSlots.size() && newShift.getStatus() == ShiftStatus.ACTIVE) {
            newShift.setStatus(ShiftStatus.UNAVAILABLE);
            shiftRepo.save(newShift);
        }

        // 🔹 6. Copy patientInfos từ appointment cũ
        if (originalAppointment.getPatientInfos() != null && !originalAppointment.getPatientInfos().isEmpty()) {
            List<PatientInformation> newPatientInfos = originalAppointment.getPatientInfos().stream()
                    .map(originalInfo -> {
                        PatientInformation newInfo = new PatientInformation();
                        newInfo.setFullName(originalInfo.getFullName());
                        newInfo.setGender(originalInfo.getGender());
                        newInfo.setPhoneNumber(originalInfo.getPhoneNumber());
                        newInfo.setAddress(originalInfo.getAddress());
                        newInfo.setDob(originalInfo.getDob());
                        newInfo.setRelationship(originalInfo.getRelationship());
                        newInfo.setOwner(patient);
                        newInfo.setAppointment(newAppointment);
                        return newInfo;
                    })
                    .collect(Collectors.toList());
            newAppointment.setPatientInfos(newPatientInfos);
        }

        // 🔹 7. Nếu là ONLINE → tạo link thanh toán VNPAY
        if (newAppointment.getType() == AppointmentType.ONLINE) {
            String txnRef = newAppointment.getAppointmentNo();
            int patientCount = newAppointment.getPatientInfos() != null ? newAppointment.getPatientInfos().size() : 1;
            if (patientCount == 0) patientCount = 1;
            double consultationFee = doctor.getConsultationFee() != null ? doctor.getConsultationFee() : 200000.0;
            long amount = (long) (consultationFee * patientCount * 100);

            Map<String, String> vnp_Params = VnpayConfig.initParams(txnRef, amount, null);
            vnp_Params.put("vnp_IpAddr", "127.0.0.1");

            List<String> fieldNames = new ArrayList<>(vnp_Params.keySet());
            Collections.sort(fieldNames);

            StringBuilder hashData = new StringBuilder();
            StringBuilder query = new StringBuilder();

            for (String fieldName : fieldNames) {
                String fieldValue = vnp_Params.get(fieldName);
                if (fieldValue != null && !fieldValue.isEmpty()) {
                    if (hashData.length() > 0) hashData.append('&');
                    String encodedValue = URLEncoder.encode(fieldValue, StandardCharsets.US_ASCII).replace("+", "%20");
                    hashData.append(fieldName).append('=').append(encodedValue);
                    query.append(URLEncoder.encode(fieldName, StandardCharsets.US_ASCII))
                            .append('=')
                            .append(encodedValue)
                            .append('&');
                }
            }

            String secureHash = VnpayConfig.hmacSHA512(VnpayConfig.secretKey, hashData.toString());
            String paymentUrl = VnpayConfig.buildPaymentUrl(vnp_Params);
            newAppointment.setMeetingUrl(paymentUrl);
            newAppointment.setJoinCode(UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        }

        // 🔹 8. Lưu vào DB
        Appointment saved = appointmentRepo.save(newAppointment);

        // ✅ Gửi thông báo real-time
        try {
            String msg = "🩺 Bệnh nhân " + patient.getFullName()
                    + " vừa được hẹn tái khám tại khoa " + specialty.getName()
                    + " (" + saved.getAppointmentDate() + " - " + saved.getAppointmentTime() + ")";
            messagingTemplate.convertAndSend("/topic/reception", msg);
        } catch (Exception e) {
            System.out.println("⚠️ WebSocket send failed: " + e.getMessage());
        }

        return saved;
    }

    /**
     * Tìm user theo email hoặc phone, nếu không có thì tạo user tạm thời
     */
    private User findOrCreateWalkInPatient(WalkInAppointmentRequest request) {
        // Tìm theo email trước
        if (request.getPatientEmail() != null && !request.getPatientEmail().trim().isEmpty()) {
            Optional<User> existingUser = userRepo.findByEmail(request.getPatientEmail().trim());
            if (existingUser.isPresent()) {
                return existingUser.get();
            }
        }

        // Tìm theo phone number
        if (request.getPatientPhone() != null && !request.getPatientPhone().trim().isEmpty()) {
            List<User> usersByPhone = userRepo.findByFullNameContainingIgnoreCaseOrEmailContainingIgnoreCaseOrPhoneNumberContainingIgnoreCase(
                    "", "", request.getPatientPhone().trim()
            );
            if (!usersByPhone.isEmpty()) {
                // Tìm user có phone number khớp chính xác
                User found = usersByPhone.stream()
                        .filter(u -> request.getPatientPhone().trim().equals(u.getPhoneNumber()))
                        .findFirst()
                        .orElse(null);
                if (found != null) {
                    return found;
                }
            }
        }

        // Nếu không tìm thấy, tạo user tạm thời (Patient)
        Patient newPatient = new Patient();
        newPatient.setFullName(request.getPatientName());
        newPatient.setPhoneNumber(request.getPatientPhone());
        newPatient.setGender(request.getPatientGender());
        
        // Tạo email tạm thời nếu không có
        String email = request.getPatientEmail();
        if (email == null || email.trim().isEmpty()) {
            // Tạo email tạm thời dựa trên phone hoặc timestamp
            String tempEmail = "walkin_" + (request.getPatientPhone() != null ? request.getPatientPhone().replaceAll("[^0-9]", "") : System.currentTimeMillis()) + "@walkin.local";
            // Đảm bảo email unique
            int counter = 1;
            while (userRepo.existsByEmail(tempEmail)) {
                tempEmail = "walkin_" + (request.getPatientPhone() != null ? request.getPatientPhone().replaceAll("[^0-9]", "") : System.currentTimeMillis()) + "_" + counter + "@walkin.local";
                counter++;
            }
            email = tempEmail;
        }
        newPatient.setEmail(email);
        
        // Set password tạm thời (bệnh nhân walk-in không cần đăng nhập)
        newPatient.setPassword("{noop}WALKIN_TEMP_PASSWORD");
        newPatient.setUserType("Patient");
        newPatient.setIsEnable(true);

        return patientRepo.save(newPatient);
    }
}
