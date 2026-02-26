package com.nano.clinicbooking.config;

import com.nano.clinicbooking.dto.request.RegistrationRequest;
import com.nano.clinicbooking.model.Doctor;
import com.nano.clinicbooking.model.Receptionist;
import com.nano.clinicbooking.model.Specialty;
import com.nano.clinicbooking.repository.doctor.DoctorRepository;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.receptionist.ReceptionistRepository;
import com.nano.clinicbooking.repository.search_user.UserRepository;
import com.nano.clinicbooking.service.user.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.List;

@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final UserService userService;
    private final SpecialtyRepository specialtyRepository;
    private final DoctorRepository doctorRepository;
    private final ReceptionistRepository receptionistRepository; // ✅ Thêm Repo Lễ tân
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) throws Exception {
        // 1. Tạo Admin (Email ngắn, Pass 123)
        initAdmin();

        // 2. Tạo Chuyên khoa
        initSpecialties();

        // 3. Tạo Bác sĩ (Email ngắn: doc1, doc2...)
        initDoctors();

        // 4. Tạo Lễ tân (Email ngắn: rec1...)
        initReceptionists();
    }

    // --- 1. ADMIN ---
    private void initAdmin() {
        String shortEmail = "admin@gmail.com"; // ⚡ Email ngắn gọn
        if (userRepository.findByEmail(shortEmail).isEmpty()) {
            RegistrationRequest request = new RegistrationRequest();
            request.setEmail(shortEmail);
            request.setPassword("123"); // ⚡ Pass siêu ngắn
            request.setFullName("Admin System");
            request.setPhoneNumber("0000000000");
            request.setUserType("Admin");
            try {
                userService.register(request);
                System.out.println(">>> ✅ ADMIN CREATED: " + shortEmail + " / 123");
            } catch (Exception e) {
                System.err.println(">>> ❌ ADMIN ERROR: " + e.getMessage());
            }
        }
    }

    // --- 2. SPECIALTIES ---
    private void initSpecialties() {
        List<String> specs = Arrays.asList(
                "Tim mạch", "Da liễu", "Nhi khoa", "Răng Hàm Mặt", "Thần kinh"
        );

        for (String specName : specs) {
            if (!specialtyRepository.existsByName(specName)) {
                Specialty specialty = new Specialty();
                specialty.setName(specName);
                specialty.setDescription("Mô tả cho " + specName);
                specialtyRepository.save(specialty);
                System.out.println(">>> 🏥 SPECIALTY: " + specName);
            }
        }
    }

    // --- 3. DOCTORS ---
    private void initDoctors() {
        if (doctorRepository.count() == 0) {
            // Tạo 3 bác sĩ mẫu với email ngắn
            createDoctor("doc1@gmail.com", "Bs. An (Tim)", "Tim mạch", "Tiến sĩ", 500000.0);
            createDoctor("doc2@gmail.com", "Bs. Bình (Da)", "Da liễu", "Thạc sĩ", 300000.0);
            createDoctor("doc3@gmail.com", "Bs. Cường (Nhi)", "Nhi khoa", "CKI", 200000.0);
        }
    }

    private void createDoctor(String email, String name, String specName, String degree, Double fee) {
        Specialty specialty = specialtyRepository.findByName(specName).orElse(null);
        if (specialty == null) return;

        Doctor doctor = new Doctor();
        // User Info
        doctor.setEmail(email);
        doctor.setPassword(passwordEncoder.encode("123")); // ⚡ Pass 123
        doctor.setFullName(name);
        doctor.setPhoneNumber("0988888888");
        doctor.setUserType("Doctor");
        doctor.setIsEnable(true);
        doctor.setGender("Nam");

        // Doctor Info
        doctor.setSpecialty(specialty);
        doctor.setDegree(degree);
        doctor.setConsultationFee(fee);
        doctor.setExperience("5 năm");
        doctor.setDescription("Bác sĩ chuyên khoa " + specName);
        doctor.setIsVip(true);

        doctorRepository.save(doctor);
        System.out.println(">>> 👨‍⚕️ DOCTOR: " + email + " / 123");
    }

    // --- 4. RECEPTIONISTS (MỚI) ---
    private void initReceptionists() {
        if (receptionistRepository.count() == 0) {
            // Tạo lễ tân mẫu
            createReceptionist("rec1@gmail.com", "Lễ Tân 01");
            createReceptionist("rec2@gmail.com", "Lễ Tân 02");
        }
    }

    private void createReceptionist(String email, String name) {
        Receptionist rec = new Receptionist();
        // User Info
        rec.setEmail(email);
        rec.setPassword(passwordEncoder.encode("123")); // ⚡ Pass 123
        rec.setFullName(name);
        rec.setPhoneNumber("0977777777");
        rec.setUserType("Receptionist"); // Quan trọng: Role là Receptionist
        rec.setIsEnable(true);
        rec.setGender("Nữ");

        // Nếu Receptionist có trường riêng thì set ở đây (VD: ca làm việc...)

        receptionistRepository.save(rec);
        System.out.println(">>> 👩‍💼 RECEPTIONIST: " + email + " / 123");
    }
}