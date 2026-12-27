package com.voyageai.travel.dto;

import com.voyageai.travel.entity.Hotel;
import java.math.BigDecimal;

public record HotelDto(
        Long id,
        Long destinationId,
        String name,
        String tier,
        BigDecimal pricePerNight,
        BigDecimal rating,
        String address,
        String amenities,
        BigDecimal latitude,
        BigDecimal longitude
) {
    public static HotelDto from(Hotel h) {
        return new HotelDto(
                h.getId(),
                h.getDestination().getId(),
                h.getName(),
                h.getTier(),
                h.getPricePerNight(),
                h.getRating(),
                h.getAddress(),
                h.getAmenities(),
                h.getLatitude(),
                h.getLongitude()
        );
    }
}
