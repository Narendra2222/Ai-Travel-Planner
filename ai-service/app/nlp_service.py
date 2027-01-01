"""
Lightweight, self-contained NLP service for TravelAI.

Provides three honest, measurable NLP pipelines using scikit-learn + Python stdlib
(zero extra heavy model downloads):
  1. TF-IDF (word 1-2 n-grams + char_wb 3-5 n-grams) + Cosine Similarity semantic
     destination search with difflib typo recovery.
  2. Travel-domain Sentiment Analysis (lexicon + negation scope + intensifiers +
     contrast weighting) with per-aspect sentiment extraction.
  3. Natural-language Trip Planner parser (regex + fuzzy catalog lookup + date/INR
     normalization) to auto-fill the Trip Planner form in <10ms.
"""
from __future__ import annotations

from datetime import date, timedelta
import difflib
import math
from pathlib import Path
import re
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
CLUSTERED_CSV = DATA_DIR / "tourism_destinations_clustered.csv"
CLEANED_CSV = DATA_DIR / "tourism_destinations_cleaned.csv"

# Curated rich natural-language descriptors per benchmark destination so semantic
# queries like "quiet temple town with good food" or "romantic snowy honeymoon"
# match accurately beyond single category words.
DESTINATION_DESCRIPTORS: Dict[str, str] = {
    "jaipur": "pink city royal palaces forts havelis rajasthani thali street food shopping heritage architecture history culture photography",
    "goa": "sandy beaches nightlife seafood shacks coastal sunset water sports churches portuguese heritage party relaxation affordable",
    "manali": "himalayan snow mountains pine valleys trekking solang rohtang cafes honeymoon adventure cool weather scenic",
    "kerala backwaters": "alleppey houseboat tranquil calm quiet lagoon coconut palms lush green nature ayurveda seafood romantic peaceful",
    "udaipur": "city of lakes romantic palaces sunset boat ride haveli heritage luxury weddings quiet scenic architecture",
    "rishikesh": "ganga river yoga meditation spiritual ashram river rafting adventure bungee quiet temples cafes budget vegetarian food",
    "ladakh": "high altitude desert monasteries lakes pangong bike road trip trekking adventure stark mountains stars peaceful remote",
    "coorg": "coffee plantations misty hills waterfalls greenery quiet nature homestay trekking spices south india peaceful retreat",
    "varanasi": "sacred ancient spiritual temple town ghats ganga aarti sunrise boat ride street food quiet morning heritage culture",
    "andaman islands": "turquoise water coral reef scuba diving snorkeling island beach radhanagar quiet clean coastal honeymoon nature",
    "munnar": "tea gardens misty green hills cool climate viewpoints waterfalls quiet nature honeymoon budget scenic trekking",
    "darjeeling": "tea estates toy train kanchenjunga sunrise himalayan views monasteries momos cool hills peaceful heritage",
    "hampi": "ancient vijayanagara ruins stone temples boulders sunrise sunset quiet history heritage backpacking budget architecture",
    "ooty": "nilgiri hills botanical gardens lake toy train cool weather family nature chocolate tea quiet weekend getaway",
    "mysuru": "mysore palace silk sarees yoga heritage temples south indian food clean quiet royal culture family weekend",
    "shimla": "colonial ridge mall road snow hills toy train himalayan views family cool weather mountains shopping",
    "jaisalmer": "golden fort thar desert camel safari sand dunes camping stars folk music heritage rajasthan sunset",
    "spiti valley": "remote cold desert himalayan monasteries key monastery stargazing road trip trekking adventure quiet raw mountains",
    "shillong": "meghalaya waterfalls living root bridges lakes clouds music cafes greenery northeast nature clean scenic",
    "pondicherry": "french quarter yellow villas quiet cafes promenade beach cycling auroville bakery coastal heritage relaxed",
    "kyoto": "ancient temples shrines torii gates bamboo forest geisha culture zen garden quiet matcha ramen street food cherry blossom",
    "swiss alps": "snow peaks glaciers scenic trains interlaken jungfrau hiking skiing luxury lakes chocolate mountains romantic",
    "bali": "tropical island beaches rice terraces ubud temples yoga surf cafes resorts honeymoon nightlife affordable luxury",
    "singapore": "modern skyline gardens bay hawker street food clean safe family theme parks shopping culture efficient transit",
    "paris": "eiffel tower louvre art museums romantic cafes bakeries pastries seine river fashion architecture heritage honeymoon",
    "bangkok": "street food night markets grand palace temples rooftops shopping budget friendly vibrant nightlife culture",
    "dubai": "futuristic skyline burj khalifa desert safari shopping malls luxury beaches family modern adventure safe",
    "santorini": "whitewashed cliff villas blue domes caldera sunset romantic honeymoon aegean sea beach luxury photography",
    "rome": "colosseum vatican ancient ruins history gelato pasta pizza trattoria fountains heritage walking culture art",
    "maldives": "overwater villas crystal lagoon coral reef snorkeling scuba diving private beach luxury honeymoon quiet romantic",
}

CATEGORY_KEYWORDS: Dict[str, str] = {
    "Heritage": "historic monuments forts palaces temples ruins museum architecture history old town culture",
    "Beach": "coastline sea ocean sand waves sunset island snorkeling swimming water sports seafood tropical",
    "Mountain": "hills peaks snow valley viewpoints cool climate trekking tea gardens misty scenic",
    "Nature": "forest lake waterfall greenery wildlife calm quiet peaceful eco retreat scenic gardens",
    "Adventure": "trekking hiking rafting camping biking diving outdoor thrill adrenaline mountains safari",
    "Culture": "temples shrines local food street food markets festivals art traditions spiritual city walk",
}

MONTH_NUM = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

