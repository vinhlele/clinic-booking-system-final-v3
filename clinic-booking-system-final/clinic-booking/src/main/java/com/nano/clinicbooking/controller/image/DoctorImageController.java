package com.nano.clinicbooking.controller.image;

import com.nano.clinicbooking.model.DoctorImage;
import com.nano.clinicbooking.service.image.DoctorImageService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/doctor-images")
@CrossOrigin(origins = "*") // FE load ảnh thoải mái
public class DoctorImageController {

    private final DoctorImageService doctorImageService;

    // ------------------- UPLOAD FILE -------------------
    @PostMapping("/{doctorId}")
    public ResponseEntity<?> upload(
            @PathVariable Long doctorId,
            @RequestParam("file") MultipartFile file
    ) {
        try {
            return ResponseEntity.ok(doctorImageService.saveDoctorImage(doctorId, file));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(e.getMessage());
        }
    }

    // ------------------- GET IMAGE -------------------
    @GetMapping("/{doctorId}")
    public ResponseEntity<?> getImage(@PathVariable Long doctorId) {

        try {
            DoctorImage img = doctorImageService.getDoctorImage(doctorId);

            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(img.getContentType()))
                    .header(HttpHeaders.CONTENT_DISPOSITION,
                            "inline; filename=\"" + img.getFileName() + "\"")
                    .header(HttpHeaders.CACHE_CONTROL, "no-cache, no-store, must-revalidate")
                    .header(HttpHeaders.PRAGMA, "no-cache")
                    .header(HttpHeaders.EXPIRES, "0")
                    .body(img.getData());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body("Doctor does not have an image");
        }
    }
}
