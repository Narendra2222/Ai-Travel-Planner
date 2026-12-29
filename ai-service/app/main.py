from pathlib import Path
import json
import logging
import os
import sys
import threading

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

logger = logging.getLogger("voyageai.ai")
_analytics_lock = threading.Lock()

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
load_dotenv(ROOT / ".env")
load_dotenv(ROOT.parent / "backend" / ".env", override=False)

from app.ai_service import (
    AITravelAssistantService,
    ChatRequest,
    ItineraryRequest,
    NearbyPlacesRequest,
)
from app.dl_service import DeepLearningImageService
from app.ml_service import MLRecommendationService, RecommendRequest

SUMMARY_PATH = ROOT / "reports" / "analytics_summary.json"
CHARTS_DIR = ROOT / "reports" / "charts"
ALLOWED_CHARTS = {
    "popularity_by_category.png",
    "budget_distribution.png",
    "seasonal_trends.png",
    "rating_vs_cost.png",
}
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024

app = FastAPI(
    title="VoyageAI Smart Travel Planner — AI Microservice",
    version="1.0.0",
    description="Data Science, Machine Learning, Deep Learning & AI services for VoyageAI.",
)

origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:8080").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ml_service = MLRecommendationService()
dl_service = DeepLearningImageService()
ai_service = AITravelAssistantService(ml_service)


@app.get("/health")
def health():
    return {
        "status": "UP",
        "service": "voyageai-ai-service",
        "python_version": sys.version.split()[0],
        "modules": {
            "data_science": "READY" if SUMMARY_PATH.exists() else "NOT_RUN",
            "machine_learning": "READY" if ml_service.is_ready else "NOT_TRAINED",
            "deep_learning": "READY" if dl_service.is_enabled else "NOT_TRAINED",
            "llm_assistant": "CONFIGURED" if ai_service.is_configured else "NOT_CONFIGURED",
        },
    }


@app.get("/api/analytics/summary")
def get_analytics_summary():
    if not SUMMARY_PATH.exists():
        raise HTTPException(status_code=503, detail="Analytics summary not generated yet.")
    with open(SUMMARY_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


@app.get("/api/analytics/charts/{chart_name}")
def get_chart_image(chart_name: str):
    if chart_name not in ALLOWED_CHARTS:
        raise HTTPException(status_code=404, detail="Chart not found.")
    path = CHARTS_DIR / chart_name
    if not path.exists():
        raise HTTPException(status_code=404, detail="Chart image has not been generated yet.")
    return FileResponse(path, media_type="image/png")


@app.post("/api/analytics/refresh")
def refresh_analytics():
    import run_eda
    if not _analytics_lock.acquire(blocking=False):
        raise HTTPException(status_code=429, detail="Analytics refresh is already running. Please try again shortly.")
    try:
        return run_eda.run_pipeline()
    finally:
        _analytics_lock.release()


@app.get("/api/ml/metrics")
def get_ml_metrics():
    if not ml_service.is_ready:
        raise HTTPException(status_code=503, detail="ML models are not trained yet.")
    return ml_service.metrics


@app.post("/api/ml/recommend")
def get_ml_recommendations(req: RecommendRequest):
    if not ml_service.is_ready:
        raise HTTPException(status_code=503, detail="ML models are not trained yet.")
    return ml_service.recommend(req)


@app.get("/api/dl/status")
def get_dl_status():
    return dl_service.status()


@app.post("/api/dl/predict")
async def predict_destination_image(file: UploadFile = File(...)):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported file type. Upload JPG, PNG, or WEBP.")
    chunks = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=400, detail="Image exceeds 10 MB size limit.")
        chunks.append(chunk)
    content = b"".join(chunks)
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if not dl_service.is_enabled:
        raise HTTPException(status_code=503, detail=dl_service.status()["instructions"])
    try:
        return await dl_service.predict(content, file.content_type or "image/jpeg")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception("Image analysis failed")
        raise HTTPException(
            status_code=502,
            detail="Could not analyze this image right now. Please try again shortly.",
        )


@app.get("/api/ai/status")
def get_ai_status():
    return ai_service.status()


@app.post("/api/ai/chat")
async def ai_chat(req: ChatRequest):
    if not ai_service.is_configured:
        raise HTTPException(status_code=503, detail=ai_service.status()["instructions"])
    try:
        return await ai_service.chat(req)
    except Exception:
        raise HTTPException(
            status_code=502,
            detail="The AI assistant is temporarily busy right now. Please try again in a few seconds.",
        )


@app.post("/api/ai/itinerary")
async def generate_itinerary(req: ItineraryRequest):
    if not ml_service.is_ready:
        raise HTTPException(status_code=503, detail="ML models are not trained yet.")
    return await ai_service.generate_itinerary(req)


@app.post("/api/ai/nearby-places")
async def nearby_places(req: NearbyPlacesRequest):
    return await ai_service.get_nearby_places(req)
