package com.voyageai.travel.service;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Worldwide place geocoding service.
 * Uses Geoapify Geocoding API when GEOAPIFY_API_KEY / app.geoapify.api-key is configured,
 * and falls back automatically to OpenStreetMap Nominatim when blank or unavailable.
 * Uses a fast in-memory TTL cache and bounded parallel photo enrichment so searches respond quickly.
 */
@Service
public class GeocodingService {

    private static final Logger log = LoggerFactory.getLogger(GeocodingService.class);
    private static final long CACHE_TTL_MS = 15 * 60 * 1000L; // 15 minutes
    private static final int MAX_CACHE_ENTRIES = 200;

    public record PlaceResult(
            String displayName,
            String name,
            String country,
            double latitude,
            double longitude,
            String type,
            String imageUrl,
            int estimatedDailyCostInr
    ) {}

    private record CacheEntry(List<PlaceResult> results, long timestampMs) {}

    private final RestClient geoapifyClient;
    private final RestClient nominatimClient;
    private final String geoapifyApiKey;
    private final DestinationImageService imageService;
    private final Map<String, CacheEntry> searchCache = new ConcurrentHashMap<>();
    private final ExecutorService photoExecutor;

    public GeocodingService(
            @Value("${app.geoapify.api-key:}") String geoapifyApiKey,
            DestinationImageService imageService
    ) {
        this.geoapifyApiKey = geoapifyApiKey != null ? geoapifyApiKey.trim() : "";
        this.imageService = imageService;

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(4));
        factory.setReadTimeout(Duration.ofSeconds(6));

        this.geoapifyClient = RestClient.builder()
                .baseUrl("https://api.geoapify.com")
                .requestFactory(factory)
                .defaultHeader("User-Agent", "VoyageAI-SmartTravelPlanner/1.0")
                .build();

        this.nominatimClient = RestClient.builder()
                .baseUrl("https://nominatim.openstreetmap.org")
                .requestFactory(factory)
                .defaultHeader("User-Agent", "VoyageAI-SmartTravelPlanner/1.0 (student-project)")
                .build();

