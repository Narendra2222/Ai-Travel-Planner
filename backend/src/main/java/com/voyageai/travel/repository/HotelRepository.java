package com.voyageai.travel.repository;

import com.voyageai.travel.entity.Hotel;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface HotelRepository extends JpaRepository<Hotel, Long> {
    List<Hotel> findByDestinationIdOrderByPricePerNightAsc(Long destinationId);
}
