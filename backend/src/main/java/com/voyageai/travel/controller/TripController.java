package com.voyageai.travel.controller;

import com.voyageai.travel.dto.TripDtos;
import com.voyageai.travel.service.TripService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/trips")
public class TripController {

    private final TripService tripService;

    public TripController(TripService tripService) {
        this.tripService = tripService;
    }

    @GetMapping
    public List<TripDtos.TripResponse> myTrips(Authentication authentication) {
        return tripService.listMyTrips(authentication.getName());
    }

    @GetMapping("/shared")
    public TripDtos.TripResponse getShared(@RequestParam String token) {
        return tripService.getSharedTrip(token);
    }

    @GetMapping("/{tripId}")
    public TripDtos.TripResponse getOne(Authentication authentication, @PathVariable Long tripId) {
        return tripService.getMyTrip(authentication.getName(), tripId);
    }

    @GetMapping("/{tripId}/share")
    public Map<String, Object> shareLink(Authentication authentication, @PathVariable Long tripId) {
        String token = tripService.createShareToken(authentication.getName(), tripId);
        return Map.of(
                "token", token,
                "sharePath", "/shared-trip?token=" + token,
                "expiresInDays", 30
        );
    }

    @PostMapping
    public ResponseEntity<TripDtos.TripResponse> create(
            Authentication authentication,
            @Valid @RequestBody TripDtos.CreateTripRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(tripService.createTrip(authentication.getName(), request));
    }

    @PutMapping("/{tripId}")
    public TripDtos.TripResponse update(
            Authentication authentication,
            @PathVariable Long tripId,
            @Valid @RequestBody TripDtos.UpdateTripRequest request
    ) {
        return tripService.updateTrip(authentication.getName(), tripId, request);
    }

    @DeleteMapping("/{tripId}")
    public ResponseEntity<Void> delete(Authentication authentication, @PathVariable Long tripId) {
        tripService.deleteTrip(authentication.getName(), tripId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{tripId}/itinerary")
    public ResponseEntity<TripDtos.ItineraryItemResponse> addStop(
            Authentication authentication,
            @PathVariable Long tripId,
            @Valid @RequestBody TripDtos.UpsertItineraryItemRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(tripService.addItineraryItem(authentication.getName(), tripId, request));
    }

    @PutMapping("/{tripId}/itinerary/{itemId}")
    public TripDtos.ItineraryItemResponse updateStop(
            Authentication authentication,
            @PathVariable Long tripId,
            @PathVariable Long itemId,
            @Valid @RequestBody TripDtos.UpsertItineraryItemRequest request
    ) {
        return tripService.updateItineraryItem(authentication.getName(), tripId, itemId, request);
    }

    @DeleteMapping("/{tripId}/itinerary/{itemId}")
    public ResponseEntity<Void> deleteStop(
            Authentication authentication,
            @PathVariable Long tripId,
            @PathVariable Long itemId
    ) {
        tripService.deleteItineraryItem(authentication.getName(), tripId, itemId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{tripId}/itinerary/reorder")
    public List<TripDtos.ItineraryItemResponse> reorderStops(
            Authentication authentication,
            @PathVariable Long tripId,
            @Valid @RequestBody TripDtos.ReorderItineraryRequest request
    ) {
        return tripService.reorderDayItems(authentication.getName(), tripId, request);
    }
}
