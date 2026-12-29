package com.voyageai.travel.controller;

import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.entity.Destination;
import com.voyageai.travel.entity.Recommendation;
import com.voyageai.travel.entity.User;
import com.voyageai.travel.repository.DestinationRepository;
import com.voyageai.travel.repository.RecommendationRepository;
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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/recommendations/history")
public class RecommendationController {

    public record PickItem(
            @NotBlank @Size(max = 120) String destinationName,
            @DecimalMin("0") @DecimalMax("1") BigDecimal suitabilityScore,
            @Min(1) @Max(50) Integer rankPosition,
            @Size(max = 500) String explanation,
            @Size(max = 80) String modelName
    ) {}

    public record SavePicksRequest(
            @Valid @NotEmpty @Size(max = 12) List<PickItem> picks
    ) {}

    public record RecommendationHistoryResponse(
            Long id,
            Long destinationId,
            String destinationName,
            String country,
            String category,
            String imageUrl,
            BigDecimal avgDailyCost,
            String modelName,
            BigDecimal suitabilityScore,
            Integer rankPosition,
            String explanation,
            Instant generatedAt
    ) {
        static RecommendationHistoryResponse from(Recommendation r) {
            Destination d = r.getDestination();
            return new RecommendationHistoryResponse(
                    r.getId(),
                    d.getId(),
                    d.getName(),
                    d.getCountry(),
                    d.getCategory(),
                    d.getImageUrl(),
                    d.getAvgDailyCost(),
                    r.getModelName(),
                    r.getSuitabilityScore(),
                    r.getRankPosition(),
                    r.getExplanation(),
                    r.getGeneratedAt()
            );
        }
    }

    private final RecommendationRepository recommendationRepository;
    private final DestinationRepository destinationRepository;
    private final UserRepository userRepository;

    public RecommendationController(
            RecommendationRepository recommendationRepository,
            DestinationRepository destinationRepository,
            UserRepository userRepository
    ) {
        this.recommendationRepository = recommendationRepository;
        this.destinationRepository = destinationRepository;
        this.userRepository = userRepository;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<RecommendationHistoryResponse> list(Authentication auth) {
        User user = userRepository.findByEmail(auth.getName().toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        return recommendationRepository.findByUserIdOrderBySuitabilityScoreDesc(user.getId())
                .stream()
                .sorted(Comparator.comparing(Recommendation::getGeneratedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Recommendation::getRankPosition, Comparator.nullsLast(Comparator.naturalOrder())))
                .limit(24)
                .map(RecommendationHistoryResponse::from)
                .toList();
    }

    @PostMapping
    @Transactional
    public ResponseEntity<List<RecommendationHistoryResponse>> saveBatch(
            Authentication auth,
            @Valid @RequestBody SavePicksRequest req
    ) {
        User user = userRepository.findByEmail(auth.getName().toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        List<RecommendationHistoryResponse> saved = new ArrayList<>();
        int rank = 1;
        for (PickItem p : req.picks()) {
            var destOpt = destinationRepository.findFirstByNameIgnoreCase(p.destinationName().trim());
            if (destOpt.isEmpty()) continue;
            Recommendation r = new Recommendation();
            r.setUser(user);
            r.setDestination(destOpt.get());
            r.setModelName(p.modelName() != null && !p.modelName().isBlank() ? p.modelName().trim() : "SmartPicks-Hybrid");
            r.setModelVersion("v2");
            BigDecimal score = p.suitabilityScore() != null ? p.suitabilityScore() : new BigDecimal("0.8500");
            r.setSuitabilityScore(score.setScale(4, RoundingMode.HALF_UP));
            r.setRankPosition(p.rankPosition() != null ? p.rankPosition() : rank);
            r.setExplanation(p.explanation());
            saved.add(RecommendationHistoryResponse.from(recommendationRepository.save(r)));
            rank++;
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        User user = userRepository.findByEmail(auth.getName().toLowerCase())
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        Recommendation r = recommendationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Saved recommendation not found."));
        if (!r.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException("Not your recommendation.");
        }
        recommendationRepository.delete(r);
        return ResponseEntity.noContent().build();
    }
}
