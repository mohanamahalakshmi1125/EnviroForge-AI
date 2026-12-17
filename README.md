# EnviroForge AI

**Tagline:** Intelligent Testing. Isolated Environments. Reliable Releases.

EnviroForge AI is an enterprise-grade Autonomous Software Testing & Environment Orchestration Platform built to eliminate environment drift, flaky test noise, slow regression cycles, and risky manual deployments.

---

## 1. Real-World Problem & Objectives

Software engineering teams routinely lose hours to shared staging collisions, inconsistent test data, flaky test suites, and blind production deployments. EnviroForge AI automates the entire software verification lifecycle:

1. Connects to GitHub repositories (or local/uploaded sample projects).
2. Performs deterministic AST/import dependency analysis and regression risk scoring.
3. Selects and prioritizes test cases transparently using weighted rule + historical failure signals.
4. Provisions isolated test environments (Docker/Kubernetes or explicitly labeled `DEMO` fallback).
5. Generates PII-free synthetic test datasets including boundary and negative edge cases.
6. Executes real `pytest` suites in isolated temp sandboxes and diagnoses failure tracebacks.
7. Tracks statistical test flakiness (requiring >= 5 historical runs before classifying flakiness).
8. Enforces RBAC approval gates, policy-checked deployments, health checks, and verified rollbacks.

---

## 2. Implemented Technology Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide Icons
- **API Gateway:** Node.js (`v24`), Express.js, Helmet, Rate Limiting, JWT verification, Swagger UI (`/api/docs`)
- **AI, Testing & Database Core:** Python 3.13, FastAPI, SQLAlchemy 2.0, Alembic, `psycopg`, Argon2, PyJWT, `pytest`, Faker, `psutil`
- **Enterprise Project & Release Service:** Java 21, Spring Boot 3.4.1, Maven 3.10.3, Spring JDBC, Springdoc OpenAPI
- **Database Architecture:** PostgreSQL primary (Neon, Railway, Supabase, Local PostgreSQL) + Adapter diagnostics for MySQL, SQL Server, Oracle, Redis, MongoDB, Elasticsearch, InfluxDB, Cassandra
- **Container & Cloud Orchestration:** Docker, Docker Compose, Kubernetes Manifests, GitHub Actions CI/CD

See [TOOLCHAIN_STATUS.md](./TOOLCHAIN_STATUS.md) for exact host runtime inspection details.

---

## 3. Architecture Diagram

```mermaid
flowchart LR
  UI["React + TS + Vite Frontend (:5173)"] --> GW["Node.js Express API Gateway (:4000)"]
  GW --> PY["Python FastAPI AI & Testing Core (:8000)"]
  GW --> JAVA["Java 21 Spring Boot Service (:8080)"]
  PY --> DB["Authoritative PostgreSQL (Neon / Railway / Local)"]
  JAVA --> DB
  PY --> RUNNER["Isolated Pytest Runner & Docker/K8s Orchestrator"]
```

---

## 4. Folder Structure

```text
EnviroForge AI/
├── frontend/                   # React + TypeScript + Vite + Tailwind UI (27 routes)
├── backend/
│   ├── api-gateway/            # Node.js Express API Gateway + Swagger UI
│   ├── python-ai-service/      # FastAPI AI engine, Pytest runner, SQLAlchemy + Alembic
│   └── java-services/          # Java 21 Spring Boot Core Service (Maven)
├── database/                   # DB ownership & provider setup documentation
├── infrastructure/
│   └── kubernetes/             # Namespace, ConfigMap, Secrets template, Deployments
├── .github/workflows/          # GitHub Actions CI/CD workflow
├── .env.example                # Environment variable template (no secrets committed)
├── docker-compose.yml          # Multi-service local container orchestration
├── TOOLCHAIN_STATUS.md         # Inspected host toolchain report
└── README.md
```

---

## 5. Environment & Database Configuration

