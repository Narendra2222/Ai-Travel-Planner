package com.voyageai.travel.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "restaurants")
public class Restaurant {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "destination_id", nullable = false)
    private Destination destination;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(name = "cuisine_type", nullable = false, length = 80)
    private String cuisineType;

    @Column(name = "price_level", nullable = false, length = 20)
    private String priceLevel = "MODERATE";

    @Column(name = "avg_cost_for_two", nullable = false, precision = 10, scale = 2)
    private BigDecimal avgCostForTwo;

    @Column(nullable = false, precision = 3, scale = 2)
    private BigDecimal rating;

    @Column(length = 255)
    private String address;

    @Column(name = "is_vegetarian_friendly", nullable = false)
    private Boolean vegetarianFriendly = true;

    @Column(name = "created_at", nullable = false, updatable = false, insertable = false)
    private Instant createdAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Destination getDestination() { return destination; }
    public void setDestination(Destination destination) { this.destination = destination; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCuisineType() { return cuisineType; }
    public void setCuisineType(String cuisineType) { this.cuisineType = cuisineType; }
    public String getPriceLevel() { return priceLevel; }
    public void setPriceLevel(String priceLevel) { this.priceLevel = priceLevel; }
    public BigDecimal getAvgCostForTwo() { return avgCostForTwo; }
    public void setAvgCostForTwo(BigDecimal avgCostForTwo) { this.avgCostForTwo = avgCostForTwo; }
    public BigDecimal getRating() { return rating; }
    public void setRating(BigDecimal rating) { this.rating = rating; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public Boolean getVegetarianFriendly() { return vegetarianFriendly; }
    public void setVegetarianFriendly(Boolean vegetarianFriendly) { this.vegetarianFriendly = vegetarianFriendly; }
    public Instant getCreatedAt() { return createdAt; }
}