# Travel-domain sentiment lexicon (polarity roughly -1.0 to +1.0)
POSITIVE_LEXICON: Dict[str, float] = {
    "amazing": 0.90, "awesome": 0.85, "beautiful": 0.80, "best": 0.85, "breathtaking": 0.95,
    "brilliant": 0.85, "calm": 0.55, "charming": 0.70, "cheap": 0.40, "affordable": 0.65,
    "clean": 0.70, "comfortable": 0.65, "cozy": 0.60, "delicious": 0.85, "easy": 0.50,
    "enjoyable": 0.70, "enjoyed": 0.75, "excellent": 0.90, "exceptional": 0.95, "fabulous": 0.85,
    "fantastic": 0.90, "favorite": 0.80, "favourite": 0.80, "friendly": 0.75, "fun": 0.65,
    "good": 0.55, "gorgeous": 0.85, "great": 0.75, "happy": 0.70, "helpful": 0.70,
    "hidden gem": 0.85, "historic": 0.40, "hospitality": 0.65, "iconic": 0.65, "impressive": 0.75,
    "incredible": 0.90, "love": 0.85, "loved": 0.85, "lovely": 0.75, "magical": 0.90,
    "memorable": 0.80, "must visit": 0.85, "nice": 0.50, "organized": 0.60, "outstanding": 0.90,
    "peaceful": 0.75, "perfect": 0.95, "pleasant": 0.65, "polite": 0.65, "quiet": 0.50,
    "recommend": 0.75, "recommended": 0.75, "refreshing": 0.65, "relaxing": 0.75, "relaxed": 0.65,
    "remarkable": 0.80, "romantic": 0.70, "safe": 0.75, "scenic": 0.75, "serene": 0.80,
    "smooth": 0.60, "spacious": 0.60, "spectacular": 0.90, "stunning": 0.90, "super": 0.75,
    "superb": 0.90, "tasty": 0.75, "tranquil": 0.80, "unforgettable": 0.90, "value": 0.55,
    "vibrant": 0.60, "well maintained": 0.80, "welcoming": 0.75, "wonderful": 0.88, "worth": 0.65,
    "budget friendly": 0.70, "family friendly": 0.70, "worth visiting": 0.80, "worth it": 0.75,
}

NEGATIVE_LEXICON: Dict[str, float] = {
    "annoying": -0.60, "awful": -0.90, "bad": -0.70, "boring": -0.60, "broken": -0.65,
    "chaotic": -0.65, "confusing": -0.50, "congested": -0.65, "costly": -0.55, "crowded": -0.55,
    "dangerous": -0.90, "delayed": -0.60, "dirty": -0.85, "disappointing": -0.80, "disappointed": -0.80,
    "expensive": -0.55, "filthy": -0.90, "harassment": -0.95, "hate": -0.85, "hated": -0.85,
    "horrible": -0.92, "humid": -0.25, "inconvenient": -0.55, "jam": -0.55, "litter": -0.70,
    "loud": -0.45, "mediocre": -0.45, "messy": -0.65, "misleading": -0.70, "noisy": -0.55,
    "overcrowded": -0.80, "overpriced": -0.80, "overrated": -0.65, "polluted": -0.80, "poor": -0.70,
    "pricey": -0.50, "pushy": -0.65, "rainy": -0.25, "rude": -0.80, "scam": -0.95,
    "scams": -0.95, "shady": -0.75, "slow": -0.45, "smelly": -0.80, "stressful": -0.70,
    "terrible": -0.90, "tired": -0.35, "tiring": -0.40, "tourist trap": -0.80, "traffic": -0.55,
    "unclean": -0.80, "uncomfortable": -0.70, "unfriendly": -0.75, "unhygienic": -0.85,
    "unsafe": -0.90, "waste": -0.80, "worst": -0.95, "not worth": -0.80, "avoid": -0.75,
    "hard to reach": -0.55, "too crowded": -0.75, "too expensive": -0.75, "long queues": -0.60,
    "long wait": -0.55, "bad smell": -0.80, "poorly maintained": -0.80,
}

NEGATIONS = {
    "not", "no", "never", "hardly", "barely", "neither", "nor", "without",
    "wasnt", "wasn't", "isnt", "isn't", "arent", "aren't", "werent", "weren't",
    "dont", "don't", "didnt", "didn't", "doesnt", "doesn't", "cant", "can't", "couldnt", "couldn't",
}

INTENSIFIERS = {
    "very": 1.3, "really": 1.25, "extremely": 1.45, "super": 1.3, "incredibly": 1.4,
    "truly": 1.25, "absolutely": 1.4, "so": 1.2, "too": 1.25, "highly": 1.3, "especially": 1.2,
    "totally": 1.3, "deeply": 1.25, "exceptionally": 1.4,
}

DIMINISHERS = {
    "slightly": 0.65, "somewhat": 0.7, "bit": 0.7, "little": 0.7, "fairly": 0.85, "quite": 1.1, "mostly": 0.9,
}

ASPECT_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "Food": ("food", "restaurant", "restaurants", "cafe", "cafes", "meal", "meals", "thali", "breakfast", "lunch", "dinner", "street food", "cuisine", "seafood", "coffee", "tea", "ramen", "pizza", "gelato", "veg", "vegetarian"),
    "Stay": ("hotel", "hotels", "stay", "resort", "hostel", "homestay", "room", "rooms", "villa", "houseboat", "bed", "check-in", "accommodation"),
    "Cleanliness": ("clean", "dirty", "filthy", "unclean", "litter", "hygiene", "unhygienic", "smell", "smelly", "maintained", "trash", "garbage"),
    "Safety": ("safe", "unsafe", "scam", "scams", "harassment", "shady", "security", "danger", "dangerous", "police", "solo"),
    "Value": ("budget", "cheap", "affordable", "price", "prices", "pricey", "expensive", "overpriced", "cost", "costly", "value", "worth", "money", "ticket", "tickets"),
    "Crowd": ("crowd", "crowded", "overcrowded", "quiet", "peaceful", "calm", "serene", "tranquil", "busy", "queue", "queues", "wait", "tourists", "rush"),
    "Transit": ("traffic", "jam", "bus", "train", "taxi", "cab", "auto", "airport", "road", "roads", "metro", "transit", "parking", "drive", "transport", "reach"),
    "Scenery": ("view", "views", "scenic", "sunrise", "sunset", "beach", "beaches", "mountain", "mountains", "lake", "waterfall", "hills", "nature", "architecture", "temple", "palace", "fort"),
}

