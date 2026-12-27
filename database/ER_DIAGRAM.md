# Database ER Diagram — `smart_travel_planner`

Normalized MySQL 8.0 relational design covering all 12 core tables plus `saved_destinations` (13 tables total).

```mermaid
erDiagram
    ROLES ||--o{ USERS : assigns
    USERS ||--o| PREFERENCES : configures
    USERS ||--o{ TRIPS : creates
    USERS ||--o{ BOOKINGS : owns
    USERS ||--o{ EXPENSES : logs
    USERS ||--o{ REVIEWS : writes
    USERS ||--o{ RECOMMENDATIONS : receives
    USERS ||--o{ SAVED_DESTINATIONS : bookmarks

    DESTINATIONS ||--o{ HOTELS : offers
    DESTINATIONS ||--o{ RESTAURANTS : features
    DESTINATIONS ||--o{ TRIPS : targets
    DESTINATIONS ||--o{ REVIEWS : receives
    DESTINATIONS ||--o{ RECOMMENDATIONS : scored_in
    DESTINATIONS ||--o{ SAVED_DESTINATIONS : saved_by

    TRIPS ||--o{ ITINERARY : schedules
    TRIPS ||--o{ BOOKINGS : includes
    TRIPS ||--o{ EXPENSES : tracks

    HOTELS ||--o{ ITINERARY : hosts
    HOTELS ||--o{ BOOKINGS : reserved_for
    RESTAURANTS ||--o{ ITINERARY : visited_in

    ROLES {
        bigint id PK
        varchar name UK
        varchar description
    }

    USERS {
        bigint id PK
        bigint role_id FK
        varchar full_name
        varchar email UK
        varchar password_hash
        char preferred_currency
        tinyint is_active
    }

    DESTINATIONS {
        bigint id PK
        varchar name
        varchar country
        varchar category
        varchar best_season
        decimal avg_daily_cost
        int ideal_duration_days
        decimal latitude
        decimal longitude
        decimal rating
        decimal popularity_score
    }

    HOTELS {
        bigint id PK
        bigint destination_id FK
        varchar name
        varchar tier
        decimal price_per_night
        decimal rating
    }

    RESTAURANTS {
        bigint id PK
        bigint destination_id FK
        varchar name
        varchar cuisine_type
        decimal avg_cost_for_two
        decimal rating
    }

    PREFERENCES {
        bigint id PK
        bigint user_id FK "UNIQUE"
        varchar starting_location
        decimal budget_amount
        int num_travelers
        int trip_duration_days
        varchar travel_interests
        varchar transport_preference
        varchar accommodation_preference
    }

    TRIPS {
        bigint id PK
        bigint user_id FK
        bigint destination_id FK
        varchar title
        date start_date
        date end_date
        decimal planned_budget
        varchar status
    }

    ITINERARY {
        bigint id PK
        bigint trip_id FK
        bigint hotel_id FK "NULL"
        bigint restaurant_id FK "NULL"
        int day_number
        varchar time_slot
        varchar activity_title
        decimal estimated_cost
    }

    BOOKINGS {
        bigint id PK
        bigint trip_id FK
        bigint user_id FK
        bigint hotel_id FK "NULL"
        varchar booking_type
        varchar reference_code UK
        decimal amount
        varchar status
    }

    EXPENSES {
        bigint id PK
        bigint trip_id FK
        bigint user_id FK
        varchar category
        decimal amount
        date expense_date
    }

    REVIEWS {
        bigint id PK
        bigint user_id FK
        bigint destination_id FK
        tinyint rating "1-5"
        text comment
    }

    RECOMMENDATIONS {
        bigint id PK
        bigint user_id FK
        bigint destination_id FK
        varchar model_name
        varchar model_version
        decimal suitability_score "0-1"
        int rank_position
    }

    SAVED_DESTINATIONS {
        bigint id PK
        bigint user_id FK
        bigint destination_id FK
        varchar notes
    }
```

## Key Design Decisions
- **InnoDB + `utf8mb4`:** Full transaction support, foreign-key enforcement, and Unicode support for international city names.
- **Data Integrity:** MySQL 8.0 `CHECK` constraints validate ratings (`1–5` / `0–5`), suitability scores (`0–1`), coordinates, positive costs/budgets, and `end_date >= start_date`.
- **Safe Security Defaults:** Passwords are stored strictly as BCrypt `password_hash` — zero hardcoded credentials in `seed.sql`.
- **Spring Data JPA Compatibility:** Snake_case columns map cleanly to Java `@Entity` classes in Phase 4 (`spring.jpa.hibernate.ddl-auto=validate` recommended once schema is loaded).
