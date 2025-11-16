package com.nano.clinicbooking.service.image;

import com.nano.clinicbooking.model.Doctor;
import com.nano.clinicbooking.model.Image;
import com.nano.clinicbooking.model.Specialty;
import com.nano.clinicbooking.repository.image.ImageRepository;
import com.nano.clinicbooking.repository.SpecialtyRepository;
import com.nano.clinicbooking.repository.doctor.DoctorRepository;
import org.springframework.stereotype.Service;
import jakarta.transaction.Transactional;

@Service
@Transactional
public class ImageService {

    private final ImageRepository imageRepository;
    private final DoctorRepository doctorRepository;
    private final SpecialtyRepository specialtyRepository;

    public ImageService(ImageRepository imageRepository,
                        DoctorRepository doctorRepository,
                        SpecialtyRepository specialtyRepository) {
        this.imageRepository = imageRepository;
        this.doctorRepository = doctorRepository;
        this.specialtyRepository = specialtyRepository;
    }

    public Image getDoctorImage(Long doctorId) {
        return imageRepository.findByDoctor_Id(doctorId)
                .orElseThrow(() -> new RuntimeException("Doctor does not have an image"));
    }
    public Image saveDoctorImage(Long doctorId, String imageUrl) {

        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new RuntimeException("Doctor not found"));

        //  Chặn: nếu doctor đã có ảnh thì không cho thêm nữa
        if (imageRepository.existsByDoctor_Id(doctorId)) {
            throw new RuntimeException("Doctor already has an image. Only one image is allowed.");
        }

        Image img = new Image();
        img.setImageUrl(imageUrl);
        img.setDoctor(doctor);

        return imageRepository.save(img);
    }
    public Image updateDoctorImage(Long doctorId, String newImageUrl) {

        Image img = imageRepository.findByDoctor_Id(doctorId)
                .orElseThrow(() -> new RuntimeException("Doctor does not have an image yet"));

        img.setImageUrl(newImageUrl);
        return imageRepository.save(img);
    }

    public void deleteDoctorImage(Long doctorId) {

        if (!imageRepository.existsByDoctor_Id(doctorId)) {
            throw new RuntimeException("Doctor does not have an image to delete");
        }

        imageRepository.deleteByDoctor_Id(doctorId);
    }
    public Image getSpecialtyImage(Long specialtyId) {
        return imageRepository.findBySpecialty_Id(specialtyId)
                .orElseThrow(() -> new RuntimeException("Specialty does not have an image"));
    }

    public Image saveSpecialtyImage(Long specialtyId, String imageUrl) {

        Specialty specialty = specialtyRepository.findById(specialtyId)
                .orElseThrow(() -> new RuntimeException("Specialty not found"));

        // Chặn: nếu specialty đã có ảnh thì không cho thêm nữa
        if (imageRepository.existsBySpecialty_Id(specialtyId)) {
            throw new RuntimeException("Specialty already has an image. Only one image is allowed.");
        }

        Image img = new Image();
        img.setImageUrl(imageUrl);
        img.setSpecialty(specialty);

        return imageRepository.save(img);
    }
    public Image updateSpecialtyImage(Long specialtyId, String newImageUrl) {

        Image img = imageRepository.findBySpecialty_Id(specialtyId)
                .orElseThrow(() -> new RuntimeException("Specialty does not have an image yet"));

        img.setImageUrl(newImageUrl);
        return imageRepository.save(img);
    }

    public void deleteSpecialtyImage(Long specialtyId) {

        if (!imageRepository.existsBySpecialty_Id(specialtyId)) {
            throw new RuntimeException("Specialty does not have an image to delete");
        }

        imageRepository.deleteBySpecialty_Id(specialtyId);
    }
}
