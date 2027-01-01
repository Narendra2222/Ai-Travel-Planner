package com.voyageai.travel;

import com.voyageai.travel.controller.BookingController;
import com.voyageai.travel.entity.Booking;
import com.voyageai.travel.entity.Role;
import com.voyageai.travel.entity.Trip;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.BookingRepository;
import com.voyageai.travel.repository.TripRepository;
import com.voyageai.travel.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BookingControllerTest {

    @Mock private BookingRepository bookingRepository;
    @Mock private TripRepository tripRepository;
    @Mock private UserRepository userRepository;

    @InjectMocks private BookingController controller;

    private User user(long id, String email) {
        User u = new User();
        u.setId(id);
        u.setEmail(email);
        u.setRole(new Role("ROLE_USER", "Standard user"));
        return u;
    }

    @Test
    void createRejectsCheckOutBeforeCheckIn() {
        User alice = user(1L, "alice@example.com");
        Trip trip = new Trip();
        trip.setId(10L);
        trip.setUser(alice);

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(tripRepository.findById(10L)).thenReturn(Optional.of(trip));

        BookingController.BookingRequest req = new BookingController.BookingRequest(
                "HOTEL", "Taj", "pnr123",
                LocalDate.of(2027, 5, 1),
                LocalDate.of(2027, 5, 10),
                LocalDate.of(2027, 5, 8),
                new BigDecimal("12000.00"),
                "inr",
                "CONFIRMED"
        );
        var auth = new UsernamePasswordAuthenticationToken("alice@example.com", "pw");
        assertThrows(IllegalArgumentException.class, () -> controller.create(auth, 10L, req));
    }

    @Test
    void createNormalizesReferenceCodeAndCurrency() {
        User alice = user(1L, "alice@example.com");
        Trip trip = new Trip();
        trip.setId(10L);
        trip.setUser(alice);

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(tripRepository.findById(10L)).thenReturn(Optional.of(trip));
        when(bookingRepository.save(any(Booking.class))).thenAnswer(inv -> inv.getArgument(0));

        BookingController.BookingRequest req = new BookingController.BookingRequest(
                "flight", "IndiGo", "ab12cd",
                LocalDate.of(2027, 5, 1),
                LocalDate.of(2027, 5, 5),
                LocalDate.of(2027, 5, 9),
                new BigDecimal("8500.00"),
                "usd",
                "confirmed"
        );
        var auth = new UsernamePasswordAuthenticationToken("alice@example.com", "pw");
        var resp = controller.create(auth, 10L, req);

        assertEquals("AB12CD", resp.getBody().referenceCode());
        assertEquals("USD", resp.getBody().currency());
        assertEquals("FLIGHT", resp.getBody().bookingType());
    }

    @Test
    void listBlocksAnotherUsersTrip() {
        User alice = user(1L, "alice@example.com");
        User bob = user(2L, "bob@example.com");
        Trip bobsTrip = new Trip();
        bobsTrip.setId(20L);
        bobsTrip.setUser(bob);

        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(alice));
        when(tripRepository.findById(20L)).thenReturn(Optional.of(bobsTrip));

        var auth = new UsernamePasswordAuthenticationToken("alice@example.com", "pw");
        assertThrows(AccessDeniedException.class, () -> controller.list(auth, 20L));
    }
}
