import asyncio
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
import itertools
import json
import math
import os
import re
import threading
from typing import List, Optional
from urllib.parse import quote_plus

MAX_CACHE_ENTRIES = 500

import httpx
from pydantic import BaseModel, Field

try:
    import wikipediaapi
except ImportError:
    wikipediaapi = None

BAD_PHOTO_TOKENS = (
    "flag_of", "coat_of_arms", "locator", "location_map", "blank_map",
    "district_map", "seal_of", ".svg", ".gif", ".pdf", "map_of",
)
BAD_PHOTO_URL_RE = re.compile(
    r"(?<![a-z])(logo|icon|diagram|passport|passphoto|headshot|mugshot|selfie|"
    r"portrait_of|secretary|commissioner|collector|ias|ips|minister|governor|"
    r"politician|chairman|chairperson|trustee|director|mla|ceo)(?![a-z])",
    re.IGNORECASE,
)
NON_PLACE_WORDS = {
    "me", "my", "us", "we", "you", "your", "our", "it", "its", "this", "that", "these", "those",
    "here", "there", "where", "when", "what", "which", "who", "why", "how",
    "and", "or", "but", "nor", "the", "for", "with", "without", "within", "must", "try", "trying",
    "should", "would", "could", "can", "might", "shall", "will", "are", "was", "were", "been",
    "being", "has", "have", "had", "did", "does", "done", "about", "after", "before", "during",
    "between", "under", "over", "into", "onto", "upon", "until", "while", "since", "because",
    "although", "though", "unless", "whether", "once", "twice", "then", "than", "yet", "not",
    "too", "much", "many", "such", "either", "neither", "really", "actually", "usually",
    "always", "never", "often", "sometimes", "spicy", "sweet", "tasty", "yummy", "delicious",
    "fresh", "authentic", "traditional", "regional", "quick", "easy", "fast", "slow", "early",
    "late", "busy", "crowded", "clean", "open", "closed", "available", "worth", "better", "worse",
    "different", "similar", "right", "left", "sure", "yes", "non", "pure", "dry", "wet", "hot",
    "india", "world", "abroad", "overseas", "domestic", "international", "home",
    "summer", "winter", "monsoon", "spring", "autumn", "fall", "season", "seasons",
    "budget", "cheap", "luxury", "affordable", "expensive", "free", "mid", "range", "premium",
    "best", "top", "good", "great", "nice", "famous", "popular", "iconic", "hidden", "quiet",
    "beach", "beaches", "mountain", "mountains", "hill", "hills", "park", "parks", "lake",
    "fort", "palace", "temple", "temples", "shrine", "church", "mosque", "cave", "caves",
    "food", "eat", "dine", "meal", "meals", "lunch", "dinner", "breakfast", "snack", "snacks",
    "cafe", "cafes", "restaurant", "restaurants", "cuisine", "veg", "vegetarian", "street",
    "hotel", "hotels", "stay", "stays", "resort", "resorts", "hostel", "hostels", "room", "rooms",
    "trip", "trips", "tour", "tours", "plan", "plans", "guide", "guides", "itinerary",
    "day", "days", "week", "weeks", "weekend", "weekends", "month", "months", "year", "years",
    "morning", "afternoon", "evening", "night", "noon", "today", "tomorrow", "tonight",
    "travel", "traveling", "travelling", "safety", "safe", "scam", "scams",
    "pack", "packing", "carry", "bring", "wear", "clothes", "clothing", "shoes", "bag", "bags",
    "gear", "items", "list", "checklist", "tips", "tip", "advice", "help", "info",
    "visit", "visiting", "visited", "see", "explore", "enjoy", "relax", "walk", "drive", "ride",
    "hike", "trek", "swim", "shop", "shopping", "market", "markets", "bazaar", "mall",
    "book", "booking", "bookings", "ticket", "tickets", "pass", "visa", "visas", "permit",
    "save", "money", "cost", "costs", "price", "prices", "fare", "fares", "cash", "card",
    "rupee", "rupees", "inr", "dollar", "dollars", "usd", "euro", "euros", "currency",
    "advance", "total", "general", "mind", "detail", "details", "brief", "short", "long",
    "avoid", "skip", "miss", "check", "compare", "know", "tell", "show", "give", "find",
    "get", "make", "take", "keep", "use", "put", "add", "cut", "lower", "spend", "pay", "buy",
    "rent", "hire", "reach", "start", "end", "first", "last", "next", "more", "less", "most",
    "some", "any", "all", "both", "each", "every", "other", "another", "own", "also", "very",
    "only", "just", "well", "like", "want", "need", "local", "locally", "nearby", "around",
    "near", "close", "away", "from", "back", "north", "south", "east", "west", "central",
    "nature", "heritage", "culture", "adventure", "family", "solo", "alone", "together",
    "couple", "couples", "honeymoon", "friends", "group", "parents", "kids", "seniors",
    "students", "backpackers", "person", "people", "traveler", "travelers", "traveller",
    "english", "hindi", "tamil", "telugu", "kannada", "malayalam", "marathi", "bengali",
    "january", "february", "march", "april", "may", "june", "july", "august", "september",
    "october", "november", "december", "jan", "feb", "mar", "apr", "jun", "jul", "aug",
    "sep", "sept", "oct", "nov", "dec", "weekday", "weekdays", "holiday", "holidays",
    "festival", "festivals", "darshan", "queue", "queues", "crowd", "crowds", "timing", "timings",
    "dress", "code", "rain", "snow", "heat", "cold", "warm", "cool", "weather", "climate",
    "route", "routes", "train", "trains", "flight", "flights", "bus", "buses", "car", "bike",
    "scooter", "cab", "taxi", "auto", "metro", "airport", "station", "transport", "transfer",
    "fact", "general", "mistake", "mistakes", "option", "options", "spot", "spots", "place",
    "places", "thing", "things", "area", "areas", "zone", "town", "city", "state", "country",
}

GENERAL_TOPIC_RE = re.compile(
    r"\b(best\s+countries|which\s+country|solo\s+travel\s+tips|packing\s+checklist|"
    r"visa\s+rules|travel\s+hacks|scenic\s+train|flight\s+hacks|how\s+to\s+pack|"
    r"weekend\s+trips\s+for\s+this\s+season|hidden\s+gems\s+with\s+fewer\s+crowds)\b",
    re.IGNORECASE,
)

FOLLOWUPS_MARKER_RE = re.compile(r"\[\[FOLLOWUPS\s*:\s*([^\]]+)\]\]", re.IGNORECASE | re.DOTALL)


def _split_followups(text: str) -> tuple[str, List[str]]:
    """Extracts and strips the trailing [[FOLLOWUPS: a | b | c | d]] block from an LLM reply."""
    if not text:
        return "", []
    matches = list(FOLLOWUPS_MARKER_RE.finditer(text))
    if not matches:
        return text.strip(), []
    last = matches[-1]
    raw_items = last.group(1).split("|")
    followups: List[str] = []
    seen: set[str] = set()
    for item in raw_items:
        clean = re.sub(r"^\s*[-*•\d.)]+\s*", "", item).strip().strip("\"'")
        clean = re.sub(r"\s+", " ", clean)
        if 6 <= len(clean) <= 95:
            low = clean.lower()
            if low not in seen:
                seen.add(low)
                followups.append(clean)
    cleaned = FOLLOWUPS_MARKER_RE.sub("", text).rstrip()
    return cleaned, followups[:4]


def _extract_candidate_place_from_text(msg: str) -> Optional[str]:
    """Strictly extracts a real city/destination phrase while rejecting English verbs/stopwords."""
    if not msg:
        return None
    patterns = (
        # Explicit travel prepositions with capitalized place name (case-sensitive!)
        (r"(?:guide|plan|itinerary|trip|visit|travel|tour|hotels?|stays?|places?|food|restaurants?|darshan|timings?|weather|budget|about|explore)\s+(?:to|in|for|of|at|around|near)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2})", 0),
        # Lowercase or capitalized: "trip to goa", "hotels in tirupati", "visit kyoto"
        (r"\b(?:to|in|from|around|near|visit|explore)\s+([a-zA-Z]{3,20}(?:\s+[a-zA-Z]{3,20})?)(?=\s*[?.!,]|$|\s+(?:for|in|under|on|during|with|this|next|trip|guide|budget|hotel|hotels|stay|food|weather|temple|temples|beach|beaches|itinerary|darshan|timings?)\b)", re.IGNORECASE),
        # "<Place> trip / itinerary / food / hotels" (e.g., "3-day Goa trip", "Jaipur food")
        (r"(?<!-)\b([A-Za-z]{3,20}(?:\s+[A-Za-z]{3,20})?)\s+(?:trip|itinerary|guide|tour|hotels?|stays?|food|weather|darshan|temples?|beaches?)\b", re.IGNORECASE),
    )
    for pat, flags in patterns:
        for m in re.finditer(pat, msg, flags):
            words = [w for w in re.sub(r"\s+", " ", m.group(1)).strip().split(" ") if w]
            # Strip leading adjectives/verbs that might slip into pattern 3
            while words and words[0].lower() in NON_PLACE_WORDS:
                words.pop(0)
            while words and words[-1].lower() in NON_PLACE_WORDS:
                words.pop()
            if not words or len(words) > 3:
                continue
            if any(len(w) < 3 or w.lower() in NON_PLACE_WORDS or not w.isalpha() for w in words):
                continue
            return " ".join(words).title()
    return None


SKIP_PHOTO_WORDS = ("arrive in", "check out", "check-out", "depart to", "airport transfer")
PERSON_DESC_RE = re.compile(
    r"\b(politician|officer|civil\s+servant|bureaucrat|secretary|commissioner|"
    r"collector|magistrate|minister|governor|president|mayor|chairman|chairperson|"
    r"director|executive|ceo|trustee|official|diplomat|ambassador|judge|lawyer|"
    r"police|priest|bishop|swami|guru|saint|monk|actor|actress|singer|musician|"
    r"author|writer|journalist|scientist|professor|doctor|cricketer|footballer|"
    r"athlete|businessman|entrepreneur|born\s+\d{4}|human|person|biography|"
    r"government\s+agency|government\s+department|ministry|company|corporation|"
    r"bank|university|college|hospital|electoral\s+constituency|film|movie|song|album)\b",
    re.IGNORECASE,
)


def _is_usable_photo_url(url: str) -> bool:
    if not url or not url.startswith(("https://", "http://")):
        return False
    low = url.lower()
    if any(bad in low for bad in BAD_PHOTO_TOKENS):
        return False
    return BAD_PHOTO_URL_RE.search(low) is None


def _downsample_coords(coords: List[List[float]], max_points: int = 140) -> List[List[float]]:
    if len(coords) <= max_points:
        return coords
    step = (len(coords) - 1) / (max_points - 1)
    sampled = [coords[round(i * step)] for i in range(max_points - 1)]
    sampled.append(coords[-1])
    return sampled


def _extract_polyline(geometry: Optional[dict]) -> List[List[float]]:
    """Extracts Leaflet [lat, lon] polyline coordinates from GeoJSON LineString or MultiLineString."""
    if not isinstance(geometry, dict):
        return []
    gtype = geometry.get("type")
    raw_coords = geometry.get("coordinates") or []
    pts: List[List[float]] = []
    if gtype == "LineString":
        for c in raw_coords:
            if isinstance(c, (list, tuple)) and len(c) >= 2:
                pts.append([round(float(c[1]), 5), round(float(c[0]), 5)])
    elif gtype == "MultiLineString":
        for seg in raw_coords:
            for c in seg or []:
                if isinstance(c, (list, tuple)) and len(c) >= 2:
                    pts.append([round(float(c[1]), 5), round(float(c[0]), 5)])
    return _downsample_coords(pts, max_points=140)


class ChatMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., min_length=1, max_length=12000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    history: List[ChatMessage] = Field(default_factory=list, max_length=50)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    destination_hint: Optional[str] = Field(default=None, max_length=120)


class ItineraryRequest(BaseModel):
    starting_location: str = Field(default="Bengaluru", min_length=1, max_length=120)
    destination: Optional[str] = Field(default=None, max_length=120)
    budget_inr: float = Field(default=45000, gt=0, le=1e9, allow_inf_nan=False)
    num_travelers: int = Field(default=2, ge=1, le=50)
    duration_days: int = Field(default=4, ge=1, le=14)
    region_preference: str = Field(default="DOMESTIC")
    interests: List[str] = Field(default_factory=list)
    transport_mode: str = Field(default="FLIGHT")
    accommodation_tier: str = Field(default="MID_RANGE")
    season: str = Field(default="Winter")


class NearbyPlacesRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    radius_km: int = Field(default=25, ge=2, le=100)
    limit: int = Field(default=12, ge=3, le=20)
    category: Optional[str] = Field(default="", max_length=60)


class RouteStop(BaseModel):
    name: str = Field(..., min_length=1, max_length=180)
    location_name: Optional[str] = Field(default=None, max_length=180)
    time_slot: Optional[str] = Field(default=None, max_length=40)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)


