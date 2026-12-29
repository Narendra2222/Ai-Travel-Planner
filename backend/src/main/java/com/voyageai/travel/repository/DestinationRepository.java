package com.voyageai.travel.repository;

import com.voyageai.travel.entity.Destination;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface DestinationRepository extends JpaRepository<Destination, Long> {

    List<Destination> findByCategoryIgnoreCaseOrderByPopularityScoreDesc(String category);

    @Query("""
            SELECT d FROM Destination d
            WHERE (:category IS NULL OR :category = '' OR LOWER(d.category) = LOWER(:category))
              AND (:query IS NULL OR :query = ''
                   OR LOWER(d.name) LIKE LOWER(CONCAT('%', :query, '%'))
                   OR LOWER(d.country) LIKE LOWER(CONCAT('%', :query, '%'))
                   OR LOWER(COALESCE(d.tags, '')) LIKE LOWER(CONCAT('%', :query, '%'))
                   OR LOWER(d.description) LIKE LOWER(CONCAT('%', :query, '%')))
            ORDER BY d.popularityScore DESC, d.rating DESC
            """)
    List<Destination> search(@Param("query") String query, @Param("category") String category);

    @Query("SELECT DISTINCT d.category FROM Destination d ORDER BY d.category ASC")
    List<String> findDistinctCategories();

    boolean existsByNameIgnoreCaseAndCountryIgnoreCase(String name, String country);

    boolean existsByNameIgnoreCaseAndCountryIgnoreCaseAndIdNot(String name, String country, Long id);

    java.util.Optional<Destination> findFirstByNameIgnoreCase(String name);
}
