package com.voyageai.travel.dto;

import com.voyageai.travel.entity.Preference;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;

public record PreferenceDto(
        @NotBlank(message = "Starting location is required.")
        @Size(max = 120)
        String startingLocation,

        @NotBlank
        @Size(max = 60)
        String regionPreference,

        @NotNull(message = "Budget amount is required.")
        @DecimalMin(value = "1.00", message = "Budget must be greater than zero.")
        @DecimalMax(value = "9999999999.99")
        @Digits(integer = 10, fraction = 2)
        BigDecimal budgetAmount,

        @NotNull
        @Min(value = 1, message = "At least 1 traveler is required.")
        @Max(value = 50)
        Integer numTravelers,

        @NotNull
        @Min(value = 1, message = "Duration must be at least 1 day.")
        @Max(value = 90)
        Integer tripDurationDays,

        @Size(max = 500)
        String travelInterests,

        @NotBlank
        @Size(max = 60)
        String transportPreference,

        @NotBlank
        @Size(max = 60)
        String accommodationPreference,

        @Size(max = 60)
        String preferredSeason
) {
    public static PreferenceDto from(Preference p) {
        return new PreferenceDto(
                p.getStartingLocation(),
                p.getRegionPreference(),
                p.getBudgetAmount(),
                p.getNumTravelers(),
                p.getTripDurationDays(),
                p.getTravelInterests(),
                p.getTransportPreference(),
                p.getAccommodationPreference(),
                p.getPreferredSeason()
        );
    }
}