class RouteRequest(BaseModel):
    city: str = Field(default="", max_length=120)
    country: str = Field(default="", max_length=120)
    origin_city: Optional[str] = Field(default=None, max_length=120)
    stops: List[RouteStop] = Field(default_factory=list, max_length=20)
    mode: str = Field(default="drive", pattern="^(drive|walk)$")


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = min(1.0, max(0.0, math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


class AITravelAssistantService:
    def __init__(self, ml_service):
        self.ml_service = ml_service
        self._photo_cache: OrderedDict[str, Optional[str]] = OrderedDict()
        self._wiki_cache: OrderedDict[str, Optional[dict]] = OrderedDict()
        self._geo_cache: OrderedDict[str, Optional[tuple[float, float, str]]] = OrderedDict()
        self._wikidata_cache: OrderedDict[str, int] = OrderedDict()
        self._cache_lock = threading.Lock()
        self._wiki_local = threading.local()

    def _get_thread_wiki_client(self):
        if wikipediaapi is None:
            return None
        client = getattr(self._wiki_local, "client", None)
        if client is None:
            client = wikipediaapi.Wikipedia(
                user_agent="TravelAI-SmartTravelPlanner/1.0 (https://voyageai-travel-planner-pi.vercel.app)",
                language="en",
            )
            self._wiki_local.client = client
        return client

    def _lru_put(self, cache: OrderedDict, key: str, value):
        with self._cache_lock:
            if key in cache:
                cache.move_to_end(key)
            cache[key] = value
            while len(cache) > MAX_CACHE_ENTRIES:
                cache.popitem(last=False)

    @property
    def pexels_key(self) -> str:
        return os.getenv("PEXELS_API_KEY", "").strip()

    @property
    def provider(self) -> str:
        return os.getenv("LLM_PROVIDER", "none").strip().lower()

    @property
    def api_key(self) -> str:
        return os.getenv("LLM_API_KEY", "").strip()

    @property
    def model(self) -> str:
        if os.getenv("LLM_MODEL", "").strip():
            return os.getenv("LLM_MODEL").strip()
        if self.provider == "gemini":
            return "gemini-3.1-flash-lite"
        if self.provider == "openai":
            return "gpt-4o-mini"
        return ""

    @property
    def is_configured(self) -> bool:
        return self.provider in ("gemini", "openai") and bool(self.api_key)

    def status(self) -> dict:
        configured = self.is_configured
        return {
            "status": "CONFIGURED" if configured else "NOT_CONFIGURED",
            "configured": configured,
            "provider": self.provider if configured else "none",
            "model": self.model if configured else None,
            "instructions": None if configured else (
                "Set LLM_PROVIDER (gemini or openai), LLM_API_KEY, and optional LLM_MODEL "
                "in ai-service/.env, then restart FastAPI. Chatbot never fabricates replies."
            ),
        }

    async def _call_llm(self, system_prompt: str, messages: List[dict], timeout: float = 45.0) -> str:
        if not self.is_configured:
            raise RuntimeError("LLM provider is not configured. Set LLM_PROVIDER and LLM_API_KEY in .env.")

        last_err: Optional[Exception] = None
        for attempt in range(2):
            try:
                async with httpx.AsyncClient(timeout=timeout) as client:
                    if self.provider == "gemini":
                        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
                        contents = []
                        for m in messages:
                            role = "model" if m["role"] == "assistant" else "user"
                            contents.append({"role": role, "parts": [{"text": m["content"]}]})
                        payload = {
                            "system_instruction": {"parts": [{"text": system_prompt}]},
                            "contents": contents,
                        }
                        # Pass API key via header so it never appears in URLs or exception strings
                        resp = await client.post(
                            url,
                            headers={"x-goog-api-key": self.api_key},
                            json=payload,
                        )
                        if resp.status_code in (429, 502, 503, 504) and attempt == 0:
                            await asyncio.sleep(1.2)
                            continue
                        resp.raise_for_status()
                        data = resp.json()
                        candidates = data.get("candidates") or []
                        parts = (candidates[0].get("content") or {}).get("parts") or [] if candidates else []
                        text = parts[0].get("text") if parts and isinstance(parts[0], dict) else None
                        if not isinstance(text, str) or not text.strip():
                            raise RuntimeError("Empty AI response. Please try rephrasing your question.")
                        return text

                    # OpenAI-compatible chat completions
                    base_url = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
                    url = f"{base_url}/chat/completions"
                    payload = {
                        "model": self.model,
                        "messages": [{"role": "system", "content": system_prompt}] + messages,
                    }
                    resp = await client.post(
                        url,
                        headers={"Authorization": f"Bearer {self.api_key}"},
                        json=payload,
                    )
                    if resp.status_code in (429, 502, 503, 504) and attempt == 0:
                        await asyncio.sleep(1.2)
                        continue
                    resp.raise_for_status()
                    data = resp.json()
                    choices = data.get("choices") or []
                    msg_content = (choices[0].get("message") or {}).get("content") if choices else None
                    if not isinstance(msg_content, str) or not msg_content.strip():
                        raise RuntimeError("Empty AI response. Please try rephrasing your question.")
                    return msg_content
            except httpx.HTTPStatusError as exc:
                last_err = RuntimeError(f"AI service returned HTTP {exc.response.status_code}. Please try again shortly.")
                if exc.response.status_code in (429, 502, 503, 504) and attempt == 0:
                    await asyncio.sleep(1.2)
                    continue
                raise last_err from None
            except httpx.RequestError:
                last_err = RuntimeError("Could not reach the AI provider right now. Please try again shortly.")
                if attempt == 0:
                    await asyncio.sleep(1.0)
                    continue
                raise last_err from None

        raise last_err or RuntimeError("AI provider is temporarily unavailable.")

    def _build_live_fallback_reply(self, ctx: dict) -> str:
        """Honest, structured Markdown summary built solely from verified live context when LLM is busy."""
        dest = ctx["destination"]
        country = f", {ctx['country']}" if ctx.get("country") else ""
        lines = [
            f"### {dest}{country} — Live Travel Snapshot",
            "*Our AI writer is briefly busy right now, so here are the verified live details pulled directly for you:*",
        ]
        if (ctx.get("weather") or {}).get("summary"):
            lines.append(f"\n### Live Weather & Best Season\n- **Right now:** {ctx['weather']['summary']}")
            if ctx.get("best_season"):
                lines.append(f"- **Best season:** {ctx['best_season']}")
        elif ctx.get("best_season"):
            lines.append(f"\n### Best Season\n- **Best time to visit:** {ctx['best_season']}")

        if ctx.get("top_places"):
            lines.append("\n### Verified Top Places")
            for p in ctx["top_places"]:
                dist = f" ({p['distance_km']} km away)" if p.get("distance_km") is not None else ""
                lines.append(f"- **{p['name']}** — {p['category']}{dist}")

        if ctx.get("real_hotels"):
            lines.append("\n### Real Nearby Stays")
            for h in ctx["real_hotels"]:
                st = f" ({h['stars']}★)" if h.get("stars") else f" ({h['tier']})"
                lines.append(f"- **{h['name']}**{st}")

        lines.append(
            f"\n### Realistic Budget Estimate ({ctx['days']} days · {ctx['travelers']} travelers)\n"
            "| Item | Est. Cost (INR) |\n"
            "|---|---|\n"
            f"| Stay ({ctx['rooms']} room{'s' if ctx['rooms'] != 1 else ''}, ~₹{int(ctx['room_per_night_inr']):,}/night) | Check live links below |\n"
            f"| Round-trip travel | ~₹{int(ctx['round_trip_transport_inr']):,} |\n"
            f"| **Total Estimated** | **~₹{int(ctx['estimated_total_inr']):,}** |\n"
            f"| **Per Person** | **~₹{int(ctx['estimated_per_person_inr']):,}** |\n\n"
            "Tap **Plan Trip**, **Hotels**, or **Flights** below for live booking fares and full day-by-day routing."
        )
        return "\n".join(lines)

    def _estimate_costs(
        self,
        country: str,
        city: str,
        catalog_daily_cost: Optional[float],
        num_travelers: int,
        duration_days: int,
        tier: str = "MID_RANGE",
        transport_mode: str = "FLIGHT",
    ) -> dict:
        """Shared realistic room-accurate trip cost estimator used by both itinerary and Ask AI."""
        c = (country or "").lower()
        n = (city or "").lower()
        if catalog_daily_cost is not None and math.isfinite(catalog_daily_cost) and catalog_daily_cost > 0:
            base_daily_pp = float(catalog_daily_cost)
        elif "india" in c or c in ("", "custom destination"):
            base_daily_pp = 5200.0 if any(
                k in n for k in ("mumbai", "delhi", "bengaluru", "bangalore", "goa", "udaipur", "shimla", "andaman")
            ) else 3500.0
        elif any(k in c for k in ("thailand", "vietnam", "indonesia", "malaysia", "sri lanka", "nepal", "cambodia")):
            base_daily_pp = 7200.0
        elif any(k in c for k in ("emirates", "uae", "qatar", "saudi", "oman", "singapore")):
            base_daily_pp = 12500.0
        elif any(k in c for k in ("japan", "korea", "taiwan", "hong kong")):
            base_daily_pp = 13500.0
        elif any(k in c for k in ("switzerland", "norway", "iceland", "denmark")):
            base_daily_pp = 22000.0
        elif any(k in c for k in ("kingdom", "france", "italy", "spain", "germany", "netherlands", "greece", "austria", "portugal", "czech")):
            base_daily_pp = 16500.0
        elif any(k in c for k in ("united states", "usa", "canada", "australia", "new zealand")):
            base_daily_pp = 18500.0
        elif "maldives" in c:
            base_daily_pp = 20000.0
        else:
            base_daily_pp = 11000.0

        m = (transport_mode or "FLIGHT").upper()
        is_domestic = ("india" in c) or (c == "")
        if is_domestic:
            transit_pp = {"TRAIN": 1800.0, "BUS": 1400.0, "CAR": 3800.0, "FLEXIBLE": 3200.0}.get(m, 6800.0)
        elif any(k in c for k in ("sri lanka", "nepal", "thailand", "malaysia", "vietnam", "indonesia", "singapore")):
            transit_pp = 22000.0
        elif any(k in c for k in ("emirates", "uae", "qatar", "oman", "maldives")):
            transit_pp = 26000.0
        elif any(k in c for k in ("japan", "korea", "taiwan", "hong kong")):
            transit_pp = 48000.0
        elif any(k in c for k in ("united states", "usa", "canada", "australia", "new zealand")):
            transit_pp = 92000.0
        else:
            transit_pp = 56000.0

        tier_mult = {"BUDGET": 0.65, "MID_RANGE": 1.0, "BOUTIQUE": 1.35, "LUXURY": 1.95}.get((tier or "MID_RANGE").upper(), 1.0)
        nights = max(1, duration_days - 1) if duration_days > 1 else 1
        rooms = max(1, math.ceil(num_travelers / 2))
        room_per_night = round(base_daily_pp * 0.85 * tier_mult, -2)
        food_pp_day = round(base_daily_pp * 0.28 * (0.85 + 0.15 * tier_mult), -1)
        act_pp_day = round(base_daily_pp * 0.20, -1)
        local_pp_day = round(base_daily_pp * 0.12, -1)

        stay_total = room_per_night * rooms * nights
        food_total = food_pp_day * num_travelers * duration_days
        activity_total = act_pp_day * num_travelers * duration_days
        local_total = local_pp_day * num_travelers * duration_days
        transit_total = transit_pp * num_travelers
        subtotal = stay_total + food_total + activity_total + local_total + transit_total
        buffer_total = round(subtotal * 0.10, -2)
        total = round(subtotal + buffer_total, -2)
        return {
            "base_daily_pp": round(base_daily_pp, -1),
            "rooms": rooms,
            "nights": nights,
            "room_per_night": room_per_night,
            "stay_total": stay_total,
            "food_total": food_total,
            "activity_total": activity_total,
            "local_total": local_total,
            "transit_total": transit_total,
            "buffer_total": buffer_total,
            "total": total,
            "per_person": round(total / max(1, num_travelers), -1),
        }

    def _extract_chat_intent(self, req: ChatRequest) -> dict:
        msg = req.message.strip()
        low = msg.lower()

        # Duration (e.g. "3-day", "5 days")
        days_m = re.search(r"\b(\d{1,2})\s*[-\s]?\s*days?\b", low)
        days = max(1, min(14, int(days_m.group(1)))) if days_m else 3

        # Travelers (e.g. "for 4", "2 travelers", "solo")
        trav_m = re.search(r"\b(\d{1,2})\s*(?:people|persons|travelers|travellers|friends|adults|guests)\b", low)
        if trav_m:
            travelers = max(1, min(20, int(trav_m.group(1))))
        elif any(w in low for w in ("solo", "alone", "just me")):
            travelers = 1
        elif any(w in low for w in ("couple", "honeymoon")):
            travelers = 2
        else:
            travelers = 2

        if any(w in low for w in ("cheap", "budget", "backpack", "affordable", "low cost")):
            tier = "BUDGET"
        elif any(w in low for w in ("luxury", "5 star", "5-star", "premium", "resort")):
            tier = "LUXURY"
        else:
            tier = "MID_RANGE"

        wants_nearby = any(k in low for k in ("near me", "nearby", "around me", "my location", "closest", "near my"))

        # Check explicit hint first
        detected_name = (req.destination_hint or "").strip() or None
        catalog_row = None

        # Match real TravelAI catalog names inside current message first
        def _match_catalog(text_low: str) -> Optional[str]:
            if (
                self.ml_service is None
                or self.ml_service.dest_df is None
                or self.ml_service.dest_df.empty
            ):
                return None
            all_names = sorted(
                [str(x) for x in self.ml_service.dest_df["destination"].dropna().unique()],
                key=len,
                reverse=True,
            )
            for name in all_names:
                if re.search(rf"\b{re.escape(name.lower())}\b", text_low):
                    return name
            return None

        if not detected_name:
            detected_name = _match_catalog(low)

        # Strict destination phrase extraction (rejects English verbs like "to pack", "to visit")
        if not detected_name and not wants_nearby:
            detected_name = _extract_candidate_place_from_text(msg)

        # Conversation memory: inherit active place from recent history on contextual follow-ups
        has_referential = bool(re.search(r"\b(there|it|this\s+place|that\s+place|above|same\s+place)\b", low))
        is_general_switch = bool(GENERAL_TOPIC_RE.search(msg)) and not has_referential
        if not detected_name and not wants_nearby and not is_general_switch and req.history:
            for prev in reversed(req.history[-6:]):
                if prev.role == "user":
                    prev_cat = _match_catalog(prev.content.lower())
                    if prev_cat:
                        detected_name = prev_cat
                        break
                    prev_cand = _extract_candidate_place_from_text(prev.content)
                    if prev_cand:
                        detected_name = prev_cand
                        break

        if (
            detected_name
            and self.ml_service is not None
            and self.ml_service.dest_df is not None
            and not self.ml_service.dest_df.empty
        ):
            matches = self.ml_service.dest_df[
                self.ml_service.dest_df["destination"].str.lower() == detected_name.lower()
            ]
            if not matches.empty:
                catalog_row = matches.iloc[0]
                detected_name = str(catalog_row["destination"])

        return {
            "destination": detected_name,
            "catalog_row": catalog_row,
            "days": days,
            "travelers": travelers,
            "tier": tier,
            "wants_nearby": wants_nearby,
        }

    def _build_topic_followups(self, user_msg: str, dest_name: str, intent: dict, est: dict) -> List[str]:
        """Generates context-aware follow-up topics that skip whatever the user just asked."""
        low = (user_msg or "").lower()
        asked_itinerary = bool(re.search(r"\b(itinerary|day[-\s]?by[-\s]?day|day\s*wise|schedule|\d+\s*-?\s*day)\b", low))
        asked_budget = bool(re.search(r"\b(budget|cost|price|inr|₹|expense|under\s+\d)\b", low))
        asked_food = bool(re.search(r"\b(food|eat|restaurant|cafe|cuisine|dish|veg|thali)\b", low))
        asked_stay = bool(re.search(r"\b(hotel|stay|resort|hostel|room|lodge|accommodation)\b", low))
        asked_temple = bool(re.search(r"\b(temple|darshan|shrine|seva|aarti|puja|pilgrim)\b", low))
        asked_pack = bool(re.search(r"\b(pack|packing|safety|safe|clothes|dress)\b", low))
        asked_reach = bool(re.search(r"\b(reach|train|flight|bus|transport|route|distance)\b", low))
        asked_nearby = bool(re.search(r"\b(nearby|day\s+trip|around|nearest|excursion)\b", low))

        out: List[str] = []
        if asked_temple:
            out.append(f"Official booking & dress code tips for {dest_name}")
            out.append(f"Nearest temples & day trips from {dest_name}")
        if not asked_itinerary:
            out.append(f"Build a {intent['days']}-day itinerary for {dest_name}")
        if not asked_budget:
            out.append(f"Budget breakdown for {dest_name} under ₹{int(round(est['total'] * 0.85, -3)):,}")
        if not asked_food:
            out.append(f"Must-try local food & best restaurants in {dest_name}")
        if not asked_stay:
            out.append(f"Best areas & hotels to stay in {dest_name}")
        if not asked_nearby:
            out.append(f"Best nearby places & day trips from {dest_name}")
        if not asked_reach:
            out.append(f"How to reach {dest_name} & local transport")
        if not asked_pack:
            out.append(f"Packing & practical safety tips for {dest_name}")
        return out[:4]

    def _build_chat_system_prompt(self, context: Optional[dict], intent: dict) -> str:
        ist_now = datetime.now(timezone(timedelta(hours=5, minutes=30)))
        today_str = ist_now.strftime("%A, %B %d, %Y (%H:%M IST)")

        live_block = ""
        if context:
            place_names = ", ".join(p["name"] for p in context["top_places"]) or "none fetched"
            hotel_names = ", ".join(
                f"{h['name']} ({h['stars']}★)" if h.get("stars") else h["name"]
                for h in context["real_hotels"]
            ) or "none fetched"
            weather_str = context["weather"]["summary"] if context.get("weather") else "unavailable"
            live_block = (
                f"\n\nVERIFIED LIVE CONTEXT FOR {context['destination']}, {context['country']}:\n"
                f"- Live Weather Right Now: {weather_str}\n"
                f"- Best Season: {context.get('best_season') or 'check seasonal weather'}\n"
                f"- Verified Real Attractions: {place_names}\n"
                f"- Verified Real Hotels: {hotel_names}\n"
                f"- Realistic Estimate ({context['days']} days, {context['travelers']} travelers, {intent['tier']}, {context['rooms']} shared room(s)): "
                f"Total ~₹{int(context['estimated_total_inr']):,} (~₹{int(context['estimated_per_person_inr']):,}/person; "
                f"stay ~₹{int(context['room_per_night_inr']):,}/night, round-trip travel ~₹{int(context['round_trip_transport_inr']):,}).\n"
                "Use these verified live facts ONLY when relevant to the user's question (label costs as estimates)."
            )

        return (
            f"You are TravelAI, a sharp, accurate, real-time travel planning assistant. Today is {today_str}.\n"
            "STRICT ACCURACY & FOCUS RULES:\n"
            "1. Answer the user's EXACT question directly first and stay laser-focused on the requested topic. "
            "If they ask a focused question (e.g. darshan timings, packing, visas, food, or budget), answer that thoroughly without dumping an unsolicited full city guide or unrelated hotel/itinerary sections.\n"
            "2. Only include itinerary/budget/hotel tables when relevant to the user's request or when deep planning mode is requested.\n"
            "3. When suggesting places to visit, ONLY list famous, most-visited iconic landmarks (prioritizing major iconic temples in pilgrimage cities like Tirupati, Shirdi, Varanasi, Madurai, Puri, Amritsar, Ujjain, Rishikesh). NEVER list minor neighborhood parks, small shrines, offices, or unrelated towns.\n"
            "4. Be factually accurate and honest: never invent live seat availability, exact changing ticket fares, or private timings—when uncertain, tell travelers to verify on official portals (e.g., ttdevasthanams.ap.gov.in for Tirupati, sai.org.in for Shirdi).\n"
            "5. Format cleanly in scannable Markdown (### headings, concise **bold** bullets, compact tables when helpful).\n"
            "6. VERY IMPORTANT — on the absolute final line of your reply, output EXACTLY one machine-readable suggestion line containing 4 specific, natural follow-up topics that directly continue the exact place and topic you just answered (never repeat what you already fully covered, max 60 chars each, no quotes or numbers):\n"
            "[[FOLLOWUPS: Follow-up topic 1 | Follow-up topic 2 | Follow-up topic 3 | Follow-up topic 4]]"
            + live_block
        )

    async def _build_chat_context(self, req: ChatRequest, intent: dict) -> Optional[dict]:
        """Fetches live weather, real landmarks, real hotels, photos, Wikipedia & realistic INR pricing for Ask AI."""
        lat = lon = None
        dest_name = intent["destination"]
        country = ""
        category = ""
        best_season = ""
        catalog_daily = None
        catalog_row = intent["catalog_row"]
        ideal_days = intent["days"]

        if catalog_row is not None:
            lat = float(catalog_row["latitude"])
            lon = float(catalog_row["longitude"])
            country = str(catalog_row["country"])
            category = str(catalog_row["category"])
            best_season = str(catalog_row["best_season"])
            catalog_daily = float(catalog_row["avg_daily_cost_inr"])
            ideal_days = int(catalog_row.get("ideal_duration_days") or intent["days"])
        elif (intent["wants_nearby"] or not dest_name) and req.latitude is not None and req.longitude is not None:
            lat, lon = req.latitude, req.longitude
            rev = await self._reverse_geocode(lat, lon)
            dest_name = rev["city"]
            country = rev["country"]
            category = "Nearby"
        elif dest_name:
            geo = await self._geocode_place(dest_name)
            if geo:
                lat, lon, country = geo
            else:
                return None
        else:
            return None

        if lat is None or lon is None or not dest_name:
            return None

        weather, real_places, real_hotels, dest_photo, dest_wiki = await asyncio.gather(
            self._fetch_weather(lat, lon),
            self._fetch_real_places(lat, lon, category, limit=6, radius_m=20000),
            self._fetch_real_hotels(lat, lon, limit=4),
            self._fetch_place_photo(dest_name, country),
            asyncio.to_thread(self._fetch_wiki_info_sync, dest_name, country),
        )

        # Enrich top 4 landmarks with photos & Wikipedia links in parallel
        top_subset = real_places[:4]
        p_sem = asyncio.Semaphore(4)
        w_sem = asyncio.Semaphore(4)

        async def _p(nm: str):
            async with p_sem:
                return await self._fetch_place_photo(nm, dest_name)

        async def _w(nm: str):
            async with w_sem:
                return await asyncio.to_thread(self._fetch_wiki_info_sync, nm, dest_name)

        p_imgs, p_wikis = await asyncio.gather(
            asyncio.gather(*(_p(x["name"]) for x in top_subset)),
            asyncio.gather(*(_w(x["name"]) for x in top_subset)),
        )

        top_places = []
        for idx, pl in enumerate(real_places[:6]):
            dist_km = None
            if req.latitude is not None and req.longitude is not None:
                dist_km = round(haversine_km(req.latitude, req.longitude, pl["latitude"], pl["longitude"]), 1)
            img_u = p_imgs[idx] if idx < len(p_imgs) else None
            wk = p_wikis[idx] if idx < len(p_wikis) else None
            top_places.append({
                "name": pl["name"],
                "category": pl["category"],
                "distance_km": dist_km,
                "imageUrl": img_u,
                "wikiUrl": wk["url"] if wk else None,
                "mapsUrl": f"https://www.google.com/maps/search/?api=1&query={quote_plus(pl['name'] + ', ' + dest_name)}",
            })

        hotels_out = [
            {
                "name": h["name"],
                "tier": h["tier"],
                "stars": h.get("stars"),
                "website": h.get("website"),
                "mapsUrl": f"https://www.google.com/maps/search/?api=1&query={quote_plus(h['name'] + ' @' + str(h['latitude']) + ',' + str(h['longitude']))}",
            }
            for h in real_hotels[:4]
        ]

        est = self._estimate_costs(
            country=country,
            city=dest_name,
            catalog_daily_cost=catalog_daily,
            num_travelers=intent["travelers"],
            duration_days=intent["days"],
            tier=intent["tier"],
            transport_mode="FLIGHT",
        )

        followups = self._build_topic_followups(req.message, dest_name, intent, est)

        return {
            "destination": dest_name,
            "country": country,
            "category": category or "Explore",
            "best_season": best_season or None,
            "ideal_days": ideal_days,
            "days": intent["days"],
            "travelers": intent["travelers"],
            "imageUrl": dest_photo,
            "wikiUrl": dest_wiki["url"] if dest_wiki else None,
            "weather": weather,
            "estimated_daily_cost_inr": est["base_daily_pp"],
            "estimated_total_inr": est["total"],
            "estimated_per_person_inr": est["per_person"],
            "rooms": est["rooms"],
            "room_per_night_inr": est["room_per_night"],
            "round_trip_transport_inr": est["transit_total"],
            "top_places": top_places,
            "real_hotels": hotels_out,
            "suggested_followups": followups,
            "links": {
                "hotels_url": f"https://www.google.com/travel/hotels?q={quote_plus('hotels in ' + dest_name)}",
                "flights_url": f"https://www.google.com/travel/flights?q={quote_plus('flights to ' + dest_name)}",
                "maps_url": f"https://www.google.com/maps/search/?api=1&query={quote_plus(dest_name + (' ' + country if country else ''))}",
            },
        }

    async def chat(self, req: ChatRequest) -> dict:
        if not self.is_configured:
            raise RuntimeError(self.status()["instructions"])

        intent = self._extract_chat_intent(req)
        context = None
        try:
            context = await self._build_chat_context(req, intent)
        except Exception:
            context = None

        system_prompt = self._build_chat_system_prompt(context, intent)
        msgs = [{"role": m.role, "content": m.content} for m in req.history[-8:]]
        msgs.append({"role": "user", "content": req.message})
        try:
            raw_reply = await self._call_llm(system_prompt, msgs)
            clean_reply, dynamic_followups = _split_followups(raw_reply)
            if context and dynamic_followups:
                context = {**context, "suggested_followups": dynamic_followups}
            return {
                "provider": self.provider,
                "model": self.model,
                "reply": clean_reply or raw_reply,
                "context": context,
                "suggested_followups": dynamic_followups or (context or {}).get("suggested_followups", []),
            }
        except Exception:
            if context:
                return {
                    "provider": "live_data_fallback",
                    "model": "geoapify+wikipedia+openmeteo",
                    "reply": self._build_live_fallback_reply(context),
                    "context": context,
                    "suggested_followups": context.get("suggested_followups", []),
                }
            raise

    async def chat_stream(self, req: ChatRequest):
        """Yields Server-Sent Events (context, delta, done/error) for live typing UX."""
        if not self.is_configured:
            yield f"event: error\ndata: {json.dumps({'detail': self.status()['instructions']})}\n\n"
            return

        intent = self._extract_chat_intent(req)
        context = None
        try:
            context = await self._build_chat_context(req, intent)
        except Exception:
            context = None

        if context:
            def _sanitize_json(obj):
                if isinstance(obj, float):
                    return obj if math.isfinite(obj) else None
                if isinstance(obj, dict):
                    return {k: _sanitize_json(v) for k, v in obj.items()}
                if isinstance(obj, list):
                    return [_sanitize_json(x) for x in obj]
                return obj
            yield f"event: context\ndata: {json.dumps({'context': _sanitize_json(context)}, default=str, allow_nan=False)}\n\n"

        system_prompt = self._build_chat_system_prompt(context, intent)
        msgs = [{"role": m.role, "content": m.content} for m in req.history[-8:]]
        msgs.append({"role": "user", "content": req.message})

        # Hold back trailing [[FOLLOWUPS: ...]] marker so it never flashes in streamed text
        marker_prefix = "[[FOLLOWUPS:"
        hold_buf = ""
        found_marker = False
        yielded_any = False

        def _flush_safe_text(incoming: str):
            nonlocal hold_buf, found_marker
            hold_buf += incoming
            if found_marker:
                return ""
            marker_idx = hold_buf.upper().find(marker_prefix)
            if marker_idx >= 0:
                found_marker = True
                emit = hold_buf[:marker_idx]
                hold_buf = hold_buf[marker_idx:]
                return emit
            # If the buffer ends with a partial "[[" / "[[FOLLO" prefix, keep only that suffix
            max_keep = 0
            upper_buf = hold_buf.upper()
            for k in range(1, min(len(marker_prefix), len(upper_buf)) + 1):
                if marker_prefix.startswith(upper_buf[-k:]):
                    max_keep = k
            if max_keep > 0:
                emit = hold_buf[:-max_keep]
                hold_buf = hold_buf[-max_keep:]
                return emit
            emit = hold_buf
            hold_buf = ""
            return emit

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                if self.provider == "gemini":
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:streamGenerateContent?alt=sse"
                    contents = [
                        {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
                        for m in msgs
                    ]
                    payload = {
                        "system_instruction": {"parts": [{"text": system_prompt}]},
                        "contents": contents,
                    }
                    async with client.stream(
                        "POST",
                        url,
                        headers={"x-goog-api-key": self.api_key},
                        json=payload,
                    ) as resp:
                        resp.raise_for_status()
                        async for line in resp.aiter_lines():
                            if not line or not line.startswith("data:"):
                                continue
                            raw_data = line[5:].strip()
                            if not raw_data or raw_data == "[DONE]":
                                continue
                            try:
                                chunk = json.loads(raw_data)
                                cands = chunk.get("candidates") or []
                                parts = (cands[0].get("content") or {}).get("parts") or [] if cands else []
                                for part in parts:
                                    text = part.get("text") if isinstance(part, dict) else None
                                    if isinstance(text, str) and text:
                                        emit = _flush_safe_text(text)
                                        if emit:
                                            yielded_any = True
                                            yield f"event: delta\ndata: {json.dumps({'text': emit})}\n\n"
                            except Exception:
                                continue
                else:
                    base_url = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").rstrip("/")
                    url = f"{base_url}/chat/completions"
                    payload = {
                        "model": self.model,
                        "stream": True,
                        "messages": [{"role": "system", "content": system_prompt}] + msgs,
                    }
                    async with client.stream(
                        "POST",
                        url,
                        headers={"Authorization": f"Bearer {self.api_key}"},
                        json=payload,
                    ) as resp:
                        resp.raise_for_status()
                        async for line in resp.aiter_lines():
                            if not line or not line.startswith("data:"):
                                continue
                            raw_data = line[5:].strip()
                            if raw_data == "[DONE]":
                                break
                            try:
                                chunk = json.loads(raw_data)
                                choices = chunk.get("choices") or []
                                delta = (choices[0].get("delta") or {}).get("content") if choices else None
                                if isinstance(delta, str) and delta:
                                    emit = _flush_safe_text(delta)
                                    if emit:
                                        yielded_any = True
                                        yield f"event: delta\ndata: {json.dumps({'text': emit})}\n\n"
                            except Exception:
                                continue

            if hold_buf:
                tail_text, dynamic_followups = _split_followups(hold_buf)
                if tail_text and not found_marker:
                    yielded_any = True
                    yield f"event: delta\ndata: {json.dumps({'text': tail_text})}\n\n"
            else:
                dynamic_followups = []

            if yielded_any:
                if dynamic_followups:
                    yield f"event: followups\ndata: {json.dumps({'suggested_followups': dynamic_followups})}\n\n"
                elif context and context.get("suggested_followups"):
                    yield f"event: followups\ndata: {json.dumps({'suggested_followups': context['suggested_followups']})}\n\n"
                yield f"event: done\ndata: {json.dumps({'provider': self.provider, 'model': self.model})}\n\n"
                return
        except Exception as exc:
            import logging
            logging.getLogger("voyageai.ai").exception("Streaming LLM failed: %s", exc)
            if yielded_any:
                yield f"event: error\ndata: {json.dumps({'detail': 'The reply was interrupted before finishing. Please try sending again.'})}\n\n"
                return

        if context and not yielded_any:
            fallback = self._build_live_fallback_reply(context)
            words = fallback.split(" ")
            for i in range(0, len(words), 6):
                piece = " ".join(words[i : i + 6])
                if i + 6 < len(words):
                    piece += " "
                yield f"event: delta\ndata: {json.dumps({'text': piece})}\n\n"
                await asyncio.sleep(0.015)
            yield f"event: done\ndata: {json.dumps({'provider': 'live_data_fallback', 'model': 'geoapify+wikipedia+openmeteo'})}\n\n"
            return

        if not yielded_any:
            yield f"event: error\ndata: {json.dumps({'detail': 'The AI assistant is temporarily busy right now. Please try again.'})}\n\n"

    async def _fetch_weather(self, lat: float, lon: float) -> Optional[dict]:
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                r = await client.get(
                    "https://api.open-meteo.com/v1/forecast",
                    params={
                        "latitude": lat,
                        "longitude": lon,
                        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
                        "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
                        "forecast_days": 5,
                        "timezone": "auto",
                    },
                )
                if r.status_code == 200:
                    d = r.json()
                    cur = d.get("current", {})
                    temp = cur.get("temperature_2m")
                    hum = cur.get("relative_humidity_2m")
                    wind = cur.get("wind_speed_10m")
                    parts = []
                    if temp is not None:
                        parts.append(f"{temp}°C")
                    if hum is not None:
                        parts.append(f"Humidity {hum}%")
                    if wind is not None:
                        parts.append(f"Wind {wind} km/h")
                    return {
                        "source": "open-meteo.com",
                        "current_temp_c": temp,
                        "humidity_pct": hum,
                        "wind_kmh": wind,
                        "summary": ", ".join(parts) if parts else "Live weather loaded",
                    }
        except Exception:
            return None
        return None

    @property
    def geoapify_key(self) -> str:
        return os.getenv("GEOAPIFY_API_KEY", "").strip()

    async def _geocode_place(
        self,
        name: str,
        bias_lat: Optional[float] = None,
        bias_lon: Optional[float] = None,
    ) -> Optional[tuple[float, float, str]]:
        cache_key = re.sub(r"\s+", " ", (name or "").strip().lower())
        if bias_lat is not None and bias_lon is not None:
            cache_key = f"{cache_key}@{round(bias_lat, 2)},{round(bias_lon, 2)}"
        if not cache_key:
            return None
        with self._cache_lock:
            if cache_key in self._geo_cache:
                self._geo_cache.move_to_end(cache_key)
                return self._geo_cache[cache_key]

        result: Optional[tuple[float, float, str]] = None
        # 1. Primary: Geoapify Geocoding API when configured
        if self.geoapify_key:
            try:
                params = {
                    "text": name,
                    "format": "json",
                    "lang": "en",
                    "limit": "1",
                    "apiKey": self.geoapify_key,
                }
                if bias_lat is not None and bias_lon is not None:
                    params["bias"] = f"proximity:{bias_lon},{bias_lat}"
                async with httpx.AsyncClient(timeout=8.0) as client:
                    r = await client.get(
                        "https://api.geoapify.com/v1/geocode/search",
                        params=params,
                    )
                    if r.status_code == 200:
                        hits = r.json().get("results") or []
                        if hits:
                            h = hits[0]
                            result = (float(h["lat"]), float(h["lon"]), str(h.get("country") or ""))
            except Exception:
                pass
        # 2. Fallback: OpenStreetMap Nominatim (with optional viewbox bias)
        if result is None:
            try:
                n_params = {"q": name, "format": "jsonv2", "addressdetails": "1", "limit": "1"}
                if bias_lat is not None and bias_lon is not None:
                    d = 0.45
                    n_params["viewbox"] = f"{bias_lon - d},{bias_lat + d},{bias_lon + d},{bias_lat - d}"
                async with httpx.AsyncClient(timeout=6.0) as client:
                    r = await client.get(
                        "https://nominatim.openstreetmap.org/search",
                        params=n_params,
                        headers={"User-Agent": "TravelAI-SmartTravelPlanner/1.0"},
                    )
                    if r.status_code == 200 and r.json():
                        hit = r.json()[0]
                        country = hit.get("address", {}).get("country", "")
                        result = (float(hit["lat"]), float(hit["lon"]), country)
            except Exception:
                result = None
        self._lru_put(self._geo_cache, cache_key, result)
        return result

    async def _fetch_wikidata_sitelinks(self, qids: List[str]) -> dict[str, int]:
        """Batch-fetches Wikidata sitelink counts (global language coverage) to rank truly iconic places first."""
        clean_qids = list(dict.fromkeys(q.strip() for q in qids if q and re.fullmatch(r"Q\d+", q.strip())))
        result: dict[str, int] = {}
        missing: List[str] = []
        with self._cache_lock:
            for q in clean_qids:
                if q in self._wikidata_cache:
                    self._wikidata_cache.move_to_end(q)
                    result[q] = self._wikidata_cache[q]
                else:
                    missing.append(q)
        if not missing:
            return result
        headers = {"User-Agent": "TravelAI-SmartTravelPlanner/1.0 (https://voyageai-travel-planner-pi.vercel.app)"}
        try:
            async with httpx.AsyncClient(timeout=6.0, headers=headers) as client:
                for i in range(0, min(len(missing), 50), 50):
                    batch = missing[i : i + 50]
                    r = await client.get(
                        "https://www.wikidata.org/w/api.php",
                        params={
                            "action": "wbgetentities",
                            "ids": "|".join(batch),
                            "props": "sitelinks",
                            "format": "json",
                        },
                    )
                    if r.status_code == 200:
                        entities = (r.json() or {}).get("entities") or {}
                        for q in batch:
                            cnt = len(((entities.get(q) or {}).get("sitelinks")) or {})
                            result[q] = cnt
                            self._lru_put(self._wikidata_cache, q, cnt)
        except Exception:
            pass
        return result

    async def _fetch_real_places(
        self, lat: float, lon: float, category: str, limit: int = 24, radius_m: int = 20000
    ) -> List[dict]:
        """Fetches ONLY the most important, famous, most-visited attractions around (lat, lon) via Geoapify + Wikidata."""
        if not self.geoapify_key:
            return []

        # Include major places of worship so iconic temples/shrines are always captured
        # (strictly gated below so minor local shrines are dropped!).
        famous_cats = "tourism.sights,heritage,tourism.attraction,entertainment.museum,religion.place_of_worship"
        extra_cats: List[str] = []
        cl = (category or "").lower()
        if "beach" in cl:
            extra_cats.extend(["beach", "natural"])
        elif "mountain" in cl or "nature" in cl or "adventure" in cl:
            extra_cats.extend(["natural", "leisure.park"])
        elif "heritage" in cl or "culture" in cl:
            extra_cats.append("building.historic")
        else:
            extra_cats.extend(["building.historic", "beach", "natural"])

        features = []
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                reqs = [
                    client.get(
                        "https://api.geoapify.com/v2/places",
                        params={
                            "categories": famous_cats,
                            "conditions": "named",
                            "filter": f"circle:{lon},{lat},{radius_m}",
                            "lang": "en",
                            "limit": "80",
                            "apiKey": self.geoapify_key,
                        },
                    )
                ]
                if extra_cats:
                    reqs.append(
                        client.get(
                            "https://api.geoapify.com/v2/places",
                            params={
                                "categories": ",".join(extra_cats),
                                "conditions": "named",
                                "filter": f"circle:{lon},{lat},{radius_m}",
                                "lang": "en",
                                "limit": "30",
                                "apiKey": self.geoapify_key,
                            },
                        )
                    )
                responses = await asyncio.gather(*reqs)
                for resp in responses:
                    if resp.status_code == 200:
                        features.extend(resp.json().get("features") or [])
        except Exception:
            return []

        seen = set()
        generic_names = {
            "park", "garden", "temple", "mandir", "church", "mosque", "masjid", "shrine",
            "beach", "lake", "viewpoint", "monument", "museum", "ground", "statue",
            "circle", "chowk", "square", "bazaar", "market", "road", "street", "bridge",
            "gate", "entrance", "hall", "tower", "ghat", "fort", "palace",
        }
        noise_words = (
            "bsnl", "office", "headquarter", "parking", "toilet", "restroom", "washroom",
            "atm", "bank", "hospital", "clinic", "pharmacy", "school", "college",
            "university", "institute", "playground", "play ground", "children park",
            "colony", "ward ", "sector ", "police", "post office", "petrol", "diesel",
            "gas station", "water tank", "marriage hall", "kalyana mandapam",
            "community hall", "dharamshala lodge", "dharamshala guest", "yatri niwas", "lodge", "hostel", "guest house",
            "ticket counter", "booking office", "queue complex", "bus stop", "bus stand",
            "depot", "auto stand", "taxi stand", "junction", "roundabout", "flyover",
            "toll plaza", "railway", "metro station", "substation", "godown", "warehouse",
            "apartment", "residency", "enclave", "supermarket", "grocery", "medical",
            "gate no", "gate #", "exit gate", "entry gate", "check post", "workshop",
            "garage", "municipal", "panchayat", "corporation", "collectorate", "stadium",
            "gym", "fitness", "salon", "station", "dining hall", "bhojanalaya", "canteen",
        )
        major_worship_terms = (
            "samadhi", "sansthan", "jyotirlinga", "shakti", "dham", "sai baba", "saibaba",
            "dwarkamai", "chavadi", "mahakal", "somnath", "kashi vishwanath", "meenakshi",
            "jagannath", "golden temple", "tirumala", "venkateswara", "venkateshwara",
            "padmavathi", "srikalahasti", "badrinath", "kedarnath", "vaishno devi",
            "sabarimala", "rameshwaram", "ramanathaswamy", "brihadeeswarar", "iskcon",
        )
        candidates: List[dict] = []
        for feat in features:
            props = feat.get("properties") or {}
            raw = (props.get("datasource") or {}).get("raw") or {}
            name = str(raw.get("name:en") or props.get("name") or "").strip()
            if len(name) < 4:
                continue
            low = name.lower()
            if (
                low in seen
                or low in generic_names
                or any(nw in low for nw in noise_words)
                or re.search(r"\bgate\s*\d+\b|\bblock\s+[a-z0-9]+\b|\bphase\s+\d+\b", low)
            ):
                continue
            seen.add(low)

            p_lat = props.get("lat")
            p_lon = props.get("lon")
            if p_lat is None or p_lon is None:
                continue

            cats = props.get("categories") or []
            has_wiki = bool(raw.get("wikipedia"))
            qid = str(raw.get("wikidata") or "").strip()
            has_wikidata = bool(qid and re.fullmatch(r"Q\d+", qid))
            has_website = bool(props.get("website") or raw.get("website"))
            is_worship = any(c.startswith("religion.place_of_worship") for c in cats)
            is_major_named_worship = is_worship and any(t in low for t in major_worship_terms)
            is_primary_sight = any(c in ("tourism.sights", "heritage", "tourism.attraction") for c in cats)
            is_supporting_sight = any(c in ("entertainment.museum", "beach", "building.historic") for c in cats)

            # Critical: skip minor unmapped corner shrines/temples/parks that have NO Wikipedia, Wikidata, website, or iconic pilgrimage name
            if is_worship and not (has_wiki or has_wikidata or has_website or is_major_named_worship):
                continue
            if not is_primary_sight and not is_worship and not (has_wiki or has_wikidata or has_website):
                continue
            if "statue" in low and not (has_wiki or has_wikidata):
                continue

            base_score = 0.0
            if has_wiki:
                base_score += 8.0
            if has_wikidata:
                base_score += 6.0
            if is_major_named_worship:
                base_score += 6.0
            if is_primary_sight:
                base_score += 4.0
            if is_supporting_sight or (is_worship and (has_wiki or has_wikidata or has_website)):
                base_score += 3.0
            if has_website:
                base_score += 2.0

            short_cat = "Attraction"
            bad_cat_tokens = {"yes", "no", "restaurant", "catering", "amenity", "tourism"}
            if is_worship:
                short_cat = "Temple / Shrine"
            else:
                for c in cats:
                    if "." in c:
                        tok = c.split(".")[-1].replace("_", " ").strip().lower()
                        if tok in bad_cat_tokens or len(tok) < 3:
                            continue
                        if tok == "unesco":
                            short_cat = "UNESCO Site"
                        elif tok == "sights":
                            short_cat = "Landmark"
                        else:
                            short_cat = tok.title()
                        break

            candidates.append({
                "name": name,
                "address": str(props.get("address_line2") or props.get("formatted") or "").strip(),
                "category": short_cat,
                "latitude": round(float(p_lat), 6),
                "longitude": round(float(p_lon), 6),
                "has_wiki": has_wiki,
                "wikidata": qid if has_wikidata else "",
                "base_score": base_score,
                "is_primary": is_primary_sight or is_worship,
                "is_major_named_worship": is_major_named_worship,
                "is_supporting_sight": is_supporting_sight,
                "has_website": has_website,
            })

        # Sort by base_score and fetch Wikidata sitelink counts for the top 50 candidates in one fast call
        candidates.sort(key=lambda x: x["base_score"], reverse=True)
        qids = [c["wikidata"] for c in candidates[:50] if c["wikidata"]]
        sitelinks_map = await self._fetch_wikidata_sitelinks(qids) if qids else {}

        scored: List[tuple[float, dict]] = []
        for c in candidates:
            sl = sitelinks_map.get(c["wikidata"], 0)
            # Don't penalize globally famous landmarks when OSM only tagged wikidata (without wikipedia tag)
            wiki_bonus = 8.0 if (c["has_wiki"] or sl >= 1) else 0.0
            cat_bonus = 4.0 if c["is_primary"] else (3.0 if c["is_supporting_sight"] else 0.0)
            web_bonus = 2.0 if c["has_website"] else 0.0
            name_bonus = 6.0 if c["is_major_named_worship"] else 0.0
            total_score = wiki_bonus + (6.0 if c["wikidata"] else 0.0) + cat_bonus + web_bonus + name_bonus + (math.log1p(sl) * 7.5 if sl > 0 else 0.0)
            is_iconic = bool(c["has_wiki"] or sl >= 3 or c["is_major_named_worship"] or (c["wikidata"] and c["is_primary"]))
            scored.append((
                total_score,
                {
                    "name": c["name"],
                    "address": c["address"],
                    "category": c["category"],
                    "latitude": c["latitude"],
                    "longitude": c["longitude"],
                    "has_wiki": bool(c["has_wiki"] or sl >= 1),
                    "wiki_sitelinks": sl,
                    "is_iconic": is_iconic,
                    "importance_score": round(total_score, 1),
                },
            ))

        # Sort strictly most-important / most-visited first
        scored.sort(key=lambda x: (1 if x[1]["is_iconic"] else 0, x[0]), reverse=True)

        # Hard quality gate: keep ONLY important/notable landmarks; only relax for tiny towns with < 5 notable hits
        strict_pool = [pair for pair in scored if pair[1]["is_iconic"] or pair[0] >= 10.0]
        min_needed = min(limit, 5)
        if len(strict_pool) < min_needed:
            active_pool = [pair for pair in scored if pair[0] >= 6.0]
            if len(active_pool) < 3:
                active_pool = strict_pool or [pair for pair in scored if pair[0] >= 4.5]
        else:
            active_pool = strict_pool

        # Diversify slightly while NEVER dropping closely spaced iconic temples/landmarks (e.g. Samadhi Mandir + Dwarkamai)
        chosen_list: List[dict] = []
        overflow_list: List[dict] = []
        for _, item in active_pool:
            min_gap = 0.08 if item["is_iconic"] else 0.35
            too_close = any(
                haversine_km(item["latitude"], item["longitude"], prev["latitude"], prev["longitude"]) < min_gap
                for prev in chosen_list
            )
            if not too_close:
                chosen_list.append(item)
            else:
                overflow_list.append(item)
            if len(chosen_list) >= limit:
                break
        if len(chosen_list) < min_needed and overflow_list:
            chosen_list.extend(overflow_list[: min_needed - len(chosen_list)])

        # Supplement tiny towns (like Shirdi) with real Wikipedia landmarks if Geoapify had < 3 iconic hits
        if len([p for p in chosen_list if p.get("is_iconic")]) < 3 and len(chosen_list) < min_needed:
            try:
                wiki_headers = {"User-Agent": "TravelAI-SmartTravelPlanner/1.0 (https://voyageai-travel-planner-pi.vercel.app)"}
                valid_desc_words = (
                    "temple", "shrine", "fort", "palace", "monument", "ghat", "museum",
                    "waterfall", "lake", "beach", "cave", "monastery", "church", "mosque",
                    "gurdwara", "cathedral", "memorial", "sanctuary", "national park",
                    "heritage", "historic", "stepwell", "observatory", "pilgrimage", "tomb",
                )
                async with httpx.AsyncClient(timeout=6.0, headers=wiki_headers) as client:
                    wr = await client.get(
                        "https://en.wikipedia.org/w/api.php",
                        params={
                            "action": "query",
                            "generator": "geosearch",
                            "ggscoord": f"{lat}|{lon}",
                            "ggsradius": str(min(10000, radius_m)),
                            "ggslimit": "40",
                            "prop": "coordinates|description|pageprops",
                            "ppprop": "wikibase_item",
                            "format": "json",
                        },
                    )
                    if wr.status_code == 200:
                        wpages = list(((wr.json() or {}).get("query") or {}).get("pages", {}).values())
                        existing_names = {p["name"].lower() for p in chosen_list}
                        for wp in wpages:
                            title = str(wp.get("title") or "").strip()
                            desc = str(wp.get("description") or "").strip()
                            desc_low = desc.lower()
                            if not title or title.lower() in existing_names:
                                continue
                            if not any(kw in desc_low for kw in valid_desc_words):
                                continue
                            coord = (wp.get("coordinates") or [{}])[0]
                            w_lat, w_lon = coord.get("lat"), coord.get("lon")
                            if w_lat is None or w_lon is None:
                                continue
                            is_t = any(k in desc_low for k in ("temple", "shrine", "gurdwara", "church", "mosque", "cathedral", "monastery"))
                            if any(
                                haversine_km(float(w_lat), float(w_lon), prev["latitude"], prev["longitude"]) < 0.2
                                for prev in chosen_list
                            ):
                                continue
                            chosen_list.append({
                                "name": title,
                                "address": desc,
                                "category": "Temple / Shrine" if is_t else "Landmark",
                                "latitude": round(float(w_lat), 6),
                                "longitude": round(float(w_lon), 6),
                                "has_wiki": True,
                                "wiki_sitelinks": 1,
                                "is_iconic": True,
                                "importance_score": 20.0,
                            })
                            existing_names.add(title.lower())
                            if len(chosen_list) >= limit:
                                break
            except Exception:
                pass

        return chosen_list[:limit]

    async def _fetch_place_photo(self, place_name: str, city: str) -> Optional[str]:
        """Fetches a real photo URL for an individual landmark (optional Pexels -> free Wikipedia fallback)."""
        clean_place = str(place_name or "").strip()
        clean_city = str(city or "").strip()
        if len(clean_place) < 3:
            return None
        low_place = clean_place.lower()
        if any(w in low_place for w in SKIP_PHOTO_WORDS) or low_place == clean_city.lower():
            return None

        cache_key = f"{low_place}|{clean_city.lower()}"
        with self._cache_lock:
            if cache_key in self._photo_cache:
                self._photo_cache.move_to_end(cache_key)
                return self._photo_cache[cache_key]

        query_text = clean_place if clean_city.lower() in low_place else f"{clean_place} {clean_city}".strip()
        found: Optional[str] = None

        # 1. Optional Pexels API (higher consistency when configured)
        if self.pexels_key:
            try:
                async with httpx.AsyncClient(timeout=6.0) as client:
                    r = await client.get(
                        "https://api.pexels.com/v1/search",
                        params={"query": query_text, "per_page": "1", "orientation": "landscape"},
                        headers={"Authorization": self.pexels_key},
                    )
                    if r.status_code == 200:
                        photos = r.json().get("photos") or []
                        if photos:
                            src = photos[0].get("src") or {}
                            candidate = str(src.get("medium") or src.get("large") or "")
                            if _is_usable_photo_url(candidate):
                                found = candidate
            except Exception:
                pass

        # 2. Free default: Wikipedia / Wikimedia pageimages (zero API key required)
        if not found:
            try:
                async with httpx.AsyncClient(timeout=6.0, headers={"User-Agent": "TravelAI-SmartTravelPlanner/1.0 (https://voyageai-travel-planner-pi.vercel.app)"}) as client:
                    r = await client.get(
                        "https://en.wikipedia.org/w/api.php",
                        params={
                            "action": "query",
                            "generator": "search",
                            "gsrsearch": query_text,
                            "gsrlimit": "8",
                            "prop": "coordinates|pageimages|description|pageprops",
                            "colimit": "max",
                            "piprop": "thumbnail",
                            "pithumbsize": "960",
                            "format": "json",
                        },
                    )
                    if r.status_code == 200:
                        pages = (r.json().get("query") or {}).get("pages") or {}
                        best_score = -10**9
                        for page in pages.values():
                            if "disambiguation" in (page.get("pageprops") or {}):
                                continue
                            title = str(page.get("title") or "").strip()
                            desc = str(page.get("description") or "").strip()
                            if PERSON_DESC_RE.search(desc):
                                continue
                            has_coords = bool(page.get("coordinates"))
                            if not has_coords and title.lower() != low_place:
                                continue
                            idx = int(page.get("index", 999))
                            thumb = page.get("thumbnail") or {}
                            src = str(thumb.get("source") or "")
                            w = int(thumb.get("width") or 0)
                            h = int(thumb.get("height") or 0)
                            if not _is_usable_photo_url(src) or w < 380 or h < 240:
                                continue
                            ratio = w / max(1, h)
                            if ratio < 0.72 or ratio > 2.65:
                                continue
                            if h > w * 1.05 and w < 460:
                                continue
                            score = (20 if ratio >= 1.1 else 8 if ratio >= 0.95 else 0) + (10 if has_coords else 0) - idx * 3
                            if score > best_score:
                                best_score = score
                                found = src
            except Exception:
                pass

        self._lru_put(self._photo_cache, cache_key, found)
        return found

    def _fetch_wiki_info_sync(self, place_name: str, city: str) -> Optional[dict]:
        """Fetches real concise landmark summary and Wikipedia URL via wikipedia-api."""
        wiki_client = self._get_thread_wiki_client()
        if wiki_client is None:
            return None
        clean = str(place_name or "").strip()
        if "," in clean:
            clean = clean.split(",", 1)[0].strip()
        clean_city = str(city or "").strip()
        if len(clean) < 3:
            return None
        low = clean.lower()
        if any(w in low for w in SKIP_PHOTO_WORDS) or low == clean_city.lower():
            return None

        cache_key = f"{low}|{clean_city.lower()}"
        with self._cache_lock:
            if cache_key in self._wiki_cache:
                self._wiki_cache.move_to_end(cache_key)
                return self._wiki_cache[cache_key]

        result: Optional[dict] = None
        candidates = [clean]
        if clean_city and clean_city.lower() not in low:
            candidates.append(f"{clean}, {clean_city}")

        for title in candidates:
            try:
                page = wiki_client.page(title)
                if not page.exists():
                    continue
                raw_sum = " ".join((page.summary or "").split())
                if len(raw_sum) < 40 or "may refer to:" in raw_sum[:160].lower():
                    continue
                # Trim cleanly to 1-2 sentences (<= 230 chars)
                short = raw_sum[:230]
                if len(raw_sum) > 230:
                    last_dot = short.rfind(". ")
                    short = (short[: last_dot + 1] if last_dot > 80 else short.rstrip() + "...")
                result = {"summary": short, "url": str(page.fullurl)}
                break
            except Exception:
                continue

        self._lru_put(self._wiki_cache, cache_key, result)
        return result

    async def _reverse_geocode(self, lat: float, lon: float) -> dict:
        """Resolves a GPS coordinate to city/state/country (Geoapify primary, Nominatim fallback)."""
        if self.geoapify_key:
            try:
                async with httpx.AsyncClient(timeout=8.0) as client:
                    r = await client.get(
                        "https://api.geoapify.com/v1/geocode/reverse",
                        params={
                            "lat": lat,
                            "lon": lon,
                            "format": "json",
                            "lang": "en",
                            "apiKey": self.geoapify_key,
                        },
                    )
                    if r.status_code == 200:
                        hits = r.json().get("results") or []
                        if hits:
                            h = hits[0]
                            city = str(h.get("city") or h.get("town") or h.get("county") or h.get("district") or h.get("state_district") or "").strip()
                            state = str(h.get("state") or "").strip()
                            country = str(h.get("country") or "").strip()
                            label = ", ".join(p for p in (city, state, country) if p) or "Your Current Area"
                            return {"city": city or state or "Your Area", "state": state, "country": country, "label": label}
            except Exception:
                pass
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                r = await client.get(
                    "https://nominatim.openstreetmap.org/reverse",
                    params={"lat": lat, "lon": lon, "format": "jsonv2"},
                    headers={"User-Agent": "TravelAI-SmartTravelPlanner/1.0"},
                )
                if r.status_code == 200:
                    addr = r.json().get("address") or {}
                    city = str(addr.get("city") or addr.get("town") or addr.get("village") or addr.get("county") or "").strip()
                    state = str(addr.get("state") or "").strip()
                    country = str(addr.get("country") or "").strip()
                    label = ", ".join(p for p in (city, state, country) if p) or "Your Current Area"
                    return {"city": city or state or "Your Area", "state": state, "country": country, "label": label}
        except Exception:
            pass
        return {"city": "Your Area", "state": "", "country": "", "label": "Your Current Area"}

    async def get_nearby_places(self, req: NearbyPlacesRequest) -> dict:
        """Returns real nearby top attractions, weather, Wikipedia facts, and photos around the user's GPS point."""
        radius_m = int(req.radius_km * 1000)
        location_info, weather, real_places = await asyncio.gather(
            self._reverse_geocode(req.latitude, req.longitude),
            self._fetch_weather(req.latitude, req.longitude),
            self._fetch_real_places(
                req.latitude,
                req.longitude,
                req.category or "",
                limit=req.limit,
                radius_m=radius_m,
            ),
        )
        city_label = location_info["city"]

        # Annotate exact straight-line distance from user's location and enrich photos + Wikipedia summaries
        photo_sem = asyncio.Semaphore(6)
        wiki_sem = asyncio.Semaphore(5)

        async def _safe_photo(p_name: str) -> Optional[str]:
            async with photo_sem:
                return await self._fetch_place_photo(p_name, city_label)

        async def _safe_wiki(p_name: str) -> Optional[dict]:
            async with wiki_sem:
                return await asyncio.to_thread(self._fetch_wiki_info_sync, p_name, city_label)

        photos, wikis = await asyncio.gather(
            asyncio.gather(*(_safe_photo(p["name"]) for p in real_places)),
            asyncio.gather(*(_safe_wiki(p["name"]) for p in real_places)),
        )

        enriched: List[dict] = []
        for p, photo_url, wiki_info in zip(real_places, photos, wikis):
            dist_km = round(haversine_km(req.latitude, req.longitude, p["latitude"], p["longitude"]), 1)
            directions_url = (
                f"https://www.google.com/maps/dir/?api=1"
                f"&origin={req.latitude},{req.longitude}"
                f"&destination={p['latitude']},{p['longitude']}"
                f"&travelmode=driving"
            )
            enriched.append({
                **p,
                "distance_km": dist_km,
                "imageUrl": photo_url,
                "wikiSummary": wiki_info["summary"] if wiki_info else None,
                "wikiUrl": wiki_info["url"] if wiki_info else None,
                "directions_url": directions_url,
            })

        # Sort closest landmarks first while keeping Wikipedia/iconic places prominent
        enriched.sort(key=lambda x: (0 if x.get("wikiUrl") or x.get("imageUrl") else 1, x["distance_km"]))

        return {
            "location": location_info,
            "radius_km": req.radius_km,
            "weather": weather,
            "places": enriched,
        }

    def _cluster_places_by_zone(self, places: List[dict], num_days: int) -> List[List[dict]]:
        """Groups landmarks into contiguous geographic zones around their centroid so each day avoids zig-zagging."""
        if not places:
            return []
        if num_days <= 1 or len(places) < num_days * 2:
            return [places]
        c_lat = sum(p["latitude"] for p in places) / len(places)
        c_lon = sum(p["longitude"] for p in places) / len(places)
        ordered = sorted(
            places,
            key=lambda p: math.atan2(p["latitude"] - c_lat, p["longitude"] - c_lon),
        )
        zones: List[List[dict]] = []
        base, rem = divmod(len(ordered), num_days)
        idx = 0
        for d in range(num_days):
            size = base + (1 if d < rem else 0)
            zones.append(ordered[idx : idx + size])
            idx += size
        return [z for z in zones if z]

    def _optimize_day_order(self, items: List[dict], is_first_day: bool, is_last_day: bool) -> List[dict]:
        """Reorders stops only when none carry strict time-of-day anchors, preserving slot costs."""
        if len(items) < 3 or len(items) > 5:
            return items
        if any(it.get("latitude") is None or it.get("longitude") is None for it in items):
            return items

        # Avoid scrambling time-anchored stops (e.g., Sunset/Evening/Aarti/Dinner/Lunch/Sunrise/Breakfast)
        anchor_re = re.compile(
            r"\b(arrive|depart|check[\s-]?out|sunrise|breakfast|lunch|midday|sunset|aarti|dinner|evening|night\s+market|morning)\b",
            re.IGNORECASE,
        )
        pin_first = is_first_day and "arrive" in (items[0].get("activityTitle") or "").lower()
        pin_last = is_last_day and any(
            k in (items[-1].get("activityTitle") or "").lower() for k in ("depart", "check out", "check-out")
        )
        start_idx = 1 if pin_first else 0
        end_idx = len(items) - 1 if pin_last else len(items)
        movable = items[start_idx:end_idx]
        if len(movable) < 2:
            return items
        if any(anchor_re.search((it.get("activityTitle") or "")) for it in movable):
            return items

        original_slots = [it.get("timeSlot") for it in items]
        original_costs = [it.get("estimatedCost") for it in items]
        best_order = movable
        best_dist = float("inf")
        prefix = items[:start_idx]
        suffix = items[end_idx:]

        for perm in itertools.permutations(movable):
            seq = prefix + list(perm) + suffix
            dist = sum(
                haversine_km(
                    seq[i]["latitude"], seq[i]["longitude"],
                    seq[i + 1]["latitude"], seq[i + 1]["longitude"],
                )
                for i in range(len(seq) - 1)
            )
            if dist < best_dist:
                best_dist = dist
                best_order = list(perm)

        reordered = prefix + best_order + suffix
        for i, it in enumerate(reordered):
            if original_slots[i]:
                it["timeSlot"] = original_slots[i]
            if original_costs[i] is not None:
                it["estimatedCost"] = original_costs[i]
        return reordered

    async def _fetch_real_hotels(self, lat: float, lon: float, limit: int = 6) -> List[dict]:
        """Fetches real, currently existing hotels/stays around (lat, lon) via Geoapify Places API."""
        if not self.geoapify_key:
            return []
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                r = await client.get(
                    "https://api.geoapify.com/v2/places",
                    params={
                        "categories": "accommodation.hotel,accommodation.guest_house,accommodation.hostel",
                        "filter": f"circle:{lon},{lat},15000",
                        "bias": f"proximity:{lon},{lat}",
                        "lang": "en",
                        "limit": "30",
                        "apiKey": self.geoapify_key,
                    },
                )
                if r.status_code != 200:
                    return []
                features = r.json().get("features") or []
        except Exception:
            return []

        seen = set()
        hotels: List[tuple[int, dict]] = []
        for feat in features:
            props = feat.get("properties") or {}
            raw = (props.get("datasource") or {}).get("raw") or {}
            name = str(raw.get("name:en") or props.get("name") or "").strip()
            if len(name) < 3:
                continue
            low = name.lower()
            if low in seen:
                continue
            seen.add(low)
            p_lat = props.get("lat")
            p_lon = props.get("lon")
            if p_lat is None or p_lon is None:
                continue
            raw = (props.get("datasource") or {}).get("raw") or {}
            stars_raw = raw.get("stars")
            try:
                stars_f = float(stars_raw) if stars_raw else float("nan")
                stars = int(stars_f) if math.isfinite(stars_f) else None
            except (TypeError, ValueError):
                stars = None
            website = str(props.get("website") or raw.get("website") or "").strip()
            cats = props.get("categories") or []
            if stars and stars >= 4:
                tier = "LUXURY"
            elif stars and stars == 3:
                tier = "MID_RANGE"
            elif any("hostel" in c or "guest_house" in c for c in cats):
                tier = "BUDGET"
            else:
                tier = "HOTEL"

            rank = (stars or 0) * 2 + (3 if website else 0) + (2 if "accommodation.hotel" in cats else 0)
            hotels.append((
                rank,
                {
                    "name": name,
                    "tier": tier,
                    "stars": stars,
                    "address": str(props.get("address_line2") or props.get("formatted") or "").strip(),
                    "website": website if website.startswith(("http://", "https://")) else None,
                    "latitude": round(float(p_lat), 6),
                    "longitude": round(float(p_lon), 6),
                    "source": "geoapify",
                },
            ))

        hotels.sort(key=lambda x: x[0], reverse=True)
        return [h for _, h in hotels[:limit]]

    def _build_leg(self, p_from: dict, p_to: dict, dist_km: float, duration_min: Optional[int], mode: str) -> dict:
        gmode = "walking" if mode == "walk" else "driving"
        lat1, lon1 = float(p_from["latitude"]), float(p_from["longitude"])
        lat2, lon2 = float(p_to["latitude"]), float(p_to["longitude"])
        air_km = round(haversine_km(lat1, lon1, lat2, lon2), 1)
        return {
            "from": p_from.get("locationName") or p_from.get("activityTitle") or p_from.get("name"),
            "to": p_to.get("locationName") or p_to.get("activityTitle") or p_to.get("name"),
            "from_lat": round(lat1, 6),
            "from_lon": round(lon1, 6),
            "to_lat": round(lat2, 6),
            "to_lon": round(lon2, 6),
            "distance_km": round(float(dist_km), 2),
            "air_distance_km": air_km,
            "duration_min": duration_min,
            "google_maps_url": (
                f"https://www.google.com/maps/dir/?api=1&origin={lat1},{lon1}&destination={lat2},{lon2}&travelmode={gmode}&dir_action=navigate"
            ),
        }

    async def _compute_day_route(self, items: List[dict], mode: str = "drive") -> Optional[dict]:
        """Computes real road distance & travel time between a day's stops via Geoapify, OSRM, or Haversine."""
        norm_mode = "walk" if mode == "walk" else "drive"
        gmode = "walking" if norm_mode == "walk" else "driving"
        osrm_profile = "foot" if norm_mode == "walk" else "driving"
        pts = [
            it for it in items
            if it.get("latitude") is not None and it.get("longitude") is not None
        ]
        if len(pts) < 2:
            return None

        origin = f"{pts[0]['latitude']},{pts[0]['longitude']}"
        destination = f"{pts[-1]['latitude']},{pts[-1]['longitude']}"
        if len(pts) == 2:
            gmaps_url = (
                f"https://www.google.com/maps/dir/?api=1&origin={origin}&destination={destination}&travelmode={gmode}&dir_action=navigate"
            )
        else:
            mode_code = "2" if norm_mode == "walk" else "0"
            path_pts = "/".join(f"{p['latitude']},{p['longitude']}" for p in pts)
            gmaps_url = f"https://www.google.com/maps/dir/{path_pts}/data=!4m2!4m1!3e{mode_code}"

        # 1. Primary: Geoapify Routing API
        if self.geoapify_key:
            try:
                waypoints = "|".join(f"{p['latitude']},{p['longitude']}" for p in pts)
                async with httpx.AsyncClient(timeout=10.0) as client:
                    r = await client.get(
                        "https://api.geoapify.com/v1/routing",
                        params={
                            "waypoints": waypoints,
                            "mode": norm_mode,
                            "apiKey": self.geoapify_key,
                        },
                    )
                    if r.status_code == 200:
                        feat = (r.json().get("features") or [{}])[0]
                        props = feat.get("properties") or {}
                        polyline = _extract_polyline(feat.get("geometry"))
                        dist_m = props.get("distance")
                        time_s = props.get("time")
                        raw_legs = props.get("legs") or []
                        if dist_m is not None and time_s is not None:
                            legs = []
                            for idx, leg in enumerate(raw_legs):
                                if idx + 1 >= len(pts):
                                    break
                                legs.append(
                                    self._build_leg(
                                        pts[idx],
                                        pts[idx + 1],
                                        float(leg.get("distance", 0)) / 1000.0,
                                        max(1, round(float(leg.get("time", 0)) / 60.0)),
                                        norm_mode,
                                    )
                                )
                            return {
                                "source": "geoapify_routing",
                                "mode": norm_mode,
                                "total_distance_km": round(float(dist_m) / 1000.0, 2),
                                "total_duration_min": max(1, round(float(time_s) / 60.0)),
                                "legs": legs,
                                "polyline": polyline or [[p["latitude"], p["longitude"]] for p in pts],
                                "google_maps_url": gmaps_url,
                            }
            except Exception:
                pass

        # 2. Secondary: OSRM public routing for exact road geometry & distance
        try:
            coords_str = ";".join(f"{p['longitude']},{p['latitude']}" for p in pts)
            async with httpx.AsyncClient(timeout=7.0) as client:
                r = await client.get(
                    f"https://router.project-osrm.org/route/v1/{osrm_profile}/{coords_str}",
                    params={"overview": "full", "geometries": "geojson"},
                    headers={"User-Agent": "TravelAI-SmartTravelPlanner/1.0"},
                )
                if r.status_code == 200:
                    routes = r.json().get("routes") or []
                    if routes:
                        rt = routes[0]
                        polyline = _extract_polyline(rt.get("geometry"))
                        raw_legs = rt.get("legs") or []
                        legs = []
                        for idx, leg in enumerate(raw_legs):
                            if idx + 1 >= len(pts):
                                break
                            legs.append(
                                self._build_leg(
                                    pts[idx],
                                    pts[idx + 1],
                                    float(leg.get("distance", 0)) / 1000.0,
                                    max(1, round(float(leg.get("duration", 0)) / 60.0)),
                                    norm_mode,
                                )
                            )
                        return {
                            "source": "osrm_routing",
                            "mode": norm_mode,
                            "total_distance_km": round(float(rt.get("distance", 0)) / 1000.0, 2),
                            "total_duration_min": max(1, round(float(rt.get("duration", 0)) / 60.0)),
                            "legs": legs,
                            "polyline": polyline or [[p["latitude"], p["longitude"]] for p in pts],
                            "google_maps_url": gmaps_url,
                        }
        except Exception:
            pass

        # 3. Honest fallback: Haversine straight-line distance estimate
        total_km = 0.0
        legs = []
        for idx in range(len(pts) - 1):
            d_km = haversine_km(
                pts[idx]["latitude"], pts[idx]["longitude"],
                pts[idx + 1]["latitude"], pts[idx + 1]["longitude"],
            )
            total_km += d_km
            legs.append(self._build_leg(pts[idx], pts[idx + 1], d_km, None, norm_mode))
        return {
            "source": "haversine_estimate",
            "mode": "straight_line",
            "total_distance_km": round(total_km, 2),
            "total_duration_min": None,
            "legs": legs,
            "polyline": [[p["latitude"], p["longitude"]] for p in pts],
            "google_maps_url": gmaps_url,
        }

    async def _compute_origin_route(
        self, origin_city: str, dest_name: str, dest_lat: float, dest_lon: float
    ) -> Optional[dict]:
        """Computes exact origin-city -> destination distance, duration, and Google Maps directions URL."""
        o_name = (origin_city or "").strip()
        if not o_name or o_name.lower() == (dest_name or "").strip().lower():
            return None
        origin_geo = await self._geocode_place(o_name)
        if not origin_geo:
            return None
        o_lat, o_lon, _ = origin_geo
        air_km = round(haversine_km(o_lat, o_lon, dest_lat, dest_lon), 1)
        gmaps_url = (
            f"https://www.google.com/maps/dir/?api=1&origin={o_lat},{o_lon}&destination={dest_lat},{dest_lon}&travelmode=driving"
        )
        if air_km <= 3500:
            route = await self._compute_day_route(
                [
                    {"locationName": o_name, "latitude": o_lat, "longitude": o_lon},
                    {"locationName": dest_name, "latitude": dest_lat, "longitude": dest_lon},
                ],
                mode="drive",
            )
            if route:
                return {
                    "from": o_name,
                    "to": dest_name,
                    "origin_lat": round(o_lat, 6),
                    "origin_lon": round(o_lon, 6),
                    "dest_lat": round(dest_lat, 6),
                    "dest_lon": round(dest_lon, 6),
                    "distance_km": route["total_distance_km"],
                    "duration_min": route["total_duration_min"],
                    "air_distance_km": air_km,
                    "source": route["source"],
                    "mode": "drive" if route["source"] != "haversine_estimate" else "straight_line",
                    "google_maps_url": route["google_maps_url"],
                }
        return {
            "from": o_name,
            "to": dest_name,
            "origin_lat": round(o_lat, 6),
            "origin_lon": round(o_lon, 6),
            "dest_lat": round(dest_lat, 6),
            "dest_lon": round(dest_lon, 6),
            "distance_km": air_km,
            "duration_min": None,
            "air_distance_km": air_km,
            "source": "haversine_estimate",
            "mode": "flight_estimate" if air_km > 3500 else "straight_line",
            "google_maps_url": gmaps_url,
        }

    async def compute_route(self, req: RouteRequest) -> dict:
        """Resolves missing stop coordinates (cached) and returns exact road route + optional origin->destination route."""
        city = (req.city or "").strip()
        country = (req.country or "").strip()
        center_geo = await self._geocode_place(f"{city}, {country}".strip(", ")) if city else None
        c_lat, c_lon = (center_geo[0], center_geo[1]) if center_geo else (None, None)

        resolved_stops = []
        to_geocode = []
        for idx, s in enumerate(req.stops):
            entry = {
                "index": idx,
                "name": s.name,
                "locationName": s.location_name or s.name,
                "activityTitle": s.name,
                "timeSlot": s.time_slot or "",
                "latitude": s.latitude,
                "longitude": s.longitude,
            }
            resolved_stops.append(entry)
            if s.latitude is None or s.longitude is None:
                base = (s.location_name or s.name).strip()
                parts = [base]
                if city and city.lower() not in base.lower():
                    parts.append(city)
                if country and country.lower() not in base.lower():
                    parts.append(country)
                query = ", ".join(p for p in parts if p)
                alt_name = re.sub(r"^(visit|explore|darshan at|shri|sri|lunch at|dinner at)\s+", "", s.name.split(",")[0].split("&")[0].strip(), flags=re.IGNORECASE)
                alt_query = ", ".join(p for p in [alt_name, city, country] if p)
                to_geocode.append((entry, query, alt_query))

        if to_geocode:
            geo_sem = asyncio.Semaphore(5)

            async def _safe_geo(q: str, alt_q: str):
                async with geo_sem:
                    hit = await self._geocode_place(q, bias_lat=c_lat, bias_lon=c_lon)
                    if hit is not None and (c_lat is None or c_lon is None or haversine_km(c_lat, c_lon, hit[0], hit[1]) <= 80.0):
                        return hit
                    if alt_q and alt_q.lower() != q.lower():
                        alt_hit = await self._geocode_place(alt_q, bias_lat=c_lat, bias_lon=c_lon)
                        if alt_hit is not None and (c_lat is None or c_lon is None or haversine_km(c_lat, c_lon, alt_hit[0], alt_hit[1]) <= 80.0):
                            return alt_hit
                    return None

            results = await asyncio.gather(*(_safe_geo(q, alt_q) for _, q, alt_q in to_geocode))
            for (entry, _, _), geo in zip(to_geocode, results):
                if geo:
                    g_lat, g_lon, _ = geo
                    entry["latitude"] = round(g_lat, 6)
                    entry["longitude"] = round(g_lon, 6)

        route_task = self._compute_day_route(resolved_stops, mode=req.mode)
        origin_task = None
        if req.origin_city:
            target_lat, target_lon = c_lat, c_lon
            if target_lat is None or target_lon is None:
                first_ok = next((st for st in resolved_stops if st.get("latitude") is not None and st.get("longitude") is not None), None)
                if first_ok:
                    target_lat, target_lon = first_ok["latitude"], first_ok["longitude"]
            if target_lat is not None and target_lon is not None:
                origin_task = self._compute_origin_route(
                    req.origin_city,
                    city or (resolved_stops[0]["locationName"] if resolved_stops else ""),
                    target_lat,
                    target_lon,
                )

        if origin_task is not None:
            route, origin_route = await asyncio.gather(route_task, origin_task)
        else:
            route = await route_task
            origin_route = None

        return {
            "stops": resolved_stops,
            "route": route,
            "origin_route": origin_route,
        }

    async def generate_itinerary(self, req: ItineraryRequest) -> dict:
        from app.ml_service import RecommendRequest

        # 1. Score ALL catalog destinations so a requested city is never dropped by top_n
        all_count = max(20, len(self.ml_service.dest_df))
        rec_out = self.ml_service.recommend(
            RecommendRequest(
                budget_inr=req.budget_inr,
                num_travelers=req.num_travelers,
                duration_days=req.duration_days,
                region_preference="BOTH" if req.destination else req.region_preference,
                interests=req.interests,
                transport_mode=req.transport_mode,
                accommodation_tier=req.accommodation_tier,
                season=req.season,
                top_n=all_count,
            )
        )

        chosen = None
        req_dest = (req.destination or "").strip()
        dest_row = None
        lat, lon = None, None

        if req_dest:
            # First search full ML recommendation list (case-insensitive)
            for item in rec_out["recommendations"]:
                if item["destination"].lower() == req_dest.lower():
                    chosen = item
                    break

            # If still not found in top 20, search FULL dest_df directly — NEVER substitute a wrong city!
            if chosen is None:
                df_matches = self.ml_service.dest_df[
                    self.ml_service.dest_df["destination"].str.lower() == req_dest.lower()
                ]
                if not df_matches.empty:
                    dest_row = df_matches.iloc[0]
                    est_total = round(float(dest_row["avg_daily_cost_inr"]) * req.duration_days * req.num_travelers, -2)
                    chosen = {
                        "destination": str(dest_row["destination"]),
                        "country": str(dest_row["country"]),
                        "category": str(dest_row["category"]),
                        "best_season": str(dest_row["best_season"]),
                        "suitability_percent": round(float(dest_row["rating"]) / 5.0 * 100.0, 1),
                        "cluster_label": str(dest_row.get("cluster_label", "Catalog Destination")),
                        "estimated_total_cost_inr": est_total,
                    }
                else:
                    # Brand-new custom destination (e.g., added in Admin) — honor exact user choice!
                    geo = await self._geocode_place(req_dest)
                    if geo:
                        lat, lon, country = geo
                    else:
                        country = ""
                    chosen = {
                        "destination": req_dest,
                        "country": country or "Custom Destination",
                        "category": req.interests[0] if req.interests else "Culture",
                        "best_season": req.season or "Flexible",
                        "suitability_percent": 85.0,
                        "cluster_label": "Custom Selection",
                        "estimated_total_cost_inr": round(req.budget_inr, -2),
                    }
        else:
            chosen = rec_out["recommendations"][0]

        dest_name = chosen["destination"]
        if lat is None or lon is None:
            if dest_row is None:
                df_matches = self.ml_service.dest_df[
                    self.ml_service.dest_df["destination"].str.lower() == dest_name.lower()
                ]
                if not df_matches.empty:
                    dest_row = df_matches.iloc[0]
            if dest_row is not None:
                lat, lon = float(dest_row["latitude"]), float(dest_row["longitude"])

        # 2. Fetch live weather, famous/trending real places, and real hotels concurrently
        if lat is not None and lon is not None:
            weather, real_places, real_hotels = await asyncio.gather(
                self._fetch_weather(lat, lon),
                self._fetch_real_places(lat, lon, chosen["category"], limit=max(18, req.duration_days * 4)),
                self._fetch_real_hotels(lat, lon, limit=6),
            )
        else:
            weather, real_places, real_hotels = None, [], []
        real_places_by_name = {p["name"].lower(): p for p in real_places}

        # 3. Realistic room-accurate cost estimate based on country, tier, transport & group size
        def _country_base_daily(country_str: str, city_str: str) -> float:
            c = (country_str or "").lower()
            n = (city_str or "").lower()
            if "india" in c or c in ("", "custom destination"):
                if any(k in n for k in ("mumbai", "delhi", "bengaluru", "bangalore", "goa", "udaipur", "shimla", "andaman")):
                    return 5200.0
                return 3500.0
            if any(k in c for k in ("thailand", "vietnam", "indonesia", "malaysia", "sri lanka", "nepal", "cambodia")):
                return 7200.0
            if any(k in c for k in ("emirates", "uae", "qatar", "saudi", "oman", "singapore")):
                return 12500.0
            if any(k in c for k in ("japan", "korea", "taiwan", "hong kong")):
                return 13500.0
            if any(k in c for k in ("switzerland", "norway", "iceland", "denmark")):
                return 22000.0
            if any(k in c for k in ("kingdom", "france", "italy", "spain", "germany", "netherlands", "greece", "austria", "portugal", "czech")):
                return 16500.0
            if any(k in c for k in ("united states", "usa", "canada", "australia", "new zealand")):
                return 18500.0
            if "maldives" in c:
                return 20000.0
            return 11000.0

        def _round_trip_transport_per_person(country_str: str, mode: str) -> float:
            c = (country_str or "").lower()
            m = (mode or "FLIGHT").upper()
            is_domestic = ("india" in c) or (c == "")
            if is_domestic:
                return {"TRAIN": 1800.0, "BUS": 1400.0, "CAR": 3800.0, "FLEXIBLE": 3200.0}.get(m, 6800.0)
            if any(k in c for k in ("sri lanka", "nepal", "thailand", "malaysia", "vietnam", "indonesia", "singapore")):
                return 22000.0
            if any(k in c for k in ("emirates", "uae", "qatar", "oman", "maldives")):
                return 26000.0
            if any(k in c for k in ("japan", "korea", "taiwan", "hong kong")):
                return 48000.0
            if any(k in c for k in ("united states", "usa", "canada", "australia", "new zealand")):
                return 92000.0
            return 56000.0

        tier_mult = {"BUDGET": 0.65, "MID_RANGE": 1.0, "BOUTIQUE": 1.35, "LUXURY": 1.95}.get(
            (req.accommodation_tier or "MID_RANGE").upper(), 1.0
        )
        raw_dest_cost = dest_row.get("avg_daily_cost_inr") if dest_row is not None else None
        try:
            dest_cost_val = float(raw_dest_cost) if raw_dest_cost is not None else 0.0
        except (TypeError, ValueError):
            dest_cost_val = 0.0
        base_daily_pp = (
            dest_cost_val
            if math.isfinite(dest_cost_val) and dest_cost_val > 0
            else _country_base_daily(chosen["country"], dest_name)
        )
        nights = max(1, req.duration_days - 1) if req.duration_days > 1 else 1
        rooms = max(1, math.ceil(req.num_travelers / 2))

        # Split daily cost into room rate (shared per 2 guests), food, activities & local transit
        room_per_night = round(base_daily_pp * 0.85 * tier_mult, -2)
        food_pp_day = round(base_daily_pp * 0.28 * (0.85 + 0.15 * tier_mult), -1)
        act_pp_day = round(base_daily_pp * 0.20, -1)
        local_pp_day = round(base_daily_pp * 0.12, -1)
        transit_pp = _round_trip_transport_per_person(chosen["country"], req.transport_mode)

        stay_total = room_per_night * rooms * nights
        food_total = food_pp_day * req.num_travelers * req.duration_days
        activity_total = act_pp_day * req.num_travelers * req.duration_days
        local_total = local_pp_day * req.num_travelers * req.duration_days
        transit_total = transit_pp * req.num_travelers
        raw_subtotal = stay_total + food_total + activity_total + local_total + transit_total
        buffer_total = round(raw_subtotal * 0.10, -2)
        realistic_total = round(raw_subtotal + buffer_total, -2)
        realistic_per_person = round(realistic_total / max(1, req.num_travelers), -1)

        chosen["estimated_total_cost_inr"] = realistic_total
        per_day_total = round((stay_total + food_total + activity_total + local_total) / max(1, req.duration_days), -2)
        stay_share = round(stay_total / max(1, req.duration_days), -1)
        food_share = round(food_total / max(1, req.duration_days), -1)
        activity_share = round(activity_total / max(1, req.duration_days), -1)
        local_transit_share = round(local_total / max(1, req.duration_days), -1)
        budget_diff = round(req.budget_inr - realistic_total, -1)
        budget_status = "within" if budget_diff >= 0 else ("tight" if abs(budget_diff) <= realistic_total * 0.15 else "over")

        # 4. Build structured day slots
        cat = chosen["category"]
        slot_templates = {
            "Heritage": ["Historic fort / monument visit", "Local museum & guided walk", "Traditional market & sunset viewpoint"],
            "Beach": ["Morning coastline & beach relaxation", "Water sports or coastal boat tour", "Beachside cafe & sunset promenade"],
            "Mountain": ["Scenic valley viewpoint trek", "Local hill-town trail & lunch", "Evening cafe & mountain bazaar"],
            "Nature": ["Morning botanical / nature reserve walk", "Lake, waterfall, or plantation tour", "Golden-hour scenic overlook"],
            "Adventure": ["Outdoor adventure activity session", "Highland trail & local dining", "Basecamp rest & stargazing / briefing"],
            "Culture": ["Iconic temple / cultural quarter visit", "Food trail & artisan district", "Evening cultural performance / market"],
        }
        acts = slot_templates.get(cat, slot_templates["Culture"])

        days = []
        for day_num in range(1, req.duration_days + 1):
            if day_num == 1:
                items = [
                    {"dayNumber": 1, "timeSlot": "Morning", "activityTitle": f"Arrive in {dest_name} from {req.starting_location}"[:180], "activityDescription": "Check in and refresh after transit.", "locationName": dest_name[:150], "estimatedCost": stay_share},
                    {"dayNumber": 1, "timeSlot": "Afternoon", "activityTitle": f"Introductory walk in {dest_name}"[:180], "activityDescription": f"Explore nearby landmarks and enjoy local lunch.", "locationName": dest_name[:150], "estimatedCost": food_share},
                    {"dayNumber": 1, "timeSlot": "Evening", "activityTitle": acts[2][:180], "activityDescription": "Relaxed evening orientation and dinner.", "locationName": dest_name[:150], "estimatedCost": local_transit_share},
                ]
            elif day_num == req.duration_days:
                items = [
                    {"dayNumber": day_num, "timeSlot": "Morning", "activityTitle": "Souvenir shopping & final sightseeing", "activityDescription": "Pick up local crafts and enjoy brunch.", "locationName": dest_name[:150], "estimatedCost": food_share},
                    {"dayNumber": day_num, "timeSlot": "Afternoon", "activityTitle": f"Check out & depart to {req.starting_location}"[:180], "activityDescription": "Transfer to airport/station with buffer time.", "locationName": dest_name[:150], "estimatedCost": local_transit_share},
                ]
            else:
                items = [
                    {"dayNumber": day_num, "timeSlot": "Morning", "activityTitle": acts[0][:180], "activityDescription": f"Signature {cat.lower()} experience tailored to your preference.", "locationName": dest_name[:150], "estimatedCost": activity_share},
                    {"dayNumber": day_num, "timeSlot": "Afternoon", "activityTitle": acts[1][:180], "activityDescription": "Balanced pace with local cuisine stop.", "locationName": dest_name[:150], "estimatedCost": food_share},
                    {"dayNumber": day_num, "timeSlot": "Evening", "activityTitle": acts[2][:180], "activityDescription": "Unwind, photography, and dinner.", "locationName": dest_name[:150], "estimatedCost": stay_share},
                ]
            days.append({"day": day_num, "items": items})

        # 5. Populate real Geoapify places directly as baseline (better than generic templates even if LLM fails)
        places_source = "template_fallback"
        if real_places:
            p_idx = 0
            geo_days = []
            for day_num in range(1, req.duration_days + 1):
                slots = ["Morning", "Afternoon"] if (req.duration_days >= 2 and day_num == req.duration_days) else ["Morning", "Afternoon", "Evening"]
                d_items = []
                for s_i, slot in enumerate(slots):
                    if p_idx < len(real_places):
                        pl = real_places[p_idx]
                        p_idx += 1
                        cost_est = stay_share if (day_num == 1 and s_i == 0) else (local_transit_share if (day_num == req.duration_days and s_i == len(slots) - 1) else (stay_share if slot == "Evening" else (food_share if slot == "Afternoon" else activity_share)))
                        d_items.append({
                            "dayNumber": day_num,
                            "timeSlot": slot,
                            "activityTitle": f"Visit {pl['name']}"[:180],
                            "activityDescription": pl["address"] or f"Explore {pl['name']} ({pl['category']}).",
                            "locationName": f"{pl['name']}, {dest_name}"[:150],
                            "latitude": pl["latitude"],
                            "longitude": pl["longitude"],
                            "estimatedCost": cost_est,
                        })
                if d_items:
                    geo_days.append({"day": day_num, "items": d_items})
            if geo_days:
                # Merge real Geoapify places onto available days instead of discarding them on smaller towns
                geo_by_day = {gd["day"]: gd["items"] for gd in geo_days}
                days = [
                    {
                        "day": td["day"],
                        "items": geo_by_day[td["day"]] + td["items"][len(geo_by_day[td["day"]]):]
                        if td["day"] in geo_by_day
                        else td["items"],
                    }
                    for td in days
                ]
                places_source = "geoapify_places"

        # 6. Ask configured LLM to arrange verified real Geoapify places into an optimal day-by-day plan (+ brief)
        ai_narrative = None
        ai_narrative_status = "LLM_NOT_CONFIGURED"
        if self.is_configured:
            try:
                interests_str = ", ".join(req.interests) if req.interests else cat
                last_day_note = (
                    "For the final day, include 2 items (Morning sightseeing/souvenirs, Afternoon checkout & departure)."
                    if req.duration_days >= 2
                    else "Include 3 items (Morning, Afternoon, Evening)."
                )
                verified_block = ""
                if real_places:
                    top_iconic = real_places[:16]
                    zones = self._cluster_places_by_zone(top_iconic, req.duration_days)
                    def _fmt_place(p: dict) -> str:
                        tag = " ★ Most-Visited" if p.get("is_iconic") or (p.get("wiki_sitelinks") or 0) >= 3 else ""
                        return f"{p['name']} ({p['category']}{tag})"
                    if len(zones) > 1:
                        zone_lines = []
                        for zi, zplaces in enumerate(zones, start=1):
                            names = ", ".join(_fmt_place(p) for p in zplaces[:6])
                            zone_lines.append(f"- Day {zi} Zone: {names}")
                        verified_block = (
                            "\nMOST-VISITED ICONIC PLACES GROUPED BY NEARBY ZONE:\n"
                            + "\n".join(zone_lines)
                            + "\nSTRICT SELECTION RULE: Include ONLY the most famous, iconic, most-visited places (especially the main iconic temples & sacred landmarks in pilgrimage/temple cities like Tirupati, Shirdi, Varanasi, Madurai, Puri, Amritsar, Ujjain, Rishikesh). "
                            "Prioritize ★ Most-Visited places above. NEVER include minor neighborhood parks, small local street shrines, offices, residential areas, parking lots, random gates, or unimportant stops. "
                            "Schedule outdoor sights in the Morning / Evening and indoor spots/museums/lunch during midday.\n"
                        )
                    else:
                        lines = [f"- {_fmt_place(p)}" for p in top_iconic]
                        verified_block = (
                            "\nMOST-VISITED ICONIC PLACES IN THIS CITY:\n"
                            + "\n".join(lines)
                            + "\nSTRICT SELECTION RULE: Include ONLY the most famous, iconic, most-visited attractions that the majority of travelers and pilgrims actually visit (especially main iconic temples in pilgrimage/temple cities). "
                            "Prioritize ★ Most-Visited places above. NEVER include minor neighborhood parks, small local street shrines, offices, residential areas, parking lots, random gates, or unimportant stops. "
                            "Schedule outdoor sights in the Morning / Evening and indoor spots/museums/lunch during midday.\n"
                        )
                prompt = (
                    f"Create a realistic day-by-day itinerary using ONLY the MOST IMPORTANT, MOST-VISITED, famous "
                    f"attractions (main temples, iconic landmarks, UNESCO/heritage sites, famous viewpoints, beaches, or renowned food/market areas) in "
                    f"{dest_name}, {chosen['country']} for a {req.duration_days}-day trip.\n"
                    f"Travelers: {req.num_travelers}. Starting from: {req.starting_location}. "
                    f"Total budget: INR {int(req.budget_inr)} (~INR {int(per_day_total)}/day). "
                    f"Category/Interests: {interests_str}. Stay tier: {req.accommodation_tier}. "
                    f"Weather: {weather['summary'] if weather else 'unavailable'}."
                    f"{verified_block}\n"
                    f"Rules:\n"
                    f"- Return ONLY valid JSON (no markdown code fences, no commentary).\n"
                    f"- Only include major must-visit places most travelers/pilgrims go to — never pad with unimportant or obscure places.\n"
                    f"- Never repeat a landmark across days.\n"
                    f"- Group nearby places on the same day for a realistic travel pace.\n"
                    f"- Do NOT invent live ticket prices or claim real-time bookings.\n"
                    f"- Days 1 to {max(1, req.duration_days - 1)} must have 3 items: Morning, Afternoon, Evening. {last_day_note}\n"
                    f"- Exact JSON schema:\n"
                    f'{{"brief":"<3-4 concise practical sentences>",'
                    f'"days":[{{"day":1,"items":[{{"timeSlot":"Morning","activityTitle":"<short action with real place name>",'
                    f'"locationName":"<Exact Place Name>",'
                    f'"activityDescription":"<1 practical sentence: what to see, timing tip, or local food spot>"}}]}}]}}'
                )
                raw = await self._call_llm(
                    "You are TravelAI, a practical travel planner. Output strictly valid JSON only.",
                    [{"role": "user", "content": prompt}],
                    timeout=50.0,
                )
                cleaned = raw.strip()
                if cleaned.startswith("```"):
                    cleaned = cleaned.split("\n", 1)[1] if "\n" in cleaned else cleaned[3:]
                    if cleaned.rstrip().endswith("```"):
                        cleaned = cleaned.rstrip()[:-3].rstrip()
                start_idx = cleaned.find("{")
                end_idx = cleaned.rfind("}")
                if start_idx != -1 and end_idx > start_idx:
                    cleaned = cleaned[start_idx : end_idx + 1]

                parsed = json.loads(cleaned)
                brief = str(parsed.get("brief") or "").strip()
                ai_days_raw = parsed.get("days")
                if isinstance(ai_days_raw, list) and len(ai_days_raw) > 0:
                    slot_cost_map = {
                        "morning": activity_share,
                        "afternoon": food_share,
                        "evening": stay_share,
                    }
                    ai_days_by_num = {}
                    for d_obj in ai_days_raw:
                        if not isinstance(d_obj, dict):
                            continue
                        try:
                            d_num = int(d_obj.get("day", 0))
                        except (TypeError, ValueError):
                            continue
                        raw_items = d_obj.get("items") or []
                        if not isinstance(raw_items, list) or not raw_items:
                            continue
                        kept_items = raw_items[:4]
                        clean_items = []
                        default_slots = ["Morning", "Afternoon", "Evening", "Night"]
                        for idx, it in enumerate(kept_items):
                            if not isinstance(it, dict):
                                continue
                            slot = str(it.get("timeSlot") or default_slots[min(idx, 3)]).strip()[:40]
                            title = str(it.get("activityTitle") or "").strip()[:175]
                            loc = str(it.get("locationName") or dest_name).strip()[:145]
                            desc = str(it.get("activityDescription") or "").strip()[:500]
                            if not title:
                                continue

                            # Match exact Geoapify coordinates when available (strict match avoids generic short words)
                            matched_place = real_places_by_name.get(loc.lower())
                            if not matched_place:
                                loc_low = loc.lower()
                                title_low = title.lower()
                                for p_low, p_obj in real_places_by_name.items():
                                    if len(p_low) >= 6 and (
                                        re.search(rf"\b{re.escape(p_low)}\b", loc_low)
                                        or re.search(rf"\b{re.escape(p_low)}\b", title_low)
                                    ):
                                        matched_place = p_obj
                                        break

                            if d_num == 1 and slot.lower() == "morning":
                                cost_est = stay_share
                            elif d_num == 1 and slot.lower() == "evening":
                                cost_est = activity_share
                            elif d_num == req.duration_days and idx == len(kept_items) - 1:
                                cost_est = local_transit_share
                            else:
                                cost_est = slot_cost_map.get(slot.lower(), activity_share)

                            item_dict = {
                                "dayNumber": d_num,
                                "timeSlot": slot,
                                "activityTitle": title,
                                "activityDescription": desc or f"Explore {loc}.",
                                "locationName": loc or dest_name,
                                "estimatedCost": cost_est,
                            }
                            if matched_place:
                                item_dict["latitude"] = matched_place["latitude"]
                                item_dict["longitude"] = matched_place["longitude"]
                            clean_items.append(item_dict)
                        if clean_items and d_num not in ai_days_by_num:
                            ai_days_by_num[d_num] = clean_items

                    if ai_days_by_num:
                        merged_days = []
                        for template_day in days:
                            dn = template_day["day"]
                            merged_days.append({
                                "day": dn,
                                "items": ai_days_by_num.get(dn, template_day["items"]),
                            })
                        days = merged_days
                        places_source = "geoapify_and_ai" if real_places else "ai_real_places"
                        ai_narrative_status = "GENERATED_BY_LLM"
                        if brief:
                            ai_narrative = brief
                    else:
                        ai_narrative_status = "LLM_INVALID_JSON"
                else:
                    ai_narrative_status = "LLM_INVALID_JSON"
            except Exception:
                ai_narrative_status = "LLM_ERROR"

        # 7. Geocode any headline stops missing coordinates via Geoapify, then compute real day-wise routes
        missing_items = [
            it
            for d in days
            for it in d["items"]
            if (it.get("latitude") is None or it.get("longitude") is None) and it.get("locationName")
        ]
        if missing_items and self.geoapify_key:
            geo_results = await asyncio.gather(
                *(
                    self._geocode_place(
                        it["locationName"]
                        if dest_name.lower() in it["locationName"].lower()
                        else f"{it['locationName']}, {dest_name}, {chosen['country']}"
                    )
                    for it in missing_items
                )
            )
            for it, geo in zip(missing_items, geo_results):
                if geo:
                    g_lat, g_lon, _ = geo
                    # Keep only plausible coords within 60 km of the destination city center
                    if lat is None or lon is None or haversine_km(lat, lon, g_lat, g_lon) <= 60.0:
                        it["latitude"] = round(g_lat, 6)
                        it["longitude"] = round(g_lon, 6)

        # 7b. Optimize stop order per day for shortest path (no zig-zagging), keeping arrival/departure pinned
        for idx, d in enumerate(days):
            d["items"] = self._optimize_day_order(
                d["items"],
                is_first_day=(idx == 0),
                is_last_day=(idx == len(days) - 1),
            )

        # 8. Compute real day-wise routes (+ GeoJSON road polylines), stop photos & Wikipedia summaries concurrently
        route_task = asyncio.gather(*(self._compute_day_route(d["items"]) for d in days))
        photo_sem = asyncio.Semaphore(6)
        wiki_sem = asyncio.Semaphore(5)

        async def _safe_photo(it_obj: dict) -> Optional[str]:
            async with photo_sem:
                return await self._fetch_place_photo(
                    it_obj.get("locationName") or it_obj.get("activityTitle") or "",
                    dest_name,
                )

        async def _safe_wiki(it_obj: dict) -> Optional[dict]:
            async with wiki_sem:
                return await asyncio.to_thread(
                    self._fetch_wiki_info_sync,
                    it_obj.get("locationName") or it_obj.get("activityTitle") or "",
                    dest_name,
                )

        all_items = [it for d in days for it in d["items"]]
        photo_task = asyncio.gather(*(_safe_photo(it) for it in all_items))
        wiki_task = asyncio.gather(*(_safe_wiki(it) for it in all_items))
        origin_route_task = (
            self._compute_origin_route(req.starting_location, dest_name, lat, lon)
            if (lat is not None and lon is not None and req.starting_location)
            else asyncio.sleep(0, result=None)
        )
        routes, photos, wikis, origin_route = await asyncio.gather(
            route_task, photo_task, wiki_task, origin_route_task
        )

        for d, route_info in zip(days, routes):
            if route_info:
                d["route"] = route_info
        for it, photo_url, wiki_info in zip(all_items, photos, wikis):
            if photo_url:
                it["imageUrl"] = photo_url
            if wiki_info:
                it["wikiSummary"] = wiki_info["summary"]
                it["wikiUrl"] = wiki_info["url"]
                # Upgrade bare address/short fallback descriptions with real Wikipedia history
                cur_desc = str(it.get("activityDescription") or "").strip()
                if places_source == "geoapify_places" or len(cur_desc) < 35:
                    it["activityDescription"] = wiki_info["summary"]

        return {
            "source": "ml_and_constraint_engine",
            "places_source": places_source,
            "verified_places_count": len(real_places),
            "real_hotels": real_hotels,
            "destination": dest_name,
            "starting_location": req.starting_location,
            "origin_route": origin_route,
            "country": chosen["country"],
            "category": cat,
            "best_season": chosen["best_season"],
            "duration_days": req.duration_days,
            "latitude": lat,
            "longitude": lon,
            "suitability_percent": chosen["suitability_percent"],
            "cluster_label": chosen["cluster_label"],
            "estimated_total_cost_inr": chosen["estimated_total_cost_inr"],
            "estimated_per_person_inr": realistic_per_person,
            "budget_status": budget_status,
            "budget_diff_inr": budget_diff,
            "planned_budget_inr": req.budget_inr,
            "weather": weather,
            "ai_narrative_status": ai_narrative_status,
            "ai_narrative": ai_narrative,
            "days": days,
            "budget_daily_split": {
                "accommodation_inr": stay_share,
                "room_per_night_inr": room_per_night,
                "rooms": rooms,
                "nights": nights,
                "food_inr": food_share,
                "activities_inr": activity_share,
                "local_transit_inr": local_transit_share,
                "round_trip_transport_inr": transit_total,
                "buffer_inr": buffer_total,
            },
        }
