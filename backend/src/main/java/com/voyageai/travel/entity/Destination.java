package com.voyageai.travel.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "destinations")
public class Destination {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(name = "state_or_region", length = 120)
    private String stateOrRegion;

    @Column(nullable = false, length = 100)
    private String country;

    @Column(nullable = false, length = 60)
    private String category;

    @Column(name = "best_season", nullable = false, length = 60)
    private String bestSeason;

    @Column(name = "climate_type", length = 60)
    private String climateType;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(name = "avg_daily_cost", nullable = false, precision = 10, scale = 2)
    private BigDecimal avgDailyCost;

    @Column(name = "ideal_duration_days", nullable = false)
    private Integer idealDurationDays;

    @Column(nullable = false, precision = 9, scale = 6)
    private BigDecimal latitude;

    @Column(nullable = false, precision = 9, scale = 6)
    private BigDecimal longitude;

    @Column(nullable = false, precision = 3, scale = 2)
    private BigDecimal rating;

    @Column(name = "popularity_score", nullable = false, precision = 5, scale = 2)
    private BigDecimal popularityScore;

    @Column(name = "is_domestic", nullable = false)
    private Boolean domestic = true;

    @Column(name = "image_url", length = 500)
    private String imageUrl;

    @Column(length = 255)
    private String tags;

    @Column(name = "created_at", nullable = false, updatable = false, insertable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private Instant updatedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getStateOrRegion() { return stateOrRegion; }
    public void setStateOrRegion(String stateOrRegion) { this.stateOrRegion = stateOrRegion; }
    public String getCountry() { return country; }
    public void setCountry(String country) { this.country = country; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getBestSeason() { return bestSeason; }
    public void setBestSeason(String bestSeason) { this.bestSeason = bestSeason; }
    public String getClimateType() { return climateType; }
    public void setClimateType(String climateType) { this.climateType = climateType; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public BigDecimal getAvgDailyCost() { return avgDailyCost; }
    public void setAvgDailyCost(BigDecimal avgDailyCost) { this.avgDailyCost = avgDailyCost; }
    public Integer getIdealDurationDays() { return idealDurationDays; }
    public void setIdealDurationDays(Integer idealDurationDays) { this.idealDurationDays = idealDurationDays; }
    public BigDecimal getLatitude() { return latitude; }
    public void setLatitude(BigDecimal latitude) { this.latitude = latitude; }
    public BigDecimal getLongitude() { return longitude; }
    public void setLongitude(BigDecimal longitude) { this.longitude = longitude; }
    public BigDecimal getRating() { return rating; }
    public void setRating(BigDecimal rating) { this.rating = rating; }
    public BigDecimal getPopularityScore() { return popularityScore; }
    public void setPopularityScore(BigDecimal popularityScore) { this.popularityScore = popularityScore; }
    public Boolean getDomestic() { return domestic; }
    public void setDomestic(Boolean domestic) { this.domestic = domestic; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getTags() { return tags; }
    public void setTags(String tags) { this.tags = tags; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
