from pathlib import Path
from collections import deque
import hmac
import json
import logging
import os
import sys
import threading
import time

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse

logger = logging.getLogger("voyageai.ai")
_analytics_lock = threading.Lock()
_rate_lock = threading.Lock()
_rate_buckets: dict[tuple[str, str], deque[float]] = {}
_RATE_WINDOW_S = 60.0
_MAX_RATE_KEYS = 2000
_RATE_RULES: dict[str, int] = {
    "/api/analytics/refresh": 2,
    "/api/dl/predict": 10,
    "/api/ai/chat": 25,
    "/api/ai/chat/stream": 25,
    "/api/ai/itinerary": 25,
    "/api/ai/nearby-places": 25,
    "/api/ai/route": 45,
    "/api/ml/recommend": 30,
    "/api/nlp/search": 60,
    "/api/nlp/sentiment": 60,
    "/api/nlp/parse-trip": 60,
}

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))
load_dotenv(ROOT / ".env")
load_dotenv(ROOT.parent / "backend" / ".env", override=False)

from app.ai_service import (
    AITravelAssistantService,
    ChatRequest,
    ItineraryRequest,
    NearbyPlacesRequest,
    RouteRequest,
)
from app.dl_service import DeepLearningImageService
from app.ml_service import MLRecommendationService, RecommendRequest
from app.nlp_service import (
    NLPService,
    ParseTripRequest,
    SemanticSearchRequest,
    SentimentRequest,
)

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
    title="TravelAI Smart Travel Planner — AI Microservice",
    version="1.0.0",
    description="Data Science, Machine Learning, Deep Learning & AI services for TravelAI.",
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


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    limit = _RATE_RULES.get(path)
    if limit is not None and request.method != "OPTIONS":
        now = time.monotonic()
        ip = _client_ip(request)
        key = (ip, path)
        with _rate_lock:
            if len(_rate_buckets) >= _MAX_RATE_KEYS:
                stale = [k for k, dq in _rate_buckets.items() if not dq or now - dq[-1] > _RATE_WINDOW_S]
                for k in stale:
                    del _rate_buckets[k]
                if len(_rate_buckets) >= _MAX_RATE_KEYS:
                    oldest_keys = sorted(
                        _rate_buckets.keys(),
                        key=lambda k: _rate_buckets[k][-1] if _rate_buckets[k] else 0.0,
                    )[: max(1, len(_rate_buckets) - _MAX_RATE_KEYS + 1)]
                    for k in oldest_keys:
                        del _rate_buckets[k]
            dq = _rate_buckets.setdefault(key, deque())
            while dq and now - dq[0] > _RATE_WINDOW_S:
                dq.popleft()
            if len(dq) >= limit:
                return JSONResponse(
                    status_code=429,
                    headers={"Retry-After": "60"},
                    content={"detail": "Too many requests. Please wait a minute and try again."},
                )
            dq.append(now)
    return await call_next(request)

ml_service = MLRecommendationService()
dl_service = DeepLearningImageService()
ai_service = AITravelAssistantService(ml_service)
nlp_service = NLPService()


@app.get("/")
def root():
    return {
        "service": "TravelAI Smart Travel Planner — AI Microservice",
        "status": "UP",
        "version": "1.0.0",
        "endpoints": {
            "health": "/health",
            "docs": "/docs",
            "nlp_status": "/api/nlp/status",
            "ml_metrics": "/api/ml/metrics",
            "ai_status": "/api/ai/status",
            "dl_status": "/api/dl/status",
        },
    }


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
            "nlp": "READY" if nlp_service.is_ready else "EMPTY",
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
def refresh_analytics(request: Request):
    internal_key = os.getenv("INTERNAL_API_KEY", "").strip()
    if not internal_key:
        raise HTTPException(status_code=403, detail="Analytics refresh requires INTERNAL_API_KEY.")
    provided = request.headers.get("x-internal-key", "")
    if not hmac.compare_digest(provided, internal_key):
        raise HTTPException(status_code=403, detail="Forbidden.")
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
        logger.exception("AI chat failed")
        raise HTTPException(
            status_code=502,
            detail="The AI assistant is temporarily busy right now. Please try again in a few seconds.",
        )


@app.post("/api/ai/chat/stream")
async def ai_chat_stream(req: ChatRequest):
    if not ai_service.is_configured:
        raise HTTPException(status_code=503, detail=ai_service.status()["instructions"])
    return StreamingResponse(
        ai_service.chat_stream(req),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@app.post("/api/ai/itinerary")
async def generate_itinerary(req: ItineraryRequest):
    if not ml_service.is_ready:
        raise HTTPException(status_code=503, detail="ML models are not trained yet.")
    return await ai_service.generate_itinerary(req)


@app.post("/api/ai/nearby-places")
async def nearby_places(req: NearbyPlacesRequest):
    return await ai_service.get_nearby_places(req)


@app.post("/api/ai/route")
async def compute_route(req: RouteRequest):
    return await ai_service.compute_route(req)


@app.get("/api/nlp/status")
def get_nlp_status():
    return nlp_service.status()


@app.post("/api/nlp/search")
def nlp_semantic_search(req: SemanticSearchRequest):
    return nlp_service.semantic_search(req)


@app.post("/api/nlp/sentiment")
def nlp_sentiment_analysis(req: SentimentRequest):
    return nlp_service.analyze_sentiment(req)


@app.post("/api/nlp/parse-trip")
def nlp_parse_trip(req: ParseTripRequest):
    return nlp_service.parse_trip_prompt(req)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=int(os.getenv("PORT", "8000")),
        reload=True,
        reload_dirs=[str(ROOT / "app")],
        app_dir=str(ROOT),
    )
