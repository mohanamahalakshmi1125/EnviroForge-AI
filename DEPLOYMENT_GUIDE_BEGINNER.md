# EnviroForge AI — Free-Tier Student Beta Deployment Guide

**Repository:** `https://github.com/mohanamahalakshmi1125/EnviroForge-AI` (branch: `main`)  
**Stack:** Neon PostgreSQL + Render (Python FastAPI, Java Spring Boot, Node.js API Gateway) + Vercel (React/Vite Frontend)

---

## 1. Deployment Architecture & Exact Order

Because **Render Free** web services do not support private internal networking, each Render service receives a public `https://<service>.onrender.com` URL and communicates over HTTPS.

Deploy in this exact sequence:

1. **Verify Neon PostgreSQL & Migrations** (Database is already created; verify tables without deleting data)
2. **Deploy Python FastAPI AI Service** on Render (Free) -> get `https://<python-service>.onrender.com`
3. **Deploy Java Spring Boot Service** on Render (Free) -> get `https://<java-service>.onrender.com`
4. **Update Node.js API Gateway** on Render (Free, already created on port `10000`) -> get `https://<gateway-service>.onrender.com`
5. **Deploy React/Vite Frontend** on Vercel (Free) -> get `https://<your-app>.vercel.app`
6. **Final CORS Sync** on Render Python & Node services (add your `https://<your-app>.vercel.app` URL to `CORS_ORIGINS`)

---

## 2. Phase 1 Audit Summary (Actual Verified Paths)

| Service | Root Directory | Dockerfile / Build | Startup Command | Health Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| **Python FastAPI** | `backend/python-ai-service` | `backend/python-ai-service/Dockerfile` (Docker) | `uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}` | `GET /health` |
| **Java Spring Boot** | `backend/java-services` | `backend/java-services/Dockerfile` (Docker) | `java -jar app.jar` (binds `${PORT:8080}`) | `GET /api/java/health` (also `/actuator/health`) |
| **Node.js API Gateway** | `backend/api-gateway` | `backend/api-gateway/Dockerfile` or Node runtime | `node src/server.js` (binds `PORT` or `4000`) | `GET /api/health` |
| **React/Vite Frontend** | `frontend` | Vercel Preset: `Vite` | `npm run build` -> `dist` | `GET /` |

---

## 3. Neon PostgreSQL Setup & Safety Rules

- **Authoritative Schema Owner:** `backend/python-ai-service` (SQLAlchemy + Alembic `alembic/versions/0001_initial_schema.py`).
- **Both Python and Java share the same Neon database:** Java Spring Boot uses `ddl-auto` disabled (`DataSourceAutoConfiguration` excluded; reads shared tables via `JdbcTemplate`), so both services safely share one Neon database without conflicting schemas.
- **Which Neon connection string to use where:**
  - **Runtime (`DATABASE_URL` on Render Python & Render Java):** Use Neon's **Pooled** connection string (hostname contains `-pooler`, ends with `?sslmode=require`).
  - **Migrations (`alembic upgrade head`):** Use Neon's **Direct** (non-pooler) connection string (`?sslmode=require`).
- **Check migration status safely (never deletes data):**
  ```powershell
  cd "d:\EnviroForge AI\backend\python-ai-service"
  $env:DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx.REGION.aws.neon.tech/DBNAME?sslmode=require"
  .\.venv\Scripts\python.exe -m alembic current
  ```
  - If `alembic current` prints `0001_initial_schema (head)`, all migrations are already applied — do nothing!
  - Only if it prints blank/older revision, run:
    ```powershell
    .\.venv\Scripts\python.exe -m alembic upgrade head
    ```

---

## 4. Generating Safe Secrets (Run Locally in PowerShell)

Run this locally to generate strong random secrets for Render (do NOT paste them into chat or commit them to GitHub):

```powershell
python -c "import secrets; print('JWT_SECRET=' + secrets.token_hex(32)); print('JWT_REFRESH_SECRET=' + secrets.token_hex(32)); print('INTERNAL_SERVICE_TOKEN=' + secrets.token_hex(32))"
```

Use the **exact same `JWT_SECRET`** across Python FastAPI, Java Spring Boot, and Node.js API Gateway so tokens issued by Python verify on Gateway and Java.

---

## 5. Exact Render Dashboard Settings (Free Plans Only)

### A. Python FastAPI AI Service (Render Web Service)

- **Service Type:** Web Service
- **Repository:** `https://github.com/mohanamahalakshmi1125/EnviroForge-AI`
- **Branch:** `main`
- **Root Directory:** `backend/python-ai-service`
- **Language / Environment:** `Docker`
- **Dockerfile Path:** `Dockerfile` (relative to Root Directory `backend/python-ai-service`)
- **Instance Type:** `Free`
- **Health Check Path:** `/health`
- **Environment Variables:**
  - `APP_ENV` = `production`
  - `DATABASE_URL` = `<YOUR_NEON_POOLED_DATABASE_URL>`
  - `POSTGRES_SSL` = `require`
  - `JWT_SECRET` = `<YOUR_64_CHAR_HEX_JWT_SECRET>`
  - `JWT_REFRESH_SECRET` = `<YOUR_64_CHAR_HEX_REFRESH_SECRET>`
  - `INTERNAL_SERVICE_TOKEN` = `<YOUR_64_CHAR_HEX_INTERNAL_TOKEN>`
  - `ORCHESTRATOR_MODE` = `demo`
  - `ALLOW_UNTRUSTED_HOST_EXECUTION` = `false`
  - `CORS_ORIGINS` = `https://<YOUR_VERCEL_APP>.vercel.app,https://<YOUR_GATEWAY_SERVICE>.onrender.com`
  - *(After Gateway/Java/Vercel deploy, optionally set)* `JAVA_CORE_SERVICE_URL`, `API_GATEWAY_URL`, `FRONTEND_URL`

