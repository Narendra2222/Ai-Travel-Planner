package com.voyageai.travel.controller;

import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.entity.Booking;
import com.voyageai.travel.entity.Trip;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.BookingRepository;
import com.voyageai.travel.repository.TripRepository;
import com.voyageai.travel.repository.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/trips/{tripId}/bookings")
public class BookingController {

    private static final Set<String> ALLOWED_TYPES = Set.of("FLIGHT", "TRAIN", "HOTEL", "BUS", "CAR", "ACTIVITY");
    private static final Set<String> ALLOWED_STATUSES = Set.of("CONFIRMED", "PENDING", "CANCELLED");

    public record BookingRequest(
            @NotBlank @Size(max = 40) String bookingType,
            @NotBlank @Size(max = 150) String providerName,
            @NotBlank @Size(max = 80) String referenceCode,
            LocalDate bookingDate,
            LocalDate checkInDate,
            LocalDate checkOutDate,
            @NotNull @DecimalMin("0.00") @DecimalMax("999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal amount,
            @Pattern(regexp = "^$|^[A-Za-z]{3}$", message = "Currency must be a 3-letter ISO code.") String currency,
            @Size(max = 30) String status
    ) {}

    public record BookingResponse(
            Long id,
            Long tripId,
            String bookingType,
            String providerName,
            String referenceCode,
            LocalDate bookingDate,
            LocalDate checkInDate,
            LocalDate checkOutDate,
            BigDecimal amount,
            String currency,
            String status
    ) {
        static BookingResponse from(Booking b) {
            return new BookingResponse(
                    b.getId(),
                    b.getTrip().getId(),
                    b.getBookingType(),
                    b.getProviderName(),
                    b.getReferenceCode(),
                    b.getBookingDate(),
                    b.getCheckInDate(),
                    b.getCheckOutDate(),
                    b.getAmount(),
                    b.getCurrency(),
                    b.getStatus()
            );
        }
    }

    private final BookingRepository bookingRepository;
    private final TripRepository tripRepository;
    private final UserRepository userRepository;

    public BookingController(BookingRepository bookingRepository, TripRepository tripRepository, UserRepository userRepository) {
        this.bookingRepository = bookingRepository;
        this.tripRepository = tripRepository;
        this.userRepository = userRepository;
    }

    private Trip requireOwnedTrip(String email, Long tripId) {
        User user = userRepository.findByEmail(email.toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        Trip trip = tripRepository.findById(tripId)
                .orElseThrow(() -> new ResourceNotFoundException("Trip not found."));
        if (!trip.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException("Not your trip.");
        }
        return trip;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<BookingResponse> list(Authentication auth, @PathVariable Long tripId) {
        Trip trip = requireOwnedTrip(auth.getName(), tripId);
        return bookingRepository.findByTripIdOrderByBookingDateAsc(trip.getId())
                .stream()
                .map(BookingResponse::from)
                .toList();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<BookingResponse> create(
            Authentication auth,
            @PathVariable Long tripId,
            @Valid @RequestBody BookingRequest req
    ) {
        Trip trip = requireOwnedTrip(auth.getName(), tripId);
        if (req.checkInDate() != null && req.checkOutDate() != null && req.checkOutDate().isBefore(req.checkInDate())) {
            throw new IllegalArgumentException("Check-out date cannot be before check-in date.");
        }
        String type = req.bookingType().trim().toUpperCase();
        if (!ALLOWED_TYPES.contains(type)) type = "ACTIVITY";
        String status = req.status() == null ? "CONFIRMED" : req.status().trim().toUpperCase();
        if (!ALLOWED_STATUSES.contains(status)) status = "CONFIRMED";

        Booking b = new Booking();
        b.setTrip(trip);
        b.setUser(trip.getUser());
        b.setBookingType(type);
        b.setProviderName(req.providerName().trim());
        b.setReferenceCode(req.referenceCode().trim().toUpperCase());
        b.setBookingDate(req.bookingDate() != null ? req.bookingDate() : LocalDate.now());
        b.setCheckInDate(req.checkInDate());
        b.setCheckOutDate(req.checkOutDate());
        b.setAmount(req.amount());
        b.setCurrency(req.currency() != null && req.currency().trim().length() == 3
                ? req.currency().trim().toUpperCase() : "INR");
        b.setStatus(status);
        return ResponseEntity.status(HttpStatus.CREATED).body(BookingResponse.from(bookingRepository.save(b)));
    }

    @PutMapping("/{bookingId}")
    @Transactional
    public BookingResponse update(
            Authentication auth,
            @PathVariable Long tripId,
            @PathVariable Long bookingId,
            @Valid @RequestBody BookingRequest req
    ) {
        Trip trip = requireOwnedTrip(auth.getName(), tripId);
        Booking b = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found."));
        if (!b.getTrip().getId().equals(trip.getId())) {
            throw new AccessDeniedException("Booking does not belong to this trip.");
        }
        if (req.checkInDate() != null && req.checkOutDate() != null && req.checkOutDate().isBefore(req.checkInDate())) {
            throw new IllegalArgumentException("Check-out date cannot be before check-in date.");
        }
        String type = req.bookingType().trim().toUpperCase();
        if (!ALLOWED_TYPES.contains(type)) type = "ACTIVITY";
        String status = req.status() == null ? b.getStatus() : req.status().trim().toUpperCase();
        if (!ALLOWED_STATUSES.contains(status)) status = "CONFIRMED";

        b.setBookingType(type);
        b.setProviderName(req.providerName().trim());
        b.setReferenceCode(req.referenceCode().trim().toUpperCase());
        if (req.bookingDate() != null) b.setBookingDate(req.bookingDate());
        b.setCheckInDate(req.checkInDate());
        b.setCheckOutDate(req.checkOutDate());
        b.setAmount(req.amount());
        b.setCurrency(req.currency() != null && req.currency().trim().length() == 3
                ? req.currency().trim().toUpperCase() : "INR");
        b.setStatus(status);
        return BookingResponse.from(bookingRepository.save(b));
    }

    @DeleteMapping("/{bookingId}")
    @Transactional
    public ResponseEntity<Void> delete(
            Authentication auth,
            @PathVariable Long tripId,
            @PathVariable Long bookingId
    ) {
        Trip trip = requireOwnedTrip(auth.getName(), tripId);
        Booking b = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found."));
        if (!b.getTrip().getId().equals(trip.getId())) {
            throw new AccessDeniedException("Booking does not belong to this trip.");
        }
        bookingRepository.delete(b);
        return ResponseEntity.noContent().build();
    }
}
