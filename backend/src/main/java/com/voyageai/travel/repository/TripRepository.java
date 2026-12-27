package com.voyageai.travel.repository;

import com.voyageai.travel.entity.Trip;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TripRepository extends JpaRepository<Trip, Long> {
    List<Trip> findByUserIdOrderByStartDateDesc(Long userId);
}
