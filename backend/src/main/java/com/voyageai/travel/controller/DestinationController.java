package com.voyageai.travel.controller;

import com.voyageai.travel.dto.DestinationDto;
import com.voyageai.travel.dto.HotelDto;
import com.voyageai.travel.dto.RestaurantDto;
import com.voyageai.travel.service.DestinationService;
import com.voyageai.travel.service.GeocodingService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/destinations")
public class DestinationController {

    private final DestinationService destinationService;
    private final GeocodingService geocodingService;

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
    public List<GeocodingService.PlaceResult> searchWorldwide(@RequestParam String q) {
        return geocodingService.searchWorldwide(q);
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
