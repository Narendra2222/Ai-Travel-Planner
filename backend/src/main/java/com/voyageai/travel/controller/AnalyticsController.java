package com.voyageai.travel.controller;

import com.voyageai.travel.entity.Destination;
import com.voyageai.travel.entity.Expense;
import com.voyageai.travel.entity.Trip;
import com.voyageai.travel.repository.*;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Serves real-time aggregate travel insights directly from MySQL
 * (no personal user data exposed).
 */
@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {

    private static final List<String> MONTHS = List.of(
            "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    );

    private final DestinationRepository destinationRepository;
    private final TripRepository tripRepository;
    private final ExpenseRepository expenseRepository;
    private final SavedDestinationRepository savedDestinationRepository;

    public AnalyticsController(
            DestinationRepository destinationRepository,
            TripRepository tripRepository,
            ExpenseRepository expenseRepository,
            SavedDestinationRepository savedDestinationRepository
    ) {
        this.destinationRepository = destinationRepository;
        this.tripRepository = tripRepository;
        this.expenseRepository = expenseRepository;
        this.savedDestinationRepository = savedDestinationRepository;
    }

    @GetMapping("/live")
    public Map<String, Object> liveInsights() {
        List<Destination> dests = destinationRepository.findAll();
        List<Trip> trips = tripRepository.findAll();
        List<Expense> expenses = expenseRepository.findAll();
        long savedCount = savedDestinationRepository.count();

        long domesticCount = dests.stream().filter(d -> Boolean.TRUE.equals(d.getDomestic())).count();
        long intlCount = dests.size() - domesticCount;

        double avgRating = dests.isEmpty() ? 0.0
                : dests.stream().mapToDouble(d -> d.getRating().doubleValue()).average().orElse(0.0);

        List<Double> dailyCosts = dests.stream()
                .map(d -> d.getAvgDailyCost().doubleValue())
                .sorted()
                .toList();
        double medianDailyCost = dailyCosts.isEmpty() ? 0.0
                : (dailyCosts.size() % 2 == 1
                ? dailyCosts.get(dailyCosts.size() / 2)
                : (dailyCosts.get(dailyCosts.size() / 2 - 1) + dailyCosts.get(dailyCosts.size() / 2)) / 2.0);

        double totalLoggedExpenses = expenses.stream().mapToDouble(e -> e.getAmount().doubleValue()).sum();
        double avgPlannedBudget = trips.isEmpty() ? 0.0
                : trips.stream().mapToDouble(t -> t.getPlannedBudget().doubleValue()).average().orElse(0.0);

        Map<String, Object> kpis = new LinkedHashMap<>();
        kpis.put("total_destinations", dests.size());
        kpis.put("domestic_destinations", domesticCount);
        kpis.put("international_destinations", intlCount);
        kpis.put("total_trips", trips.size());
        kpis.put("saved_bookmarks", savedCount);
        kpis.put("avg_rating", round2(avgRating));
        kpis.put("median_daily_cost_inr", Math.round(medianDailyCost));
        kpis.put("avg_planned_budget_inr", Math.round(avgPlannedBudget));
        kpis.put("total_expenses_inr", Math.round(totalLoggedExpenses));

        // Category stats
        Map<String, List<Destination>> groupedCat = dests.stream()
                .collect(Collectors.groupingBy(Destination::getCategory));
        List<Map<String, Object>> byCategory = groupedCat.entrySet().stream()
                .map(entry -> {
                    List<Destination> list = entry.getValue();
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("category", entry.getKey());
                    row.put("destination_count", list.size());
                    row.put("avg_daily_cost_inr", Math.round(list.stream().mapToDouble(d -> d.getAvgDailyCost().doubleValue()).average().orElse(0)));
                    row.put("avg_rating", round2(list.stream().mapToDouble(d -> d.getRating().doubleValue()).average().orElse(0)));
                    row.put("avg_popularity", round1(list.stream().mapToDouble(d -> d.getPopularityScore().doubleValue()).average().orElse(0)));
                    return row;
                })
                .sorted((a, b) -> Double.compare((double) b.get("avg_popularity"), (double) a.get("avg_popularity")))
                .toList();

        // Destination budget tiers
        long tierBudget = dests.stream().filter(d -> d.getAvgDailyCost().doubleValue() < 3500).count();
        long tierMid = dests.stream().filter(d -> d.getAvgDailyCost().doubleValue() >= 3500 && d.getAvgDailyCost().doubleValue() < 7500).count();
        long tierPremium = dests.stream().filter(d -> d.getAvgDailyCost().doubleValue() >= 7500 && d.getAvgDailyCost().doubleValue() < 16000).count();
        long tierLuxury = dests.stream().filter(d -> d.getAvgDailyCost().doubleValue() >= 16000).count();
        List<Map<String, Object>> budgetTiers = List.of(
                Map.of("tier", "Budget (<₹3.5k/day)", "count", tierBudget),
                Map.of("tier", "Mid-Range (₹3.5k–7.5k)", "count", tierMid),
                Map.of("tier", "Premium (₹7.5k–16k)", "count", tierPremium),
                Map.of("tier", "Luxury (>₹16k/day)", "count", tierLuxury)
        );

        // Monthly trips trend (live from trips table)
        int[] monthlyTrips = new int[12];
        for (Trip t : trips) {
            if (t.getStartDate() != null) {
                int m = t.getStartDate().getMonthValue() - 1;
                if (m >= 0 && m < 12) monthlyTrips[m]++;
            }
        }
        // Also count best-season destination coverage per month
        int[] seasonCoverage = computeSeasonCoverage(dests);
        List<Map<String, Object>> seasonalTrends = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("month", MONTHS.get(i));
            m.put("trips", monthlyTrips[i]);
            m.put("recommended_places", seasonCoverage[i]);
            seasonalTrends.add(m);
        }

        // Expense breakdown (live from expenses table)
        Map<String, Double> expSums = expenses.stream().collect(
                Collectors.groupingBy(Expense::getCategory, Collectors.summingDouble(e -> e.getAmount().doubleValue()))
        );
        List<Map<String, Object>> expenseBreakdown = expSums.entrySet().stream()
                .map(e -> Map.<String, Object>of("category", e.getKey(), "amount", Math.round(e.getValue())))
                .sorted((a, b) -> Long.compare((long) b.get("amount"), (long) a.get("amount")))
                .toList();

        // Top destinations
        List<Map<String, Object>> topDestinations = dests.stream()
                .sorted(Comparator.comparing(Destination::getPopularityScore).reversed()
                        .thenComparing(Destination::getRating, Comparator.reverseOrder()))
                .limit(10)
                .map(d -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("id", d.getId());
                    row.put("name", d.getName());
                    row.put("country", d.getCountry());
                    row.put("category", d.getCategory());
                    row.put("best_season", d.getBestSeason());
                    row.put("popularity", d.getPopularityScore().doubleValue());
                    row.put("rating", d.getRating().doubleValue());
                    row.put("avg_daily_cost_inr", d.getAvgDailyCost().doubleValue());
                    return row;
                })
                .toList();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("generated_at", Instant.now().toString());
        response.put("data_source", "live_mysql");
        response.put("kpis", kpis);
        response.put("by_category", byCategory);
        response.put("budget_tiers", budgetTiers);
        response.put("seasonal_trends", seasonalTrends);
        response.put("expense_breakdown", expenseBreakdown);
        response.put("top_destinations", topDestinations);
        return response;
    }

    private int[] computeSeasonCoverage(List<Destination> dests) {
        int[] counts = new int[12];
        for (Destination d : dests) {
            String s = d.getBestSeason();
            if (s == null || !s.contains("-")) continue;
            String[] parts = s.split("-");
            if (parts.length < 2) continue;
            int start = monthIndex(parts[0].trim());
            int end = monthIndex(parts[1].trim());
            if (start < 0 || end < 0) continue;
            int idx = start;
            for (int guard = 0; guard < 12; guard++) {
                counts[idx]++;
                if (idx == end) break;
                idx = (idx + 1) % 12;
            }
        }
        return counts;
    }

    private int monthIndex(String abbr) {
        String norm = abbr.length() >= 3 ? abbr.substring(0, 3) : abbr;
        for (int i = 0; i < MONTHS.size(); i++) {
            if (MONTHS.get(i).equalsIgnoreCase(norm)) return i;
        }
        return -1;
    }

    private double round1(double v) {
        return BigDecimal.valueOf(v).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private double round2(double v) {
        return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }
}
