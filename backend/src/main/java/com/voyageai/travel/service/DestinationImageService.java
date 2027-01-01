package com.voyageai.travel.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Fetches real, high-resolution destination photos automatically.
 * Priority:
 *   1. Pexels API (if PEXELS_API_KEY / app.pexels.api-key is configured)
 *   2. Unsplash API (if UNSPLASH_ACCESS_KEY / app.unsplash.access-key is configured)
 *   3. Wikipedia / Wikimedia API (free, no API key required)
 */
@Service
public class DestinationImageService {

    private static final Logger log = LoggerFactory.getLogger(DestinationImageService.class);
    private static final String USER_AGENT = "VoyageAI-SmartTravelPlanner/1.0 (student-project; contact@voyageai.local)";
    private static final List<String> BAD_TOKENS = List.of(
            "flag_of", "coat_of_arms", "locator", "location_map", "blank_map",
            "district_map", "seal_of", ".svg", ".gif", ".pdf"
    );
    private static final java.util.regex.Pattern BAD_URL_PATTERN = java.util.regex.Pattern.compile(
            "(?<![a-z])(logo|icon|passport|passphoto|headshot|mugshot|selfie|"
                    + "portrait_of|secretary|commissioner|collector|ias|ips|minister|governor|"
                    + "politician|chairman|chairperson|trustee|director|mla|ceo)(?![a-z])",
            java.util.regex.Pattern.CASE_INSENSITIVE
    );
    private static final java.util.regex.Pattern PERSON_DESC_PATTERN = java.util.regex.Pattern.compile(
            "\\b(politician|officer|civil\\s+servant|bureaucrat|secretary|commissioner|"
                    + "collector|magistrate|minister|governor|president|mayor|chairman|chairperson|"
                    + "director|executive|ceo|trustee|official|diplomat|ambassador|judge|lawyer|"
                    + "police|priest|bishop|swami|guru|saint|monk|actor|actress|singer|musician|"
                    + "author|writer|journalist|scientist|professor|doctor|cricketer|footballer|"
                    + "athlete|businessman|entrepreneur|born\\s+\\d{4}|human|person|biography|"
                    + "government\\s+agency|government\\s+department|ministry|company|corporation|"
                    + "bank|university|college|hospital|electoral\\s+constituency|film|movie|song|album)\\b",
            java.util.regex.Pattern.CASE_INSENSITIVE
    );

    private final RestClient http;
    private final String pexelsKey;
    private final String unsplashKey;

    public DestinationImageService(
            @Value("${app.pexels.api-key:}") String pexelsKey,
            @Value("${app.unsplash.access-key:}") String unsplashKey
    ) {
        this.pexelsKey = pexelsKey != null ? pexelsKey.trim() : "";
        this.unsplashKey = unsplashKey != null ? unsplashKey.trim() : "";

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.http = RestClient.builder()
                .requestFactory(factory)
                .defaultHeader("User-Agent", USER_AGENT)
                .build();
    }

    public Optional<String> findImageUrl(String name, String country) {
        String cleanName = name != null ? name.trim() : "";
        String cleanCountry = country != null ? country.trim() : "";
        if (cleanName.isEmpty()) {
            return Optional.empty();
        }

        // 1. Optional Pexels (highest consistency for landscape travel photography)
        if (!pexelsKey.isEmpty()) {
            Optional<String> pexels = fetchFromPexels(cleanName, cleanCountry);
            if (pexels.isPresent()) return pexels;
        }

        // 2. Optional Unsplash
        if (!unsplashKey.isEmpty()) {
            Optional<String> unsplash = fetchFromUnsplash(cleanName, cleanCountry);
            if (unsplash.isPresent()) return unsplash;
        }

        // 3. Free default: Wikipedia / Wikimedia pageimages (zero key needed)
        Optional<String> wiki = fetchFromWikipediaSearch(cleanName, cleanCountry);
        if (wiki.isPresent()) return wiki.map(this::sanitizeImageUrl).filter(this::isUsableUrl);

        return fetchFromWikipediaSummary(cleanName).map(this::sanitizeImageUrl).filter(this::isUsableUrl);
    }

