from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.db.session import db_manager
from app.routers import (
    ai,
    auth,
    database,
    environments,
    github,
    monitoring,
    projects,
    releases,
    testing,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("enviroforge.api")


def validate_production_security(settings) -> None:
    if settings.app_env.lower() != "production":
        return
    insecure_markers = ("dev-insecure", "change-me")
    for label, value in [
        ("JWT_SECRET", settings.jwt_secret),
        ("JWT_REFRESH_SECRET", settings.jwt_refresh_secret),
        ("INTERNAL_SERVICE_TOKEN", settings.internal_service_token),
    ]:
        if not value or len(value) < 32 or any(m in value for m in insecure_markers):
            raise RuntimeError(
                f"Unsafe {label} configured for APP_ENV=production. Set a >=32-char random secret in .env."
            )


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    validate_production_security(settings)
    db_manager.configure_from_settings(settings)
    if db_manager.is_configured():
        check = db_manager.check_health(max_retries=1)
        logger.info("Startup DB check (%s): %s", check.provider, check.status)
    else:
        logger.warning("Primary DATABASE_URL is not configured. Waiting for DATABASE_URL before DB operations.")
    yield
    db_manager.dispose()


app = FastAPI(
    title="EnviroForge AI — Python Core & AI Engine",
    description="Autonomous Software Testing, Code Analysis, Environment Orchestration & Database Layer",
    version="1.0.0",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_request_id(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    response = await call_next(request)
    response.headers["X-Request-ID"] = req_id
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    msg = (
        "An unexpected internal error occurred."
        if get_settings().app_env.lower() == "production"
        else str(exc)
    )
    return JSONResponse(
        status_code=500,
        content={"error": "internal_server_error", "message": msg},
    )


@app.get("/health")
def health_root():
    db_status = db_manager.status_payload()
    return {
        "service": "enviroforge-python-ai",
        "status": "ok" if db_status["connected"] else "awaiting_database",
        "database_provider": db_status["provider"],
        "database_status": db_status["status"],
    }


app.include_router(auth.router)
app.include_router(database.router)
app.include_router(projects.router)
app.include_router(github.router)
app.include_router(ai.router)
app.include_router(environments.router)
app.include_router(testing.router)
app.include_router(releases.router)
app.include_router(monitoring.router)
