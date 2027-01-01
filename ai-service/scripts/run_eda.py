"""
Phase 6 Data Science Pipeline:
- Data cleaning (whitespace, deduplication, missing-value imputation, validation)
- Descriptive statistics with Pandas & NumPy
- Destination popularity, budget, seasonal, preference, and rating analysis
- Matplotlib PNG charts saved to reports/charts/
- Structured JSON report saved to reports/analytics_summary.json
"""
from datetime import datetime, timezone
from pathlib import Path
import json
import os
import tempfile

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
REPORTS_DIR = ROOT / "reports"
CHARTS_DIR = REPORTS_DIR / "charts"
REPORTS_DIR.mkdir(parents=True, exist_ok=True)
CHARTS_DIR.mkdir(parents=True, exist_ok=True)

NAVY = "#0f1f3a"
BLUE = "#25477e"
TEAL = "#0d9488"
SKY = "#38bdf8"
AMBER = "#f59e0b"
MONTH_ORDER = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def clean_destinations(raw_df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    raw_rows = int(len(raw_df))
    missing_before = int(raw_df.isna().sum().sum())
    df = raw_df.copy()

    for col in df.select_dtypes(include=["object", "string"]).columns:
        df[col] = df[col].astype("string").str.strip()

    dupes_removed = int(df.duplicated(subset=["destination", "country"]).sum())
    df = df.drop_duplicates(subset=["destination", "country"]).reset_index(drop=True)

    # Numeric imputation using median
    for col in ["avg_daily_cost_inr", "avg_temp_c", "rating", "popularity_score"]:
        if df[col].isna().any():
            df[col] = df[col].fillna(df[col].median())

    # Categorical imputation using mode
    for col in ["best_season", "category"]:
        if df[col].isna().any():
            df[col] = df[col].fillna(df[col].mode().iloc[0])

    df["rating"] = df["rating"].clip(1.0, 5.0).round(2)
    df["popularity_score"] = df["popularity_score"].clip(0.0, 100.0).round(2)
    df["avg_daily_cost_inr"] = df["avg_daily_cost_inr"].round(2)
    df["avg_temp_c"] = df["avg_temp_c"].round(1)

    report = {
        "raw_rows": raw_rows,
        "duplicates_removed": dupes_removed,
        "missing_values_imputed": missing_before,
        "cleaned_rows": int(len(df)),
        "missing_after": int(df.isna().sum().sum()),
    }
    return df, report


def clean_trips(raw_df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    raw_rows = int(len(raw_df))
    missing_before = int(raw_df.isna().sum().sum())
    df = raw_df.copy()

    for col in df.select_dtypes(include=["object", "string"]).columns:
        df[col] = df[col].astype("string").str.strip()

    dupes_removed = int(df.duplicated(subset=["trip_id"]).sum())
    df = df.drop_duplicates(subset=["trip_id"]).reset_index(drop=True)

    for col in ["user_rating", "total_budget_inr", "duration_days", "num_travelers"]:
        if df[col].isna().any():
            df[col] = df[col].fillna(df[col].median())

    for col in ["transport_mode", "accommodation_tier"]:
        if df[col].isna().any():
            df[col] = df[col].fillna(df[col].mode().iloc[0])

    df["user_rating"] = df["user_rating"].clip(1.0, 5.0).round(2)
    df["total_budget_inr"] = df["total_budget_inr"].round(0)

    report = {
        "raw_rows": raw_rows,
        "duplicates_removed": dupes_removed,
        "missing_values_imputed": missing_before,
        "cleaned_rows": int(len(df)),
        "missing_after": int(df.isna().sum().sum()),
    }
    return df, report


def _save_fig_atomic(fig, target: Path, dpi: int = 140) -> None:
    fd, tmp_name = tempfile.mkstemp(prefix=f".{target.stem}_", suffix=target.suffix, dir=target.parent)
    os.close(fd)
    try:
        fig.savefig(tmp_name, dpi=dpi)
        os.replace(tmp_name, target)
    except Exception:
        if os.path.exists(tmp_name):
            os.remove(tmp_name)
        raise
    finally:
        plt.close(fig)


def generate_charts(dest_df: pd.DataFrame, trips_df: pd.DataFrame) -> list[str]:
    generated = []
    with plt.rc_context({"font.family": "DejaVu Sans", "axes.edgecolor": "#cbd5e1"}):
        # 1. Popularity & Avg Daily Cost by Category
        cat_stats = (
            dest_df.groupby("category")
            .agg(avg_popularity=("popularity_score", "mean"), avg_cost=("avg_daily_cost_inr", "mean"))
            .sort_values("avg_popularity", ascending=False)
        )
        fig, ax = plt.subplots(figsize=(8, 4.5))
        bars = ax.bar(cat_stats.index, cat_stats["avg_popularity"], color=NAVY, width=0.58)
        ax.set_title("Average Destination Popularity by Category", fontsize=13, fontweight="bold", color=NAVY, pad=12)
        ax.set_ylabel("Popularity Score (0–100)")
        ax.set_ylim(0, 108)
        ax.grid(axis="y", linestyle="--", alpha=0.4)
        for b in bars:
            h = b.get_height()
            ax.text(b.get_x() + b.get_width() / 2, h + 1.5, f"{h:.1f}", ha="center", fontsize=9, fontweight="bold", color=NAVY)
        fig.tight_layout()
        _save_fig_atomic(fig, CHARTS_DIR / "popularity_by_category.png", dpi=140)
        generated.append("popularity_by_category.png")

        # 2. Travel Budget Distribution (Trips)
        fig, ax = plt.subplots(figsize=(8, 4.5))
        budgets_k = trips_df["total_budget_inr"] / 1000.0
        ax.hist(budgets_k, bins=22, color=BLUE, edgecolor="white", alpha=0.92)
        median_k = float(np.median(budgets_k))
        ax.axvline(median_k, color=AMBER, linestyle="--", linewidth=2, label=f"Median: ₹{median_k:.1f}k")
        ax.set_title("Trip Total Budget Distribution (INR Thousands)", fontsize=13, fontweight="bold", color=NAVY, pad=12)
        ax.set_xlabel("Total Trip Budget (₹ Thousands)")
        ax.set_ylabel("Number of Trips")
        ax.legend()
        ax.grid(axis="y", linestyle="--", alpha=0.4)
        fig.tight_layout()
        _save_fig_atomic(fig, CHARTS_DIR / "budget_distribution.png", dpi=140)
        generated.append("budget_distribution.png")

        # 3. Seasonal Tourism Trends (Monthly Trip Volume)
        monthly = trips_df["travel_month"].value_counts().reindex(MONTH_ORDER, fill_value=0)
        fig, ax = plt.subplots(figsize=(8, 4.5))
        ax.plot(monthly.index, monthly.values, marker="o", color=TEAL, linewidth=2.5, markersize=6)
        ax.fill_between(monthly.index, monthly.values, color=TEAL, alpha=0.14)
        ax.set_title("Seasonal Tourism Volume by Month", fontsize=13, fontweight="bold", color=NAVY, pad=12)
        ax.set_ylabel("Recorded Trips")
        ax.grid(axis="y", linestyle="--", alpha=0.4)
        fig.tight_layout()
        _save_fig_atomic(fig, CHARTS_DIR / "seasonal_trends.png", dpi=140)
        generated.append("seasonal_trends.png")

        # 4. Destination Rating vs Avg Daily Cost
        fig, ax = plt.subplots(figsize=(8, 4.5))
        dom = dest_df[dest_df["is_domestic"] == 1]
        intl = dest_df[dest_df["is_domestic"] == 0]
        ax.scatter(dom["avg_daily_cost_inr"] / 1000.0, dom["rating"], s=dom["popularity_score"] * 1.4, color=TEAL, alpha=0.82, label="Domestic (India)")
        ax.scatter(intl["avg_daily_cost_inr"] / 1000.0, intl["rating"], s=intl["popularity_score"] * 1.4, color=NAVY, alpha=0.82, label="International")
        ax.set_title("Destination Rating vs. Daily Cost (Bubble = Popularity)", fontsize=13, fontweight="bold", color=NAVY, pad=12)
        ax.set_xlabel("Average Daily Cost (₹ Thousands)")
        ax.set_ylabel("Average Rating (1–5)")
        ax.legend()
        ax.grid(True, linestyle="--", alpha=0.4)
        fig.tight_layout()
        _save_fig_atomic(fig, CHARTS_DIR / "rating_vs_cost.png", dpi=140)
        generated.append("rating_vs_cost.png")

    return generated


def run_pipeline() -> dict:
    dest_raw_path = DATA_DIR / "tourism_destinations_raw.csv"
    trips_raw_path = DATA_DIR / "tourism_trips_raw.csv"
    if not dest_raw_path.exists() or not trips_raw_path.exists():
        raise FileNotFoundError("Raw CSV datasets missing. Run scripts/build_dataset.py first.")

    dest_raw = pd.read_csv(dest_raw_path)
    trips_raw = pd.read_csv(trips_raw_path)

    dest_clean, dest_quality = clean_destinations(dest_raw)
    trips_clean, trips_quality = clean_trips(trips_raw)

    dest_clean.to_csv(DATA_DIR / "tourism_destinations_cleaned.csv", index=False)
    trips_clean.to_csv(DATA_DIR / "tourism_trips_cleaned.csv", index=False)

    charts = generate_charts(dest_clean, trips_clean)

    # Category summary
    cat_df = (
        dest_clean.groupby("category")
        .agg(
            destination_count=("destination", "count"),
            avg_daily_cost_inr=("avg_daily_cost_inr", "mean"),
            avg_rating=("rating", "mean"),
            avg_popularity=("popularity_score", "mean"),
        )
        .reset_index()
        .sort_values("avg_popularity", ascending=False)
    )
    by_category = [
        {
            "category": str(r["category"]),
            "destination_count": int(r["destination_count"]),
            "avg_daily_cost_inr": round(float(r["avg_daily_cost_inr"]), 0),
            "avg_rating": round(float(r["avg_rating"]), 2),
            "avg_popularity": round(float(r["avg_popularity"]), 1),
        }
        for _, r in cat_df.iterrows()
    ]

    # Monthly trend
    monthly_counts = trips_clean["travel_month"].value_counts().reindex(MONTH_ORDER, fill_value=0)
    monthly_budget = trips_clean.groupby("travel_month")["total_budget_inr"].mean().reindex(MONTH_ORDER, fill_value=0)
    seasonal_trends = [
        {
            "month": m,
            "trips": int(monthly_counts[m]),
            "avg_budget_inr": round(float(monthly_budget[m]), 0),
        }
        for m in MONTH_ORDER
    ]

    # Budget tiers
    tier_bins = [0, 30000, 75000, 150000, float("inf")]
    tier_labels = ["Budget (<₹30k)", "Mid-Range (₹30k–75k)", "Premium (₹75k–1.5L)", "Luxury (>₹1.5L)"]
    tiers = pd.cut(trips_clean["total_budget_inr"], bins=tier_bins, labels=tier_labels).value_counts().reindex(tier_labels, fill_value=0)
    budget_tiers = [{"tier": str(k), "trips": int(v)} for k, v in tiers.items()]

    # Transport & Accommodation preferences
    transport_pref = [{"mode": str(k), "trips": int(v)} for k, v in trips_clean["transport_mode"].value_counts().items()]
    accom_pref = [{"tier": str(k), "trips": int(v)} for k, v in trips_clean["accommodation_tier"].value_counts().items()]

    # Top popular destinations
    top_dest = dest_clean.sort_values(["popularity_score", "rating"], ascending=False).head(8)
    top_destinations = [
        {
            "name": str(r["destination"]),
            "country": str(r["country"]),
            "category": str(r["category"]),
            "popularity": float(r["popularity_score"]),
            "rating": float(r["rating"]),
            "avg_daily_cost_inr": float(r["avg_daily_cost_inr"]),
        }
        for _, r in top_dest.iterrows()
    ]

    # Correlations using NumPy
    cost_pop_corr = float(np.corrcoef(dest_clean["avg_daily_cost_inr"], dest_clean["popularity_score"])[0, 1])
    cost_rat_corr = float(np.corrcoef(dest_clean["avg_daily_cost_inr"], dest_clean["rating"])[0, 1])

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "dataset_source": "benchmark_synthetic_tourism_dataset",
        "kpis": {
            "total_destinations": int(len(dest_clean)),
            "domestic_destinations": int((dest_clean["is_domestic"] == 1).sum()),
            "international_destinations": int((dest_clean["is_domestic"] == 0).sum()),
            "total_trip_records": int(len(trips_clean)),
            "avg_destination_rating": round(float(np.mean(dest_clean["rating"])), 2),
            "median_trip_budget_inr": round(float(np.median(trips_clean["total_budget_inr"])), 0),
            "mean_trip_budget_inr": round(float(np.mean(trips_clean["total_budget_inr"])), 0),
            "cost_popularity_correlation": round(cost_pop_corr, 3),
            "cost_rating_correlation": round(cost_rat_corr, 3),
        },
        "data_quality": {
            "destinations": dest_quality,
            "trips": trips_quality,
        },
        "by_category": by_category,
        "seasonal_trends": seasonal_trends,
        "budget_tiers": budget_tiers,
        "transport_preferences": transport_pref,
        "accommodation_preferences": accom_pref,
        "top_destinations": top_destinations,
        "matplotlib_charts": charts,
    }

    summary_path = REPORTS_DIR / "analytics_summary.json"
    fd, tmp_name = tempfile.mkstemp(prefix=".analytics_summary_", suffix=".json", dir=REPORTS_DIR)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(summary, f, indent=2)
        os.replace(tmp_name, summary_path)
    except Exception:
        if os.path.exists(tmp_name):
            os.remove(tmp_name)
        raise

    print("EDA pipeline complete. Saved analytics_summary.json and charts:", charts)
    return summary


if __name__ == "__main__":
    run_pipeline()
