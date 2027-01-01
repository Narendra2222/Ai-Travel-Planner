package com.voyageai.travel.repository;

import com.voyageai.travel.entity.SavedDestination;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface SavedDestinationRepository extends JpaRepository<SavedDestination, Long> {
    @EntityGraph(attributePaths = {"destination"})
    List<SavedDestination> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<SavedDestination> findByUserIdAndDestinationId(Long userId, Long destinationId);
    void deleteByUserIdAndDestinationId(Long userId, Long destinationId);
}
