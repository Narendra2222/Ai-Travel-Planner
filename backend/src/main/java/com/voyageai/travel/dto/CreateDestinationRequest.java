package com.voyageai.travel.dto;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public record CreateDestinationRequest(
        @NotBlank(message = "Destination name is required.")
        @Size(max = 120)
        String name,

        @Size(max = 120)
        String stateOrRegion,

        @NotBlank(message = "Country is required.")
        @Size(max = 100)
        String country,

        @NotBlank(message = "Category is required.")
        @Size(max = 60)
        String category,

        @NotBlank(message = "Best season is required.")
        @Size(max = 60)
        String bestSeason,

        @Size(max = 60)
        String climateType,

        @NotBlank(message = "Description is required.")
        @Size(max = 65535)
        String description,

        @NotNull
        @DecimalMin("0.00")
        @DecimalMax("99999999.99")
        @Digits(integer = 8, fraction = 2)
        BigDecimal avgDailyCost,

        @NotNull
        @Min(1)
        @Max(60)
        Integer idealDurationDays,

        @NotNull
        @DecimalMin("-90.0")
        @DecimalMax("90.0")
        BigDecimal latitude,

        @NotNull
        @DecimalMin("-180.0")
        @DecimalMax("180.0")
        BigDecimal longitude,

        @DecimalMin("0.0")
        @DecimalMax("5.0")
        @Digits(integer = 1, fraction = 2)
        BigDecimal rating,

        @DecimalMin("0.0")
        @DecimalMax("100.0")
        @Digits(integer = 3, fraction = 2)
        BigDecimal popularityScore,

        Boolean domestic,

        @Size(max = 500)
        String imageUrl,

        @Size(max = 255)
        String tags
) {}
