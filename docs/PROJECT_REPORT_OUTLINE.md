# Final-Year Project Report & Presentation Outline

## Report Chapters
1. **Abstract & Problem Statement** — Fragmented travel planning tools fail to combine personal budgets, preferences, weather, analytics, and ML-backed ranking.
2. **Objectives & Scope** — Build a full-stack smart travel planner applying **Data Science, Machine Learning, Deep Learning, and Artificial Intelligence** (no quantum computing).
3. **System Architecture & Technology Stack** — React 18 (Vite/Tailwind), Spring Boot 3.3.5 (Java 21/JWT/JPA), MySQL 8.0 (13 normalized tables), Python 3.12 FastAPI.
4. **Database Design** — Normalization (3NF), constraints, indexing, ER diagram (`database/ER_DIAGRAM.md`).
5. **Security Design** — BCrypt hashing, stateless JWT filter chain, RBAC (`ROLE_USER` / `ROLE_ADMIN`), env-based secrets, ownership checks.
6. **Data Science Methodology** — Missing-value imputation, deduplication, seasonal/budget/rating EDA, correlation analysis (`r = 0.692` cost↔popularity), Matplotlib & Recharts visualizations.
7. **Machine Learning Pipeline** — K-Means clustering, Random Forest, XGBoost, and Item-Based Collaborative Filtering; honest evaluation metrics (`MAE`, `RMSE`, `R²`, Silhouette Score).
8. **Deep Learning Pipeline (CNN / MobileNetV2)** — Transfer-learning architecture, dataset preparation (`train/val/test`), honest trained vs untrained deployment status.
9. **AI Chatbot & Hybrid Itinerary Engine** — `Preferences → ML Ranking → Budget Split → Live Open-Meteo Weather → Configurable LLM Brief → Transactional MySQL Save`.
10. **Testing & Verification** — JUnit/Mockito tests, Hibernate validation, live CRUD API tests, production build outputs (`docs/TESTING.md`).
11. **Limitations & Future Work** — Populate real labeled image dataset to train MobileNetV2; configure Gemini/OpenAI API key; migrate benchmark CSVs to real user trip history as usage grows; add route optimization via road-network APIs.
12. **Conclusion & References**.

## Suggested 12-Slide Presentation Deck
1. Title & Team
2. Problem Statement & Motivation
3. Project Objectives (4 Applied Domains)
4. System Architecture Diagram (`docs/ARCHITECTURE.md`)
5. Normalized MySQL Database Schema & ER Diagram
6. Security & Backend API Design (Spring Boot + JWT)
7. Data Science Insights & Dashboard Charts
8. Machine Learning Models & Real Evaluation Comparison
9. Deep Learning MobileNetV2 Pipeline & Dataset Design
10. AI Hybrid Itinerary Generator & Chatbot Demo
11. Interactive Maps, Live Weather & Budget Tracker Demo
12. Verification Results, Limitations & Future Enhancements
