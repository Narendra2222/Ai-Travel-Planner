package com.voyageai.travel.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "preferences")
public class Preference {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    @Column(name = "starting_location", nullable = false, length = 120)
    private String startingLocation;

    @Column(name = "region_preference", nullable = false, length = 60)
    private String regionPreference = "BOTH";

    @Column(name = "budget_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal budgetAmount;

    @Column(name = "num_travelers", nullable = false)
    private Integer numTravelers = 1;

    @Column(name = "trip_duration_days", nullable = false)
    private Integer tripDurationDays = 3;

    @Column(name = "travel_interests", length = 500)
    private String travelInterests;

    @Column(name = "transport_preference", nullable = false, length = 60)
    private String transportPreference = "FLIGHT";

    @Column(name = "accommodation_preference", nullable = false, length = 60)
    private String accommodationPreference = "MID_RANGE";

    @Column(name = "preferred_season", length = 60)
    private String preferredSeason;

    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private Instant updatedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public String getStartingLocation() { return startingLocation; }
    public void setStartingLocation(String startingLocation) { this.startingLocation = startingLocation; }
    public String getRegionPreference() { return regionPreference; }
    public void setRegionPreference(String regionPreference) { this.regionPreference = regionPreference; }
    public BigDecimal getBudgetAmount() { return budgetAmount; }
    public void setBudgetAmount(BigDecimal budgetAmount) { this.budgetAmount = budgetAmount; }
    public Integer getNumTravelers() { return numTravelers; }
    public void setNumTravelers(Integer numTravelers) { this.numTravelers = numTravelers; }
    public Integer getTripDurationDays() { return tripDurationDays; }
    public void setTripDurationDays(Integer tripDurationDays) { this.tripDurationDays = tripDurationDays; }
    public String getTravelInterests() { return travelInterests; }
    public void setTravelInterests(String travelInterests) { this.travelInterests = travelInterests; }
    public String getTransportPreference() { return transportPreference; }
    public void setTransportPreference(String transportPreference) { this.transportPreference = transportPreference; }
    public String getAccommodationPreference() { return accommodationPreference; }
    public void setAccommodationPreference(String accommodationPreference) { this.accommodationPreference = accommodationPreference; }
    public String getPreferredSeason() { return preferredSeason; }
    public void setPreferredSeason(String preferredSeason) { this.preferredSeason = preferredSeason; }
    public Instant getUpdatedAt() { return updatedAt; }
}
