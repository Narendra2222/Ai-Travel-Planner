package com.voyageai.travel.controller;

import com.voyageai.travel.dto.TripDtos;
import com.voyageai.travel.service.TripService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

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

    @GetMapping("/{tripId}")
    public TripDtos.TripResponse getOne(Authentication authentication, @PathVariable Long tripId) {
        return tripService.getMyTrip(authentication.getName(), tripId);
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
}
