"""
Phase 7 Machine Learning Training Pipeline:
Trains and evaluates four real ML models on the cleaned tourism datasets:
  1. K-Means Clustering (destination segmentation + silhouette score)
  2. Random Forest Regressor (predicts traveler rating)
  3. XGBoost Regressor (predicts traveler rating, compared vs Random Forest)
  4. Item-Based Collaborative Filtering (cosine similarity on user-destination rating matrix)

Saves trained artifacts (.joblib) to ai-service/models/ and real evaluation
metrics to ai-service/reports/ml_metrics.json.
"""
from datetime import datetime, timezone
from pathlib import Path
import json

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score, silhouette_score
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

try:
    from xgboost import XGBRegressor
    HAS_XGBOOST = True
except ImportError:
    HAS_XGBOOST = False

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
MODELS_DIR = ROOT / "models"
REPORTS_DIR = ROOT / "reports"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
REPORTS_DIR.mkdir(parents=True, exist_ok=True)


def label_cluster(row: pd.Series) -> str:
    cost = row["avg_daily_cost_inr"]
    domestic = row["is_domestic"]
    if cost < 3800:
        return "Value Domestic Escapes" if domestic >= 0.5 else "Budget International"
    if cost < 9000:
        return "Popular Mid-Range Trips" if domestic >= 0.5 else "Regional Getaways"
    if cost < 17000:
        return "Premium Global Destinations"
    return "Luxury Signature Retreats"


