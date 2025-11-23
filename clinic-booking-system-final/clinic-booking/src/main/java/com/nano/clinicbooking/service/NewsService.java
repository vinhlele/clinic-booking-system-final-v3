package com.nano.clinicbooking.service;

import com.nano.clinicbooking.dto.request.NewsRequest;
import com.nano.clinicbooking.dto.response.PageResponse;
import com.nano.clinicbooking.dto.response.NewsResponse;
import com.nano.clinicbooking.model.news.News;
import com.nano.clinicbooking.repository.NewsRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class NewsService {

    private final NewsRepository newsRepository;

    public PageResponse<NewsResponse> getNewsPage(
            String keyword,
            String status,
            String category,
            LocalDateTime fromDate,
            LocalDateTime toDate,
            int page,
            int size,
            String sortBy,
            String sortDir
    ) {
        Sort sort = sortDir.equalsIgnoreCase("desc")
                ? Sort.by(sortBy).descending()
                : Sort.by(sortBy).ascending();

        Pageable pageable = PageRequest.of(page, size, sort);

        if (keyword != null && keyword.isBlank()) keyword = null;
        if (status != null && status.isBlank()) status = null;
        if (category != null && category.isBlank()) category = null;

        Page<News> pageData = newsRepository.searchAndFilter(
                keyword, status, category, fromDate, toDate, pageable
        );

        return PageResponse.<NewsResponse>builder()
                .content(pageData.getContent().stream()
                        .map(this::toResponse)
                        .toList())
                .pageNumber(pageData.getNumber())
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .last(pageData.isLast())
                .build();
    }

    public NewsResponse getById(Long id) {
        News news = newsRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("News not found with id: " + id));
        return toResponse(news);
    }

    public NewsResponse create(NewsRequest request) {
        News news = new News();
        applyRequestToEntity(request, news);

        // Nếu status = PUBLISHED mà chưa set publishedAt thì tự set now
        if ("PUBLISHED".equalsIgnoreCase(news.getStatus()) && news.getPublishedAt() == null) {
            news.setPublishedAt(LocalDateTime.now());
        }

        news = newsRepository.save(news);
        return toResponse(news);
    }

    public NewsResponse update(Long id, NewsRequest request) {
        News existing = newsRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("News not found with id: " + id));

        applyRequestToEntity(request, existing);

        if ("PUBLISHED".equalsIgnoreCase(existing.getStatus()) && existing.getPublishedAt() == null) {
            existing.setPublishedAt(LocalDateTime.now());
        }

        existing = newsRepository.save(existing);
        return toResponse(existing);
    }

    public void delete(Long id) {
        if (!newsRepository.existsById(id)) {
            throw new RuntimeException("News not found with id: " + id);
        }
        newsRepository.deleteById(id);
    }

    public long deleteAll() {
        long count = newsRepository.count();
        newsRepository.deleteAll();
        return count;
    }

    private void applyRequestToEntity(NewsRequest request, News news) {
        news.setTitle(request.getTitle());
        news.setContent(request.getContent());
        news.setCategory(request.getCategory());
        news.setStatus(request.getStatus());
        news.setAuthor(request.getAuthor());
        news.setPublishedAt(request.getPublishedAt());
        news.setImageUrl(request.getImageUrl());
    }

    private NewsResponse toResponse(News news) {
        return NewsResponse.builder()
                .id(news.getId())
                .title(news.getTitle())
                .content(news.getContent())
                .category(news.getCategory())
                .status(news.getStatus())
                .author(news.getAuthor())
                .publishedAt(news.getPublishedAt())
                .imageUrl(news.getImageUrl())
                .createdAt(news.getCreatedAt())
                .updatedAt(news.getUpdatedAt())
                .build();
    }
}
