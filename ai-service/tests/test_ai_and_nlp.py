"""Automated regression test suite for TravelAI AI, ML, and NLP services."""
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock

from fastapi import HTTPException

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.ai_service import AITravelAssistantService, ChatRequest
from app.main import refresh_analytics, root
from app.ml_service import MLRecommendationService, RecommendRequest
from app.nlp_service import (
    NLPService,
    ParseTripRequest,
    SemanticSearchRequest,
    SentimentRequest,
    SentimentReviewInput,
)


class TravelAINlpAndServiceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.nlp = NLPService()
        cls.ml = MLRecommendationService()

    def test_root_endpoint_returns_service_info(self):
        info = root()
        self.assertEqual(info["status"], "UP")
        self.assertIn("/health", info["endpoints"].values())

    def test_nlp_semantic_search_and_stemming(self):
        self.assertTrue(self.nlp.is_ready)
        res_temple = self.nlp.semantic_search(
            SemanticSearchRequest(query="quiet temple town with good food", top_n=5)
        )
        names = [r["destination"] for r in res_temple["results"]]
        self.assertTrue(any(d in names for d in ("Varanasi", "Kyoto", "Mysuru", "Hampi")), names)

        res_snow = self.nlp.semantic_search(
            SemanticSearchRequest(query="romantic snowy honeymoon", top_n=4)
        )
        self.assertEqual(res_snow["results"][0]["destination"], "Swiss Alps")

    def test_nlp_typo_recovery_and_stopword_guard(self):
        jaipur = self.nlp.semantic_search(SemanticSearchRequest(query="jaipr", top_n=3))
        self.assertEqual(jaipur["results"][0]["destination"], "Jaipur")
        self.assertEqual(jaipur["typo_correction"], {"from": "jaipr", "to": "Jaipur"})
        self.assertIsNone(self.nlp._detect_typo_correction("solo", ["Oslo", "Goa", "Jaipur"]))

    def test_nlp_dynamic_cache_reused(self):
        extra = [{"id": 999, "name": "Tirupati", "country": "India", "category": "Culture", "description": "Famous temple town"}]
        self.nlp.semantic_search(SemanticSearchRequest(query="temple town", extra_destinations=extra))
        size_after_first = len(self.nlp._dynamic_index_cache)
        self.nlp.semantic_search(SemanticSearchRequest(query="tirupati", extra_destinations=extra))
        self.assertEqual(len(self.nlp._dynamic_index_cache), size_after_first)

    def test_nlp_sentiment_negation_intensifier_and_aspects(self):
        for txt in ("super crowded", "super expensive", "super bad"):
            res = self.nlp.analyze_sentiment(SentimentRequest(text=txt))["result"]
            self.assertEqual(res["label"], "Negative", (txt, res))

        not_bad = self.nlp.analyze_sentiment(SentimentRequest(text="Not bad, worth visiting!"))["result"]
        self.assertEqual(not_bad["label"], "Positive", not_bad)

        mixed = self.nlp.analyze_sentiment(
            SentimentRequest(text="Food was amazing, hotel was dirty")
        )["result"]
        aspects = {a["aspect"]: a["sentiment"] for a in mixed["aspects"]}
        self.assertEqual(aspects.get("Food"), "Positive", aspects)
        self.assertEqual(aspects.get("Stay"), "Negative", aspects)

        batch = self.nlp.analyze_sentiment(
            SentimentRequest(
                reviews=[
                    SentimentReviewInput(id=1, text="Not crowded at all and very clean rooms.", rating=5),
                    SentimentReviewInput(id=2, text="Overpriced hotel and terrible traffic.", rating=1),
                ]
            )
        )
        self.assertEqual(batch["summary"]["total_analyzed"], 2)
        self.assertIn("not crowded", batch["results"][0]["positive_terms"])

    def test_nlp_trip_parser_edge_cases(self):
        goa = self.nlp.parse_trip_prompt(
            ParseTripRequest(text="4 days in Goa for 3 friends under ₹25k from Bengaluru")
        )
        self.assertEqual(goa["destination"], "Goa")
        self.assertEqual(goa["duration_days"], 4)
        self.assertEqual(goa["num_travelers"], 3)
        self.assertEqual(goa["budget_inr"], 25000)
        self.assertEqual(goa["starting_location"], "Bengaluru")

        for txt in (
            "trip to Goa for 10,000",
            "trip to Goa for 1.5 lakh",
            "trip to Goa for 2 lacs",
            "trip to Goa for 2 weeks",
        ):
            parsed = self.nlp.parse_trip_prompt(ParseTripRequest(text=txt))
            self.assertIsNone(parsed["num_travelers"], (txt, parsed))

        self.assertEqual(
            self.nlp.parse_trip_prompt(ParseTripRequest(text="trip to Lonavala in summer"))["destination"],
            "Lonavala",
        )
        self.assertEqual(
            self.nlp.parse_trip_prompt(ParseTripRequest(text="trip to Gokarna or Karwar"))["destination"],
            "Gokarna",
        )
        self.assertEqual(
            self.nlp.parse_trip_prompt(ParseTripRequest(text="3 nights in Varanasi solo under 15000 temples food"))["duration_days"],
            4,
        )

    def test_ai_handles_missing_dest_df_and_preserves_anchored_slots(self):
        mock_ml = MagicMock()
        mock_ml.dest_df = None
        ai = AITravelAssistantService(mock_ml)
        intent = ai._extract_chat_intent(ChatRequest(message="3 days in Paris for 2"))
        self.assertEqual(intent["destination"], "Paris")
        self.assertEqual(intent["days"], 3)

        items = [
            {"activityTitle": "Morning Sunrise Darshan", "timeSlot": "Morning", "latitude": 13.68, "longitude": 79.35, "estimatedCost": 500},
            {"activityTitle": "Lunch at Local Cafe", "timeSlot": "Afternoon", "latitude": 13.62, "longitude": 79.42, "estimatedCost": 800},
            {"activityTitle": "Evening Sunset Temple", "timeSlot": "Evening", "latitude": 13.67, "longitude": 79.36, "estimatedCost": 300},
        ]
        opt = ai._optimize_day_order([dict(x) for x in items], is_first_day=False, is_last_day=False)
        self.assertEqual([x["activityTitle"] for x in opt], [x["activityTitle"] for x in items])

    def test_ml_liked_destinations_case_insensitive(self):
        if not self.ml.is_ready:
            self.skipTest("ML models not trained")
        r1 = self.ml.recommend(RecommendRequest(liked_destinations=["jaipur"], top_n=3))
        r2 = self.ml.recommend(RecommendRequest(liked_destinations=["Jaipur"], top_n=3))
        self.assertEqual(r1["recommendations"], r2["recommendations"])

    def test_refresh_analytics_fails_closed_without_key(self):
        old_key = os.environ.pop("INTERNAL_API_KEY", None)
        try:
            with self.assertRaises(HTTPException) as ctx:
                refresh_analytics(MagicMock())
            self.assertEqual(ctx.exception.status_code, 403)
        finally:
            if old_key is not None:
                os.environ["INTERNAL_API_KEY"] = old_key


if __name__ == "__main__":
    unittest.main()
