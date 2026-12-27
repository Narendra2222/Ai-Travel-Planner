package com.voyageai.travel.dto;

import com.voyageai.travel.entity.Destination;
import java.math.BigDecimal;

public record DestinationDto(
        Long id,
        String name,
        String stateOrRegion,
        String country,
        String category,
        String bestSeason,
        String climateType,
        String description,
        BigDecimal avgDailyCost,
        Integer idealDurationDays,
        BigDecimal latitude,
        BigDecimal longitude,
        BigDecimal rating,
        BigDecimal popularityScore,
        Boolean domestic,
        String imageUrl,
        String tags
) {
    public static DestinationDto from(Destination d) {
        return new DestinationDto(
                d.getId(),
                d.getName(),
                d.getStateOrRegion(),
                d.getCountry(),
                d.getCategory(),
                d.getBestSeason(),
                d.getClimateType(),
                d.getDescription(),
                d.getAvgDailyCost(),
                d.getIdealDurationDays(),
                d.getLatitude(),
                d.getLongitude(),
                d.getRating(),
                d.getPopularityScore(),
                d.getDomestic(),
                d.getImageUrl(),
                d.getTags()
        );
    }
}