STOP_WORDS_CITY = {
    "me", "my", "us", "world", "summer", "winter", "monsoon", "budget", "cheap", "luxury",
    "best", "top", "good", "beach", "beaches", "mountain", "mountains", "hill", "hills",
    "food", "hotel", "hotels", "trip", "trips", "day", "days", "week", "weekend", "fortnight",
    "travel", "tour", "plan", "friends", "family", "solo", "couple", "honeymoon", "people",
    "persons", "travelers", "travellers", "adults", "kids", "under", "below", "around",
    "about", "inr", "rs", "rupees", "lakh", "lakhs", "march", "april", "may", "june", "july",
    "august", "september", "october", "november", "december", "january", "february",
    "heritage", "culture", "nature", "adventure", "temples", "temple", "forts", "fort",
    "shopping", "nightlife", "flight", "train", "bus", "car", "road", "tomorrow", "today",
    "next", "this", "some", "any", "nice", "quiet", "romantic", "relaxing", "fun", "explore",
    "visit", "india", "stay", "eat", "go", "see", "please", "want", "need", "like", "with",
    "in", "at", "to", "on", "by", "and", "or", "the", "of", "a", "an", "for", "from",
}


class SearchDestinationItem(BaseModel):
    id: Optional[int] = None
    name: str
    country: Optional[str] = ""
    category: Optional[str] = ""
    description: Optional[str] = ""
    bestSeason: Optional[str] = ""
    avgDailyCost: Optional[float] = Field(default=None, allow_inf_nan=False)
    rating: Optional[float] = Field(default=None, allow_inf_nan=False)


class SemanticSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=240)
    top_n: int = Field(default=6, ge=1, le=30)
    category: Optional[str] = Field(default=None, max_length=40)
    max_daily_cost_inr: Optional[float] = Field(default=None, gt=0, le=1e8, allow_inf_nan=False)
    extra_destinations: List[SearchDestinationItem] = Field(default_factory=list, max_length=120)


class SentimentReviewInput(BaseModel):
    id: Optional[str | int] = None
    text: str = Field(..., min_length=1, max_length=2500)
    rating: Optional[float] = Field(default=None, ge=1, le=5)


class SentimentRequest(BaseModel):
    text: Optional[str] = Field(default=None, max_length=2500)
    reviews: List[SentimentReviewInput] = Field(default_factory=list, max_length=100)


class ParseTripRequest(BaseModel):
    text: str = Field(..., min_length=2, max_length=400)
    catalog_names: List[str] = Field(default_factory=list, max_length=200)


