package com.voyageai.travel.controller;

import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.entity.Destination;
import com.voyageai.travel.entity.Review;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.DestinationRepository;
import com.voyageai.travel.repository.ReviewRepository;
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
import java.math.RoundingMode;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/destinations/{destinationId}/reviews")
public class ReviewController {

    public record ReviewRequest(
            @NotNull @Min(1) @Max(5) Integer rating,
            @Size(max = 150) String title,
            @NotBlank @Size(max = 1500) String comment,
            @Size(max = 40) String visitedSeason
    ) {}

    public record ReviewResponse(
            Long id,
            Long userId,
            String authorName,
            Integer rating,
            String title,
            String comment,
            String visitedSeason,
            Instant createdAt
    ) {
        static ReviewResponse from(Review r) {
            return new ReviewResponse(
                    r.getId(),
                    r.getUser().getId(),
                    r.getUser().getFullName(),
                    r.getRating(),
                    r.getTitle(),
                    r.getComment(),
                    r.getVisitedSeason(),
                    r.getCreatedAt()
            );
        }
    }

    private final ReviewRepository reviewRepository;
    private final DestinationRepository destinationRepository;
    private final UserRepository userRepository;

    public ReviewController(ReviewRepository reviewRepository, DestinationRepository destinationRepository, UserRepository userRepository) {
        this.reviewRepository = reviewRepository;
        this.destinationRepository = destinationRepository;
        this.userRepository = userRepository;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Object> list(@PathVariable Long destinationId) {
        List<Review> rows = reviewRepository.findByDestinationIdOrderByCreatedAtDesc(destinationId);
        double avg = rows.isEmpty() ? 0.0
                : rows.stream().mapToInt(Review::getRating).average().orElse(0.0);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("totalReviews", rows.size());
        res.put("averageRating", BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP).doubleValue());
        res.put("reviews", rows.stream().map(ReviewResponse::from).toList());
        return res;
    }

    @PostMapping
    @Transactional
    public ResponseEntity<ReviewResponse> upsert(
            Authentication auth,
            @PathVariable Long destinationId,
            @Valid @RequestBody ReviewRequest req
    ) {
        User user = userRepository.findByEmail(auth.getName().toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        Destination dest = destinationRepository.findById(destinationId)
                .orElseThrow(() -> new ResourceNotFoundException("Destination not found."));

        // Respect UNIQUE (user_id, destination_id) by updating existing review if present
        Review review = reviewRepository.findByDestinationIdOrderByCreatedAtDesc(destinationId)
                .stream()
                .filter(r -> r.getUser().getId().equals(user.getId()))
                .findFirst()
                .orElseGet(Review::new);

        boolean isNew = review.getId() == null;
        review.setUser(user);
        review.setDestination(dest);
        review.setRating(req.rating());
        review.setTitle(req.title() != null ? req.title().trim() : null);
        review.setComment(req.comment().trim());
        review.setVisitedSeason(req.visitedSeason() != null ? req.visitedSeason().trim() : null);

        Review saved = reviewRepository.save(review);
        return ResponseEntity.status(isNew ? HttpStatus.CREATED : HttpStatus.OK).body(ReviewResponse.from(saved));
    }

    @DeleteMapping("/{reviewId}")
    @Transactional
    public ResponseEntity<Void> delete(
            Authentication auth,
            @PathVariable Long destinationId,
            @PathVariable Long reviewId
    ) {
        User user = userRepository.findByEmail(auth.getName().toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        Review review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Review not found."));
        boolean isAdmin = "ROLE_ADMIN".equalsIgnoreCase(user.getRole().getName());
        if (!review.getDestination().getId().equals(destinationId)
                || (!review.getUser().getId().equals(user.getId()) && !isAdmin)) {
            throw new AccessDeniedException("Not allowed to delete this review.");
        }
        reviewRepository.delete(review);
        return ResponseEntity.noContent().build();
    }
}
