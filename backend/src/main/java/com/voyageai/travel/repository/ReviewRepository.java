package com.voyageai.travel.repository;

import com.voyageai.travel.entity.Review;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ReviewRepository extends JpaRepository<Review, Long> {
    @EntityGraph(attributePaths = {"user"})
    List<Review> findByDestinationIdOrderByCreatedAtDesc(Long destinationId);
    List<Review> findByUserIdOrderByCreatedAtDesc(Long userId);
}
