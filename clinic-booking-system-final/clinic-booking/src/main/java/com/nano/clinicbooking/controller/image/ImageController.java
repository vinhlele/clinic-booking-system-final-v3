package com.nano.clinicbooking.controller.image;

import com.nano.clinicbooking.dto.request.ImageRequest;
import com.nano.clinicbooking.model.Image;
import com.nano.clinicbooking.service.image.ImageService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/images")
public class ImageController {

    private final ImageService imageService;

    public ImageController(ImageService imageService) {
        this.imageService = imageService;
    }
    // GET doctor image
    @GetMapping("/doctor/{doctorId}")
    public ResponseEntity<Image> getDoctorImage(@PathVariable Long doctorId) {
        return ResponseEntity.ok(imageService.getDoctorImage(doctorId));
    }

    // CREATE doctor
    @PostMapping("/doctor/{doctorId}")
    public ResponseEntity<Image> addDoctorImage(
            @PathVariable Long doctorId,
            @RequestBody ImageRequest request) {

        Image img = imageService.saveDoctorImage(doctorId, request.getImageUrl());
        return ResponseEntity.ok(img);
    }

    // UPDATE doctor
    @PutMapping("/doctor/{doctorId}")
    public ResponseEntity<Image> updateDoctorImage(
            @PathVariable Long doctorId,
            @RequestBody ImageRequest request) {

        return ResponseEntity.ok(
                imageService.updateDoctorImage(doctorId, request.getImageUrl())
        );
    }
    // DELETE doctor
    @DeleteMapping("/doctor/{doctorId}")
    public ResponseEntity<Void> deleteDoctorImage(@PathVariable Long doctorId) {
        imageService.deleteDoctorImage(doctorId);
        return ResponseEntity.noContent().build();
    }

    // GET specialty image
    @GetMapping("/specialty/{specialtyId}")
    public ResponseEntity<Image> getSpecialtyImage(@PathVariable Long specialtyId) {
        return ResponseEntity.ok(imageService.getSpecialtyImage(specialtyId));
    }
    // CREATE specialty
    @PostMapping("/specialty/{specialtyId}")
    public ResponseEntity<Image> addSpecialtyImage(
            @PathVariable Long specialtyId,
            @RequestBody ImageRequest request) {

        Image img = imageService.saveSpecialtyImage(specialtyId, request.getImageUrl());
        return ResponseEntity.ok(img);
    }
    // UPDATE specialty
    @PutMapping("/specialty/{specialtyId}")
    public ResponseEntity<Image> updateSpecialtyImage(
            @PathVariable Long specialtyId,
            @RequestBody ImageRequest request) {

        return ResponseEntity.ok(
                imageService.updateSpecialtyImage(specialtyId, request.getImageUrl())
        );
    }
    // DELETE specialty
    @DeleteMapping("/specialty/{specialtyId}")
    public ResponseEntity<Void> deleteSpecialtyImage(@PathVariable Long specialtyId) {
        imageService.deleteSpecialtyImage(specialtyId);
        return ResponseEntity.noContent().build();
    }
}
