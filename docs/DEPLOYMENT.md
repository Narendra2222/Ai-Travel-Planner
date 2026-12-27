# VoyageAI Cloud Deployment Guide

GitHub (`https://github.com/Narendra2222/Ai-Travel-Planner`) hosts your source code. Follow these 4 steps to put **VoyageAI** live with a public URL.

> **Security:** Never commit `.env` files, API keys, JWT secrets, or DB passwords. Set every secret inside your hosting provider's **Environment Variables** dashboard.

---

## 1. Cloud MySQL 8 Database (Aiven / Railway / TiDB Serverless)
1. Create a MySQL 8 database named `smart_travel_planner`.
2. Import [schema.sql](../database/schema.sql) and then [seed.sql](../database/seed.sql) using MySQL Workbench (or your provider's SQL console).
3. Copy your connection values:
   - `DB_URL` (JDBC format: `jdbc:mysql://<HOST>:<PORT>/smart_travel_planner?useSSL=true&requireSSL=true&serverTimezone=Asia/Kolkata`)
   - `DB_USERNAME`
   - `DB_PASSWORD`

---

## 2. Deploy AI Microservice (`ai-service/`) — Render or Railway
1. Connect your GitHub repo (`Narendra2222/Ai-Travel-Planner`).
2. Set **Root Directory:** `ai-service`
3. Build mode: **Dockerfile** (uses `ai-service/Dockerfile`, which also trains ML models automatically at build time).
4. Add Environment Variables:
   - `LLM_PROVIDER=gemini`
   - `LLM_API_KEY=<your-gemini-key>`
   - `LLM_MODEL=gemini-3.1-flash-lite`
   - `GEOAPIFY_API_KEY=<your-geoapify-key>`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app,https://your-backend.onrender.com`
5. Copy the deployed URL (e.g. `https://voyageai-ai.onrender.com`) and verify `/health` returns `UP`.

---

## 3. Deploy Spring Boot Backend (`backend/`) — Render or Railway
1. Connect the same GitHub repo.
2. Set **Root Directory:** `backend`
3. Build mode: **Dockerfile** (uses `backend/Dockerfile`, Java 21 multi-stage build).
4. Add Environment Variables:
   - `DB_URL=<from Step 1>`
   - `DB_USERNAME=<from Step 1>`
   - `DB_PASSWORD=<from Step 1>`
   - `JWT_SECRET=<at least 32 random bytes, Base64-encoded>`
   - `JWT_EXPIRATION_MS=86400000`
   - `AI_SERVICE_URL=<URL from Step 2>`
   - `GEOAPIFY_API_KEY=<your-geoapify-key>`
   - `PEXELS_API_KEY=` *(optional)*
   - `UNSPLASH_ACCESS_KEY=` *(optional)*
   - `CORS_ALLOWED_ORIGINS=https://your-vercel-app.vercel.app`
5. Copy the deployed URL (e.g. `https://voyageai-api.onrender.com`) and verify `/api/health` returns `UP`.

---

## 4. Deploy React Frontend (`frontend/`) — Vercel
1. Go to https://vercel.com → **Add New Project** → import `Narendra2222/Ai-Travel-Planner`.
2. Set **Root Directory:** `frontend`
3. Framework Preset: **Vite** (already configured with `frontend/vercel.json` for SPA route refreshes).
4. Add Environment Variables:
   - `VITE_API_BASE_URL=https://voyageai-api.onrender.com/api`
   - `VITE_AI_BASE_URL=https://voyageai-ai.onrender.com`
5. Click **Deploy**.
6. Update `CORS_ALLOWED_ORIGINS` on Backend and `CORS_ORIGINS` on AI Service with your exact final Vercel URL (no trailing slash).
7. On GitHub, click the gear icon next to **About** (top-right of your repo) and paste your live Vercel URL into **Website**.
