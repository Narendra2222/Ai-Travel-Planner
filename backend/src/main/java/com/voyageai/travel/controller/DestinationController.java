package com.voyageai.travel.controller;

import com.voyageai.travel.common.ApiErrorResponse;
import com.voyageai.travel.dto.DestinationDto;
import com.voyageai.travel.dto.HotelDto;
import com.voyageai.travel.dto.RestaurantDto;
import com.voyageai.travel.service.DestinationService;
import com.voyageai.travel.service.GeocodingService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/api/destinations")
public class DestinationController {

    private static final int GEO_RATE_LIMIT = 30;
    private static final long GEO_WINDOW_MS = 60_000L;
    private static final int MAX_TRACKED_IPS = 1000;

    private final DestinationService destinationService;
    private final GeocodingService geocodingService;
    private final ConcurrentHashMap<String, Deque<Long>> geoBuckets = new ConcurrentHashMap<>();

    public DestinationController(DestinationService destinationService, GeocodingService geocodingService) {
        this.destinationService = destinationService;
        this.geocodingService = geocodingService;
    }

    @GetMapping
    public List<DestinationDto> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category
    ) {
        return destinationService.searchDestinations(q, category);
    }

    @GetMapping("/search-worldwide")
    public ResponseEntity<?> searchWorldwide(@RequestParam String q, HttpServletRequest request) {
        if (!allowGeoRequest(resolveClientIp(request))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header("Retry-After", "60")
                    .body(ApiErrorResponse.of(429, "Too Many Requests", "Place search limit reached. Please wait a minute and try again."));
        }
        return ResponseEntity.ok(geocodingService.searchWorldwide(q));
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    private boolean allowGeoRequest(String ip) {
        long now = System.currentTimeMillis();
        if (geoBuckets.size() > MAX_TRACKED_IPS) {
            geoBuckets.entrySet().removeIf(entry -> {
                synchronized (entry.getValue()) {
                    while (!entry.getValue().isEmpty() && now - entry.getValue().peekFirst() > GEO_WINDOW_MS) {
                        entry.getValue().pollFirst();
                    }
                    return entry.getValue().isEmpty();
                }
            });
        }
        Deque<Long> hits = geoBuckets.computeIfAbsent(ip, k -> new ArrayDeque<>());
        synchronized (hits) {
            while (!hits.isEmpty() && now - hits.peekFirst() > GEO_WINDOW_MS) {
                hits.pollFirst();
            }
            if (hits.size() >= GEO_RATE_LIMIT) {
                return false;
            }
            hits.addLast(now);
            return true;
        }
    }

    @GetMapping("/categories")
    public List<String> categories() {
        return destinationService.getCategories();
    }

    @GetMapping("/{id}")
    public DestinationDto getById(@PathVariable Long id) {
        return destinationService.getById(id);
    }

    @GetMapping("/{id}/hotels")
    public List<HotelDto> hotels(@PathVariable Long id) {
        return destinationService.getHotelsForDestination(id);
    }

    @GetMapping("/{id}/restaurants")
    public List<RestaurantDto> restaurants(@PathVariable Long id) {
        return destinationService.getRestaurantsForDestination(id);
    }
}
