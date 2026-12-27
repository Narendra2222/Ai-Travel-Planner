package com.voyageai.travel.repository;

import com.voyageai.travel.entity.Recommendation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RecommendationRepository extends JpaRepository<Recommendation, Long> {
    List<Recommendation> findByUserIdOrderBySuitabilityScoreDesc(Long userId);
}
