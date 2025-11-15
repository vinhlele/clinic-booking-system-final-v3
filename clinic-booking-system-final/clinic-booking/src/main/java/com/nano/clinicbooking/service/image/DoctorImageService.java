package com.nano.clinicbooking.service.image;

import com.nano.clinicbooking.model.Doctor;
import com.nano.clinicbooking.model.DoctorImage;
import com.nano.clinicbooking.repository.doctor.DoctorRepository;
import com.nano.clinicbooking.repository.image.DoctorImageRepository;
import jakarta.transaction.Transactional;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

@Service
@Transactional
public class DoctorImageService {

    private final DoctorImageRepository doctorImageRepository;
    private final DoctorRepository doctorRepository;

    public DoctorImageService(DoctorImageRepository doctorImageRepository,
                              DoctorRepository doctorRepository) {
        this.doctorImageRepository = doctorImageRepository;
        this.doctorRepository = doctorRepository;
    }

    /* ============ GET ============ */

    public DoctorImage getDoctorImage(Long doctorId) {
        return doctorImageRepository.findByDoctor_Id(doctorId)
                .orElseThrow(() -> new RuntimeException("Doctor does not have an image"));
    }

    /* ============ CREATE ============ */

    // Lưu file ảnh mới cho doctor
    public DoctorImage saveDoctorImage(Long doctorId, MultipartFile file) throws IOException {

        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new RuntimeException("Doctor not found"));

        // Chặn: nếu doctor đã có ảnh thì không cho thêm nữa
        if (doctorImageRepository.existsByDoctor_Id(doctorId)) {
            throw new RuntimeException("Doctor already has an image. Only one image is allowed.");
        }

        DoctorImage img = new DoctorImage();
        img.setDoctor(doctor);
        img.setFileName(file.getOriginalFilename());
        img.setContentType(file.getContentType());
        img.setSize(file.getSize());
        img.setData(file.getBytes()); // ✅ lưu file vào DB

        return doctorImageRepository.save(img);
    }

    /* ============ UPDATE ============ */

    // Cập nhật file ảnh cho doctor
    public DoctorImage updateDoctorImage(Long doctorId, MultipartFile file) throws IOException {

        DoctorImage img = doctorImageRepository.findByDoctor_Id(doctorId)
                .orElseThrow(() -> new RuntimeException("Doctor does not have an image yet"));

        img.setFileName(file.getOriginalFilename());
        img.setContentType(file.getContentType());
        img.setSize(file.getSize());
        img.setData(file.getBytes());

        return doctorImageRepository.save(img);
    }

    /* ============ DELETE ============ */

    public void deleteDoctorImage(Long doctorId) {

        if (!doctorImageRepository.existsByDoctor_Id(doctorId)) {
            throw new RuntimeException("Doctor does not have an image to delete");
        }

        doctorImageRepository.deleteByDoctor_Id(doctorId);
    }
}
