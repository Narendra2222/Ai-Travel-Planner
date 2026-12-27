package com.voyageai.travel.dto;

import com.voyageai.travel.entity.Restaurant;
import java.math.BigDecimal;

public record RestaurantDto(
        Long id,
        Long destinationId,
        String name,
        String cuisineType,
        String priceLevel,
        BigDecimal avgCostForTwo,
        BigDecimal rating,
        String address,
        Boolean vegetarianFriendly
) {
    public static RestaurantDto from(Restaurant r) {
        return new RestaurantDto(
                r.getId(),
                r.getDestination().getId(),
                r.getName(),
                r.getCuisineType(),
                r.getPriceLevel(),
                r.getAvgCostForTwo(),
                r.getRating(),
                r.getAddress(),
                r.getVegetarianFriendly()
        );
    }
}