    private Optional<String> fetchFromPexels(String name, String country) {
        try {
            String query = (name + " " + country + " travel landmark").trim();
            JsonNode root = http.get()
                    .uri(uriBuilder -> uriBuilder
                            .scheme("https")
                            .host("api.pexels.com")
                            .path("/v1/search")
                            .queryParam("query", query)
                            .queryParam("per_page", "1")
                            .queryParam("orientation", "landscape")
                            .build())
                    .header("Authorization", pexelsKey)
                    .retrieve()
                    .body(JsonNode.class);
            String url = root != null ? root.path("photos").path(0).path("src").path("large").asText("") : "";
            String cleanUrl = sanitizeImageUrl(url);
        return isUsableUrl(cleanUrl) ? Optional.of(cleanUrl) : Optional.empty();
        } catch (Exception ex) {
            log.warn("Pexels photo lookup failed for '{}': {}", name, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<String> fetchFromUnsplash(String name, String country) {
        try {
            String query = (name + " " + country).trim();
            JsonNode root = http.get()
                    .uri(uriBuilder -> uriBuilder
                            .scheme("https")
                            .host("api.unsplash.com")
                            .path("/search/photos")
                            .queryParam("query", query)
                            .queryParam("per_page", "1")
                            .queryParam("orientation", "landscape")
                            .build())
                    .header("Authorization", "Client-ID " + unsplashKey)
                    .retrieve()
                    .body(JsonNode.class);
            String url = root != null ? root.path("results").path(0).path("urls").path("regular").asText("") : "";
            String cleanUrl = sanitizeImageUrl(url);
        return isUsableUrl(cleanUrl) ? Optional.of(cleanUrl) : Optional.empty();
        } catch (Exception ex) {
            log.warn("Unsplash photo lookup failed for '{}': {}", name, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<String> fetchFromWikipediaSearch(String name, String country) {
        try {
            String query = (name + (country.isEmpty() || country.equalsIgnoreCase("International") ? "" : " " + country)).trim();
            JsonNode root = http.get()
                    .uri(uriBuilder -> uriBuilder
                            .scheme("https")
                            .host("en.wikipedia.org")
                            .path("/w/api.php")
                            .queryParam("action", "query")
                            .queryParam("generator", "search")
                            .queryParam("gsrsearch", query)
                            .queryParam("gsrlimit", "8")
                            .queryParam("prop", "coordinates|pageimages|description|pageprops")
                            .queryParam("colimit", "max")
                            .queryParam("piprop", "thumbnail")
                            .queryParam("pithumbsize", "1200")
                            .queryParam("format", "json")
                            .build())
                    .retrieve()
                    .body(JsonNode.class);

            JsonNode pages = root != null ? root.path("query").path("pages") : null;
            if (pages == null || !pages.isObject()) {
                return Optional.empty();
            }

            // Pick the highest-scoring landscape geographic landmark (skip people/officers/passphotos)
            String targetLower = name.trim().toLowerCase(Locale.ROOT);
            int bestScore = Integer.MIN_VALUE;
            String bestUrl = null;
            Iterator<JsonNode> it = pages.elements();
            while (it.hasNext()) {
                JsonNode page = it.next();
                if (page.path("pageprops").has("disambiguation")) continue;
                String title = page.path("title").asText("").trim();
                String desc = page.path("description").asText("").trim();
                if (PERSON_DESC_PATTERN.matcher(desc).find()) continue;
                boolean hasCoords = page.path("coordinates").isArray() && !page.path("coordinates").isEmpty();
                if (!hasCoords && !title.toLowerCase(Locale.ROOT).equals(targetLower)) continue;
                int idx = page.path("index").asInt(999);
                String thumb = page.path("thumbnail").path("source").asText("");
                int w = page.path("thumbnail").path("width").asInt(0);
                int h = page.path("thumbnail").path("height").asInt(0);
                if (!isUsableUrl(thumb) || w < 420 || h < 260) continue;
                double ratio = (double) w / Math.max(1, h);
                if (ratio < 0.72 || ratio > 2.65) continue;
                if (h > w * 1.05 && w < 460) continue;
                int score = (ratio >= 1.1 ? 20 : (ratio >= 0.95 ? 8 : 0)) + (hasCoords ? 10 : 0) - idx * 3;
                if (score > bestScore) {
                    bestScore = score;
                    bestUrl = thumb;
                }
            }
            return Optional.ofNullable(bestUrl);
        } catch (Exception ex) {
            log.warn("Wikipedia search photo lookup failed for '{}': {}", name, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<String> fetchFromWikipediaSummary(String name) {
        try {
            String slug = name.replace(' ', '_');
            JsonNode root = http.get()
                    .uri("https://en.wikipedia.org/api/rest_v1/page/summary/{title}", slug)
                    .retrieve()
                    .body(JsonNode.class);
            if (root == null || "disambiguation".equalsIgnoreCase(root.path("type").asText(""))) {
                return Optional.empty();
            }
            String desc = root.path("description").asText("");
            if (PERSON_DESC_PATTERN.matcher(desc).find()) {
                return Optional.empty();
            }
            String thumb = root.path("thumbnail").path("source").asText("");
            String orig = root.path("originalimage").path("source").asText("");
            int ow = root.path("originalimage").path("width").asInt(0);
            int oh = root.path("originalimage").path("height").asInt(0);
            if (isUsableUrl(orig) && ow >= 420 && oh >= 260 && (double) ow / Math.max(1, oh) >= 0.72) {
                return Optional.of(orig);
            }
            if (isUsableUrl(thumb)) {
                int tw = root.path("thumbnail").path("width").asInt(0);
                int th = root.path("thumbnail").path("height").asInt(0);
                if (tw == 0 || th == 0 || (double) tw / Math.max(1, th) >= 0.72) {
                    return Optional.of(thumb);
                }
            }
            return Optional.empty();
        } catch (Exception ex) {
            log.warn("Wikipedia summary photo lookup failed for '{}': {}", name, ex.getMessage());
            return Optional.empty();
        }
    }

    private String sanitizeImageUrl(String url) {
        if (url == null) return null;
        String trimmed = url.trim();
        if (trimmed.contains("utm_")) {
            int qIdx = trimmed.indexOf('?');
            if (qIdx >= 0) {
                String base = trimmed.substring(0, qIdx);
                String queryPart = trimmed.substring(qIdx + 1);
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
                trimmed = kept.length() > 0 ? base + "?" + kept + fragment : base + fragment;
            }
        }
        return trimmed.length() <= 500 ? trimmed : null;
    }

    private boolean isUsableUrl(String url) {
        if (url == null || url.isBlank() || url.length() > 500 || !(url.startsWith("https://") || url.startsWith("http://"))) {
            return false;
        }
        String lower = url.toLowerCase(Locale.ROOT);
        for (String bad : BAD_TOKENS) {
            if (lower.contains(bad)) {
                return false;
            }
        }
        return !BAD_URL_PATTERN.matcher(lower).find();
    }
}
