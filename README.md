# VoyageAI — AI Powered Personalized Smart Travel Planner

A full-stack travel planning platform integrating **Data Science**, **Machine Learning**, **Deep Learning**, and **Artificial Intelligence** across React, Spring Boot 3.3.5 (Java 21), MySQL 8.0, and Python 3.12 FastAPI.

---

## Project Structure

```text
e:\Ai-planner-travel\
├── frontend\     # React 18 + Vite 6 + Tailwind CSS + Recharts + Leaflet (port 5173)
├── backend\      # Spring Boot 3.3.5 + Java 21 + JPA + Security + JWT (port 8080)
├── ai-service\   # Python 3.12 + FastAPI + Pandas/NumPy/Matplotlib + ML + DL + LLM (port 8000)
├── database\     # Normalized MySQL 8.0 schema (13 tables), seed data, ER diagram
└── docs\         # Architecture, API reference, UML diagrams, testing log, report outline
```

---

## Quick Start (Windows 11 + VS Code)

### Prerequisites Verified
- **Java:** JDK 21 (`JAVA_HOME` pointing to JDK 21)
- **Maven:** Apache Maven 3.10.x
- **Node.js / npm:** Node 24+ / npm 11+
- **Python:** Python 3.12 (`ai-service\.venv`)
- **MySQL:** MySQL Server 8.0 (`MySQL80` running on port `3306`)

### 1. Load the MySQL Database (One-Time)
```powershell
Get-Content e:\Ai-planner-travel\database\schema.sql -Raw | mysql -u root -p
Get-Content e:\Ai-planner-travel\database\seed.sql -Raw | mysql -u root -p
```
Creates `smart_travel_planner` with 13 normalized tables, 2 roles, 15 destinations, 11 hotels, and 9 restaurants.

### 2. Start Spring Boot Backend (Terminal 1)
```powershell
cd e:\Ai-planner-travel\backend
$env:DB_USERNAME = "root"
$env:DB_PASSWORD = "<your-mysql-password>"
$env:JWT_SECRET  = "<optional-base64-32-byte-secret>"
mvn spring-boot:run
```
Runs at **http://localhost:8080** (`GET /api/health`).

### 3. Start Python AI Microservice (Terminal 2)
```powershell
cd e:\Ai-planner-travel\ai-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
Runs at **http://localhost:8000** (interactive Swagger UI: **http://localhost:8000/docs**).

*(Optional: copy `ai-service\.env.example` to `ai-service\.env` and set `LLM_PROVIDER=gemini` or `openai` + `LLM_API_KEY` to enable the live LLM travel chatbot and itinerary narrative.)*

### 4. Start React Frontend (Terminal 3)
```powershell
cd e:\Ai-planner-travel\frontend
npm run dev
```
Open **http://localhost:5173**.

---

## Feature & Status Matrix

| Domain | Module | Status |
|---|---|---|
| **Full-Stack** | React 16-page UI (editorial `Plus Jakarta Sans` + `Inter` + `Instrument Serif`), Spring Boot REST API, MySQL 13-table schema | **Live & Verified** |
| **Security** | BCrypt passwords, JWT auth, RBAC (`ROLE_USER` / `ROLE_ADMIN`), standard-user-only signup, rate-limited search & AI endpoints | **Live & Verified** |
| **Data Science** | Pandas/NumPy cleaning, EDA, atomic Matplotlib PNGs, live SQL-aggregate `/analytics` dashboard | **Live & Verified** *(EDA benchmark dataset clearly labeled; `/analytics` uses live MySQL)* |
| **Machine Learning** | K-Means, Random Forest, XGBoost, Item-Based Collaborative Filtering (`.joblib`) | **Trained & Live** |
| **Vision / Photo Finder** | Gemini Vision landmark recognition with MobileNetV2 pipeline fallback | **Live & Verified** *(Gemini Vision configured in production)* |
| **AI / LLM** | Open-canvas Gemini (`gemini-3.1-flash-lite`) travel assistant + live weather/hotel/route itinerary engine | **Live & Verified** |
| **Maps & Weather** | Leaflet markers from MySQL GPS + Geoapify/Nominatim geocoding + Haversine distance + Open-Meteo 5-day forecast | **Live & Verified** |
| **Budget & Expenses** | Interactive calculator + Recharts charts + MySQL trip expense CRUD | **Live & Verified** |

---

## Security Notes
- Never commit `.env` files, database passwords, JWT secrets, or LLM API keys.
- All user-owned resources (`preferences`, `saved_destinations`, `trips`, `itinerary`, `expenses`) validate ownership via the authenticated JWT subject.
- `/api/admin/**` requires `ROLE_ADMIN`.

## Documentation
- [Architecture, API Reference & UML](file:///e:/Ai-planner-travel/docs/ARCHITECTURE.md)
- [ER Diagram](file:///e:/Ai-planner-travel/database/ER_DIAGRAM.md)
- [Testing & Verification Report](file:///e:/Ai-planner-travel/docs/TESTING.md)
- [Final-Year Project Report & Slides Outline](file:///e:/Ai-planner-travel/docs/PROJECT_REPORT_OUTLINE.md)

---

## Live Deployment

- **Live Website:** https://voyageai-travel-planner-pi.vercel.app
- **Deployment Guide:** [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)

## Copyright & License

© 2026 **Narendra Gopavarapu** — VoyageAI. All rights reserved.

See [LICENSE](./LICENSE) for full copyright terms. Unauthorized copying, redistribution, or commercial use without written permission is prohibited.
