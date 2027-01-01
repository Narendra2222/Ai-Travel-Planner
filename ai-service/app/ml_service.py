from pathlib import Path
import json
from typing import List, Optional

import joblib
import numpy as np
import pandas as pd
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
MODELS_DIR = ROOT / "models"
REPORTS_DIR = ROOT / "reports"


class RecommendRequest(BaseModel):
    budget_inr: float = Field(default=40000, gt=0, le=1e9, allow_inf_nan=False)
    num_travelers: int = Field(default=2, ge=1, le=50)
    duration_days: int = Field(default=5, ge=1, le=90)
    region_preference: str = Field(default="BOTH")  # DOMESTIC, INTERNATIONAL, BOTH
    interests: List[str] = Field(default_factory=list)
    transport_mode: str = Field(default="Flight")
    accommodation_tier: str = Field(default="Mid-Range")
    season: str = Field(default="Winter")
    top_n: int = Field(default=6, ge=1, le=100)
    liked_destinations: List[str] = Field(default_factory=list)


class MLRecommendationService:
    def __init__(self):
        self.dest_df: Optional[pd.DataFrame] = None
        self.kmeans_bundle = None
        self.rf_bundle = None
        self.xgb_bundle = None
        self.cf_bundle = None
        self.metrics: Optional[dict] = None
        self.load()

    def load(self) -> bool:
        metrics_path = REPORTS_DIR / "ml_metrics.json"
        dest_path = DATA_DIR / "tourism_destinations_clustered.csv"
        rf_path = MODELS_DIR / "random_forest_rating.joblib"
        km_path = MODELS_DIR / "kmeans_destinations.joblib"
        cf_path = MODELS_DIR / "collaborative_filtering.joblib"
        xgb_path = MODELS_DIR / "xgboost_rating.joblib"

        if not (metrics_path.exists() and dest_path.exists() and rf_path.exists() and km_path.exists() and cf_path.exists()):
            self.metrics = None
            return False

        self.dest_df = pd.read_csv(dest_path)
        self.kmeans_bundle = joblib.load(km_path)
        self.rf_bundle = joblib.load(rf_path)
        self.cf_bundle = joblib.load(cf_path)
        self.xgb_bundle = joblib.load(xgb_path) if xgb_path.exists() else None
        with open(metrics_path, "r", encoding="utf-8") as f:
            self.metrics = json.load(f)
        return True

    @property
    def is_ready(self) -> bool:
        return self.metrics is not None and self.dest_df is not None

    def recommend(self, req: RecommendRequest) -> dict:
        if not self.is_ready:
            raise RuntimeError("ML models are not trained yet. Run scripts/train_ml_models.py first.")

        df = self.dest_df.copy()

        # Filter region if requested
        reg = req.region_preference.strip().upper()
        if reg == "DOMESTIC":
            df = df[df["is_domestic"] == 1]
        elif reg == "INTERNATIONAL":
            df = df[df["is_domestic"] == 0]
        if df.empty:
            df = self.dest_df.copy()

        budget_per_person_day = req.budget_inr / max(1, req.num_travelers * req.duration_days)
        norm_interests = {i.strip().lower() for i in req.interests if i.strip()}

        # Normalize transport/accommodation labels to match training categories
        transport_map = {"FLIGHT": "Flight", "TRAIN": "Train", "CAR": "Road Trip", "ROAD TRIP": "Road Trip", "BUS": "Bus", "FLEXIBLE": "Flight"}
        accom_map = {"BUDGET": "Budget", "MID_RANGE": "Mid-Range", "MID-RANGE": "Mid-Range", "BOUTIQUE": "Boutique", "LUXURY": "Luxury"}
        season_map = {"OCT-MAR": "Winter", "WINTER": "Winter", "MAR-JUN": "Summer", "SUMMER": "Summer", "JUL-SEP": "Monsoon", "MONSOON": "Monsoon", "FLEXIBLE": "Winter"}

        t_mode = transport_map.get(req.transport_mode.strip().upper(), "Flight")
        a_tier = accom_map.get(req.accommodation_tier.strip().upper(), "Mid-Range")
        season_val = season_map.get(req.season.strip().upper(), "Winter")

        # Build feature frame for batch RF & XGBoost prediction
        feature_rows = pd.DataFrame({
            "category": df["category"].astype(str),
            "season": season_val,
            "transport_mode": t_mode,
            "accommodation_tier": a_tier,
            "is_domestic": df["is_domestic"].astype(int),
            "num_travelers": req.num_travelers,
            "duration_days": req.duration_days,
            "budget_per_person_day": budget_per_person_day,
        })

        rf_preds = np.clip(self.rf_bundle["pipeline"].predict(feature_rows), 1.0, 5.0)
        xgb_preds = (
            np.clip(self.xgb_bundle["pipeline"].predict(feature_rows), 1.0, 5.0)
            if self.xgb_bundle is not None
            else rf_preds
        )

        # Collaborative filtering item similarity scores
        sim_matrix = self.cf_bundle["sim_matrix"]
        item_means = self.cf_bundle["item_means"]
        global_mean = self.cf_bundle["global_mean"]
        col_lookup = {str(c).lower(): c for c in sim_matrix.columns}
        seed_items = [col_lookup[d.strip().lower()] for d in req.liked_destinations if d and d.strip().lower() in col_lookup]

        results = []
        for idx, (_, row) in enumerate(df.iterrows()):
            name = str(row["destination"])
            est_trip_cost = float(row["avg_daily_cost_inr"]) * req.duration_days * req.num_travelers
            budget_ratio = req.budget_inr / max(1.0, est_trip_cost)
            budget_fit = float(np.clip(budget_ratio if budget_ratio <= 1.0 else max(0.55, 1.0 - (budget_ratio - 1.0) * 0.12), 0.0, 1.0))

            cat_lower = str(row["category"]).lower()
            interest_match = 1.0 if (not norm_interests or cat_lower in norm_interests) else 0.35

            if seed_items and name in sim_matrix.columns and name in sim_matrix.index:
                cf_raw = float(np.mean([sim_matrix.loc[name, s] for s in seed_items]))
                cf_score = float(np.clip(cf_raw, 0.0, 1.0))
            else:
                cf_score = float(np.clip(item_means.get(name, global_mean) / 5.0, 0.0, 1.0))

            rf_norm = float(rf_preds[idx] / 5.0)
            xgb_norm = float(xgb_preds[idx] / 5.0)
            pop_norm = float(row["popularity_score"] / 100.0)

            suitability = (
                0.24 * rf_norm
                + 0.24 * xgb_norm
                + 0.18 * cf_score
                + 0.18 * budget_fit
                + 0.10 * interest_match
                + 0.06 * pop_norm
            )
            suitability = float(np.clip(suitability, 0.0, 1.0))

            reasons = []
            if budget_ratio >= 1.0:
                reasons.append(f"Fits within your ₹{int(req.budget_inr):,} budget (est. ₹{int(round(est_trip_cost, -2)):,}).")
            else:
                reasons.append(f"Slightly above budget (est. ₹{int(round(est_trip_cost, -2)):,} vs ₹{int(req.budget_inr):,}).")
            if norm_interests and cat_lower in norm_interests:
                reasons.append(f"Matches your interest in {row['category']}.")
            reasons.append(
                f"Segmented into '{row['cluster_label']}' by K-Means; RF predicted {rf_preds[idx]:.2f}/5"
                + (f", XGBoost predicted {xgb_preds[idx]:.2f}/5." if self.xgb_bundle is not None else ".")
            )

            results.append({
                "destination": name,
                "country": str(row["country"]),
                "category": str(row["category"]),
                "best_season": str(row["best_season"]),
                "is_domestic": bool(row["is_domestic"] == 1),
                "avg_daily_cost_inr": round(float(row["avg_daily_cost_inr"]), 0),
                "estimated_total_cost_inr": round(est_trip_cost, -2),
                "rating": float(row["rating"]),
                "popularity_score": float(row["popularity_score"]),
                "cluster_label": str(row["cluster_label"]),
                "rf_predicted_rating": round(float(rf_preds[idx]), 2),
                "xgb_predicted_rating": round(float(xgb_preds[idx]), 2) if self.xgb_bundle is not None else None,
                "cf_score": round(cf_score, 3),
                "budget_fit": round(budget_fit, 3),
                "suitability_score": round(suitability, 4),
                "suitability_percent": round(suitability * 100.0, 1),
                "explanation": " ".join(reasons),
            })

        results.sort(key=lambda x: x["suitability_score"], reverse=True)
        top = results[: req.top_n]
        for rank, item in enumerate(top, start=1):
            item["rank"] = rank

        return {
            "models_used": [
                "K-Means Clustering",
                "Random Forest Regressor",
                "Item-Based Collaborative Filtering",
            ] + (["XGBoost Regressor"] if self.xgb_bundle is not None else []),
            "dataset_source": "benchmark_synthetic_tourism_dataset",
            "recommendations": top,
        }
