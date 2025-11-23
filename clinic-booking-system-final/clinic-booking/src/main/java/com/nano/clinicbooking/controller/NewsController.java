package com.nano.clinicbooking.controller;

import com.nano.clinicbooking.dto.request.NewsRequest;
import com.nano.clinicbooking.dto.response.PageResponse;
import com.nano.clinicbooking.dto.response.NewsResponse;
import com.nano.clinicbooking.service.ImageUploadService;
import com.nano.clinicbooking.service.NewsService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/news")
@RequiredArgsConstructor
public class NewsController {

    private final NewsService newsService;
    private final ImageUploadService imageUploadService;

    // GET list + search + filter + sort + pagination
    @GetMapping
    public PageResponse<NewsResponse> getNews(
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
            LocalDateTime fromDate,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
            LocalDateTime toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "publishedAt") String sortBy,
            @RequestParam(defaultValue = "desc") String sortDir
    ) {
        return newsService.getNewsPage(
                keyword, status, category, fromDate, toDate,
                page, size, sortBy, sortDir
        );
    }

    // GET detail
    @GetMapping("/{id}")
    public NewsResponse getById(@PathVariable Long id) {
        return newsService.getById(id);
    }

    // CREATE
    @PostMapping
    public NewsResponse create(@RequestBody NewsRequest request) {
        return newsService.create(request);
    }

    // UPDATE
    @PutMapping("/{id}")
    public NewsResponse update(@PathVariable Long id,
                               @RequestBody NewsRequest request) {
        return newsService.update(id, request);
    }

    // DELETE ALL (Admin only) - Phải đặt trước /{id} để tránh conflict
    @PreAuthorize("hasAuthority('Admin')")
    @DeleteMapping("/all")
    public ResponseEntity<Map<String, Object>> deleteAll() {
        long deletedCount = newsService.deleteAll();
        return ResponseEntity.ok(Map.of(
                "message", "Đã xóa tất cả tin tức",
                "deletedCount", deletedCount
        ));
    }

    // DELETE
    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id) {
        newsService.delete(id);
    }

    // ================== UPLOAD IMAGE TO CLOUDINARY ==================
    @PostMapping("/upload-image")
    public ResponseEntity<Map<String, String>> uploadImage(
            @RequestParam("file") MultipartFile file
    ) {
        try {
            String imageUrl = imageUploadService.uploadNewsImage(file);
            return ResponseEntity.ok(Map.of("imageUrl", imageUrl));
        } catch (IllegalArgumentException e) {
            return ResponseEntity
                    .badRequest()
                    .body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity
                    .internalServerError()
                    .body(Map.of("error", "Upload failed"));
        }
    }

    // ================== CREATE WITH FILE (MULTIPART) ==================
    @PostMapping(
            value = "/create-with-file",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<NewsResponse> createWithFile(
            @RequestPart("title") String title,
            @RequestPart("content") String content,
            @RequestPart(value = "category", required = false) String category,
            @RequestPart(value = "status", required = false) String status,
            @RequestPart(value = "author", required = false) String author,
            @RequestPart(value = "publishedAt", required = false) String publishedAt,
            @RequestPart("file") MultipartFile file
    ) {
        try {
            // 1. Upload ảnh lên Cloudinary
            String imageUrl = imageUploadService.uploadNewsImage(file);

            // 2. Map dữ liệu vào NewsRequest
            NewsRequest request = new NewsRequest();
            request.setTitle(title);
            request.setContent(content);
            request.setCategory(category);
            request.setStatus(status);
            request.setAuthor(author);

            if (publishedAt != null && !publishedAt.isBlank()) {
                // publishedAt dạng "2025-11-21T10:00:00"
                request.setPublishedAt(LocalDateTime.parse(publishedAt));
            }

            request.setImageUrl(imageUrl);

            // 3. Gọi service tạo news
            NewsResponse response = newsService.create(request);

            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (Exception e) {
            return ResponseEntity.internalServerError().build();
        }
    }

}
