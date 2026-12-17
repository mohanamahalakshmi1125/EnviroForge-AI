# Database Ownership & Provider Setup Guide

## Single Authoritative Schema Ownership

- **Owner:** `backend/python-ai-service` via **SQLAlchemy 2.0** (`app/db/models.py`) and **Alembic** (`alembic/versions/0001_initial_schema.py`).
- **Java Spring Boot (`backend/java-services`)** connects to the exact same PostgreSQL database (`DATABASE_URL`) with `ddl-auto: none` and queries shared tables (`projects`, `releases`, `deployment_records`). It never defines conflicting schemas.

## Supported Primary Providers

1. **Neon Serverless PostgreSQL (Recommended)**
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@ep-xxxx.us-east-2.aws.neon.tech/enviroforge?sslmode=require
   ```
2. **Railway PostgreSQL**
   ```env
   DATABASE_URL=postgresql://postgres:PASSWORD@containers-us-west-10.railway.app:5432/railway?sslmode=require
   ```
3. **Supabase PostgreSQL**
   ```env
   DATABASE_URL=postgresql://postgres.REF:PASSWORD@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require
   ```
4. **Local PostgreSQL**
   ```env
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/enviroforge
   ```

## Running Safe Migrations (PowerShell)

```powershell
cd "d:\EnviroForge AI\backend\python-ai-service"
.\.venv\Scripts\python.exe -m alembic upgrade head
```
