# System Architecture, UML & API Documentation

## 1. High-Level Architecture

```mermaid
flowchart LR
    B["Browser (Desktop / Tablet / Mobile)"] --> FE["React 18 + Vite + Tailwind\nPort 5173"]
    FE -->|"REST + JWT Bearer"| BE["Spring Boot 3.3.5 (Java 21)\nPort 8080"]
    FE -->|"REST (Data/ML/DL/AI)"| AI["Python 3.12 FastAPI\nPort 8000"]
    BE -->|"Spring Data JPA"| DB[("MySQL 8.0\nsmart_travel_planner\nPort 3306")]
    AI --> DS["Data Science\nPandas · NumPy · Matplotlib"]
    AI --> ML["Machine Learning\nK-Means · RF · XGBoost · CF"]
    AI --> DL["Deep Learning\nCNN / MobileNetV2 (Keras)"]
    AI --> LLM["LLM API (Env Configured)\nGemini / OpenAI"]
    AI --> WX["Open-Meteo Weather API"]
    FE --> MAP["OpenStreetMap / Leaflet"]
```

## 2. Sequence Diagram — Generate & Save Smart Itinerary

```mermaid
sequenceDiagram
    actor User
    participant React as React Frontend (5173)
    participant FastAPI as FastAPI AI Service (8000)
    participant Spring as Spring Boot API (8080)
    participant MySQL as MySQL 8.0 (3306)

    User->>React: Fill trip budget, dates, interests
    React->>FastAPI: POST /api/ai/itinerary
    FastAPI->>FastAPI: Run ML ranking (RF + XGB + CF + K-Means)
    FastAPI->>FastAPI: Fetch Open-Meteo weather + budget split
    opt LLM_API_KEY configured
        FastAPI->>FastAPI: Call Gemini / OpenAI for travel brief
    end
    FastAPI-->>React: Ranked destination + day-wise plan
    User->>React: Click "Save Trip to MySQL"
    React->>Spring: POST /api/trips (Authorization: Bearer JWT)
    Spring->>Spring: Validate JWT + input constraints
    Spring->>MySQL: Transactionally insert trips + itinerary
    MySQL-->>Spring: Saved IDs
    Spring-->>React: 201 Created (TripResponse)
```

## 3. Core Backend Class Diagram

```mermaid
classDiagram
    class User {
        +Long id
        +String fullName
        +String email
        +String passwordHash
        +Role role
    }
    class Role {
        +Long id
        +String name
    }
    class Destination {
        +Long id
        +String name
        +String country
        +String category
        +BigDecimal avgDailyCost
        +BigDecimal latitude
        +BigDecimal longitude
    }
    class Trip {
        +Long id
        +LocalDate startDate
        +LocalDate endDate
        +BigDecimal plannedBudget
        +String status
    }
    class ItineraryItem {
        +Long id
        +Integer dayNumber
        +String timeSlot
        +String activityTitle
        +BigDecimal estimatedCost
    }
    class Expense {
        +Long id
        +String category
        +BigDecimal amount
        +LocalDate expenseDate
    }

    User "many" --> "1" Role
    User "1" --> "many" Trip
    Trip "many" --> "1" Destination
    Trip "1" --> "many" ItineraryItem
    Trip "1" --> "many" Expense
```

## 4. Complete REST API Reference

### Spring Boot Backend (`http://localhost:8080`)

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/health` | Public | Backend health & active phase |
| `POST` | `/api/auth/register` | Public | Create user (`ROLE_USER`, BCrypt), return JWT |
| `POST` | `/api/auth/login` | Public | Verify credentials, return JWT |
| `GET` | `/api/destinations?q=&category=` | Public | Search & filter destinations |
| `GET` | `/api/destinations/categories` | Public | Distinct categories |
| `GET` | `/api/destinations/{id}` | Public | Destination details |
| `GET` | `/api/destinations/{id}/hotels` | Public | Hotels for destination |
| `GET` | `/api/destinations/{id}/restaurants` | Public | Restaurants for destination |
| `GET` | `/api/users/me` | JWT | Current authenticated user profile |
| `GET / PUT` | `/api/preferences` | JWT | Load / upsert user travel preferences |
| `GET / POST / DELETE` | `/api/saved-destinations[/{id}]` | JWT | Bookmark destinations |
| `GET / POST / DELETE` | `/api/trips[/{tripId}]` | JWT | Manage trips & transactional itinerary items |
| `GET / POST / DELETE` | `/api/trips/{tripId}/expenses[/{expenseId}]` | JWT | Log & track trip expenses |
| `GET` | `/api/admin/overview` | `ROLE_ADMIN` | Aggregate table counts |

### Python FastAPI AI Microservice (`http://localhost:8000`)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Service & per-module readiness flags |
| `GET` | `/api/analytics/summary` | Pandas/NumPy EDA KPIs & series |
| `GET` | `/api/analytics/charts/{name}` | Generated Matplotlib PNG plot (whitelisted) |
| `POST` | `/api/analytics/refresh` | Re-run EDA cleaning & chart generation |
| `GET` | `/api/ml/metrics` | Real evaluation metrics for all 4 ML models |
| `POST` | `/api/ml/recommend` | Ensemble destination rankings + explanations |
| `GET` | `/api/dl/status` | Honest `TRAINED` vs `NOT_TRAINED` MobileNetV2 status |
| `POST` | `/api/dl/predict` | Image upload inference (`503` while untrained) |
| `GET` | `/api/ai/status` | Honest LLM configuration status |
| `POST` | `/api/ai/chat` | Configured Gemini/OpenAI chatbot (`503` if unconfigured) |
| `POST` | `/api/ai/itinerary` | ML + budget + Open-Meteo + optional LLM itinerary |
