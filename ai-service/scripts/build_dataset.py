"""
Generates a reproducible benchmark tourism dataset (CSV) for Phase 6 Data Science
and Phase 7 Machine Learning. Deliberately includes realistic missing values and
duplicate rows so the Pandas cleaning pipeline can demonstrate preprocessing.

Clearly labeled as synthetic benchmark data — never represented as live bookings.
"""
from pathlib import Path
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

RNG = np.random.default_rng(42)

DESTINATIONS = [
    ("Jaipur", "Rajasthan", "India", "Heritage", "Oct-Mar", 3500, 4, 4.8, 92.5, 1, 26.9124, 75.7873),
    ("Goa", "Goa", "India", "Beach", "Nov-Feb", 4200, 4, 4.7, 95.0, 1, 15.2993, 74.1240),
    ("Manali", "Himachal Pradesh", "India", "Mountain", "Mar-Jun", 3800, 5, 4.7, 90.0, 1, 32.2396, 77.1887),
    ("Kerala Backwaters", "Kerala", "India", "Nature", "Sep-Mar", 4800, 5, 4.9, 89.0, 1, 9.4981, 76.3388),
    ("Udaipur", "Rajasthan", "India", "Heritage", "Oct-Mar", 4000, 3, 4.8, 88.5, 1, 24.5854, 73.7125),
    ("Rishikesh", "Uttarakhand", "India", "Adventure", "Sep-Apr", 2600, 3, 4.7, 86.0, 1, 30.0869, 78.2676),
    ("Ladakh", "Ladakh", "India", "Adventure", "May-Sep", 5200, 7, 4.9, 91.0, 1, 34.1526, 77.5770),
    ("Coorg", "Karnataka", "India", "Nature", "Oct-Mar", 3200, 3, 4.6, 82.0, 1, 12.3375, 75.8069),
    ("Varanasi", "Uttar Pradesh", "India", "Culture", "Oct-Mar", 2400, 3, 4.7, 87.0, 1, 25.3176, 82.9739),
    ("Andaman Islands", "Andaman & Nicobar", "India", "Beach", "Nov-May", 6000, 6, 4.8, 85.5, 1, 11.7401, 92.6586),
    ("Munnar", "Kerala", "India", "Mountain", "Sep-Mar", 3300, 3, 4.7, 84.0, 1, 10.0889, 77.0595),
    ("Darjeeling", "West Bengal", "India", "Mountain", "Mar-May", 3000, 4, 4.6, 83.0, 1, 27.0410, 88.2663),
    ("Hampi", "Karnataka", "India", "Heritage", "Oct-Feb", 2200, 3, 4.8, 81.5, 1, 15.3350, 76.4600),
    ("Ooty", "Tamil Nadu", "India", "Nature", "Oct-Jun", 2900, 3, 4.5, 80.0, 1, 11.4102, 76.6950),
    ("Mysuru", "Karnataka", "India", "Heritage", "Oct-Feb", 2500, 2, 4.6, 82.5, 1, 12.2958, 76.6394),
    ("Shimla", "Himachal Pradesh", "India", "Mountain", "Mar-Jun", 3400, 3, 4.5, 86.5, 1, 31.1048, 77.1734),
    ("Jaisalmer", "Rajasthan", "India", "Heritage", "Nov-Feb", 3200, 3, 4.7, 84.5, 1, 26.9157, 70.9083),
    ("Spiti Valley", "Himachal Pradesh", "India", "Adventure", "Jun-Sep", 4600, 7, 4.9, 80.5, 1, 32.2461, 78.0349),
    ("Shillong", "Meghalaya", "India", "Nature", "Sep-May", 3100, 4, 4.7, 79.5, 1, 25.5788, 91.8933),
    ("Pondicherry", "Puducherry", "India", "Beach", "Oct-Mar", 3000, 3, 4.5, 83.5, 1, 11.9416, 79.8083),
    ("Kyoto", "Kansai", "Japan", "Culture", "Mar-May", 14500, 6, 4.9, 96.0, 0, 35.0116, 135.7680),
    ("Swiss Alps", "Valais", "Switzerland", "Adventure", "Jun-Sep", 22000, 7, 4.9, 94.0, 0, 46.5197, 7.9821),
    ("Bali", "Bali", "Indonesia", "Beach", "Apr-Oct", 7200, 6, 4.8, 93.5, 0, -8.3405, 115.0920),
    ("Singapore", "Central", "Singapore", "Culture", "Feb-Apr", 13000, 4, 4.8, 91.5, 0, 1.3521, 103.8198),
    ("Paris", "Ile-de-France", "France", "Heritage", "Apr-Jun", 18500, 5, 4.8, 97.0, 0, 48.8566, 2.3522),
    ("Bangkok", "Central", "Thailand", "Culture", "Nov-Feb", 6200, 4, 4.6, 90.5, 0, 13.7563, 100.5018),
    ("Dubai", "Dubai", "UAE", "Adventure", "Nov-Mar", 15500, 5, 4.7, 92.0, 0, 25.2048, 55.2708),
    ("Santorini", "South Aegean", "Greece", "Beach", "May-Oct", 16500, 5, 4.8, 91.0, 0, 36.3932, 25.4615),
    ("Rome", "Lazio", "Italy", "Heritage", "Apr-Jun", 15000, 5, 4.8, 93.0, 0, 41.9028, 12.4964),
    ("Maldives", "Kaafu", "Maldives", "Beach", "Nov-Apr", 24000, 5, 4.9, 94.5, 0, 3.2028, 73.2207),
]