Copy `.env.example` to `.env`:

**Windows PowerShell:**
```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**
```bash
cp .env.example .env
```

### Neon PostgreSQL Setup (Recommended Primary)
1. Create a project in Neon Console and copy the PostgreSQL connection string (`?sslmode=require`).
2. Set `DATABASE_URL` in `.env`:
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@ep-xxxx.us-east-2.aws.neon.tech/enviroforge?sslmode=require
   ```
3. Run Alembic migrations (below).

### Railway PostgreSQL Setup
Set `DATABASE_URL` from your Railway PostgreSQL Variables tab (public TCP proxy URI with `?sslmode=require`).

### Local PostgreSQL Setup
Start local PostgreSQL via Docker Compose profile (`--profile local-db`) or native install, and set:
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/enviroforge
```

> **Note:** Until `DATABASE_URL` is configured, `/api/database/status` and the Database Connections page honestly report `unconfigured` with exact missing variable details.

---

## 6. Installation & Startup (Windows PowerShell)

### 1) Python FastAPI Service & Alembic Migrations
```powershell
cd "d:\EnviroForge AI\backend\python-ai-service"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# After setting DATABASE_URL in root .env:
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2) Java Spring Boot Service (Port 8080)
```powershell
cd "d:\EnviroForge AI\backend\java-services"
mvn spring-boot:run
```

### 3) Node.js Express API Gateway (Port 4000)
```powershell
cd "d:\EnviroForge AI\backend\api-gateway"
npm install
npm start
```

### 4) React Vite Frontend (Port 5173)
```powershell
cd "d:\EnviroForge AI\frontend"
npm install
npm run dev
```

---

## 7. Docker Compose & Kubernetes

Start Docker Desktop first, then:
```powershell
cd "d:\EnviroForge AI"
docker compose up --build
```
Include local PostgreSQL container if not using Neon/Railway:
```powershell
docker compose --profile local-db up --build
```

Apply optional Kubernetes manifests:
```powershell
kubectl apply -f infrastructure/kubernetes/namespace.yaml
kubectl apply -f infrastructure/kubernetes/configmap.yaml
# Populate secrets.template.yaml first, then apply:
kubectl apply -f infrastructure/kubernetes/deployments.yaml
```

---

## 8. API Documentation & Testing Commands

- **API Gateway Swagger UI:** `http://localhost:4000/api/docs`
- **Python FastAPI OpenAPI Docs:** `http://localhost:8000/docs`
- **Java Spring Boot Swagger UI:** `http://localhost:8080/swagger-ui.html`

### Run Automated Tests (Windows PowerShell)

```powershell
# Python FastAPI + Alembic + Real Pytest E2E suite
cd "d:\EnviroForge AI\backend\python-ai-service"
.\.venv\Scripts\python.exe -m pytest -v

# Java Spring Boot JUnit tests
cd "d:\EnviroForge AI\backend\java-services"
mvn test

# Node.js API Gateway lint + Vitest suite
cd "d:\EnviroForge AI\backend\api-gateway"
npm run lint
npm test

# React Frontend lint + production build + Vitest suite
cd "d:\EnviroForge AI\frontend"
npm run lint
npm run build
npm test
```

---

## 9. Troubleshooting

- **Database reports `unconfigured`:** Ensure `.env` exists at project root with a valid `DATABASE_URL` and run `alembic upgrade head`.
- **Docker daemon unavailable:** Start Docker Desktop; until started, the Environment Orchestrator automatically operates in labeled `DEMO` mode.
- **GitHub token missing:** Connect a PAT via the GitHub Repositories UI or use the built-in Sample Microservice / ZIP Upload workflow.

## 10. Future Enhancements

- Optional Go environment worker, .NET integration agent, and C++ log processor once corresponding SDKs are installed on the host.
- React Native mobile approval client consuming the `/api/releases` and `/api/analytics/dashboard` endpoints.
