# Testing & Verification Report

All checks below were executed live on this Windows 11 environment (Java 21.0.13.1, Maven 3.10.2, Node 24.13.1, Python 3.12.10, MySQL 8.0.46).

## 1. Automated Unit Tests (Spring Boot / JUnit 5 + Mockito)
- `AuthServiceTest`: **3/3 passed** (BCrypt hashing & JWT on register, duplicate email `409`, login authentication)
- `DestinationServiceTest`: **3/3 passed** (category normalization, lookup hit, `ResourceNotFoundException`)
- **Total:** `6 tests run, 0 failures, 0 errors, 0 skipped`

## 2. Database Schema & Live Hibernate Validation
- Executed `database/schema.sql` (`rc=0`) → **13 tables**, **20 FKs**, **23 CHECK constraints**, **26 secondary indexes**
- Executed `database/seed.sql` (`rc=0`) → `roles=2`, `destinations=15`, `hotels=11`, `restaurants=9`
- Caught and resolved `CHAR(3)` vs `VARCHAR(3)` validation mismatch on `User`, `Booking`, `Expense`, and `TINYINT UNSIGNED` on `Review`
- `spring.jpa.hibernate.ddl-auto=validate` passes cleanly on startup

## 3. Live End-to-End API Smoke Tests
| Check | Result |
|---|---|
| `GET /api/health` | `200 UP` |
| `GET /api/destinations`, `/categories`, `/1/hotels`, `/1/restaurants` | `200 OK` (15 destinations, 6 categories, 3 hotels, 2 restaurants) |
| Unauthenticated `GET /api/preferences` | `401 Unauthorized` |
| `POST /api/auth/register` → duplicate → `POST /api/auth/login` | `201` → `409` → `200` |
| `PUT` & `GET /api/preferences` | `200` (persisted & read back `40000.0`) |
| `POST` / `GET` / `DELETE /api/saved-destinations/1` | `201` → `200 (1)` → `204` |
| `POST` / `GET` / `DELETE /api/trips` (8 itinerary items) | `201` → `200 (1)` → `204` |
| `POST` / `GET` / `DELETE /api/trips/{id}/expenses` | `201` → `200 (1)` → `204` |
| `GET /api/analytics/summary` & Matplotlib PNG | `200 OK` (`41,034 B` PNG), invalid name `404` |
| `GET /api/ml/metrics` & `POST /api/ml/recommend` | `200 OK` (verified Domestic Heritage vs International Beach) |
| `GET /api/dl/status` | `200` (`NOT_TRAINED`, honest) |
| `GET /api/ai/status` & `POST /api/ai/chat` (unconfigured) | `200 NOT_CONFIGURED` & `503` (zero fabricated replies) |
| `POST /api/ai/itinerary` | `200 OK` (`Jaipur`, 3 days, `LLM_NOT_CONFIGURED`) |

*(All temporary smoke-test users were deleted from MySQL after verification.)*

## 4. Machine Learning Evaluation Metrics (Honest 80/20 Split)
- **K-Means:** `k = 4`, Silhouette `0.3327`
- **Random Forest Regressor:** MAE `0.2416`, RMSE `0.3034`, R² `0.0182`
- **XGBoost Regressor:** MAE `0.2422`, RMSE `0.3116`, R² `-0.0356`
- **Item-Based Collaborative Filtering:** Test RMSE `0.3416`, MAE `0.2772`, Sparsity `77.75%`

## 5. Production Builds
- Backend: `mvn -B package` → **`BUILD SUCCESS`**
- Frontend: `npm run build` → **`rc=0`** (`dist/` generated cleanly)