        AtomicInteger threadSeq = new AtomicInteger(1);
        this.photoExecutor = Executors.newFixedThreadPool(4, runnable -> {
            Thread t = new Thread(runnable, "geocoding-photo-" + threadSeq.getAndIncrement());
            t.setDaemon(true);
            return t;
        });
    }

    @PreDestroy
    public void shutdown() {
        photoExecutor.shutdownNow();
    }

    public boolean isGeoapifyConfigured() {
        return !geoapifyApiKey.isEmpty();
    }

    public List<PlaceResult> searchWorldwide(String query) {
        if (query == null || query.trim().length() < 2) {
            return List.of();
        }
        String trimmed = query.trim();
        String cacheKey = trimmed.toLowerCase(Locale.ROOT);
        long now = System.currentTimeMillis();

        CacheEntry cached = searchCache.get(cacheKey);
        if (cached != null && now - cached.timestampMs() < CACHE_TTL_MS) {
            return cached.results();
        }

        // 1. Primary: Geoapify Geocoding API (fast, accurate, high free quota)
        List<PlaceResult> rawHits = List.of();
        if (!geoapifyApiKey.isEmpty()) {
            rawHits = searchGeoapify(trimmed);
        }

        // 2. Fallback: OpenStreetMap Nominatim (free, zero key required)
        if (rawHits.isEmpty()) {
            rawHits = searchNominatim(trimmed);
        }

        if (rawHits.isEmpty()) {
            return List.of();
        }

        // Fetch real photo in parallel with a tight 2.5s cap so searches never stall for 5+ seconds
        List<CompletableFuture<PlaceResult>> futures = rawHits.stream()
                .map(p -> {
                    int dailyEst = estimateDailyCostInr(p.country(), p.name());
                    PlaceResult fallback = new PlaceResult(
                            p.displayName(),
                            p.name(),
                            p.country(),
                            p.latitude(),
                            p.longitude(),
                            p.type(),
                            null,
                            dailyEst
                    );
                    return CompletableFuture.supplyAsync(() -> {
                        String img = imageService.findImageUrl(p.name(), p.country()).orElse(null);
                        return new PlaceResult(
                                p.displayName(),
                                p.name(),
                                p.country(),
                                p.latitude(),
                                p.longitude(),
                                p.type(),
                                img,
                                dailyEst
                        );
                    }, photoExecutor).completeOnTimeout(fallback, 2500, TimeUnit.MILLISECONDS)
                            .exceptionally(ex -> fallback);
                })
                .toList();

        List<PlaceResult> enriched = futures.stream()
                .map(CompletableFuture::join)
                .toList();

        if (searchCache.size() >= MAX_CACHE_ENTRIES) {
            searchCache.entrySet().removeIf(e -> now - e.getValue().timestampMs() >= CACHE_TTL_MS);
            if (searchCache.size() >= MAX_CACHE_ENTRIES) {
                searchCache.clear();
            }
        }
        searchCache.put(cacheKey, new CacheEntry(enriched, now));
        return enriched;
    }

    private int estimateDailyCostInr(String country, String name) {
        String c = (country == null ? "" : country).toLowerCase(Locale.ROOT);
        String n = (name == null ? "" : name).toLowerCase(Locale.ROOT);
        if (c.contains("india") || c.isBlank()) {
            if (n.contains("mumbai") || n.contains("delhi") || n.contains("bengaluru") || n.contains("bangalore")
                    || n.contains("goa") || n.contains("udaipur") || n.contains("shimla") || n.contains("andaman")) {
                return 5200;
            }
            return 3500;
        }
        if (c.contains("thailand") || c.contains("vietnam") || c.contains("indonesia") || c.contains("bali")
                || c.contains("malaysia") || c.contains("sri lanka") || c.contains("nepal") || c.contains("cambodia")) {
            return 7200;
        }
        if (c.contains("united arab emirates") || c.contains("uae") || c.contains("qatar") || c.contains("saudi")
                || c.contains("oman") || c.contains("singapore")) {
            return 12500;
        }
        if (c.contains("japan") || c.contains("south korea") || c.contains("korea") || c.contains("taiwan")
                || c.contains("hong kong")) {
            return 13500;
        }
        if (c.contains("switzerland") || c.contains("norway") || c.contains("iceland") || c.contains("denmark")) {
            return 22000;
        }
        if (c.contains("united kingdom") || c.contains("france") || c.contains("italy") || c.contains("spain")
                || c.contains("germany") || c.contains("netherlands") || c.contains("greece") || c.contains("austria")
                || c.contains("portugal") || c.contains("czech") || c.contains("europe")) {
            return 16500;
        }
        if (c.contains("united states") || c.contains("usa") || c.contains("canada") || c.contains("australia")
                || c.contains("new zealand")) {
            return 18500;
        }
        if (c.contains("maldives")) {
            return 20000;
        }
        return 11000;
    }

    private List<PlaceResult> searchGeoapify(String query) {
        try {
            JsonNode root = geoapifyClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/v1/geocode/search")
                            .queryParam("text", query)
                            .queryParam("format", "json")
                            .queryParam("lang", "en")
                            .queryParam("limit", "6")
                            .queryParam("apiKey", geoapifyApiKey)
                            .build())
                    .retrieve()
                    .body(JsonNode.class);

            JsonNode resultsNode = root != null ? root.path("results") : null;
            if (resultsNode == null || !resultsNode.isArray()) {
                return List.of();
            }

            List<PlaceResult> results = new ArrayList<>();
            for (JsonNode n : resultsNode) {
                String formatted = n.path("formatted").asText("");
                String shortName = n.path("name").asText("");
                if (shortName.isBlank()) shortName = n.path("city").asText("");
                if (shortName.isBlank()) shortName = n.path("county").asText("");
                if (shortName.isBlank()) shortName = n.path("state").asText("");
                if (shortName.isBlank() && !formatted.isBlank()) shortName = formatted.split(",")[0].trim();

                String country = n.path("country").asText("");
                double lat = n.path("lat").asDouble(0.0);
                double lon = n.path("lon").asDouble(0.0);
                String type = n.path("result_type").asText("place");

                if (!formatted.isBlank() && (lat != 0.0 || lon != 0.0)) {
                    results.add(new PlaceResult(formatted, shortName, country, lat, lon, type, null, 0));
                }
            }
            return results;
        } catch (Exception ex) {
            log.warn("Geoapify geocoding failed for '{}', falling back to Nominatim: {}", query, ex.getMessage());
            return List.of();
        }
    }

    private List<PlaceResult> searchNominatim(String query) {
        try {
            JsonNode nodes = nominatimClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/search")
                            .queryParam("q", query)
                            .queryParam("format", "jsonv2")
                            .queryParam("addressdetails", "1")
                            .queryParam("limit", "6")
                            .build())
                    .retrieve()
                    .body(JsonNode.class);

            if (nodes == null || !nodes.isArray()) {
                return List.of();
            }

            List<PlaceResult> results = new ArrayList<>();
            for (JsonNode n : nodes) {
                String displayName = n.path("display_name").asText("");
                String shortName = n.path("name").asText(displayName.split(",")[0]);
                String country = n.path("address").path("country").asText("");
                double lat = n.path("lat").asDouble(0.0);
                double lon = n.path("lon").asDouble(0.0);
                String type = n.path("type").asText("place");
                if (!displayName.isBlank() && !(lat == 0.0 && lon == 0.0)) {
                    results.add(new PlaceResult(displayName, shortName, country, lat, lon, type, null, 0));
                }
            }
            return results;
        } catch (Exception ex) {
            log.warn("Nominatim geocoding failed for '{}': {}", query, ex.getMessage());
            return List.of();
        }
    }
}
