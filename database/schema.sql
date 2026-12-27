-- =====================================================================
-- Smart Travel Planner (VoyageAI) - Normalized MySQL 8.0 Schema
-- Database: smart_travel_planner
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_unicode_ci
-- =====================================================================

CREATE DATABASE IF NOT EXISTS smart_travel_planner
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE smart_travel_planner;

-- 1. ROLES
CREATE TABLE IF NOT EXISTS roles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_roles_name UNIQUE (name)
) ENGINE=InnoDB;

-- 2. USERS
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(30) NULL,
  home_city VARCHAR(100) NULL,
  preferred_currency CHAR(3) NOT NULL DEFAULT 'INR',
  avatar_url VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_users_email UNIQUE (email),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  INDEX idx_users_role (role_id),
  INDEX idx_users_active (is_active)
) ENGINE=InnoDB;

-- 3. DESTINATIONS
CREATE TABLE IF NOT EXISTS destinations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  state_or_region VARCHAR(120) NULL,
  country VARCHAR(100) NOT NULL,
  category VARCHAR(60) NOT NULL,
  best_season VARCHAR(60) NOT NULL,
  climate_type VARCHAR(60) NULL,
  description TEXT NOT NULL,
  avg_daily_cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  ideal_duration_days INT UNSIGNED NOT NULL DEFAULT 3,
  latitude DECIMAL(9, 6) NOT NULL,
  longitude DECIMAL(9, 6) NOT NULL,
  rating DECIMAL(3, 2) NOT NULL DEFAULT 0.00,
  popularity_score DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  is_domestic TINYINT(1) NOT NULL DEFAULT 1,
  image_url VARCHAR(500) NULL,
  tags VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_destinations_name_country UNIQUE (name, country),
  CONSTRAINT chk_dest_cost CHECK (avg_daily_cost >= 0),
  CONSTRAINT chk_dest_days CHECK (ideal_duration_days >= 1),
  CONSTRAINT chk_dest_rating CHECK (rating >= 0 AND rating <= 5),
  CONSTRAINT chk_dest_popularity CHECK (popularity_score >= 0 AND popularity_score <= 100),
  CONSTRAINT chk_dest_lat CHECK (latitude >= -90 AND latitude <= 90),
  CONSTRAINT chk_dest_lon CHECK (longitude >= -180 AND longitude <= 180),
  INDEX idx_dest_category (category),
  INDEX idx_dest_country (country),
  INDEX idx_dest_budget (avg_daily_cost),
  INDEX idx_dest_rating (rating),
  INDEX idx_dest_popularity (popularity_score)
) ENGINE=InnoDB;

