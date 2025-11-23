package com.nano.clinicbooking.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
@Builder
public class NewsResponse {

    private Long id;
    private String title;
    private String content;
    private String category;
    private String status;
    private String author;
    private LocalDateTime publishedAt;
    private String imageUrl;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