def train_kmeans(dest_df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    features = [
        "avg_daily_cost_inr",
        "ideal_duration_days",
        "rating",
        "popularity_score",
        "avg_temp_c",
        "is_domestic",
    ]
    X = dest_df[features].astype(float)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Pick best k in {3, 4, 5} by silhouette score
    best_k, best_score, best_model = 4, -1.0, None
    for k in (3, 4, 5):
        km = KMeans(n_clusters=k, random_state=42, n_init=20)
        labels = km.fit_predict(X_scaled)
        score = float(silhouette_score(X_scaled, labels))
        if score > best_score:
            best_k, best_score, best_model = k, score, km

    dest_out = dest_df.copy()
    dest_out["cluster_id"] = best_model.predict(X_scaled)

    # Create human-readable cluster labels from centroids
    centroid_means = dest_out.groupby("cluster_id")[["avg_daily_cost_inr", "is_domestic", "rating"]].mean()
    cluster_names = {int(cid): label_cluster(row) for cid, row in centroid_means.iterrows()}
    dest_out["cluster_label"] = dest_out["cluster_id"].map(cluster_names)

    # Ensure unique cluster labels if two share a name
    seen = {}
    unique_names = {}
    for cid, cname in cluster_names.items():
        if cname in seen:
            unique_names[cid] = f"{cname} ({cid + 1})"
        else:
            seen[cname] = True
            unique_names[cid] = cname
    dest_out["cluster_label"] = dest_out["cluster_id"].map(unique_names)

    joblib.dump(
        {"model": best_model, "scaler": scaler, "features": features, "cluster_names": unique_names},
        MODELS_DIR / "kmeans_destinations.joblib",
    )

    cluster_sizes = {unique_names[int(k)]: int(v) for k, v in dest_out["cluster_id"].value_counts().items()}
    metrics = {
        "algorithm": "K-Means Clustering (StandardScaler)",
        "optimal_k": int(best_k),
        "silhouette_score": round(best_score, 4),
        "cluster_sizes": cluster_sizes,
        "artifact": "models/kmeans_destinations.joblib",
    }
    return dest_out, metrics


def build_feature_preprocessor(cat_cols, num_cols):
    return ColumnTransformer(
        transformers=[
            ("cat", OneHotEncoder(handle_unknown="ignore"), cat_cols),
            ("num", StandardScaler(), num_cols),
        ]
    )


def train_regressors(trips_df: pd.DataFrame) -> dict:
    df = trips_df.copy()
    df["budget_per_person_day"] = df["total_budget_inr"] / (df["num_travelers"] * df["duration_days"]).clip(lower=1)

    cat_cols = ["category", "season", "transport_mode", "accommodation_tier"]
    num_cols = ["is_domestic", "num_travelers", "duration_days", "budget_per_person_day"]
    target_col = "user_rating"

    X = df[cat_cols + num_cols]
    y = df[target_col].astype(float)

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    # 1. Random Forest Regressor
    rf_pipe = Pipeline([
        ("prep", build_feature_preprocessor(cat_cols, num_cols)),
        ("model", RandomForestRegressor(n_estimators=200, max_depth=10, random_state=42, n_jobs=-1)),
    ])
    rf_pipe.fit(X_train, y_train)
    rf_pred = rf_pipe.predict(X_test)
    rf_metrics = {
        "algorithm": "Random Forest Regressor",
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "mae": round(float(mean_absolute_error(y_test, rf_pred)), 4),
        "rmse": round(float(np.sqrt(mean_squared_error(y_test, rf_pred))), 4),
        "r2": round(float(r2_score(y_test, rf_pred)), 4),
        "artifact": "models/random_forest_rating.joblib",
    }
    joblib.dump(
        {"pipeline": rf_pipe, "cat_cols": cat_cols, "num_cols": num_cols},
        MODELS_DIR / "random_forest_rating.joblib",
    )

    # 2. XGBoost Regressor
    xgb_metrics = None
    if HAS_XGBOOST:
        xgb_pipe = Pipeline([
            ("prep", build_feature_preprocessor(cat_cols, num_cols)),
            ("model", XGBRegressor(
                n_estimators=180,
                max_depth=4,
                learning_rate=0.06,
                subsample=0.85,
                colsample_bytree=0.85,
                random_state=42,
                objective="reg:squarederror",
                n_jobs=1,
            )),
        ])
        xgb_pipe.fit(X_train, y_train)
        xgb_pred = xgb_pipe.predict(X_test)
        xgb_metrics = {
            "algorithm": "XGBoost Regressor",
            "train_rows": int(len(X_train)),
            "test_rows": int(len(X_test)),
            "mae": round(float(mean_absolute_error(y_test, xgb_pred)), 4),
            "rmse": round(float(np.sqrt(mean_squared_error(y_test, xgb_pred))), 4),
            "r2": round(float(r2_score(y_test, xgb_pred)), 4),
            "artifact": "models/xgboost_rating.joblib",
        }
        joblib.dump(
            {"pipeline": xgb_pipe, "cat_cols": cat_cols, "num_cols": num_cols},
            MODELS_DIR / "xgboost_rating.joblib",
        )

    return {"random_forest": rf_metrics, "xgboost": xgb_metrics}


def train_collaborative_filtering(trips_df: pd.DataFrame) -> dict:
    # Build train/test split to measure real rating-prediction RMSE
    train_df, test_df = train_test_split(trips_df, test_size=0.2, random_state=42)

    # Mean-centered item-based cosine similarity on full matrix for serving
    full_mat = trips_df.pivot_table(
        index="user_id", columns="destination", values="user_rating", aggfunc="mean"
    )
    global_mean = float(trips_df["user_rating"].mean())
    item_means = full_mat.mean(axis=0).fillna(global_mean)
    filled = full_mat.fillna(0.0)
    sim_matrix = pd.DataFrame(
        cosine_similarity(filled.T),
        index=full_mat.columns,
        columns=full_mat.columns,
    )

    # Evaluate on held-out test interactions using training matrix
    tr_mat = train_df.pivot_table(index="user_id", columns="destination", values="user_rating", aggfunc="mean")
    tr_global = float(train_df["user_rating"].mean())
    tr_filled = tr_mat.fillna(0.0)
    tr_sim = pd.DataFrame(
        cosine_similarity(tr_filled.T),
        index=tr_mat.columns,
        columns=tr_mat.columns,
    )

    preds, actuals = [], []
    for _, row in test_df.iterrows():
        u, d, actual = row["user_id"], row["destination"], float(row["user_rating"])
        if u in tr_mat.index and d in tr_sim.columns:
            user_ratings = tr_mat.loc[u].dropna()
            sims = tr_sim.loc[d, user_ratings.index]
            denom = float(np.abs(sims).sum())
            if denom > 1e-6:
                pred = float(np.dot(sims, user_ratings) / denom)
            else:
                pred = tr_global
        else:
            pred = tr_global
        preds.append(float(np.clip(pred, 1.0, 5.0)))
        actuals.append(actual)

    rmse = float(np.sqrt(mean_squared_error(actuals, preds)))
    mae = float(mean_absolute_error(actuals, preds))
    sparsity = float(1.0 - (full_mat.notna().sum().sum() / (full_mat.shape[0] * full_mat.shape[1])))

    joblib.dump(
        {
            "sim_matrix": sim_matrix,
            "item_means": item_means.to_dict(),
            "global_mean": global_mean,
            "user_count": int(full_mat.shape[0]),
            "item_count": int(full_mat.shape[1]),
        },
        MODELS_DIR / "collaborative_filtering.joblib",
    )

    return {
        "algorithm": "Item-Based Collaborative Filtering (Cosine Similarity)",
        "users": int(full_mat.shape[0]),
        "items": int(full_mat.shape[1]),
        "matrix_sparsity": round(sparsity, 4),
        "test_rmse": round(rmse, 4),
        "test_mae": round(mae, 4),
        "artifact": "models/collaborative_filtering.joblib",
    }


def main():
    dest_path = DATA_DIR / "tourism_destinations_cleaned.csv"
    trips_path = DATA_DIR / "tourism_trips_cleaned.csv"
    if not dest_path.exists() or not trips_path.exists():
        raise FileNotFoundError("Cleaned CSVs missing. Run scripts/run_eda.py first.")

    dest_df = pd.read_csv(dest_path)
    trips_df = pd.read_csv(trips_path)

    dest_clustered, kmeans_metrics = train_kmeans(dest_df)
    dest_clustered.to_csv(DATA_DIR / "tourism_destinations_clustered.csv", index=False)

    reg_metrics = train_regressors(trips_df)
    cf_metrics = train_collaborative_filtering(trips_df)

    report = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_source": "benchmark_synthetic_tourism_dataset",
        "models_ready": True,
        "kmeans": kmeans_metrics,
        "random_forest": reg_metrics["random_forest"],
        "xgboost": reg_metrics["xgboost"],
        "collaborative_filtering": cf_metrics,
    }
    with open(REPORTS_DIR / "ml_metrics.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print("ML training complete!")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