-- 4. HOTELS
CREATE TABLE IF NOT EXISTS hotels (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  destination_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  tier VARCHAR(40) NOT NULL,
  price_per_night DECIMAL(10, 2) NOT NULL,
  rating DECIMAL(3, 2) NOT NULL DEFAULT 0.00,
  address VARCHAR(255) NULL,
  amenities VARCHAR(255) NULL,
  latitude DECIMAL(9, 6) NULL,
  longitude DECIMAL(9, 6) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_hotels_dest_name UNIQUE (destination_id, name),
  CONSTRAINT fk_hotels_destination FOREIGN KEY (destination_id) REFERENCES destinations (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_hotel_price CHECK (price_per_night >= 0),
  CONSTRAINT chk_hotel_rating CHECK (rating >= 0 AND rating <= 5),
  INDEX idx_hotels_dest (destination_id),
  INDEX idx_hotels_tier_price (tier, price_per_night)
) ENGINE=InnoDB;

-- 5. RESTAURANTS
CREATE TABLE IF NOT EXISTS restaurants (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  destination_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  cuisine_type VARCHAR(80) NOT NULL,
  price_level VARCHAR(20) NOT NULL DEFAULT 'MODERATE',
  avg_cost_for_two DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  rating DECIMAL(3, 2) NOT NULL DEFAULT 0.00,
  address VARCHAR(255) NULL,
  is_vegetarian_friendly TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_restaurants_dest_name UNIQUE (destination_id, name),
  CONSTRAINT fk_restaurants_destination FOREIGN KEY (destination_id) REFERENCES destinations (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_rest_cost CHECK (avg_cost_for_two >= 0),
  CONSTRAINT chk_rest_rating CHECK (rating >= 0 AND rating <= 5),
  INDEX idx_restaurants_dest (destination_id),
  INDEX idx_restaurants_cuisine (cuisine_type)
) ENGINE=InnoDB;

-- 6. PREFERENCES
CREATE TABLE IF NOT EXISTS preferences (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  starting_location VARCHAR(120) NOT NULL,
  region_preference VARCHAR(60) NOT NULL DEFAULT 'BOTH',
  budget_amount DECIMAL(12, 2) NOT NULL,
  num_travelers INT UNSIGNED NOT NULL DEFAULT 1,
  trip_duration_days INT UNSIGNED NOT NULL DEFAULT 3,
  travel_interests VARCHAR(500) NULL,
  transport_preference VARCHAR(60) NOT NULL DEFAULT 'FLIGHT',
  accommodation_preference VARCHAR(60) NOT NULL DEFAULT 'MID_RANGE',
  preferred_season VARCHAR(60) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_preferences_user UNIQUE (user_id),
  CONSTRAINT fk_preferences_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_pref_budget CHECK (budget_amount > 0),
  CONSTRAINT chk_pref_travelers CHECK (num_travelers >= 1),
  CONSTRAINT chk_pref_days CHECK (trip_duration_days >= 1)
) ENGINE=InnoDB;

-- 7. TRIPS
CREATE TABLE IF NOT EXISTS trips (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  destination_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  starting_location VARCHAR(120) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  num_travelers INT UNSIGNED NOT NULL DEFAULT 1,
  planned_budget DECIMAL(12, 2) NOT NULL,
  estimated_distance_km DECIMAL(9, 2) NULL,
  estimated_travel_hours DECIMAL(6, 2) NULL,
  transport_mode VARCHAR(60) NULL,
  weather_summary VARCHAR(255) NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'PLANNED',
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_trips_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_trips_destination FOREIGN KEY (destination_id) REFERENCES destinations (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_trips_dates CHECK (end_date >= start_date),
  CONSTRAINT chk_trips_travelers CHECK (num_travelers >= 1),
  CONSTRAINT chk_trips_budget CHECK (planned_budget >= 0),
  INDEX idx_trips_user (user_id),
  INDEX idx_trips_dest (destination_id),
  INDEX idx_trips_status (status),
  INDEX idx_trips_dates (start_date, end_date)
) ENGINE=InnoDB;

-- 8. ITINERARY
CREATE TABLE IF NOT EXISTS itinerary (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT UNSIGNED NOT NULL,
  day_number INT UNSIGNED NOT NULL,
  time_slot VARCHAR(40) NOT NULL,
  activity_title VARCHAR(180) NOT NULL,
  activity_description TEXT NULL,
  location_name VARCHAR(150) NULL,
  estimated_cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  hotel_id BIGINT UNSIGNED NULL,
  restaurant_id BIGINT UNSIGNED NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_itinerary_trip FOREIGN KEY (trip_id) REFERENCES trips (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_itinerary_hotel FOREIGN KEY (hotel_id) REFERENCES hotels (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_itinerary_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT chk_itin_day CHECK (day_number >= 1),
  CONSTRAINT chk_itin_cost CHECK (estimated_cost >= 0),
  INDEX idx_itinerary_trip_day (trip_id, day_number, sort_order)
) ENGINE=InnoDB;

-- 9. BOOKINGS
CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  booking_type VARCHAR(40) NOT NULL,
  provider_name VARCHAR(150) NOT NULL,
  reference_code VARCHAR(80) NOT NULL,
  hotel_id BIGINT UNSIGNED NULL,
  booking_date DATE NOT NULL,
  check_in_date DATE NULL,
  check_out_date DATE NULL,
  amount DECIMAL(12, 2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_bookings_ref UNIQUE (reference_code),
  CONSTRAINT fk_bookings_trip FOREIGN KEY (trip_id) REFERENCES trips (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_bookings_hotel FOREIGN KEY (hotel_id) REFERENCES hotels (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT chk_bookings_amount CHECK (amount >= 0),
  CONSTRAINT chk_bookings_dates CHECK (check_out_date IS NULL OR check_in_date IS NULL OR check_out_date >= check_in_date),
  INDEX idx_bookings_trip (trip_id),
  INDEX idx_bookings_user (user_id),
  INDEX idx_bookings_status (status)
) ENGINE=InnoDB;

-- 10. EXPENSES
CREATE TABLE IF NOT EXISTS expenses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  trip_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  category VARCHAR(50) NOT NULL,
  description VARCHAR(255) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  expense_date DATE NOT NULL,
  payment_method VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_expenses_trip FOREIGN KEY (trip_id) REFERENCES trips (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_expenses_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_expenses_amount CHECK (amount > 0),
  INDEX idx_expenses_trip (trip_id),
  INDEX idx_expenses_category (category),
  INDEX idx_expenses_date (expense_date)
) ENGINE=InnoDB;

-- 11. REVIEWS
CREATE TABLE IF NOT EXISTS reviews (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  destination_id BIGINT UNSIGNED NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  title VARCHAR(150) NULL,
  comment TEXT NULL,
  visited_season VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_reviews_user_dest UNIQUE (user_id, destination_id),
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_reviews_destination FOREIGN KEY (destination_id) REFERENCES destinations (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_reviews_rating CHECK (rating >= 1 AND rating <= 5),
  INDEX idx_reviews_dest_rating (destination_id, rating)
) ENGINE=InnoDB;

-- 12. RECOMMENDATIONS
CREATE TABLE IF NOT EXISTS recommendations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  destination_id BIGINT UNSIGNED NOT NULL,
  model_name VARCHAR(80) NOT NULL,
  model_version VARCHAR(40) NOT NULL DEFAULT 'v1',
  suitability_score DECIMAL(5, 4) NOT NULL,
  rank_position INT UNSIGNED NULL,
  explanation TEXT NULL,
  generated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_recs_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_recs_destination FOREIGN KEY (destination_id) REFERENCES destinations (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT chk_recs_score CHECK (suitability_score >= 0 AND suitability_score <= 1),
  INDEX idx_recs_user_score (user_id, suitability_score DESC),
  INDEX idx_recs_model (model_name, model_version)
) ENGINE=InnoDB;

-- BONUS NORMALIZED TABLE: SAVED DESTINATIONS (Supports Module #18)
CREATE TABLE IF NOT EXISTS saved_destinations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  destination_id BIGINT UNSIGNED NOT NULL,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_saved_user_dest UNIQUE (user_id, destination_id),
  CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_saved_destination FOREIGN KEY (destination_id) REFERENCES destinations (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  INDEX idx_saved_user (user_id)
) ENGINE=InnoDB;