### B. Java Spring Boot Service (Render Web Service)

- **Service Type:** Web Service
- **Repository:** `https://github.com/mohanamahalakshmi1125/EnviroForge-AI`
- **Branch:** `main`
- **Root Directory:** `backend/java-services`
- **Language / Environment:** `Docker`
- **Dockerfile Path:** `Dockerfile` (relative to Root Directory `backend/java-services`)
- **Instance Type:** `Free`
- **Health Check Path:** `/api/java/health`
- **Environment Variables:**
  - `DATABASE_URL` = `<YOUR_NEON_POOLED_DATABASE_URL>`
  - `JWT_SECRET` = `<SAME_64_CHAR_HEX_JWT_SECRET_AS_PYTHON>`

### C. Node.js API Gateway (Render Web Service — Already Created)

- **Service Type:** Web Service
- **Repository:** `https://github.com/mohanamahalakshmi1125/EnviroForge-AI`
- **Branch:** `main`
- **Root Directory:** `backend/api-gateway`
- **Language / Environment:** `Node` (or `Docker`)
- **Start Command (if Node runtime):** `node src/server.js`
- **Instance Type:** `Free`
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  - `NODE_ENV` = `production`
  - `JWT_SECRET` = `<SAME_64_CHAR_HEX_JWT_SECRET_AS_PYTHON>`
  - `PYTHON_AI_SERVICE_URL` = `https://<YOUR_PYTHON_SERVICE>.onrender.com`
  - `JAVA_CORE_SERVICE_URL` = `https://<YOUR_JAVA_SERVICE>.onrender.com`
  - `CORS_ORIGINS` = `https://<YOUR_VERCEL_APP>.vercel.app`

### Free-Tier Public URL Security Notes
Because Python and Java use public `.onrender.com` URLs on the free plan:
- Private endpoints on both Python and Java strictly require `Authorization: Bearer <JWT>`.
- Strong random `JWT_SECRET` and `JWT_REFRESH_SECRET` are enforced at startup when `APP_ENV=production` / `NODE_ENV=production`.
- `ALLOW_UNTRUSTED_HOST_EXECUTION=false` prevents arbitrary uploaded code from executing on Render's host OS.

---

## 6. Exact Vercel Frontend Settings (Free Hobby Plan)

- **Repository:** `https://github.com/mohanamahalakshmi1125/EnviroForge-AI`
- **Branch:** `main`
- **Framework Preset:** `Vite`
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Routing:** Handled by `frontend/vercel.json` (`/(.*) -> /index.html`).
- **Environment Variables (Vercel Project Settings -> Environment Variables):**
  - `VITE_API_BASE_URL` = `https://<YOUR_GATEWAY_SERVICE>.onrender.com/api`
- **Post-Deploy CORS Update:** Copy your exact Vercel URL (`https://<your-app>.vercel.app`) into `CORS_ORIGINS` on both Render **API Gateway** and Render **Python FastAPI** (no trailing slash).

---

## 7. Testing URLs (After Deployment)

- Python Direct Health: `https://<python-service>.onrender.com/health`
- Java Direct Health: `https://<java-service>.onrender.com/api/java/health`
- Gateway Aggregated Health: `https://<gateway-service>.onrender.com/api/health`
- Database Status via Gateway: `https://<gateway-service>.onrender.com/api/database/status`
- Gateway Swagger UI: `https://<gateway-service>.onrender.com/api/docs/`
- Live Frontend: `https://<your-app>.vercel.app`

---

## 8. Free-Tier Limitations & Troubleshooting

- **Cold Starts (30–60s):** Render Free services sleep after 15 minutes of inactivity. The first request after sleep may take up to 60 seconds; refresh once if `/api/health` initially shows a downstream service waking up.
- **No Persistent Container Disk on Render Free:** Uploaded `.zip` files and sample workspaces in `/app/workspaces` are ephemeral across Render restarts/redeploys; built-in sample workspaces auto-recreate cleanly when needed.
- **No Docker Daemon on Render Free:** Environment Lab operates cleanly in `DEMO` mode (and generates valid Kubernetes YAML manifests) because Render Free web services do not expose a Docker daemon socket.
- **Untrusted ZIP Execution Disabled in Production:** With `ALLOW_UNTRUSTED_HOST_EXECUTION=false`, uploaded/external repos can still be analyzed via AST (`Code Intelligence`), while arbitrary `pytest` execution is restricted to the built-in sample workspace unless a Docker runner is available.
- **CORS Error in Browser:** Ensure `CORS_ORIGINS` matches your exact `https://...vercel.app` domain with no trailing `/`.

---

## 9. Final Deployment Checklist

- [ ] Neon `alembic current` verified (`0001_initial_schema (head)`).
- [ ] Render Python FastAPI healthy (`/health` returns HTTP `200`).
- [ ] Render Java Spring Boot healthy (`/api/java/health` returns HTTP `200`, `connected: true`).
- [ ] Render Node.js API Gateway healthy (`/api/health` shows both Python and Java healthy).
- [ ] Vercel React frontend live; direct refresh on `/login`, `/register`, `/dashboard` loads without 404.
- [ ] `CORS_ORIGINS` updated on Render with exact Vercel domain.
- [ ] First Super Admin account registered and end-to-end sample workflow verified.
