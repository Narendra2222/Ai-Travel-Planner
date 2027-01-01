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
import com.voyageai.travel.security.JwtService;
import io.jsonwebtoken.JwtException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class TripService {

    private static final Set<String> ALLOWED_STATUSES = Set.of("PLANNED", "ONGOING", "COMPLETED", "CANCELLED");

    private final TripRepository tripRepository;
    private final ItineraryItemRepository itineraryRepository;
    private final DestinationRepository destinationRepository;
    private final UserRepository userRepository;
    private final GeocodingService geocodingService;
    private final DestinationImageService destinationImageService;
    private final JwtService jwtService;
    private final TransactionTemplate transactionTemplate;

    public TripService(
            TripRepository tripRepository,
            ItineraryItemRepository itineraryRepository,
            DestinationRepository destinationRepository,
            UserRepository userRepository,
            GeocodingService geocodingService,
            DestinationImageService destinationImageService,
            JwtService jwtService,
            PlatformTransactionManager transactionManager
    ) {
        this.tripRepository = tripRepository;
        this.itineraryRepository = itineraryRepository;
        this.destinationRepository = destinationRepository;
        this.userRepository = userRepository;
        this.geocodingService = geocodingService;
        this.destinationImageService = destinationImageService;
        this.jwtService = jwtService;
        this.transactionTemplate = transactionManager != null ? new TransactionTemplate(transactionManager) : null;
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
        List<Trip> trips = tripRepository.findByUserIdOrderByStartDateDesc(user.getId());
        if (trips.isEmpty()) {
            return List.of();
        }
        List<Long> tripIds = trips.stream().map(Trip::getId).toList();
        Map<Long, List<ItineraryItem>> itemsByTrip = itineraryRepository
                .findByTripIdInOrderByTripIdAscDayNumberAscSortOrderAsc(tripIds)
                .stream()
                .collect(Collectors.groupingBy(it -> it.getTrip().getId()));
        return trips.stream()
                .map(t -> TripDtos.TripResponse.from(t, itemsByTrip.getOrDefault(t.getId(), List.of())))
                .toList();
    }

    @Transactional(readOnly = true)
    public TripDtos.TripResponse getMyTrip(String email, Long tripId) {
        Trip trip = requireOwnedTrip(email, tripId);
        return TripDtos.TripResponse.from(
                trip, itineraryRepository.findByTripIdOrderByDayNumberAscSortOrderAsc(trip.getId())
        );
    }

    public TripDtos.TripResponse createTrip(String email, TripDtos.CreateTripRequest req) {
        if (req.endDate().isBefore(req.startDate())) {
            throw new IllegalArgumentException("End date cannot be before start date.");
        }
        String cleanDestName = req.destinationName().trim();
        // Perform external geocoding/image lookups outside any DB transaction to avoid holding connections
        Destination preparedCustomDest = destinationRepository.findFirstByNameIgnoreCase(cleanDestName).isPresent()
                ? null
                : buildCustomDestinationEntry(cleanDestName, req);

        if (transactionTemplate != null) {
            return transactionTemplate.execute(status -> persistTrip(email, cleanDestName, preparedCustomDest, req));
        }
        return persistTrip(email, cleanDestName, preparedCustomDest, req);
    }

    private TripDtos.TripResponse persistTrip(
            String email,
            String cleanDestName,
            Destination preparedCustomDest,
            TripDtos.CreateTripRequest req
    ) {
        User user = requireUser(email);
        Destination dest = destinationRepository.findFirstByNameIgnoreCase(cleanDestName)
                .orElseGet(() -> destinationRepository.save(
                        preparedCustomDest != null ? preparedCustomDest : buildCustomDestinationEntry(cleanDestName, req)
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
        trip.setWeatherSummary(req.weatherSummary() != null && req.weatherSummary().length() > 255
                ? req.weatherSummary().substring(0, 255)
                : req.weatherSummary());
        trip.setStatus("PLANNED");
        trip.setNotes(req.notes());
        Trip savedTrip = tripRepository.save(trip);

        long totalDays = Math.max(1L, ChronoUnit.DAYS.between(req.startDate(), req.endDate()) + 1L);
        List<ItineraryItem> savedItems = new ArrayList<>();
        if (req.itineraryItems() != null) {
            int order = 1;
            for (TripDtos.ItineraryItemPayload p : req.itineraryItems()) {
                int clampedDay = (int) Math.min(totalDays, Math.max(1, p.dayNumber()));
                ItineraryItem item = new ItineraryItem();
                item.setTrip(savedTrip);
                item.setDayNumber(clampedDay);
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

    private Destination buildCustomDestinationEntry(String destName, TripDtos.CreateTripRequest req) {
        String country = "International";
        BigDecimal lat = BigDecimal.ZERO;
        BigDecimal lon = BigDecimal.ZERO;
        try {
            List<GeocodingService.PlaceResult> hits = geocodingService.searchWorldwide(destName);
            if (!hits.isEmpty()) {
                GeocodingService.PlaceResult hit = hits.get(0);
                if (hit.country() != null && !hit.country().isBlank()) {
                    country = hit.country().trim().length() <= 100
                            ? hit.country().trim()
                            : hit.country().trim().substring(0, 100);
                }
                if (Double.isFinite(hit.latitude()) && Double.isFinite(hit.longitude())) {
                    lat = BigDecimal.valueOf(hit.latitude()).setScale(6, RoundingMode.HALF_UP);
                    lon = BigDecimal.valueOf(hit.longitude()).setScale(6, RoundingMode.HALF_UP);
                }
            }
        } catch (Exception ignored) {
            // Safe fallback lets custom trips save even when geocoding is temporarily unavailable
        }

        long days = Math.max(1L, ChronoUnit.DAYS.between(req.startDate(), req.endDate()) + 1L);
        long travelers = Math.max(1L, req.numTravelers());
        BigDecimal estDaily = req.plannedBudget()
                .divide(BigDecimal.valueOf(days * travelers), 2, RoundingMode.HALF_UP);
        if (estDaily.compareTo(new BigDecimal("500.00")) < 0) {
            estDaily = new BigDecimal("3500.00");
        }
        if (estDaily.compareTo(new BigDecimal("99999999.99")) > 0) {
            estDaily = new BigDecimal("99999999.99");
        }

        Destination d = new Destination();
        d.setName(destName.length() <= 120 ? destName : destName.substring(0, 120));
        d.setCountry(country);
        d.setCategory("Culture");
        d.setBestSeason("Oct-Mar");
        d.setClimateType("Moderate");
        d.setDescription("Custom destination added from a saved TravelAI itinerary for " + destName + ".");
        d.setAvgDailyCost(estDaily);
        d.setIdealDurationDays((int) Math.min(30, days));
        d.setLatitude(lat);
        d.setLongitude(lon);
        d.setRating(new BigDecimal("4.50"));
        d.setPopularityScore(new BigDecimal("70.00"));
        d.setDomestic(country.equalsIgnoreCase("India"));
        try {
            destinationImageService.findImageUrl(d.getName(), country)
                    .filter(u -> u.length() <= 500)
                    .ifPresent(d::setImageUrl);
        } catch (Exception ignored) {}
        return d;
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

    @Transactional(readOnly = true)
    public String createShareToken(String email, Long tripId) {
        Trip trip = requireOwnedTrip(email, tripId);
        return jwtService.generateTripShareToken(trip.getId(), trip.getUser().getId());
    }

    @Transactional(readOnly = true)
    public TripDtos.TripResponse getSharedTrip(String token) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Share token is missing.");
        }
        Long tripId;
        try {
            tripId = jwtService.extractSharedTripId(token.trim());
        } catch (JwtException | IllegalArgumentException ex) {
            throw new IllegalArgumentException("This share link is invalid or has expired.");
        }
        Trip trip = tripRepository.findById(tripId)
                .orElseThrow(() -> new ResourceNotFoundException("This shared trip is no longer available."));
        return TripDtos.TripResponse.from(
                trip, itineraryRepository.findByTripIdOrderByDayNumberAscSortOrderAsc(trip.getId())
        );
    }

    @Transactional
    public TripDtos.ItineraryItemResponse addItineraryItem(
            String email, Long tripId, TripDtos.UpsertItineraryItemRequest req
    ) {
        Trip trip = requireOwnedTrip(email, tripId);
        List<ItineraryItem> existing = itineraryRepository.findByTripIdOrderByDayNumberAscSortOrderAsc(trip.getId());
        int nextOrder = existing.stream()
                .filter(i -> req.dayNumber().equals(i.getDayNumber()))
                .mapToInt(i -> i.getSortOrder() == null ? 0 : i.getSortOrder())
                .max()
                .orElse(0) + 1;

        ItineraryItem item = new ItineraryItem();
        item.setTrip(trip);
        item.setDayNumber(req.dayNumber());
        item.setTimeSlot(req.timeSlot().trim());
        item.setActivityTitle(req.activityTitle().trim());
        item.setActivityDescription(req.activityDescription() != null ? req.activityDescription().trim() : null);
        item.setLocationName(req.locationName() != null ? req.locationName().trim() : null);
        item.setEstimatedCost(req.estimatedCost() != null ? req.estimatedCost() : BigDecimal.ZERO);
        item.setSortOrder(req.sortOrder() != null ? req.sortOrder() : nextOrder);
        return TripDtos.ItineraryItemResponse.from(itineraryRepository.save(item));
    }

    @Transactional
    public TripDtos.ItineraryItemResponse updateItineraryItem(
            String email, Long tripId, Long itemId, TripDtos.UpsertItineraryItemRequest req
    ) {
        Trip trip = requireOwnedTrip(email, tripId);
        ItineraryItem item = itineraryRepository.findById(itemId)
                .orElseThrow(() -> new ResourceNotFoundException("Itinerary stop not found."));
        if (!item.getTrip().getId().equals(trip.getId())) {
            throw new AccessDeniedException("Stop does not belong to this trip.");
        }
        item.setDayNumber(req.dayNumber());
        item.setTimeSlot(req.timeSlot().trim());
        item.setActivityTitle(req.activityTitle().trim());
        item.setActivityDescription(req.activityDescription() != null ? req.activityDescription().trim() : null);
        item.setLocationName(req.locationName() != null ? req.locationName().trim() : null);
        item.setEstimatedCost(req.estimatedCost() != null ? req.estimatedCost() : BigDecimal.ZERO);
        if (req.sortOrder() != null) {
            item.setSortOrder(req.sortOrder());
        }
        return TripDtos.ItineraryItemResponse.from(itineraryRepository.save(item));
    }

    @Transactional
    public void deleteItineraryItem(String email, Long tripId, Long itemId) {
        Trip trip = requireOwnedTrip(email, tripId);
        ItineraryItem item = itineraryRepository.findById(itemId)
                .orElseThrow(() -> new ResourceNotFoundException("Itinerary stop not found."));
        if (!item.getTrip().getId().equals(trip.getId())) {
            throw new AccessDeniedException("Stop does not belong to this trip.");
        }
        itineraryRepository.delete(item);
    }

    @Transactional
    public List<TripDtos.ItineraryItemResponse> reorderDayItems(
            String email, Long tripId, TripDtos.ReorderItineraryRequest req
    ) {
        Trip trip = requireOwnedTrip(email, tripId);
        List<ItineraryItem> allItems = itineraryRepository.findByTripIdOrderByDayNumberAscSortOrderAsc(trip.getId());
        java.util.Map<Long, ItineraryItem> byId = new java.util.HashMap<>();
        for (ItineraryItem i : allItems) {
            byId.put(i.getId(), i);
        }
        int order = 1;
        for (Long id : req.orderedItemIds()) {
            ItineraryItem item = byId.get(id);
            if (item != null) {
                item.setDayNumber(req.dayNumber());
                item.setSortOrder(order++);
                itineraryRepository.save(item);
            }
        }
        return itineraryRepository.findByTripIdOrderByDayNumberAscSortOrderAsc(trip.getId())
                .stream()
                .map(TripDtos.ItineraryItemResponse::from)
                .toList();
    }
}
