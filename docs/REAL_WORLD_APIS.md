# How to Add Real-World All-Destination Data & Live Hotel/Flight Pricing

Your app currently includes **31+ real destinations** with GPS coordinates, **60+ reference hotels** (Budget / Mid-Range / Luxury typical INR rates), **live Open-Meteo weather**, **live OpenStreetMap worldwide search**, and **direct live-price links** to Google Hotels, Booking.com, and Google Flights.

> **Important honesty note:** Reference hotel prices in `database/seed.sql` are **estimated typical nightly ranges (INR)** — not live checkout inventory. Live prices change every minute based on dates, availability, taxes, and demand.

---

## 1. Adding Real-World Global Destinations (1,000+ Cities)

### Option A — Free Bulk Datasets (Recommended for Academic / Portfolio Projects)
- **GeoNames (`cities15000.zip`):** Free database of ~25,000+ cities worldwide with real latitude, longitude, country, and population.
- **SimpleMaps World Cities CSV:** Clean CSV ready for MySQL Workbench **Table Data Import Wizard** (`smart_travel_planner.destinations`).
- **Kaggle Tourism & Hotel Datasets:** Search Kaggle for *World Tourism Destinations* or *Indian Tourist Places* CSVs.

### Option B — Live Search (Already Built In)
Your **Maps & Weather** page already queries **OpenStreetMap Nominatim** (`/api/destinations/search-worldwide?q=`) so users can find **any city or landmark on Earth** immediately with zero manual database entry.

### Option C — Admin Form (Already Built In)
Admins can add/update/delete destinations anytime inside **`/admin`** using **Auto-fill GPS**.

---

## 2. Connecting True Real-Time Hotel & Flight Pricing APIs

To pull **live checkout hotel & flight prices** directly inside the app (beyond the built-in Google Hotels / Booking.com / Google Flights deep links), integrate one of these official APIs via environment variables in `backend/` or `ai-service/.env`:

| Provider | What It Provides | Pricing Tier | Docs |
|---|---|---|---|
| **Amadeus for Developers** | Live Hotel Offers, Flight Offers Search, City Search | Free test tier (self-service) | https://developers.amadeus.com |
| **SerpAPI (Google Hotels / Flights)** | Real-time Google Hotels & Google Flights JSON results | Free monthly starter quota | https://serpapi.com/google-hotels-api |
| **RapidAPI (Booking.com / Skyscanner)** | Live hotel availability, reviews, prices | Free limited tier | https://rapidapi.com |

**Recommended production architecture:**
1. Store provider API keys strictly in `.env` (`HOTEL_API_KEY`, `FLIGHT_API_KEY`) — never hardcode.
2. Call the pricing API from Spring Boot (or FastAPI) with short caching (15–30 minutes) so you don't burn free-tier quota.
3. Always display `"Live quote — verify final taxes & availability on booking site"` next to prices.
