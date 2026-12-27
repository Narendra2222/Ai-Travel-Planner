package com.voyageai.travel.repository;

import com.voyageai.travel.entity.Booking;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BookingRepository extends JpaRepository<Booking, Long> {
    List<Booking> findByUserIdOrderByBookingDateDesc(Long userId);
    List<Booking> findByTripIdOrderByBookingDateAsc(Long tripId);
}
