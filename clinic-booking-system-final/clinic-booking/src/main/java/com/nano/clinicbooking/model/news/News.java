package com.nano.clinicbooking.model.news;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "news")
@Getter
@Setter
public class News {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Tiêu đề
    @Column(nullable = false)
    private String title;

    // Nội dung
    @Column(columnDefinition = "TEXT")
    private String content;

    // Thể loại: TECH, SPORTS, HEALTH...
    private String category;

    // Trạng thái: DRAFT / PUBLISHED / ARCHIVED
    @Column(length = 20)
    private String status;

    private String author;

    // Ngày public (nếu đã xuất bản)
    private LocalDateTime publishedAt;

    // Ảnh đại diện (URL trên Cloudinary hoặc chỗ khác)
    private String imageUrl;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    @PrePersist
    public void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        createdAt = now;
        updatedAt = now;
        if (status == null) {
            status = "DRAFT";
        }
    }

    @PreUpdate
    public void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