class NLPService:
    """Fast, zero-download NLP engine powering semantic search, sentiment analysis, and trip parsing."""

    def __init__(self):
        self.dest_df: pd.DataFrame = pd.DataFrame()
        self.records: List[dict] = []
        self.corpus: List[str] = []
        self.word_vec: Optional[TfidfVectorizer] = None
        self.char_vec: Optional[TfidfVectorizer] = None
        self.word_matrix = None
        self.char_matrix = None
        self._dynamic_index_cache: Dict[str, tuple] = {}
        self._load_and_fit()

    @staticmethod
    def _safe_float(val, default: float = 0.0) -> float:
        try:
            num = float(val)
            return num if math.isfinite(num) else default
        except (TypeError, ValueError):
            return default

    @staticmethod
    def _safe_int(val, default: int = 0) -> int:
        try:
            num = float(val)
            return int(num) if math.isfinite(num) else default
        except (TypeError, ValueError):
            return default

    def _load_and_fit(self):
        csv_path = CLUSTERED_CSV if CLUSTERED_CSV.exists() else CLEANED_CSV
        if not csv_path.exists():
            return
        df = pd.read_csv(csv_path)
        self.dest_df = df.copy()

        records: List[dict] = []
        corpus: List[str] = []
        for _, row in df.iterrows():
            name = str(row.get("destination") or "").strip()
            if not name:
                continue
            state = str(row.get("state_or_region") or "").strip()
            country = str(row.get("country") or "").strip()
            cat = str(row.get("category") or "").strip()
            season = str(row.get("best_season") or "").strip()
            cluster_lbl = str(row.get("cluster_label") or "").strip()
            cost = self._safe_float(row.get("avg_daily_cost_inr"), 0.0)
            rating = self._safe_float(row.get("rating"), 0.0)
            days = self._safe_int(row.get("ideal_duration_days"), 3)
            temp = self._safe_float(row.get("avg_temp_c"), 24.0)
            is_dom = self._safe_int(row.get("is_domestic"), 0)

            rec = {
                "destination": name,
                "state_or_region": state,
                "country": country,
                "category": cat,
                "best_season": season,
                "cluster_label": cluster_lbl,
                "avg_daily_cost_inr": round(cost, 0),
                "ideal_duration_days": days,
                "rating": rating,
                "is_domestic": bool(is_dom == 1),
                "avg_temp_c": round(temp, 1),
            }
            records.append(rec)
            corpus.append(self._build_doc_text(rec))

        self.records = records
        self.corpus = corpus
        if corpus:
            self.word_vec = TfidfVectorizer(
                ngram_range=(1, 2),
                sublinear_tf=True,
                stop_words="english",
                token_pattern=r"(?u)\b[a-zA-Z0-9]{2,}\b",
            )
            self.char_vec = TfidfVectorizer(
                analyzer="char_wb",
                ngram_range=(3, 5),
                sublinear_tf=True,
            )
            self.word_matrix = self.word_vec.fit_transform(corpus)
            self.char_matrix = self.char_vec.fit_transform(corpus)

    @staticmethod
    def _build_doc_text(rec: dict, extra_desc: str = "") -> str:
        name = str(rec.get("destination") or "")
        low = name.lower()
        cat = str(rec.get("category") or "")
        cost = float(rec.get("avg_daily_cost_inr") or 0.0)
        temp = rec.get("avg_temp_c")
        is_dom = rec.get("is_domestic")

        budget_words = ""
        if 0 < cost < 3800:
            budget_words = "budget cheap affordable low cost backpacker value"
        elif 3800 <= cost < 10000:
            budget_words = "mid range moderate balanced"
        elif cost >= 14000:
            budget_words = "luxury premium upscale honeymoon splurge"

        climate_words = ""
        if temp is not None:
            if temp <= 17:
                climate_words = "cool cold winter chilly pleasant crisp"
            elif temp >= 27:
                climate_words = "warm sunny tropical hot"

        region_words = "india domestic" if is_dom is True else ("international abroad foreign" if is_dom is False else "")
        curated = DESTINATION_DESCRIPTORS.get(low, "")
        cat_kw = CATEGORY_KEYWORDS.get(cat, "")

        # Repeat name + category lightly for natural relevance weighting
        parts = [
            name, name,
            str(rec.get("state_or_region") or ""),
            str(rec.get("country") or ""),
            cat, cat,
            str(rec.get("best_season") or ""),
            str(rec.get("cluster_label") or ""),
            budget_words,
            climate_words,
            region_words,
            curated,
            cat_kw,
            extra_desc,
        ]
        return " ".join(p for p in parts if p)

    @property
    def is_ready(self) -> bool:
        return self.word_vec is not None and self.char_vec is not None and len(self.records) > 0

    def status(self) -> dict:
        vocab_size = len(self.word_vec.vocabulary_) if self.word_vec is not None else 0
        return {
            "status": "READY" if self.is_ready else "EMPTY",
            "ready": self.is_ready,
            "modules": {
                "semantic_search": {
                    "engine": "TF-IDF (word 1-2 + char_wb 3-5 n-grams) + Cosine Similarity + difflib typo recovery",
                    "indexed_destinations": len(self.records),
                    "word_vocab_size": vocab_size,
                },
                "sentiment_analysis": {
                    "engine": "Travel-domain Lexicon + Negation Window + Intensifiers + Aspect Extraction",
                    "positive_terms": len(POSITIVE_LEXICON),
                    "negative_terms": len(NEGATIVE_LEXICON),
                    "aspects": list(ASPECT_KEYWORDS.keys()),
                },
                "trip_parser": {
                    "engine": "Regex + Keyword NER + Fuzzy Catalog Matching + Date/INR Normalizer",
                },
            },
        }

    # ------------------------------------------------------------------
    # 1. TF-IDF + Cosine Similarity Semantic Search (+ Typo Recovery)
    # ------------------------------------------------------------------
    def _detect_typo_correction(self, query: str, candidate_names: List[str]) -> Optional[Tuple[str, str]]:
        """Finds a close spelling match when a short query looks like a misspelled city name."""
        q_clean = re.sub(r"[^a-zA-Z\s]", "", query).strip()
        if not q_clean:
            return None
        q_low = q_clean.lower()
        name_map = {n.lower(): n for n in candidate_names if n}
        if q_low in name_map:
            return None

        # Whole-query fuzzy match (skip stop words like "solo" -> "Oslo")
        if len(q_clean.split()) <= 3 and q_low not in STOP_WORDS_CITY:
            hits = difflib.get_close_matches(q_low, list(name_map.keys()), n=1, cutoff=0.72)
            if hits:
                return (q_clean, name_map[hits[0]])

        # Token-level fuzzy match (e.g. "budget trip to munar" -> "munar" -> "Munnar")
        for tok in q_clean.split():
            if len(tok) < 4 or tok.lower() in STOP_WORDS_CITY:
                continue
            hits = difflib.get_close_matches(tok.lower(), list(name_map.keys()), n=1, cutoff=0.78)
            if hits and hits[0] != tok.lower():
                return (tok, name_map[hits[0]])
        return None

    def semantic_search(self, req: SemanticSearchRequest) -> dict:
        if not self.is_ready:
            return {
                "query": req.query,
                "corrected_query": None,
                "typo_correction": None,
                "method": "tfidf_word_char_cosine",
                "results": [],
            }

        # Merge any extra live catalog items (e.g. admin-added destinations) cleanly
        records = list(self.records)
        docs = list(self.corpus)
        seen = {r["destination"].lower() for r in records}
        for ext in req.extra_destinations:
            nm = (ext.name or "").strip()
            if not nm or nm.lower() in seen:
                continue
            seen.add(nm.lower())
            rec = {
                "destination": nm,
                "state_or_region": "",
                "country": ext.country or "",
                "category": ext.category or "",
                "best_season": ext.bestSeason or "",
                "cluster_label": "Catalog",
                "avg_daily_cost_inr": float(ext.avgDailyCost or 0.0),
                "ideal_duration_days": 3,
                "rating": float(ext.rating or 0.0),
                "is_domestic": (ext.country or "").strip().lower() == "india",
                "avg_temp_c": None,
                "id": ext.id,
            }
            records.append(rec)
            docs.append(self._build_doc_text(rec, extra_desc=ext.description or ""))

        candidate_names = [r["destination"] for r in records]
        typo_pair = self._detect_typo_correction(req.query, candidate_names)
        effective_query = req.query.strip()
        typo_correction = None
        if typo_pair:
            orig_tok, fixed_name = typo_pair
            typo_correction = {"from": orig_tok, "to": fixed_name}
            effective_query = f"{effective_query} {fixed_name}"

        # Lightweight suffix stemming on query tokens (e.g. "snowy" -> "snow", "temples" -> "temple", "beaches" -> "beach")
        expanded_terms = []
        for tok in re.findall(r"[a-zA-Z]{4,}", effective_query.lower()):
            if tok.endswith("y") and len(tok) >= 5 and tok[-2] not in "aeiou":
                expanded_terms.append(tok[:-1])
            elif tok.endswith("ies") and len(tok) >= 5:
                expanded_terms.append(tok[:-3] + "y")
            elif tok.endswith("es") and len(tok) >= 5 and tok[-4:-2] in ("ch", "sh"):
                expanded_terms.append(tok[:-2])
            elif tok.endswith("s") and not tok.endswith("ss") and len(tok) >= 5:
                expanded_terms.append(tok[:-1])
        if expanded_terms:
            effective_query = f"{effective_query} {' '.join(dict.fromkeys(expanded_terms))}"

        # Fit dynamically only if extra destinations expanded the corpus; cache by catalog key
        if len(docs) == len(self.corpus):
            word_vec, char_vec = self.word_vec, self.char_vec
            word_mat, char_mat = self.word_matrix, self.char_matrix
        else:
            cache_sig = "|".join(sorted(r["destination"].lower() for r in records))
            cached = self._dynamic_index_cache.get(cache_sig)
            if cached is not None:
                word_vec, char_vec, word_mat, char_mat = cached
            else:
                word_vec = TfidfVectorizer(
                    ngram_range=(1, 2),
                    sublinear_tf=True,
                    stop_words="english",
                    token_pattern=r"(?u)\b[a-zA-Z0-9]{2,}\b",
                )
                char_vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True)
                word_mat = word_vec.fit_transform(docs)
                char_mat = char_vec.fit_transform(docs)
                if len(self._dynamic_index_cache) >= 8:
                    self._dynamic_index_cache.clear()
                self._dynamic_index_cache[cache_sig] = (word_vec, char_vec, word_mat, char_mat)

        q_word = word_vec.transform([effective_query])
        q_char = char_vec.transform([effective_query])
        sim_word = cosine_similarity(q_word, word_mat).flatten()
        sim_char = cosine_similarity(q_char, char_mat).flatten()

        # Blend word semantics (0.72) + character n-gram typo/partial resilience (0.28)
        blended = 0.72 * sim_word + 0.28 * sim_char

        # Extract meaningful query terms for explainable matched_terms chips
        q_tokens = [
            t for t in re.findall(r"[a-zA-Z]{3,}", effective_query.lower())
            if t not in {"the", "and", "for", "with", "from", "that", "this", "want", "need", "best", "good", "nice", "trip", "place", "places", "near"}
        ]

        # Detect optional budget constraint inside free-text query (e.g., "under 4000" or "cheap")
        inferred_max_daily = req.max_daily_cost_inr
        low_q = req.query.lower()
        if inferred_max_daily is None:
            m_day = re.search(r"(?:under|below|max|less than)\s*(?:₹|rs\.?|inr)?\s*(\d{3,6})\s*(?:/|\bper\b)?\s*day", low_q)
            if m_day:
                inferred_max_daily = float(m_day.group(1))
            elif any(w in low_q for w in ("cheap", "budget", "affordable", "low cost")):
                inferred_max_daily = 4500.0

        active_cat = (req.category or "").strip().lower()
        hits = []
        max_sim = float(np.max(blended)) if len(blended) else 0.0
        for idx, rec in enumerate(records):
            if active_cat and active_cat != "all" and rec["category"].lower() != active_cat:
                continue
            if inferred_max_daily is not None and rec["avg_daily_cost_inr"] > inferred_max_daily:
                # Soft-keep exact typo target even if slightly above heuristic budget
                if not (typo_correction and rec["destination"].lower() == typo_correction["to"].lower()):
                    continue

            score = float(blended[idx])
            if not math.isfinite(score):
                continue
            is_typo_target = bool(typo_correction and rec["destination"].lower() == typo_correction["to"].lower())
            if score < 0.085 and not is_typo_target:
                continue

            doc_low = docs[idx].lower()
            matched_terms = []
            seen_t = set()
            for tok in q_tokens:
                if tok in doc_low and tok not in seen_t:
                    seen_t.add(tok)
                    matched_terms.append(tok)

            # Scale match percent honestly relative to signal strength (no fake 99% on weak hits)
            match_pct = int(round(min(98.0, max(28.0, (score / max(0.32, max_sim)) * 92.0))))
            if is_typo_target and match_pct < 82:
                match_pct = 86

            hits.append({
                "destination": rec["destination"],
                "country": rec["country"],
                "category": rec["category"],
                "best_season": rec["best_season"],
                "avg_daily_cost_inr": rec["avg_daily_cost_inr"],
                "rating": rec["rating"],
                "similarity_score": round(score, 4),
                "word_similarity": round(float(sim_word[idx]), 4),
                "char_similarity": round(float(sim_char[idx]), 4),
                "match_percent": match_pct,
                "matched_terms": matched_terms[:5],
            })

        hits.sort(key=lambda x: x["similarity_score"], reverse=True)
        return {
            "query": req.query,
            "corrected_query": typo_correction["to"] if typo_correction else None,
            "typo_correction": typo_correction,
            "inferred_max_daily_cost_inr": inferred_max_daily if req.max_daily_cost_inr is None else None,
            "method": "tfidf_word_char_cosine",
            "results": hits[: req.top_n],
        }

    # ------------------------------------------------------------------
    # 2. Travel-Domain Sentiment Analysis & Aspect Extraction
    # ------------------------------------------------------------------
    def _score_single_text(self, text: str, star_rating: Optional[float] = None) -> dict:
        clean = " ".join((text or "").split())
        if not clean:
            return {
                "label": "Neutral",
                "polarity": 0.0,
                "confidence": 0.0,
                "positive_terms": [],
                "negative_terms": [],
                "aspects": [],
            }

        low = clean.lower()
        scores: List[float] = []
        pos_hits: List[str] = []
        neg_hits: List[str] = []
        consumed_spans: List[Tuple[int, int]] = []

        # 1. Check multi-word lexicon phrases first (longest first)
        multi_items = sorted(
            [(k, v) for k, v in {**POSITIVE_LEXICON, **NEGATIVE_LEXICON}.items() if " " in k],
            key=lambda kv: len(kv[0]),
            reverse=True,
        )
        for phrase, weight in multi_items:
            for m in re.finditer(rf"\b{re.escape(phrase)}\b", low):
                s, e = m.start(), m.end()
                if any(not (e <= cs or s >= ce) for cs, ce in consumed_spans):
                    continue
                consumed_spans.append((s, e))
                # Check negation immediately preceding the phrase within the same clause
                clause_before_p = low[max(0, s - 38) : s]
                clause_tail_p = re.split(r"[,.;!?]|\bbut\b|\bhowever\b|\balthough\b", clause_before_p)[-1]
                prefix_words = re.findall(r"[a-z']+", clause_tail_p)[-2:]
                val = -weight * 0.85 if any(w in NEGATIONS for w in prefix_words) else weight
                scores.append(val)
                label_txt = f"{'not ' if val * weight < 0 else ''}{phrase}"
                if val > 0:
                    pos_hits.append(label_txt)
                else:
                    neg_hits.append(label_txt)

        # 2. Token-level scoring with negation scope (3-word window) & intensifiers
        token_matches = list(re.finditer(r"[a-zA-Z']+", low))
        words = [m.group(0) for m in token_matches]
        for idx, m in enumerate(token_matches):
            s, e = m.start(), m.end()
            if any(not (e <= cs or s >= ce) for cs, ce in consumed_spans):
                continue
            w = words[idx]
            # When "super" modifies an adjacent sentiment word (e.g. "super crowded"), treat it only as an intensifier
            if w == "super" and idx + 1 < len(words) and (words[idx + 1] in POSITIVE_LEXICON or words[idx + 1] in NEGATIVE_LEXICON):
                continue
            base = POSITIVE_LEXICON.get(w)
            if base is None:
                base = NEGATIVE_LEXICON.get(w)
            if base is None:
                continue

            # Look back up to 3 tokens within the same clause (stop at punctuation/conjunction)
            clause_before = low[max(0, s - 38) : s]
            clause_tail = re.split(r"[,.;!?]|\bbut\b|\bhowever\b|\balthough\b", clause_before)[-1]
            prev_tokens = re.findall(r"[a-z']+", clause_tail)[-3:]

            mult = 1.0
            negated = False
            for pt in prev_tokens:
                if pt in NEGATIONS:
                    negated = True
                elif pt in INTENSIFIERS:
                    mult *= INTENSIFIERS[pt]
                elif pt in DIMINISHERS:
                    mult *= DIMINISHERS[pt]

            val = base * mult
            if negated:
                val = -val * 0.85
            val = max(-1.25, min(1.25, val))
            scores.append(val)

            tag = f"not {w}" if negated else w
            if val > 0:
                pos_hits.append(tag)
            else:
                neg_hits.append(tag)

        # Punctuation emphasis
        exclam = min(3, clean.count("!"))
        if scores:
            total = sum(scores)
            # Soft squash using tanh so multi-word reviews sit cleanly in [-1, +1]
            raw_pol = math.tanh(total / max(1.4, math.sqrt(len(scores))))
            if exclam and abs(raw_pol) > 0.1:
                raw_pol = max(-1.0, min(1.0, raw_pol + math.copysign(0.05 * exclam, raw_pol)))
        else:
            raw_pol = 0.0

        # Subtle tie-break fusion only if star rating is provided & text had weak/no lexicon hits
        if star_rating is not None and not scores:
            raw_pol = round((star_rating - 3.0) / 2.0 * 0.65, 3)

        if raw_pol >= 0.18:
            label = "Positive"
        elif raw_pol <= -0.18:
            label = "Negative"
        else:
            label = "Neutral"

        # Honest confidence derived from lexicon signal count & polarity magnitude
        signal_strength = min(1.0, len(scores) / 4.0)
        confidence = round(min(0.95, max(0.35 if scores else 0.25, 0.35 + 0.35 * abs(raw_pol) + 0.25 * signal_strength)), 2)
        if not scores:
            confidence = 0.45 if star_rating is not None else 0.30

        # Extract per-aspect sentiment per sentence/clause (splitting on commas too so mixed clauses don't cancel out)
        clauses = [c.strip() for c in re.split(r"[,.;!?]+|\bbut\b|\bhowever\b|\balthough\b", low) if c.strip()]
        aspect_scores: Dict[str, List[float]] = {}
        for clause in clauses:
            c_tokens = set(re.findall(r"[a-z']+", clause))
            matched_aspects = [
                asp for asp, kws in ASPECT_KEYWORDS.items()
                if any((kw in clause if " " in kw else kw in c_tokens) for kw in kws)
            ]
            if not matched_aspects:
                continue
            # Score clause locally including multi-word phrases
            c_vals = []
            c_consumed: List[Tuple[int, int]] = []
            for phrase, weight in multi_items:
                for pm in re.finditer(rf"\b{re.escape(phrase)}\b", clause):
                    ps, pe = pm.start(), pm.end()
                    if any(not (pe <= cs or ps >= ce) for cs, ce in c_consumed):
                        continue
                    c_consumed.append((ps, pe))
                    pw_before = re.findall(r"[a-z']+", clause[:ps])[-2:]
                    c_vals.append(-weight * 0.85 if any(w in NEGATIONS for w in pw_before) else weight)
            c_tok_matches = list(re.finditer(r"[a-z']+", clause))
            c_words = [m.group(0) for m in c_tok_matches]
            for i, cm in enumerate(c_tok_matches):
                if any(not (cm.end() <= cs or cm.start() >= ce) for cs, ce in c_consumed):
                    continue
                cw = c_words[i]
                if cw == "super" and i + 1 < len(c_words) and (c_words[i + 1] in POSITIVE_LEXICON or c_words[i + 1] in NEGATIVE_LEXICON):
                    continue
                bw = POSITIVE_LEXICON.get(cw)
                if bw is None:
                    bw = NEGATIVE_LEXICON.get(cw)
                if bw is None:
                    continue
                neg = any(pw in NEGATIONS for pw in c_words[max(0, i - 2) : i])
                c_vals.append(-bw * 0.85 if neg else bw)
            c_pol = math.tanh(sum(c_vals) / max(1.0, math.sqrt(len(c_vals)))) if c_vals else raw_pol * 0.5
            for asp in matched_aspects:
                aspect_scores.setdefault(asp, []).append(c_pol)

        aspects_out = []
        for asp, vals in aspect_scores.items():
            avg_a = sum(vals) / len(vals)
            aspects_out.append({
                "aspect": asp,
                "sentiment": "Positive" if avg_a >= 0.15 else ("Negative" if avg_a <= -0.15 else "Neutral"),
                "score": round(avg_a, 2),
            })

        # Deduplicate terms preserving order
        def _uniq(seq: List[str]) -> List[str]:
            seen = set()
            out = []
            for x in seq:
                if x not in seen:
                    seen.add(x)
                    out.append(x)
            return out[:5]

        return {
            "label": label,
            "polarity": round(raw_pol, 3),
            "confidence": confidence,
            "positive_terms": _uniq(pos_hits),
            "negative_terms": _uniq(neg_hits),
            "aspects": aspects_out,
        }

    def analyze_sentiment(self, req: SentimentRequest) -> dict:
        if req.reviews:
            results = []
            pos_count = neu_count = neg_count = 0
            all_pos: Dict[str, int] = {}
            all_neg: Dict[str, int] = {}
            asp_agg: Dict[str, List[float]] = {}
            pol_sum = 0.0

            for rv in req.reviews:
                res = self._score_single_text(rv.text, rv.rating)
                results.append({"id": rv.id, **res})
                pol_sum += res["polarity"]
                if res["label"] == "Positive":
                    pos_count += 1
                elif res["label"] == "Negative":
                    neg_count += 1
                else:
                    neu_count += 1
                for t in res["positive_terms"]:
                    all_pos[t] = all_pos.get(t, 0) + 1
                for t in res["negative_terms"]:
                    all_neg[t] = all_neg.get(t, 0) + 1
                for a in res["aspects"]:
                    asp_agg.setdefault(a["aspect"], []).append(a["score"])

            n = len(results)
            avg_pol = round(pol_sum / n, 3) if n else 0.0
            overall = "Positive" if avg_pol >= 0.18 else ("Negative" if avg_pol <= -0.18 else "Neutral")
            top_pros = [k for k, _ in sorted(all_pos.items(), key=lambda kv: (-kv[1], kv[0]))[:4]]
            top_cons = [k for k, _ in sorted(all_neg.items(), key=lambda kv: (-kv[1], kv[0]))[:4]]
            aspect_summary = [
                {
                    "aspect": asp,
                    "score": round(sum(vals) / len(vals), 2),
                    "sentiment": "Positive" if (sum(vals) / len(vals)) >= 0.15 else ("Negative" if (sum(vals) / len(vals)) <= -0.15 else "Neutral"),
                    "mentions": len(vals),
                }
                for asp, vals in sorted(asp_agg.items(), key=lambda kv: -len(kv[1]))
            ]
            return {
                "method": "travel_lexicon_negation_aspect",
                "summary": {
                    "total_analyzed": n,
                    "overall_label": overall,
                    "average_polarity": avg_pol,
                    "positive_percent": round((pos_count / n) * 100),
                    "neutral_percent": round((neu_count / n) * 100),
                    "negative_percent": round((neg_count / n) * 100),
                    "top_pros": top_pros,
                    "top_cons": top_cons,
                    "aspects": aspect_summary[:6],
                },
                "results": results,
            }

        if req.text:
            return {
                "method": "travel_lexicon_negation_aspect",
                "result": self._score_single_text(req.text),
            }

        return {
            "method": "travel_lexicon_negation_aspect",
            "result": self._score_single_text(""),
        }

    # ------------------------------------------------------------------
    # 3. Natural-Language Trip Planner Parser
    # ------------------------------------------------------------------
    @staticmethod
    def _next_month_date(month_num: int) -> str:
        today = date.today()
        year = today.year
        candidate = date(year, month_num, 10)
        if candidate <= today + timedelta(days=2):
            candidate = date(year + 1, month_num, 10)
        return candidate.isoformat()

    def parse_trip_prompt(self, req: ParseTripRequest) -> dict:
        raw = " ".join((req.text or "").split())
        low = raw.lower()
        chips: List[str] = []

        # 1. Duration
        duration_days: Optional[int] = None
        m_days = re.search(r"\b(\d{1,2})\s*[-\s]?\s*(?:days?|nights?)\b", low)
        if m_days:
            val = int(m_days.group(1))
            if "night" in m_days.group(0):
                val += 1
            duration_days = max(1, min(14, val))
        elif "long weekend" in low:
            duration_days = 3
        elif "weekend" in low:
            duration_days = 2
        elif "fortnight" in low or "2 weeks" in low or "two weeks" in low:
            duration_days = 14
        elif re.search(r"\b(?:a|1|one)\s+week\b", low):
            duration_days = 7

        # 2. Travelers
        num_travelers: Optional[int] = None
        m_trav = re.search(
            r"\b(\d{1,2})\s*(?:people|persons|travelers|travellers|friends|adults|guests|pax|members|of us)\b",
            low,
        )
        m_fam = re.search(r"\b(?:family|group)\s+of\s+(\d{1,2})\b", low)
        m_for = re.search(
            r"\bfor\s+(\d{1,2})\b(?!\s*(?:[.,]\d|days?|nights?|weeks?|months?|hrs?|hours?|km|k\b|lakhs?|lacs?|l\b|inr|rs))",
            low,
        )
        if m_trav:
            num_travelers = max(1, min(20, int(m_trav.group(1))))
        elif m_fam:
            num_travelers = max(1, min(20, int(m_fam.group(1))))
        elif m_for:
            num_travelers = max(1, min(20, int(m_for.group(1))))
        elif any(w in low for w in ("solo", "alone", "just me", "myself")):
            num_travelers = 1
        elif any(w in low for w in ("couple", "honeymoon", "husband", "wife", "partner", "two of us")):
            num_travelers = 2

        # 3. Budget in INR (supports "₹25k", "25k", "1.5 lakh", "1.2L", "rs 30,000", "under 45000")
        budget_inr: Optional[int] = None
        m_lakh = re.search(r"(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?|l)\b", low)
        m_k = re.search(r"(?:₹|rs\.?|inr|under|budget|within|below|max)?\s*(\d+(?:\.\d+)?)\s*k\b", low)
        m_num = re.search(r"(?:₹|rs\.?|inr|under|below|budget|within|max)\s*(?:of|is|:)?\s*(\d[\d,]{3,7})\b", low)
        if m_lakh:
            budget_inr = int(round(float(m_lakh.group(1)) * 100000))
        elif m_k:
            budget_inr = int(round(float(m_k.group(1)) * 1000))
        elif m_num:
            digits = int(m_num.group(1).replace(",", ""))
            if digits >= 1000:
                budget_inr = digits
        if budget_inr is not None:
            budget_inr = max(5000, min(5000000, budget_inr))

        # 4. Starting location ("from Bengaluru", "starting from Mumbai", "ex Delhi")
        starting_location: Optional[str] = None
        m_from = re.search(
            r"\b(?:starting\s+from|from|ex)\s+([a-zA-Z][a-zA-Z\s]{2,22}?)(?=\s+(?:to|for|in|under|below|with|on|by|during|next|this|\d)|[,.!?]|$)",
            raw,
            flags=re.IGNORECASE,
        )
        if m_from:
            cand = re.sub(r"\s+", " ", m_from.group(1)).strip()
            if cand.lower() not in STOP_WORDS_CITY and len(cand) >= 3:
                starting_location = cand.title()

        # 5. Destination matching (catalog exact -> fuzzy typo -> regex phrase)
        all_names = list(
            dict.fromkeys(
                [n.strip() for n in req.catalog_names if n and n.strip()]
                + [r["destination"] for r in self.records]
            )
        )
        all_names.sort(key=len, reverse=True)

        destination: Optional[str] = None
        # Exact word-boundary catalog hit (avoid treating starting_location as destination!)
        start_low = (starting_location or "").lower()
        for nm in all_names:
            nm_low = nm.lower()
            if start_low and nm_low == start_low:
                continue
            if re.search(rf"\b{re.escape(nm_low)}\b", low):
                destination = nm
                break

        # Regex destination phrase ("to Goa", "in Kyoto", "visit Munnar")
        if not destination:
            dest_patterns = [
                r"\b(?:to|in|visit|explore|trip\s+to|tour\s+of)\s+([a-zA-Z][a-zA-Z\s]{2,24}?)(?=\s+(?:from|for|under|below|with|on|by|during|in\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|next|this|\d)|[,.!?]|$)",
            ]
            for pat in dest_patterns:
                for m_d in re.finditer(pat, raw, flags=re.IGNORECASE):
                    cand = re.sub(r"\s+", " ", m_d.group(1)).strip()
                    parts = []
                    for w in cand.split():
                        if w.lower() in STOP_WORDS_CITY:
                            if parts:
                                break
                            continue
                        parts.append(w)
                    if not parts:
                        continue
                    cleaned_cand = " ".join(parts)
                    if cleaned_cand.lower() == start_low or len(cleaned_cand) < 3:
                        continue
                    # Fuzzy-correct typos like "jaipr" -> "Jaipur"
                    fuzzy_hits = difflib.get_close_matches(
                        cleaned_cand.lower(),
                        [n.lower() for n in all_names if n.lower() != start_low],
                        n=1,
                        cutoff=0.75,
                    )
                    if fuzzy_hits:
                        destination = next(n for n in all_names if n.lower() == fuzzy_hits[0])
                    else:
                        destination = cleaned_cand.title()
                    break
                if destination:
                    break

        # Last-resort fuzzy token scan against catalog names
        if not destination and all_names:
            name_lookup = {n.lower(): n for n in all_names if n.lower() != start_low}
            for tok in re.findall(r"[a-zA-Z]{4,}", low):
                if tok in STOP_WORDS_CITY:
                    continue
                hits = difflib.get_close_matches(tok, list(name_lookup.keys()), n=1, cutoff=0.78)
                if hits:
                    destination = name_lookup[hits[0]]
                    break

        # 6. Interests mapping
        interest_rules = {
            "Heritage": ("heritage", "history", "historic", "fort", "forts", "palace", "palaces", "monument", "monuments", "ruins", "museum", "museums", "temple", "temples"),
            "Beach": ("beach", "beaches", "coast", "coastal", "island", "islands", "sea", "ocean", "snorkel", "scuba", "surfing", "surf"),
            "Mountain": ("mountain", "mountains", "hill", "hills", "snow", "valley", "alps", "himalaya", "tea garden", "cool"),
            "Nature": ("nature", "waterfall", "waterfalls", "lake", "lakes", "forest", "wildlife", "safari", "greenery", "botanical", "backwater", "backwaters", "coffee"),
            "Adventure": ("adventure", "trek", "trekking", "hiking", "hike", "rafting", "biking", "bike", "camping", "camp", "paragliding", "thrill"),
            "Culture": ("culture", "cultural", "food", "street food", "market", "markets", "spiritual", "yoga", "shrine", "ghats", "art", "shopping", "local life"),
        }
        interests = [
            cat for cat, kws in interest_rules.items()
            if any((kw in low if " " in kw else re.search(rf"\b{re.escape(kw)}\b", low)) for kw in kws)
        ]

        # 7. Accommodation tier & transport mode
        accommodation_tier: Optional[str] = None
        if any(w in low for w in ("luxury", "5 star", "5-star", "five star", "upscale", "resort")):
            accommodation_tier = "LUXURY"
        elif any(w in low for w in ("boutique", "aesthetic", "4 star", "4-star")):
            accommodation_tier = "BOUTIQUE"
        elif any(w in low for w in ("budget", "cheap", "backpack", "affordable", "hostel", "low cost")):
            accommodation_tier = "BUDGET"
        elif "mid-range" in low or "mid range" in low or "moderate" in low:
            accommodation_tier = "MID_RANGE"

        transport_mode: Optional[str] = None
        if any(w in low for w in ("flight", "fly", "airplane", "plane")):
            transport_mode = "FLIGHT"
        elif any(w in low for w in ("train", "rail", "vande bharat")):
            transport_mode = "TRAIN"
        elif any(w in low for w in ("road trip", "drive", "car", "bike")):
            transport_mode = "CAR"
        elif "bus" in low or "volvo" in low:
            transport_mode = "BUS"

        # 8. Start date from month mention
        start_date: Optional[str] = None
        month_label: Optional[str] = None
        if "next weekend" in low:
            today = date.today()
            days_ahead = (5 - today.weekday()) % 7
            if days_ahead <= 1:
                days_ahead += 7
            start_date = (today + timedelta(days=days_ahead)).isoformat()
            month_label = "Next weekend"
        elif "next month" in low:
            today = date.today()
            nm = 1 if today.month == 12 else today.month + 1
            start_date = self._next_month_date(nm)
            month_label = date(2026, nm, 1).strftime("%B")
        else:
            for m_tok, m_idx in MONTH_NUM.items():
                if re.search(rf"\b{m_tok}\b", low):
                    start_date = self._next_month_date(m_idx)
                    month_label = date(2026, m_idx, 1).strftime("%B")
                    break

        # Build concise user-facing summary chips
        if destination:
            chips.append(destination)
        if duration_days:
            chips.append(f"{duration_days} day{'s' if duration_days != 1 else ''}")
        if num_travelers:
            chips.append(f"{num_travelers} traveler{'s' if num_travelers != 1 else ''}")
        if budget_inr:
            chips.append(f"₹{budget_inr:,}")
        if starting_location:
            chips.append(f"From {starting_location}")
        if month_label:
            chips.append(month_label)
        if interests:
            chips.extend(interests[:2])

        missing_fields = []
        if not destination:
            missing_fields.append("destination")
        if not duration_days:
            missing_fields.append("duration_days")
        if not budget_inr:
            missing_fields.append("budget_inr")

        return {
            "raw_text": raw,
            "destination": destination,
            "starting_location": starting_location,
            "duration_days": duration_days,
            "num_travelers": num_travelers,
            "budget_inr": budget_inr,
            "interests": interests,
            "accommodation_tier": accommodation_tier,
            "transport_mode": transport_mode,
            "start_date": start_date,
            "extracted_chips": chips,
            "missing_fields": missing_fields,
        }
