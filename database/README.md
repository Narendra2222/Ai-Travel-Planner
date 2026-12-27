# Phase 3: MySQL Database Setup (`smart_travel_planner`)

## Files
- `schema.sql` — Creates `smart_travel_planner` and all **12 core tables** (`roles`, `users`, `destinations`, `hotels`, `restaurants`, `preferences`, `trips`, `itinerary`, `bookings`, `expenses`, `reviews`, `recommendations`) plus `saved_destinations`.
- `seed.sql` — Idempotent catalog seed data (roles, 15 destinations with real GPS coordinates, 11 sample hotels, 9 sample restaurants). Contains **no hardcoded passwords**.
- `ER_DIAGRAM.md` — Mermaid ER diagram and design notes.

---

## Option A: Run in MySQL Workbench (Beginner Friendly)
1. Open **MySQL Workbench** and connect to your local **MySQL80** instance (`127.0.0.1:3306`).
2. Click **File → Open SQL Script…** → select `e:\Ai-planner-travel\database\schema.sql`.
3. Click the **⚡ Execute** button (lightning icon).
4. Open `e:\Ai-planner-travel\database\seed.sql` and click **⚡ Execute**.
5. Refresh the **Schemas** pane on the left — confirm `smart_travel_planner` shows **13 tables**.

## Option B: Run in VS Code PowerShell
Replace `root` with your MySQL username if different. You will be prompted securely for your password (never pass passwords on the command line or store them in git):

```powershell
Get-Content e:\Ai-planner-travel\database\schema.sql -Raw | mysql -u root -p
Get-Content e:\Ai-planner-travel\database\seed.sql -Raw | mysql -u root -p
```

## Verify Installation
```sql
USE smart_travel_planner;
SHOW TABLES;
SELECT COUNT(*) AS destinations FROM destinations;
SELECT COUNT(*) AS hotels FROM hotels;
SELECT COUNT(*) AS restaurants FROM restaurants;
SELECT * FROM roles;
```

**Expected counts:**
- Tables: **13**
- `roles`: **2** (`ROLE_USER`, `ROLE_ADMIN`)
- `destinations`: **15**
- `hotels`: **11**
- `restaurants`: **9**
