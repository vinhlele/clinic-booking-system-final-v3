package com.nano.clinicbooking.repository;

import com.nano.clinicbooking.model.news.News;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;

public interface NewsRepository extends JpaRepository<News, Long> {

    @Query("""
        SELECT n FROM News n
        WHERE (:keyword IS NULL 
               OR LOWER(n.title) LIKE LOWER(CONCAT('%', :keyword, '%'))
               OR LOWER(n.content) LIKE LOWER(CONCAT('%', :keyword, '%')))
          AND (:status IS NULL OR n.status = :status)
          AND (:category IS NULL OR n.category = :category)
          AND (:fromDate IS NULL OR n.publishedAt >= :fromDate)
          AND (:toDate IS NULL OR n.publishedAt <= :toDate)
    """)
    Page<News> searchAndFilter(
            @Param("keyword") String keyword,
            @Param("status") String status,
            @Param("category") String category,
            @Param("fromDate") LocalDateTime fromDate,
            @Param("toDate") LocalDateTime toDate,
            Pageable pageable
    );
}