def build_datasets():
    # 1. Destinations table (with a few intentional missing values + duplicates)
    rows = []
    for item in DESTINATIONS:
        name, state, country, cat, season, cost, days, rating, pop, domestic, lat, lon = item
        avg_temp = float(np.round(RNG.uniform(12, 31) if cat != "Mountain" else RNG.uniform(4, 21), 1))
        rows.append({
            "destination": name,
            "state_or_region": state,
            "country": country,
            "category": cat,
            "best_season": season,
            "avg_daily_cost_inr": cost,
            "ideal_duration_days": days,
            "rating": rating,
            "popularity_score": pop,
            "is_domestic": domestic,
            "avg_temp_c": avg_temp,
            "latitude": lat,
            "longitude": lon,
        })

    dest_df = pd.DataFrame(rows)
    # Deliberate realistic data quality issues for cleaning demonstration
    dest_df.loc[[3, 14], "avg_temp_c"] = np.nan
    dest_df.loc[[7], "avg_daily_cost_inr"] = np.nan
    dest_df.loc[[11], "best_season"] = np.nan
    dest_df = pd.concat([dest_df, dest_df.iloc[[0, 5]]], ignore_index=True)  # 2 duplicate rows
    dest_df.to_csv(DATA_DIR / "tourism_destinations_raw.csv", index=False)

    # 2. Monthly tourism visits & preference records (600 rows)
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    seasons = {
        "Jan": "Winter", "Feb": "Winter", "Mar": "Summer", "Apr": "Summer",
        "May": "Summer", "Jun": "Monsoon", "Jul": "Monsoon", "Aug": "Monsoon",
        "Sep": "Monsoon", "Oct": "Winter", "Nov": "Winter", "Dec": "Winter",
    }
    cat_month_weights = {
        "Heritage": [1.3, 1.2, 0.9, 0.7, 0.5, 0.4, 0.4, 0.5, 0.7, 1.2, 1.4, 1.5],
        "Beach":    [1.4, 1.3, 1.0, 0.8, 0.6, 0.3, 0.3, 0.4, 0.6, 1.0, 1.3, 1.6],
        "Mountain": [0.7, 0.7, 1.1, 1.3, 1.6, 1.4, 0.6, 0.5, 1.0, 1.2, 0.9, 1.0],
        "Nature":   [1.2, 1.1, 1.0, 0.9, 0.8, 0.7, 0.8, 0.9, 1.1, 1.2, 1.2, 1.3],
        "Adventure":[0.8, 0.8, 1.0, 1.2, 1.4, 1.3, 1.0, 1.0, 1.1, 1.1, 0.9, 0.9],
        "Culture":  [1.2, 1.2, 1.2, 1.1, 0.9, 0.7, 0.6, 0.7, 0.9, 1.2, 1.3, 1.3],
    }

    trip_rows = []
    for i in range(600):
        d = DESTINATIONS[int(RNG.integers(0, len(DESTINATIONS)))]
        name, _, country, cat, _, cost, days, rating, _, domestic, _, _ = d
        w = np.array(cat_month_weights[cat], dtype=float)
        w = w / w.sum()
        month = str(RNG.choice(months, p=w))
        travelers = int(RNG.choice([1, 2, 2, 3, 4, 5], p=[0.18, 0.36, 0.08, 0.14, 0.16, 0.08]))
        duration = int(max(2, days + RNG.integers(-1, 3)))
        noise = RNG.uniform(0.82, 1.28)
        total_budget = round(cost * duration * travelers * noise, -2)
        user_rating = float(np.clip(np.round(rating + RNG.normal(0, 0.35), 1), 2.5, 5.0))
        trip_rows.append({
            "trip_id": f"TR-{1000 + i}",
            "user_id": f"U-{int(RNG.integers(1, 81)):03d}",
            "destination": name,
            "country": country,
            "category": cat,
            "is_domestic": domestic,
            "travel_month": month,
            "season": seasons[month],
            "num_travelers": travelers,
            "duration_days": duration,
            "total_budget_inr": total_budget,
            "user_rating": user_rating,
            "transport_mode": str(RNG.choice(["Flight", "Train", "Road Trip", "Bus"], p=[0.48 if not domestic else 0.35, 0.25 if not domestic else 0.35, 0.20, 0.07 if not domestic else 0.10])),
            "accommodation_tier": str(RNG.choice(["Budget", "Mid-Range", "Boutique", "Luxury"], p=[0.24, 0.44, 0.18, 0.14])),
        })

    trips_df = pd.DataFrame(trip_rows)
    # Deliberate missing values to demonstrate cleaning
    missing_idx = RNG.choice(len(trips_df), size=14, replace=False)
    trips_df.loc[missing_idx[:6], "user_rating"] = np.nan
    trips_df.loc[missing_idx[6:11], "total_budget_inr"] = np.nan
    trips_df.loc[missing_idx[11:], "transport_mode"] = np.nan
    trips_df = pd.concat([trips_df, trips_df.iloc[[12, 47, 108]]], ignore_index=True)  # 3 duplicates
    trips_df.to_csv(DATA_DIR / "tourism_trips_raw.csv", index=False)

    print(f"Created {DATA_DIR / 'tourism_destinations_raw.csv'} ({len(dest_df)} rows)")
    print(f"Created {DATA_DIR / 'tourism_trips_raw.csv'} ({len(trips_df)} rows)")


if __name__ == "__main__":
    build_datasets()
