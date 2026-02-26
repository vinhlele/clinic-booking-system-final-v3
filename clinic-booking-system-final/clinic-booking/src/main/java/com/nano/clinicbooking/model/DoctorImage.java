package com.nano.clinicbooking.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "doctor_images")
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
public class DoctorImage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Tên file gốc
    @Column(nullable = false)
    private String fileName;

    // Loại content (image/png, image/jpeg, ...)
    @Column(nullable = false)
    private String contentType;

    // Kích thước file (byte)
    @Column(nullable = false)
    private Long size;

    // ẢNH LƯU TRỰC TIẾP TRONG MySQL (LONGBLOB)
    @Lob
    @Column(columnDefinition = "LONGBLOB")
    private byte[] data;

    @OneToOne
    @JoinColumn(name = "doctor_id", nullable = false, unique = true)
    private Doctor doctor;
}
