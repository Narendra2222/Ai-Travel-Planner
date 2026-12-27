package com.voyageai.travel.service;

import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.dto.DestinationDto;
import com.voyageai.travel.dto.HotelDto;
import com.voyageai.travel.dto.RestaurantDto;
import com.voyageai.travel.repository.DestinationRepository;
import com.voyageai.travel.repository.HotelRepository;
import com.voyageai.travel.repository.RestaurantRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class DestinationService {

    private final DestinationRepository destinationRepository;
    private final HotelRepository hotelRepository;
    private final RestaurantRepository restaurantRepository;

    public DestinationService(DestinationRepository destinationRepository,
                              HotelRepository hotelRepository,
                              RestaurantRepository restaurantRepository) {
        this.destinationRepository = destinationRepository;
        this.hotelRepository = hotelRepository;
        this.restaurantRepository = restaurantRepository;
    }

    public List<DestinationDto> searchDestinations(String query, String category) {
        String cleanQuery = (query == null || query.isBlank()) ? null : query.trim();
        String cleanCategory = (category == null || category.isBlank() || category.equalsIgnoreCase("All"))
                ? null : category.trim();
        return destinationRepository.search(cleanQuery, cleanCategory)
                .stream()
                .map(DestinationDto::from)
                .toList();
    }

    public DestinationDto getById(Long id) {
        return destinationRepository.findById(id)
                .map(DestinationDto::from)
                .orElseThrow(() -> new ResourceNotFoundException("Destination not found with id: " + id));
    }

    public List<String> getCategories() {
        return destinationRepository.findDistinctCategories();
    }

    public List<HotelDto> getHotelsForDestination(Long destinationId) {
        if (!destinationRepository.existsById(destinationId)) {
            throw new ResourceNotFoundException("Destination not found with id: " + destinationId);
        }
        return hotelRepository.findByDestinationIdOrderByPricePerNightAsc(destinationId)
                .stream()
                .map(HotelDto::from)
                .toList();
    }

    public List<RestaurantDto> getRestaurantsForDestination(Long destinationId) {
        if (!destinationRepository.existsById(destinationId)) {
            throw new ResourceNotFoundException("Destination not found with id: " + destinationId);
        }
        return restaurantRepository.findByDestinationIdOrderByRatingDesc(destinationId)
                .stream()
                .map(RestaurantDto::from)
                .toList();
    }
}
