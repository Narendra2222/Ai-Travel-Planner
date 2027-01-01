package com.voyageai.travel;

import com.voyageai.travel.dto.TripDtos;
import com.voyageai.travel.entity.Destination;
import com.voyageai.travel.entity.ItineraryItem;
import com.voyageai.travel.entity.Role;
import com.voyageai.travel.entity.Trip;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.DestinationRepository;
import com.voyageai.travel.repository.ItineraryItemRepository;
import com.voyageai.travel.repository.TripRepository;
import com.voyageai.travel.repository.UserRepository;
import com.voyageai.travel.security.JwtService;
import com.voyageai.travel.service.DestinationImageService;
import com.voyageai.travel.service.GeocodingService;
import com.voyageai.travel.service.TripService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TripServiceTest {

    @Mock private TripRepository tripRepository;
    @Mock private ItineraryItemRepository itineraryRepository;
    @Mock private DestinationRepository destinationRepository;
    @Mock private UserRepository userRepository;
    @Mock private GeocodingService geocodingService;
    @Mock private DestinationImageService destinationImageService;
    @Mock private JwtService jwtService;

    private TripService tripService;
    private User alice;
    private Destination goa;

    @BeforeEach
    void setUp() {
        tripService = new TripService(
                tripRepository,
                itineraryRepository,
                destinationRepository,
                userRepository,
                geocodingService,
                destinationImageService,
                jwtService,
                null
        );
        alice = new User();
        alice.setId(1L);
        alice.setEmail("alice@example.com");
        alice.setRole(new Role("ROLE_USER", "Standard user"));

        goa = new Destination();
        goa.setId(10L);
        goa.setName("Goa");
        goa.setCountry("India");
    }

    @Test
    void listMyTripsUsesSingleBatchItineraryQuery() {
        Trip t1 = new Trip();
        t1.setId(100L);
        t1.setUser(alice);
        t1.setDestination(goa);
        t1.setTitle("Trip 1");
        Trip t2 = new Trip();
        t2.setId(200L);
        t2.setUser(alice);
        t2.setDestination(goa);
        t2.setTitle("Trip 2");

        ItineraryItem item1 = new ItineraryItem();
        item1.setId(1L);
        item1.setTrip(t1);
        item1.setDayNumber(1);
        item1.setActivityTitle("Beach");

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(tripRepository.findByUserIdOrderByStartDateDesc(1L)).thenReturn(List.of(t1, t2));
        when(itineraryRepository.findByTripIdInOrderByTripIdAscDayNumberAscSortOrderAsc(List.of(100L, 200L)))
                .thenReturn(List.of(item1));

        List<TripDtos.TripResponse> out = tripService.listMyTrips("alice@example.com");

        assertEquals(2, out.size());
        assertEquals(1, out.get(0).itinerary().size());
        assertEquals(0, out.get(1).itinerary().size());
        verify(itineraryRepository, times(1))
                .findByTripIdInOrderByTripIdAscDayNumberAscSortOrderAsc(List.of(100L, 200L));
        verify(itineraryRepository, never()).findByTripIdOrderByDayNumberAscSortOrderAsc(any());
    }

    @Test
    void createTripRejectsEndDateBeforeStartDate() {
        TripDtos.CreateTripRequest req = new TripDtos.CreateTripRequest(
                "Goa",
                "Bad Dates",
                "Bengaluru",
                LocalDate.of(2027, 5, 10),
                LocalDate.of(2027, 5, 8),
                2,
                new BigDecimal("20000"),
                "FLIGHT",
                null,
                null,
                List.of()
        );
        assertThrows(IllegalArgumentException.class, () -> tripService.createTrip("alice@example.com", req));
    }

    @Test
    void getMyTripRejectsAnotherUsersTrip() {
        User bob = new User();
        bob.setId(2L);
        Trip bobsTrip = new Trip();
        bobsTrip.setId(999L);
        bobsTrip.setUser(bob);
        bobsTrip.setDestination(goa);

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(tripRepository.findById(999L)).thenReturn(Optional.of(bobsTrip));

        assertThrows(AccessDeniedException.class, () -> tripService.getMyTrip("alice@example.com", 999L));
    }

    @Test
    void createTripClampsLongWeatherSummaryAndOutOfRangeDayNumber() {
        String longWeather = "W".repeat(320);
        TripDtos.CreateTripRequest req = new TripDtos.CreateTripRequest(
                "Goa",
                "Goa Escape",
                "Bengaluru",
                LocalDate.of(2027, 6, 1),
                LocalDate.of(2027, 6, 2),
                2,
                new BigDecimal("25000"),
                "FLIGHT",
                longWeather,
                "Notes",
                List.of(new TripDtos.ItineraryItemPayload(9, "Morning", "Fort Aguada", "Desc", "Goa", new BigDecimal("500")))
        );

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(destinationRepository.findFirstByNameIgnoreCase("Goa")).thenReturn(Optional.of(goa));
        when(tripRepository.save(any(Trip.class))).thenAnswer(inv -> {
            Trip t = inv.getArgument(0);
            t.setId(50L);
            return t;
        });
        when(itineraryRepository.save(any(ItineraryItem.class))).thenAnswer(inv -> inv.getArgument(0));

        TripDtos.TripResponse res = tripService.createTrip("alice@example.com", req);

        assertEquals(255, res.weatherSummary().length());
        assertEquals(2, res.itinerary().get(0).dayNumber());
    }
}
