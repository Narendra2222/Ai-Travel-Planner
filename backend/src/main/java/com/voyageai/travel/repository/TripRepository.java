package com.voyageai.travel.repository;

import com.voyageai.travel.entity.Trip;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface TripRepository extends JpaRepository<Trip, Long> {
    @EntityGraph(attributePaths = {"destination"})
    List<Trip> findByUserIdOrderByStartDateDesc(Long userId);

    @Query("SELECT COALESCE(AVG(t.plannedBudget), 0) FROM Trip t")
    double findAveragePlannedBudget();

    @Query("SELECT FUNCTION('MONTH', t.startDate), COUNT(t) FROM Trip t WHERE t.startDate IS NOT NULL GROUP BY FUNCTION('MONTH', t.startDate)")
    List<Object[]> countTripsByMonth();
}
