import base64
from io import BytesIO
import json
import os
from pathlib import Path
from typing import Optional

import httpx
import numpy as np
import pandas as pd
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT / "models"
REPORTS_DIR = ROOT / "reports"
DATA_DIR = ROOT / "data"

MODEL_PATH = MODELS_DIR / "mobilenetv2_travel_classifier.keras"
CLASSES_PATH = MODELS_DIR / "dl_class_names.json"
METRICS_PATH = REPORTS_DIR / "dl_metrics.json"
DEST_CSV = DATA_DIR / "tourism_destinations_cleaned.csv"

SUPPORTED_CLASSES = ["Adventure", "Beach", "Culture", "Heritage", "Mountain", "Nature"]
IMG_SIZE = (224, 224)


def _tensorflow_available() -> bool:
    try:
        import importlib.util
        return importlib.util.find_spec("tensorflow") is not None
    except Exception:
        return False


class DeepLearningImageService:
    def __init__(self):
        self._model = None
        self._class_names: Optional[list[str]] = None
        self._metrics: Optional[dict] = None
        self._load_metadata()

    def _load_metadata(self):
        if CLASSES_PATH.exists():
            with open(CLASSES_PATH, "r", encoding="utf-8") as f:
                self._class_names = json.load(f)
        if METRICS_PATH.exists():
            with open(METRICS_PATH, "r", encoding="utf-8") as f:
                self._metrics = json.load(f)

    @property
    def mobilenet_trained(self) -> bool:
        return MODEL_PATH.exists() and CLASSES_PATH.exists() and _tensorflow_available()

    @property
    def gemini_vision_ready(self) -> bool:
        return (
            os.getenv("LLM_PROVIDER", "none").strip().lower() == "gemini"
            and bool(os.getenv("LLM_API_KEY", "").strip())
        )

    @property
    def is_enabled(self) -> bool:
        return self.mobilenet_trained or self.gemini_vision_ready

    # Keep backwards-compatible property name
    @property
    def is_trained(self) -> bool:
        return self.mobilenet_trained

    def status(self) -> dict:
        if self.mobilenet_trained:
            return {
                "status": "READY",
                "enabled": True,
                "trained": True,
                "engine": "custom_mobilenetv2",
                "engine_label": "Custom MobileNetV2 (TensorFlow / Keras)",
                "tensorflow_installed": True,
                "model_artifact_present": True,
                "supported_classes": self._class_names or SUPPORTED_CLASSES,
                "metrics": self._metrics,
                "instructions": None,
            }
        if self.gemini_vision_ready:
            model = os.getenv("LLM_MODEL", "gemini-3.1-flash-lite").strip() or "gemini-3.1-flash-lite"
            return {
                "status": "READY",
                "enabled": True,
                "trained": False,
                "engine": "gemini_vision",
                "engine_label": f"Gemini Vision ({model})",
                "tensorflow_installed": _tensorflow_available(),
                "model_artifact_present": False,
                "supported_classes": SUPPORTED_CLASSES,
                "metrics": None,
                "instructions": (
                    "Photo Finder is live using Gemini Vision (not the local MobileNetV2 model, "
                    "which remains untrained until you supply labeled images)."
                ),
            }
        return {
            "status": "NOT_TRAINED",
            "enabled": False,
            "trained": False,
            "engine": "none",
            "engine_label": "Not Enabled",
            "tensorflow_installed": _tensorflow_available(),
            "model_artifact_present": MODEL_PATH.exists(),
            "supported_classes": self._class_names or SUPPORTED_CLASSES,
            "metrics": None,
            "instructions": (
                "Configure Gemini Vision in ai-service/.env or train local MobileNetV2 "
                "using scripts/train_dl_mobilenetv2.py."
            ),
        }

    def _related_destinations(self, category: str) -> list[dict]:
        if not DEST_CSV.exists():
            return []
        df = pd.read_csv(DEST_CSV)
        matched = df[df["category"].str.lower() == category.strip().lower()].sort_values(
            "popularity_score", ascending=False
        ).head(4)
        return [
            {
                "name": str(r["destination"]),
                "country": str(r["country"]),
                "category": str(r["category"]),
                "best_season": str(r["best_season"]),
                "rating": float(r["rating"]),
                "avg_daily_cost_inr": float(r["avg_daily_cost_inr"]),
                "ideal_duration_days": int(r["ideal_duration_days"]) if "ideal_duration_days" in df.columns and pd.notna(r["ideal_duration_days"]) else 4,
            }
            for _, r in matched.iterrows()
        ]

    def _ensure_mobilenet_loaded(self):
        if self._model is None:
            import tensorflow as tf
            self._model = tf.keras.models.load_model(MODEL_PATH)
            self._load_metadata()

    def _predict_mobilenet(self, image_bytes: bytes) -> dict:
        self._ensure_mobilenet_loaded()
        img = Image.open(BytesIO(image_bytes)).convert("RGB").resize(IMG_SIZE)
        arr = np.asarray(img, dtype=np.float32)
        batch = np.expand_dims(arr, axis=0)
        probs = self._model.predict(batch, verbose=0)[0]
        top_indices = np.argsort(probs)[::-1][:3]
        top_predictions = [
            {
                "label": self._class_names[int(i)],
                "confidence_percent": round(float(probs[int(i)]) * 100.0, 2),
            }
            for i in top_indices
        ]
        predicted = top_predictions[0]["label"]
        return {
            "model_status": "TRAINED",
            "engine": "custom_mobilenetv2",
            "architecture": "Custom MobileNetV2 (TensorFlow / Keras)",
            "predicted_class": predicted,
            "detected_place": None,
            "description": None,
            "confidence_percent": top_predictions[0]["confidence_percent"],
            "top_predictions": top_predictions,
            "related_destinations": self._related_destinations(predicted),
        }

    async def _predict_gemini_vision(self, image_bytes: bytes, content_type: str) -> dict:
        api_key = os.getenv("LLM_API_KEY", "").strip()
        model = os.getenv("LLM_MODEL", "gemini-3.1-flash-lite").strip() or "gemini-3.1-flash-lite"

        # Resize large photos cleanly to reduce payload & latency
        img = Image.open(BytesIO(image_bytes)).convert("RGB")
        img.thumbnail((1024, 1024))
        buf = BytesIO()
        img.save(buf, format="JPEG", quality=85)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")

        prompt = (
            "Analyze this travel photograph and classify it into ONLY these categories: "
            "Adventure, Beach, Culture, Heritage, Mountain, Nature. "
            "Respond strictly as valid JSON (no markdown fences) with these exact keys: "
            '{"predicted_class": "<one category>", '
            '"detected_place": "<specific landmark or scene name if recognizable, else general scene>", '
            '"detected_city": "<city or town name only, e.g. Agra, Paris, Jaipur, Ooty; empty string if unrecognizable generic scene>", '
            '"detected_country": "<country name if recognizable, else empty string>", '
            '"best_season": "<best travel months, e.g. Oct-Mar>", '
            '"avg_daily_cost_inr": <realistic integer mid-range daily INR cost per traveler>, '
            '"ideal_duration_days": <integer 2-7>, '
            '"description": "<1 concise helpful sentence about what is shown>", '
            '"top_predictions": [{"label": "<category>", "confidence_percent": <0-100 number>}, '
            '{"label": "<2nd category>", "confidence_percent": <number>}, '
            '{"label": "<3rd category>", "confidence_percent": <number>}]}'
        )

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": "image/jpeg", "data": b64}},
                    ],
                }
            ],
            "generationConfig": {"responseMimeType": "application/json"},
        }

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(url, params={"key": api_key}, json=payload)
            resp.raise_for_status()
            raw_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()

        parsed = json.loads(raw_text)
        predicted = parsed.get("predicted_class", "Nature")
        if predicted not in SUPPORTED_CLASSES:
            predicted = SUPPORTED_CLASSES[0]

        top_preds = parsed.get("top_predictions", [])[:3]
        if not top_preds:
            top_preds = [{"label": predicted, "confidence_percent": 75.0}]
        confidence = round(float(top_preds[0].get("confidence_percent", 75.0)), 1)

        detected_city = str(parsed.get("detected_city") or "").strip()
        detected_country = str(parsed.get("detected_country") or "").strip()
        best_season = str(parsed.get("best_season") or "").strip() or "Oct-Mar"
        try:
            avg_daily_cost_inr = max(1200, min(50000, int(parsed.get("avg_daily_cost_inr") or 4000)))
        except (TypeError, ValueError):
            avg_daily_cost_inr = 4000
        try:
            ideal_duration_days = max(1, min(14, int(parsed.get("ideal_duration_days") or 3)))
        except (TypeError, ValueError):
            ideal_duration_days = 3

        return {
            "model_status": "LIVE_VISION",
            "engine": "gemini_vision",
            "architecture": f"Gemini Vision ({model})",
            "predicted_class": predicted,
            "detected_place": parsed.get("detected_place"),
            "detected_city": detected_city or None,
            "detected_country": detected_country or None,
            "best_season": best_season,
            "avg_daily_cost_inr": avg_daily_cost_inr,
            "ideal_duration_days": ideal_duration_days,
            "description": parsed.get("description"),
            "confidence_percent": confidence,
            "top_predictions": [
                {
                    "label": str(p.get("label", predicted)),
                    "confidence_percent": round(float(p.get("confidence_percent", 0.0)), 1),
                }
                for p in top_preds
            ],
            "related_destinations": self._related_destinations(predicted),
        }

    async def predict(self, image_bytes: bytes, content_type: str = "image/jpeg") -> dict:
        if self.mobilenet_trained:
            return self._predict_mobilenet(image_bytes)
        if self.gemini_vision_ready:
            return await self._predict_gemini_vision(image_bytes, content_type)
        raise RuntimeError(self.status()["instructions"])
