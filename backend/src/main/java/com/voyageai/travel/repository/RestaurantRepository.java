package com.voyageai.travel.repository;

import com.voyageai.travel.entity.Restaurant;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RestaurantRepository extends JpaRepository<Restaurant, Long> {
    List<Restaurant> findByDestinationIdOrderByRatingDesc(Long destinationId);
}
