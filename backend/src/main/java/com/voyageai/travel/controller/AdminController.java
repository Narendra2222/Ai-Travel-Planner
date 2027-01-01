package com.voyageai.travel.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.voyageai.travel.common.ConflictException;
import com.voyageai.travel.common.ResourceNotFoundException;
import com.voyageai.travel.dto.CreateDestinationRequest;
import com.voyageai.travel.dto.DestinationDto;
import com.voyageai.travel.entity.Destination;
import com.voyageai.travel.repository.*;
import com.voyageai.travel.service.DestinationImageService;
import com.voyageai.travel.service.GeocodingService;
import jakarta.annotation.PreDestroy;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private static final Logger log = LoggerFactory.getLogger(AdminController.class);

    private static final Set<String> ALLOWED_CATEGORIES = Set.of(
            "Heritage", "Beach", "Mountain", "Nature", "Adventure", "Culture"
    );

    public record QuickAddRequest(@NotBlank String query) {}

    private final UserRepository userRepository;
    private final DestinationRepository destinationRepository;
    private final HotelRepository hotelRepository;
    private final RestaurantRepository restaurantRepository;
    private final TripRepository tripRepository;
    private final ExpenseRepository expenseRepository;
    private final ReviewRepository reviewRepository;
    private final SavedDestinationRepository savedDestinationRepository;
    private final GeocodingService geocodingService;
    private final DestinationImageService destinationImageService;
    private final ObjectMapper objectMapper;
    private final RestClient aiRestClient;
    private final HttpClient healthHttpClient;
    private final ExecutorService healthExecutor;

    public AdminController(
            UserRepository userRepository,
            DestinationRepository destinationRepository,
            HotelRepository hotelRepository,
            RestaurantRepository restaurantRepository,
            TripRepository tripRepository,
            ExpenseRepository expenseRepository,
            ReviewRepository reviewRepository,
            SavedDestinationRepository savedDestinationRepository,
            GeocodingService geocodingService,
            DestinationImageService destinationImageService,
            ObjectMapper objectMapper,
            @Value("${app.ai-service.url:http://localhost:8000}") String aiServiceUrl
    ) {
        this.userRepository = userRepository;
        this.destinationRepository = destinationRepository;
        this.hotelRepository = hotelRepository;
        this.restaurantRepository = restaurantRepository;
        this.tripRepository = tripRepository;
        this.expenseRepository = expenseRepository;
        this.reviewRepository = reviewRepository;
        this.savedDestinationRepository = savedDestinationRepository;
        this.geocodingService = geocodingService;
        this.destinationImageService = destinationImageService;
        this.objectMapper = objectMapper;
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(25));
        this.aiRestClient = RestClient.builder()
                .baseUrl(aiServiceUrl)
                .requestFactory(requestFactory)
                .build();
        this.healthHttpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        AtomicInteger seq = new AtomicInteger(1);
        this.healthExecutor = Executors.newFixedThreadPool(6, r -> {
            Thread t = new Thread(r, "catalog-health-" + seq.getAndIncrement());
            t.setDaemon(true);
            return t;
        });
    }

    @PreDestroy
    public void shutdownHealthExecutor() {
        healthExecutor.shutdownNow();
    }

    @GetMapping("/overview")
    public Map<String, Long> overview() {
        Map<String, Long> stats = new LinkedHashMap<>();
        stats.put("users", userRepository.count());
        stats.put("destinations", destinationRepository.count());
        stats.put("hotels", hotelRepository.count());
        stats.put("restaurants", restaurantRepository.count());
        stats.put("trips", tripRepository.count());
        stats.put("expenses", expenseRepository.count());
        stats.put("reviews", reviewRepository.count());
        stats.put("savedDestinations", savedDestinationRepository.count());
        return stats;
    }

    /**
     * Dynamically adds ANY destination from just a city/place name:
     *   1. Geocodes real coordinates & country via OpenStreetMap Nominatim.
     *   2. Enriches category, best season, daily cost & description via AI service (with safe fallback).
     *   3. Saves straight into MySQL so it appears everywhere immediately.
     */
    @PostMapping("/destinations/quick-add")
    @Transactional
    public ResponseEntity<DestinationDto> quickAdd(@Valid @RequestBody QuickAddRequest req) {
        String q = req.query().trim();
        List<GeocodingService.PlaceResult> hits = geocodingService.searchWorldwide(q);
        if (hits.isEmpty()) {
            throw new ResourceNotFoundException("Could not find location: " + q);
        }

        GeocodingService.PlaceResult hit = hits.get(0);
        if (!Double.isFinite(hit.latitude()) || !Double.isFinite(hit.longitude())) {
            throw new IllegalArgumentException("Could not determine valid GPS coordinates for: " + q);
        }
        String name = (hit.name() != null && !hit.name().isBlank() && hit.name().trim().length() <= 120)
                ? hit.name().trim()
                : capitalize(q);
        name = clamp(name, 120);
        String country = (hit.country() != null && !hit.country().isBlank()) ? clamp(hit.country().trim(), 100) : "International";

        if (destinationRepository.existsByNameIgnoreCaseAndCountryIgnoreCase(name, country)) {
            throw new ConflictException("Destination already exists: " + name + ", " + country);
        }

        // Ask AI microservice to enrich metadata (graceful fallback if offline)
        String category = "Culture";
        String bestSeason = "Oct-Mar";
        String climate = "Moderate";
        String description = "Discover " + name + ", " + country + " — explore top local sights, food, and culture.";
        BigDecimal avgDailyCost = country.equalsIgnoreCase("India") ? new BigDecimal("3500.00") : new BigDecimal("11000.00");
        int idealDays = 4;
        String tags = "travel," + category.toLowerCase();

        try {
            String prompt = String.format(
                    "Return ONLY valid JSON (no markdown) for the travel destination %s, %s with keys: "
                            + "{\"category\":\"<one of: Heritage, Beach, Mountain, Nature, Adventure, Culture>\","
                            + "\"bestSeason\":\"<e.g. Oct-Mar>\","
                            + "\"climateType\":\"<e.g. Tropical, Alpine, Temperate>\","
                            + "\"description\":\"<1 engaging sentence under 160 chars>\","
                            + "\"avgDailyCostInr\":<realistic integer daily cost in INR for mid-range traveler>,"
                            + "\"idealDurationDays\":<integer 2-7>,"
                            + "\"tags\":\"<3-5 comma separated lowercase tags>\"}",
                    name, country
            );
            JsonNode aiRes = aiRestClient.post()
                    .uri("/api/ai/chat")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("message", prompt, "history", List.of()))
                    .retrieve()
                    .body(JsonNode.class);

            if (aiRes != null && aiRes.has("reply")) {
                String raw = aiRes.get("reply").asText("").trim();
                raw = raw.replaceAll("^```json\\s*", "").replaceAll("^```\\s*", "").replaceAll("\\s*```$", "");
                int startObj = raw.indexOf('{');
                int endObj = raw.lastIndexOf('}');
                if (startObj >= 0 && endObj > startObj) {
                    raw = raw.substring(startObj, endObj + 1);
                }
                JsonNode parsed = objectMapper.readTree(raw);
                String aiCat = parsed.path("category").asText("");
                if (ALLOWED_CATEGORIES.contains(aiCat)) category = aiCat;
                if (!parsed.path("bestSeason").asText("").isBlank()) bestSeason = parsed.path("bestSeason").asText();
                if (!parsed.path("climateType").asText("").isBlank()) climate = parsed.path("climateType").asText();
                if (!parsed.path("description").asText("").isBlank()) description = parsed.path("description").asText();
                int cost = parsed.path("avgDailyCostInr").asInt(0);
                if (cost >= 500 && cost <= 100000) avgDailyCost = BigDecimal.valueOf(cost);
                int days = parsed.path("idealDurationDays").asInt(0);
                if (days >= 1 && days <= 14) idealDays = days;
                if (!parsed.path("tags").asText("").isBlank()) tags = parsed.path("tags").asText();
            }
        } catch (Exception ex) {
            // Keep clean sensible defaults when AI service is temporarily unreachable
            log.warn("AI enrichment skipped for '{}': {}", name, ex.getMessage());
        }

        Destination d = new Destination();
        d.setName(clamp(name, 120));
        d.setCountry(clamp(country, 100));
        d.setCategory(clamp(category, 60));
        d.setBestSeason(clamp(bestSeason, 60));
        d.setClimateType(clamp(climate, 60));
        d.setDescription(clamp(description, 1000));
        d.setAvgDailyCost(avgDailyCost);
        d.setIdealDurationDays(idealDays);
        d.setLatitude(BigDecimal.valueOf(hit.latitude()).setScale(6, java.math.RoundingMode.HALF_UP));
        d.setLongitude(BigDecimal.valueOf(hit.longitude()).setScale(6, java.math.RoundingMode.HALF_UP));
        d.setRating(new BigDecimal("4.60"));
        d.setPopularityScore(new BigDecimal("82.00"));
        d.setDomestic(country.equalsIgnoreCase("India"));
        d.setTags(clamp(tags, 255));
        destinationImageService.findImageUrl(name, country)
                .filter(u -> u.length() <= 500)
                .ifPresent(d::setImageUrl);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(DestinationDto.from(destinationRepository.save(d)));
    }

    /**
     * Automatically fills real destination photos for places missing imageUrl
     * (or refreshes all when ?force=true).
     */
    @PostMapping("/destinations/fill-images")
    public Map<String, Object> fillMissingImages(@RequestParam(defaultValue = "false") boolean force) {
        List<Destination> all = destinationRepository.findAll();
        int checked = 0;
        int updated = 0;
        int skipped = 0;
        List<String> updatedNames = new java.util.ArrayList<>();

        for (Destination d : all) {
            boolean missing = d.getImageUrl() == null || d.getImageUrl().isBlank();
            if (!force && !missing) {
                continue;
            }
            checked++;
            var found = destinationImageService.findImageUrl(d.getName(), d.getCountry());
            if (found.isPresent()) {
                d.setImageUrl(found.get());
                destinationRepository.save(d);
                updated++;
                updatedNames.add(d.getName());
            } else {
                skipped++;
            }
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("checked", checked);
        res.put("updated", updated);
        res.put("skipped", skipped);
        res.put("updatedNames", updatedNames);
        return res;
    }

    /**
     * Scans every catalog destination for broken/404/missing images, low-res or UTM URLs,
     * missing/invalid GPS coordinates, duplicate (name, country) entries, short descriptions,
     * and missing state/region on domestic India entries.
     */
    @GetMapping("/catalog-health")
    public Map<String, Object> scanCatalogHealth() {
        List<Destination> all = destinationRepository.findAll();

        Map<String, Integer> dupeCounts = new HashMap<>();
        for (Destination d : all) {
            String key = (d.getName() == null ? "" : d.getName().trim().toLowerCase(Locale.ROOT))
                    + "|" + (d.getCountry() == null ? "" : d.getCountry().trim().toLowerCase(Locale.ROOT));
            dupeCounts.merge(key, 1, Integer::sum);
        }

        List<CompletableFuture<Map<String, Object>>> futures = all.stream()
                .map(d -> CompletableFuture.supplyAsync(() -> inspectDestination(d, dupeCounts), healthExecutor)
                        .completeOnTimeout(timeoutHealthRow(d), 6, TimeUnit.SECONDS))
                .toList();

        List<Map<String, Object>> flagged = new ArrayList<>();
        int brokenImages = 0;
        int lowResOrUtm = 0;
        int missingCoords = 0;
        int duplicates = 0;
        int lowDetail = 0;
        int missingState = 0;

        for (CompletableFuture<Map<String, Object>> f : futures) {
            Map<String, Object> row = f.join();
            @SuppressWarnings("unchecked")
            List<Map<String, String>> issues = (List<Map<String, String>>) row.get("issues");
            if (issues != null && !issues.isEmpty()) {
                flagged.add(row);
                for (Map<String, String> iss : issues) {
                    switch (iss.get("code")) {
                        case "MISSING_IMAGE", "BROKEN_IMAGE" -> brokenImages++;
                        case "LOW_RES_IMAGE", "UTM_PARAMS" -> lowResOrUtm++;
                        case "INVALID_COORDS" -> missingCoords++;
                        case "DUPLICATE" -> duplicates++;
                        case "LOW_DETAIL" -> lowDetail++;
                        case "MISSING_STATE" -> missingState++;
                        default -> {}
                    }
                }
            }
        }

        flagged.sort((a, b) -> {
            int rankA = "high".equals(a.get("severity")) ? 0 : "medium".equals(a.get("severity")) ? 1 : 2;
            int rankB = "high".equals(b.get("severity")) ? 0 : "medium".equals(b.get("severity")) ? 1 : 2;
            if (rankA != rankB) return Integer.compare(rankA, rankB);
            return String.valueOf(a.get("name")).compareToIgnoreCase(String.valueOf(b.get("name")));
        });

        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("brokenImages", brokenImages);
        counts.put("lowResOrUtm", lowResOrUtm);
        counts.put("missingCoords", missingCoords);
        counts.put("duplicates", duplicates);
        counts.put("lowDetail", lowDetail);
        counts.put("missingState", missingState);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("scannedAt", Instant.now().toString());
        result.put("totalScanned", all.size());
        result.put("healthyCount", all.size() - flagged.size());
        result.put("issuesCount", flagged.size());
        result.put("counts", counts);
        result.put("items", flagged);
        return result;
    }

    @PostMapping("/destinations/{id}/strip-utm")
    @Transactional
    public DestinationDto stripUtm(@PathVariable Long id) {
        Destination d = destinationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Destination not found with id: " + id));
        String cleaned = sanitizeManualImageUrl(d.getImageUrl());
        if (cleaned != null) {
            d.setImageUrl(cleaned);
            destinationRepository.save(d);
        }
        return DestinationDto.from(d);
    }

    private Map<String, Object> inspectDestination(Destination d, Map<String, Integer> dupeCounts) {
        List<Map<String, String>> issues = new ArrayList<>();
        String img = d.getImageUrl() == null ? "" : d.getImageUrl().trim();
        String imgStatus = "OK";

        if (img.isEmpty()) {
            issues.add(issue("MISSING_IMAGE", "Missing image URL", "high"));
            imgStatus = "MISSING";
        } else {
            int probeStatus = probeImageUrl(img);
            if (probeStatus == -2) {
                issues.add(issue("BROKEN_IMAGE", "Unsafe or invalid image URL", "high"));
                imgStatus = "INVALID";
            } else if (probeStatus == 0 || probeStatus >= 400) {
                issues.add(issue("BROKEN_IMAGE", probeStatus == 0 ? "Image unreachable / timeout" : "Image HTTP " + probeStatus, "high"));
                imgStatus = probeStatus == 0 ? "UNREACHABLE" : "HTTP " + probeStatus;
            } else {
                imgStatus = "HTTP " + probeStatus;
            }
            if (img.matches(".*\\/(?:1[0-9]{2}|2[0-9]{2}|3[0-4][0-9])px-.*")) {
                issues.add(issue("LOW_RES_IMAGE", "Low-resolution thumbnail URL", "low"));
            }
            if (img.contains("utm_")) {
                issues.add(issue("UTM_PARAMS", "Contains utm_ tracking params", "low"));
            }
        }

        double lat = d.getLatitude() == null ? Double.NaN : d.getLatitude().doubleValue();
        double lon = d.getLongitude() == null ? Double.NaN : d.getLongitude().doubleValue();
        if (!Double.isFinite(lat) || !Double.isFinite(lon)
                || Math.abs(lat) > 90 || Math.abs(lon) > 180
                || (Math.abs(lat) < 0.0001 && Math.abs(lon) < 0.0001)) {
            issues.add(issue("INVALID_COORDS", "Missing or invalid GPS coordinates", "high"));
        }

        String dupeKey = (d.getName() == null ? "" : d.getName().trim().toLowerCase(Locale.ROOT))
                + "|" + (d.getCountry() == null ? "" : d.getCountry().trim().toLowerCase(Locale.ROOT));
        if (dupeCounts.getOrDefault(dupeKey, 0) > 1) {
            issues.add(issue("DUPLICATE", "Duplicate (name, country) row", "high"));
        }

        String desc = d.getDescription() == null ? "" : d.getDescription().trim();
        if (desc.length() < 45) {
            issues.add(issue("LOW_DETAIL", "Short description (" + desc.length() + " chars)", "medium"));
        }

        boolean isIndia = d.getCountry() != null && d.getCountry().equalsIgnoreCase("India");
        String st = d.getStateOrRegion() == null ? "" : d.getStateOrRegion().trim();
        if (isIndia && (st.isEmpty() || st.length() <= 2)) {
            issues.add(issue("MISSING_STATE", st.isEmpty() ? "Missing state/region" : "Invalid state '" + st + "'", "medium"));
        }

        String topSeverity = issues.stream().anyMatch(i -> "high".equals(i.get("severity"))) ? "high"
                : issues.stream().anyMatch(i -> "medium".equals(i.get("severity"))) ? "medium"
                : "low";

        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", d.getId());
        row.put("name", d.getName());
        row.put("country", d.getCountry());
        row.put("stateOrRegion", d.getStateOrRegion());
        row.put("imageUrl", d.getImageUrl());
        row.put("imageStatus", imgStatus);
        row.put("severity", topSeverity);
        row.put("issues", issues);
        return row;
    }

    private Map<String, Object> timeoutHealthRow(Destination d) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("id", d.getId());
        row.put("name", d.getName());
        row.put("country", d.getCountry());
        row.put("stateOrRegion", d.getStateOrRegion());
        row.put("imageUrl", d.getImageUrl());
        row.put("imageStatus", "TIMEOUT");
        row.put("severity", "medium");
        row.put("issues", List.of(issue("BROKEN_IMAGE", "Health check timed out", "medium")));
        return row;
    }

    private Map<String, String> issue(String code, String label, String severity) {
        return Map.of("code", code, "label", label, "severity", severity);
    }

    private boolean isPublicSafeHost(String host) {
        if (host == null || host.isBlank()) return false;
        try {
            InetAddress[] addrs = InetAddress.getAllByName(host);
            if (addrs.length == 0) return false;
            for (InetAddress addr : addrs) {
                if (addr.isAnyLocalAddress() || addr.isLoopbackAddress() || addr.isLinkLocalAddress()
                        || addr.isSiteLocalAddress() || addr.isMulticastAddress()) {
                    return false;
                }
                byte[] b = addr.getAddress();
                // Block IPv4 CGNAT 100.64.0.0/10
                if (b.length == 4 && (b[0] & 0xFF) == 100 && (b[1] & 0xC0) == 64) {
                    return false;
                }
                // Block IPv6 Unique Local Address fc00::/7
                if (b.length == 16 && (b[0] & 0xFE) == 0xFC) {
                    return false;
                }
            }
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    private int probeImageUrl(String rawUrl) {
        try {
            URI uri = URI.create(rawUrl);
            for (int hop = 0; hop < 4; hop++) {
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
                String host = uri.getHost();
                if (!(scheme.equals("https") || scheme.equals("http")) || !isPublicSafeHost(host)) {
                    return -2;
                }
                HttpRequest head = HttpRequest.newBuilder(uri)
                        .timeout(Duration.ofSeconds(4))
                        .header("User-Agent", "VoyageAI-HealthCheck/1.0")
                        .method("HEAD", HttpRequest.BodyPublishers.noBody())
                        .build();
                HttpResponse<Void> resp = healthHttpClient.send(head, HttpResponse.BodyHandlers.discarding());
                int code = resp.statusCode();
                if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                    String loc = resp.headers().firstValue("Location").orElse("");
                    if (loc.isBlank()) return code;
                    uri = uri.resolve(loc);
                    continue;
                }
                if (code == 405 || code == 403) {
                    HttpRequest get = HttpRequest.newBuilder(uri)
                            .timeout(Duration.ofSeconds(4))
                            .header("User-Agent", "VoyageAI-HealthCheck/1.0")
                            .header("Range", "bytes=0-0")
                            .GET()
                            .build();
                    HttpResponse<Void> getResp = healthHttpClient.send(get, HttpResponse.BodyHandlers.discarding());
                    int getCode = getResp.statusCode();
                    if (getCode == 301 || getCode == 302 || getCode == 303 || getCode == 307 || getCode == 308) {
                        String loc = getResp.headers().firstValue("Location").orElse("");
                        if (loc.isBlank()) return getCode;
                        uri = uri.resolve(loc);
                        continue;
                    }
                    return getCode;
                }
                return code;
            }
            return 0;
        } catch (Exception ex) {
            return 0;
        }
    }

    /**
     * Fetches and saves a fresh real photo URL for a single destination.
     */
    @PostMapping("/destinations/{id}/fetch-image")
    @Transactional
    public DestinationDto fetchImageForOne(@PathVariable Long id) {
        Destination d = destinationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Destination not found with id: " + id));
        String imageUrl = destinationImageService.findImageUrl(d.getName(), d.getCountry())
                .orElseThrow(() -> new ResourceNotFoundException("No photo found for: " + d.getName()));
        d.setImageUrl(imageUrl);
        return DestinationDto.from(destinationRepository.save(d));
    }

    @PostMapping("/destinations")
    @Transactional
    public ResponseEntity<DestinationDto> createDestination(@Valid @RequestBody CreateDestinationRequest req) {
        String cleanName = req.name().trim();
        String cleanCountry = req.country().trim();
        if (destinationRepository.existsByNameIgnoreCaseAndCountryIgnoreCase(cleanName, cleanCountry)) {
            throw new ConflictException("Destination already exists: " + cleanName + ", " + cleanCountry);
        }

        Destination d = new Destination();
        d.setName(clamp(cleanName, 120));
        d.setStateOrRegion(req.stateOrRegion() != null && !req.stateOrRegion().isBlank() ? clamp(req.stateOrRegion().trim(), 120) : null);
        d.setCountry(clamp(cleanCountry, 100));
        d.setCategory(clamp(req.category().trim(), 60));
        d.setBestSeason(clamp(req.bestSeason().trim(), 60));
        d.setClimateType(req.climateType() != null && !req.climateType().isBlank() ? clamp(req.climateType().trim(), 60) : null);
        d.setDescription(req.description().trim());
        d.setAvgDailyCost(req.avgDailyCost());
        d.setIdealDurationDays(req.idealDurationDays());
        d.setLatitude(req.latitude().setScale(6, java.math.RoundingMode.HALF_UP));
        d.setLongitude(req.longitude().setScale(6, java.math.RoundingMode.HALF_UP));
        d.setRating(req.rating() != null ? req.rating() : new BigDecimal("4.50"));
        d.setPopularityScore(req.popularityScore() != null ? req.popularityScore() : new BigDecimal("75.00"));
        d.setDomestic(req.domestic() != null ? req.domestic() : cleanCountry.equalsIgnoreCase("India"));
        String safeImg = sanitizeManualImageUrl(req.imageUrl());
        if (safeImg != null) {
            d.setImageUrl(safeImg);
        } else {
            destinationImageService.findImageUrl(cleanName, cleanCountry)
                    .filter(u -> u.length() <= 500)
                    .ifPresent(d::setImageUrl);
        }
        d.setTags(req.tags() != null && !req.tags().isBlank() ? clamp(req.tags().trim(), 255) : null);

        return ResponseEntity.status(HttpStatus.CREATED).body(DestinationDto.from(destinationRepository.save(d)));
    }

    @PutMapping("/destinations/{id}")
    @Transactional
    public DestinationDto updateDestination(@PathVariable Long id, @Valid @RequestBody CreateDestinationRequest req) {
        Destination d = destinationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Destination not found with id: " + id));
        String cleanName = req.name().trim();
        String cleanCountry = req.country().trim();
        if (destinationRepository.existsByNameIgnoreCaseAndCountryIgnoreCaseAndIdNot(cleanName, cleanCountry, id)) {
            throw new ConflictException("Another destination already exists: " + cleanName + ", " + cleanCountry);
        }
        d.setName(clamp(cleanName, 120));
        d.setStateOrRegion(req.stateOrRegion() != null && !req.stateOrRegion().isBlank() ? clamp(req.stateOrRegion().trim(), 120) : null);
        d.setCountry(clamp(cleanCountry, 100));
        d.setCategory(clamp(req.category().trim(), 60));
        d.setBestSeason(clamp(req.bestSeason().trim(), 60));
        d.setClimateType(req.climateType() != null && !req.climateType().isBlank() ? clamp(req.climateType().trim(), 60) : null);
        d.setDescription(req.description().trim());
        d.setAvgDailyCost(req.avgDailyCost());
        d.setIdealDurationDays(req.idealDurationDays());
        d.setLatitude(req.latitude().setScale(6, java.math.RoundingMode.HALF_UP));
        d.setLongitude(req.longitude().setScale(6, java.math.RoundingMode.HALF_UP));
        if (req.rating() != null) d.setRating(req.rating());
        if (req.popularityScore() != null) d.setPopularityScore(req.popularityScore());
        d.setDomestic(req.domestic() != null ? req.domestic() : cleanCountry.equalsIgnoreCase("India"));
        if (req.imageUrl() != null && !req.imageUrl().isBlank()) {
            String safeImg = sanitizeManualImageUrl(req.imageUrl());
            if (safeImg != null) {
                d.setImageUrl(safeImg);
            }
        } else if (d.getImageUrl() == null || d.getImageUrl().isBlank()) {
            destinationImageService.findImageUrl(cleanName, cleanCountry)
                    .filter(u -> u.length() <= 500)
                    .ifPresent(d::setImageUrl);
        }
        d.setTags(req.tags() != null && !req.tags().isBlank() ? clamp(req.tags().trim(), 255) : null);
        return DestinationDto.from(destinationRepository.save(d));
    }

    @DeleteMapping("/destinations/{id}")
    @Transactional
    public ResponseEntity<Void> deleteDestination(@PathVariable Long id) {
        if (!destinationRepository.existsById(id)) {
            throw new ResourceNotFoundException("Destination not found with id: " + id);
        }
        destinationRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    private String sanitizeManualImageUrl(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String trimmed = stripUtmParams(raw.trim());
        if (!(trimmed.startsWith("https://") || trimmed.startsWith("http://"))) return null;
        return trimmed.length() <= 500 ? trimmed : null;
    }

    private String stripUtmParams(String url) {
        if (!url.contains("utm_")) return url;
        int qIdx = url.indexOf('?');
        if (qIdx < 0) return url;
        String base = url.substring(0, qIdx);
        String queryPart = url.substring(qIdx + 1);
        String fragment = "";
        int hashIdx = queryPart.indexOf('#');
        if (hashIdx >= 0) {
            fragment = queryPart.substring(hashIdx);
            queryPart = queryPart.substring(0, hashIdx);
        }
        StringBuilder kept = new StringBuilder();
        for (String pair : queryPart.split("&")) {
            if (pair.isEmpty()) continue;
            int eq = pair.indexOf('=');
            String key = (eq >= 0 ? pair.substring(0, eq) : pair).toLowerCase(Locale.ROOT);
            if (key.startsWith("utm_")) continue;
            if (kept.length() > 0) kept.append('&');
            kept.append(pair);
        }
        return kept.length() > 0 ? base + "?" + kept + fragment : base + fragment;
    }

    private String clamp(String value, int maxLen) {
        if (value == null) return null;
        return value.length() <= maxLen ? value : value.substring(0, maxLen).trim();
    }

    private String capitalize(String s) {
        if (s == null || s.isBlank()) return s;
        String[] words = s.split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (String w : words) {
            if (!w.isEmpty()) {
                if (sb.length() > 0) sb.append(' ');
                sb.append(Character.toUpperCase(w.charAt(0)));
                if (w.length() > 1) sb.append(w.substring(1));
            }
        }
        return sb.toString();
    }
}
