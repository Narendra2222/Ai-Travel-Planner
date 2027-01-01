package com.voyageai.travel.repository;

import com.voyageai.travel.entity.ItineraryItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ItineraryItemRepository extends JpaRepository<ItineraryItem, Long> {
    List<ItineraryItem> findByTripIdOrderByDayNumberAscSortOrderAsc(Long tripId);
    List<ItineraryItem> findByTripIdInOrderByTripIdAscDayNumberAscSortOrderAsc(List<Long> tripIds);
}
