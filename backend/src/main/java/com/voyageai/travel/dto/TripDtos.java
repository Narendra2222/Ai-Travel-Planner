package com.voyageai.travel.dto;

import com.voyageai.travel.entity.ItineraryItem;
import com.voyageai.travel.entity.Trip;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public class TripDtos {

    public record ItineraryItemPayload(
            @NotNull @Min(1) Integer dayNumber,
            @NotBlank @Size(max = 40) String timeSlot,
            @NotBlank @Size(max = 180) String activityTitle,
            String activityDescription,
            @Size(max = 150) String locationName,
            @DecimalMin("0.00") @DecimalMax("99999999.99") @Digits(integer = 8, fraction = 2) BigDecimal estimatedCost
    ) {}

    public record CreateTripRequest(
            @NotBlank @Size(max = 120) String destinationName,
            @NotBlank @Size(max = 160) String title,
            @NotBlank @Size(max = 120) String startingLocation,
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate,
            @NotNull @Min(1) @Max(50) Integer numTravelers,
            @NotNull @DecimalMin("0.00") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal plannedBudget,
            @Size(max = 60) String transportMode,
            @Size(max = 255) String weatherSummary,
            String notes,
            @Valid @Size(max = 100) List<ItineraryItemPayload> itineraryItems
    ) {}

    public record UpdateTripRequest(
            @NotBlank @Size(max = 160) String title,
            @NotBlank @Size(max = 120) String startingLocation,
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate,
            @NotNull @Min(1) @Max(50) Integer numTravelers,
            @NotNull @DecimalMin("0.00") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal plannedBudget,
            @Size(max = 60) String transportMode,
            @Size(max = 30) String status,
            String notes
    ) {}

    public record ItineraryItemResponse(
            Long id,
            Integer dayNumber,
            String timeSlot,
            String activityTitle,
            String activityDescription,
            String locationName,
            BigDecimal estimatedCost,
            Integer sortOrder
    ) {
        public static ItineraryItemResponse from(ItineraryItem i) {
            return new ItineraryItemResponse(
                    i.getId(),
                    i.getDayNumber(),
                    i.getTimeSlot(),
                    i.getActivityTitle(),
                    i.getActivityDescription(),
                    i.getLocationName(),
                    i.getEstimatedCost(),
                    i.getSortOrder()
            );
        }
    }

    public record UpsertItineraryItemRequest(
            @NotNull @Min(1) @Max(60) Integer dayNumber,
            @NotBlank @Size(max = 40) String timeSlot,
            @NotBlank @Size(max = 180) String activityTitle,
            @Size(max = 2000) String activityDescription,
            @Size(max = 150) String locationName,
            @DecimalMin("0.00") @DecimalMax("99999999.99") @Digits(integer = 8, fraction = 2) BigDecimal estimatedCost,
            @Min(1) @Max(500) Integer sortOrder
    ) {}

    public record ReorderItineraryRequest(
            @NotNull @Min(1) @Max(60) Integer dayNumber,
            @NotEmpty @Size(max = 100) List<Long> orderedItemIds
    ) {}

    public record TripResponse(
            Long id,
            Long destinationId,
            String destinationName,
            String country,
            String title,
            String startingLocation,
            LocalDate startDate,
            LocalDate endDate,
            Integer numTravelers,
            BigDecimal plannedBudget,
            String transportMode,
            String weatherSummary,
            String status,
            String notes,
            BigDecimal latitude,
            BigDecimal longitude,
            List<ItineraryItemResponse> itinerary
    ) {
        public static TripResponse from(Trip t, List<ItineraryItem> items) {
            return new TripResponse(
                    t.getId(),
                    t.getDestination().getId(),
                    t.getDestination().getName(),
                    t.getDestination().getCountry(),
                    t.getTitle(),
                    t.getStartingLocation(),
                    t.getStartDate(),
                    t.getEndDate(),
                    t.getNumTravelers(),
                    t.getPlannedBudget(),
                    t.getTransportMode(),
                    t.getWeatherSummary(),
                    t.getStatus(),
                    t.getNotes(),
                    t.getDestination().getLatitude(),
                    t.getDestination().getLongitude(),
                    items.stream().map(ItineraryItemResponse::from).toList()
            );
        }
    }
}
