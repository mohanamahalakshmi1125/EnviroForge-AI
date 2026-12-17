# EnviroForge AI — Public Beta Deployment Runbook

## 1. Recommended Public Beta Architecture

| Service | Runtime | Recommended Hosting | Public Exposure |
| :--- | :--- | :--- | :--- |
| **React Frontend (`frontend/`)** | Vite static SPA (`dist/`) | **Vercel** or **Cloudflare Pages** (or Nginx container behind HTTPS) | Public HTTPS (`https://app.yourdomain.com`) |
| **Node.js API Gateway (`backend/api-gateway/`)** | Node.js 22+ Express | **Render** or **Railway** | Public HTTPS API (`https://api.yourdomain.com`) |
| **Python FastAPI Core (`backend/python-ai-service/`)** | Python 3.13 + Uvicorn | **Render** or **Railway** (private networking) | Private internal URL only |
| **Java Spring Boot (`backend/java-services/`)** | Java 21 + Spring Boot 3.4 | **Render** or **Railway** (private networking) | Private internal URL only |
| **Authoritative Database** | PostgreSQL 16 | **Neon Serverless PostgreSQL** | Private TLS (`sslmode=require`) |

> Alternative Single-Host Deployment: Run `docker compose -f docker-compose.prod.yml up -d --build` on a 4 GB RAM VPS (Ubuntu 24.04) behind Caddy/Cloudflare TLS. Only port `80` (`frontend` Nginx) is exposed externally; Nginx proxies `/api/` to `api-gateway:4000` over the private Docker bridge network.

---

## 2. Neon PostgreSQL Setup & Safe Migrations

1. Create a Neon project and database named `enviroforge`.
2. Copy **both** connection strings from the Neon Console:
   - **Pooled URL** (`-pooler` hostname, `?sslmode=require`) -> use for `DATABASE_URL` in Python FastAPI and Java Spring Boot runtime.
   - **Direct URL** (non-pooler hostname, `?sslmode=require`) -> use when running `alembic upgrade head`.
3. Run safe migrations **before** opening public traffic (never deletes existing data):
   ```powershell
   cd "d:\EnviroForge AI\backend\python-ai-service"
   $env:DATABASE_URL="postgresql://USER:PASSWORD@ep-xxxx.us-east-2.aws.neon.tech/enviroforge?sslmode=require"
   .\.venv\Scripts\python.exe -m alembic upgrade head
   ```

---

## 3. Production Secrets & Environment Variables

Generate strong random secrets (minimum 32–64 characters) locally — never commit `.env` or paste secrets into chat:
```powershell
python -c "import secrets; print('JWT_SECRET=' + secrets.token_hex(32)); print('JWT_REFRESH_SECRET=' + secrets.token_hex(32)); print('INTERNAL_SERVICE_TOKEN=' + secrets.token_hex(32))"
```

Required production environment variables:
- `APP_ENV=production` (Python FastAPI) and `NODE_ENV=production` (Node.js Gateway)
- `DATABASE_URL` (Neon PostgreSQL URI with `?sslmode=require`)
- `JWT_SECRET`, `JWT_REFRESH_SECRET`, `INTERNAL_SERVICE_TOKEN` (unique >= 32-char secrets; startup fails intentionally if left as dev placeholders)
- `CORS_ORIGINS=https://app.yourdomain.com` (exact production frontend origin)
- `PYTHON_AI_SERVICE_URL` & `JAVA_CORE_SERVICE_URL` (private internal service URLs in Railway/Render/Docker)
- `ALLOW_UNTRUSTED_HOST_EXECUTION=false` (prevents arbitrary uploaded ZIP execution without container isolation)
- Frontend build-time var: `VITE_API_BASE_URL=https://api.yourdomain.com/api` (or `/api` when served behind Nginx reverse proxy)

Optional integrations:
- `GITHUB_DEFAULT_TOKEN`, `GITHUB_WEBHOOK_SECRET` (required in production if GitHub webhooks are enabled)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`

---

## 4. Health Check Endpoints

- **API Gateway:** `GET /api/health` (probes Python FastAPI + Java Spring Boot)
- **Python FastAPI:** `GET /health` and `GET /api/monitoring/health`
- **Java Spring Boot:** `GET /api/java/health` and `GET /actuator/health`
- **Database Status:** `GET /api/database/status`

---

## 5. Production Rollback Procedure

1. **Application Rollback (Render / Railway / Vercel):** Redeploy the previous verified Git commit / release tag in the hosting dashboard (or `docker compose -f docker-compose.prod.yml up -d --no-deps <service>` using the previous image tag).
2. **In-App Release Rollback:** Use `11 / Rollback Operations` (`/rollbacks`) or `POST /api/releases/{id}/rollback` to revert deployment state and record post-rollback health verification.
3. **Database Schema Rollback (if ever needed):** Inspect `alembic current` first and only run `alembic downgrade -1` after taking a Neon point-in-time branch snapshot. Never run destructive SQL against production data.

---

## 6. Public Beta Verification Checklist

- [ ] Neon `DATABASE_URL` configured; `alembic upgrade head` completed cleanly.
- [ ] `GET /api/database/status` reports `provider: "neon"`, `status: "connected"`, `ssl_enabled: true`.
- [ ] `GET /api/health` shows both `pythonAiService` and `javaCoreService` healthy.
- [ ] First Super Admin account registered; verify public `/api/auth/register` rejects `role: "Administrator"` (`403`).
- [ ] Verify CORS allows only `https://app.yourdomain.com` and blocks unauthorized origins.
- [ ] Verify sample project workflow end-to-end: Create Project -> Code Analysis -> Environment Provision -> Pytest Execution -> Release Approve -> Deploy -> Rollback.
- [ ] Verify rate limiting headers (`RateLimit-Limit`, `RateLimit-Remaining`) on `/api/*`.
- [ ] Verify HTTPS TLS termination and no internal ports (`8000`, `8080`, `5432`) exposed publicly.
