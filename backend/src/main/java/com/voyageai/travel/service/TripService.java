package com.voyageai.travel.service;

import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.dto.TripDtos;
import com.voyageai.travel.entity.Destination;
import com.voyageai.travel.entity.ItineraryItem;
import com.voyageai.travel.entity.Trip;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.DestinationRepository;
import com.voyageai.travel.repository.ItineraryItemRepository;
import com.voyageai.travel.repository.TripRepository;
import com.voyageai.travel.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Service
public class TripService {

    private static final Set<String> ALLOWED_STATUSES = Set.of("PLANNED", "ONGOING", "COMPLETED", "CANCELLED");

    private final TripRepository tripRepository;
    private final ItineraryItemRepository itineraryRepository;
    private final DestinationRepository destinationRepository;
    private final UserRepository userRepository;

    public TripService(
            TripRepository tripRepository,
            ItineraryItemRepository itineraryRepository,
            DestinationRepository destinationRepository,
            UserRepository userRepository
    ) {
        this.tripRepository = tripRepository;
        this.itineraryRepository = itineraryRepository;
        this.destinationRepository = destinationRepository;
        this.userRepository = userRepository;
    }

    private User requireUser(String email) {
        return userRepository.findByEmail(email.toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
    }

    private Trip requireOwnedTrip(String email, Long tripId) {
        User user = requireUser(email);
        Trip trip = tripRepository.findById(tripId)
                .orElseThrow(() -> new ResourceNotFoundException("Trip not found with id: " + tripId));
        if (!trip.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException("Not your trip.");
        }
        return trip;
    }

    @Transactional(readOnly = true)
    public List<TripDtos.TripResponse> listMyTrips(String email) {
        User user = requireUser(email);
        return tripRepository.findByUserIdOrderByStartDateDesc(user.getId())
                .stream()
                .map(t -> TripDtos.TripResponse.from(
                        t, itineraryRepository.findByTripIdOrderByDayNumberAscSortOrderAsc(t.getId())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public TripDtos.TripResponse getMyTrip(String email, Long tripId) {
        Trip trip = requireOwnedTrip(email, tripId);
        return TripDtos.TripResponse.from(
                trip, itineraryRepository.findByTripIdOrderByDayNumberAscSortOrderAsc(trip.getId())
        );
    }

    @Transactional
    public TripDtos.TripResponse createTrip(String email, TripDtos.CreateTripRequest req) {
        if (req.endDate().isBefore(req.startDate())) {
            throw new IllegalArgumentException("End date cannot be before start date.");
        }
        User user = requireUser(email);
        Destination dest = destinationRepository.search(req.destinationName().trim(), null)
                .stream()
                .filter(d -> d.getName().equalsIgnoreCase(req.destinationName().trim()))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Destination not found in catalog: " + req.destinationName()
                ));

        Trip trip = new Trip();
        trip.setUser(user);
        trip.setDestination(dest);
        trip.setTitle(req.title().trim());
        trip.setStartingLocation(req.startingLocation().trim());
        trip.setStartDate(req.startDate());
        trip.setEndDate(req.endDate());
        trip.setNumTravelers(req.numTravelers());
        trip.setPlannedBudget(req.plannedBudget());
        trip.setTransportMode(req.transportMode());
        trip.setWeatherSummary(req.weatherSummary());
        trip.setStatus("PLANNED");
        trip.setNotes(req.notes());
        Trip savedTrip = tripRepository.save(trip);

        List<ItineraryItem> savedItems = new ArrayList<>();
        if (req.itineraryItems() != null) {
            int order = 1;
            for (TripDtos.ItineraryItemPayload p : req.itineraryItems()) {
                ItineraryItem item = new ItineraryItem();
                item.setTrip(savedTrip);
                item.setDayNumber(p.dayNumber());
                item.setTimeSlot(p.timeSlot());
                item.setActivityTitle(p.activityTitle());
                item.setActivityDescription(p.activityDescription());
                item.setLocationName(p.locationName());
                item.setEstimatedCost(p.estimatedCost() != null ? p.estimatedCost() : BigDecimal.ZERO);
                item.setSortOrder(order++);
                savedItems.add(itineraryRepository.save(item));
            }
        }
        return TripDtos.TripResponse.from(savedTrip, savedItems);
    }

    @Transactional
    public TripDtos.TripResponse updateTrip(String email, Long tripId, TripDtos.UpdateTripRequest req) {
        if (req.endDate().isBefore(req.startDate())) {
            throw new IllegalArgumentException("End date cannot be before start date.");
        }
        Trip trip = requireOwnedTrip(email, tripId);
        trip.setTitle(req.title().trim());
        trip.setStartingLocation(req.startingLocation().trim());
        trip.setStartDate(req.startDate());
        trip.setEndDate(req.endDate());
        trip.setNumTravelers(req.numTravelers());
        trip.setPlannedBudget(req.plannedBudget());
        trip.setTransportMode(req.transportMode());
        if (req.status() != null && !req.status().isBlank()) {
            String upper = req.status().trim().toUpperCase();
            if (!ALLOWED_STATUSES.contains(upper)) {
                throw new IllegalArgumentException("Invalid trip status: " + req.status());
            }
            trip.setStatus(upper);
        }
        trip.setNotes(req.notes());
        Trip saved = tripRepository.save(trip);
        return TripDtos.TripResponse.from(
                saved, itineraryRepository.findByTripIdOrderByDayNumberAscSortOrderAsc(saved.getId())
        );
    }

    @Transactional
    public void deleteTrip(String email, Long tripId) {
        Trip trip = requireOwnedTrip(email, tripId);
        tripRepository.delete(trip);
    }
}
