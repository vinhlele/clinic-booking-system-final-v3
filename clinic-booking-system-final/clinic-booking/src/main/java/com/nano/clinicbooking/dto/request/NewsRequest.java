package com.nano.clinicbooking.dto.request;

import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
public class NewsRequest {

    private String title;
    private String content;
    private String category;
    private String status;      // DRAFT / PUBLISHED / ARCHIVED
    private String author;
    private LocalDateTime publishedAt;
    private String imageUrl;    // URL đã upload (Cloudinary hoặc chỗ khác)
}
