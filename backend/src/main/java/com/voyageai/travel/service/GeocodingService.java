package com.voyageai.travel.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/**
 * Worldwide place geocoding service.
 * Uses Geoapify Geocoding API when GEOAPIFY_API_KEY / app.geoapify.api-key is configured,
 * and falls back automatically to OpenStreetMap Nominatim when blank or unavailable.
 */
@Service
public class GeocodingService {

    private static final Logger log = LoggerFactory.getLogger(GeocodingService.class);

    public record PlaceResult(
            String displayName,
            String name,
            String country,
            double latitude,
            double longitude,
            String type
    ) {}

    private final RestClient geoapifyClient;
    private final RestClient nominatimClient;
    private final String geoapifyApiKey;

    public GeocodingService(@Value("${app.geoapify.api-key:}") String geoapifyApiKey) {
        this.geoapifyApiKey = geoapifyApiKey != null ? geoapifyApiKey.trim() : "";

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));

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
    }

    public boolean isGeoapifyConfigured() {
        return !geoapifyApiKey.isEmpty();
    }

    public List<PlaceResult> searchWorldwide(String query) {
        if (query == null || query.trim().length() < 2) {
            return List.of();
        }
        String trimmed = query.trim();

        // 1. Primary: Geoapify Geocoding API (fast, accurate, high free quota)
        if (!geoapifyApiKey.isEmpty()) {
            List<PlaceResult> geoHits = searchGeoapify(trimmed);
            if (!geoHits.isEmpty()) {
                return geoHits;
            }
        }

        // 2. Fallback: OpenStreetMap Nominatim (free, zero key required)
        return searchNominatim(trimmed);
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
                    results.add(new PlaceResult(formatted, shortName, country, lat, lon, type));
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
                if (!displayName.isBlank()) {
                    results.add(new PlaceResult(displayName, shortName, country, lat, lon, type));
                }
            }
            return results;
        } catch (Exception ex) {
            log.warn("Nominatim geocoding failed for '{}': {}", query, ex.getMessage());
            return List.of();
        }
    }
}
