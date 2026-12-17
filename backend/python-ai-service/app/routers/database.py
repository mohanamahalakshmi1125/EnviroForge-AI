from __future__ import annotations

from dataclasses import asdict
from pathlib import Path
import subprocess
import sys

from fastapi import APIRouter, Depends, HTTPException

from app.config import get_settings
from app.db.abstraction import (
    PROVIDER_GUIDES,
    inspect_secondary_adapters,
    test_relational_connection,
)
from app.db.models import User
from app.db.seed import seed_initial_roles_and_permissions
from app.db.session import db_manager
from app.schemas import TestConnectionRequest
from app.security.auth import require_roles

router = APIRouter(tags=["Database Abstraction"])


@router.get("/api/database/status")
def get_database_status():
    settings = get_settings()
    primary = db_manager.status_payload()
    secondary = inspect_secondary_adapters(settings)
    return {
        "primary": primary,
        "secondary_adapters": secondary,
        "schema_owner": "python-ai-service (SQLAlchemy + Alembic)",
    }


@router.post("/api/database/test-connection")
def test_connection(payload: TestConnectionRequest):
    settings = get_settings()
    target_url = (payload.database_url or "").strip() or settings.resolved_database_url()
    result = test_relational_connection(target_url, default_ssl=settings.postgres_ssl, max_retries=2)
    return asdict(result)


@router.get("/api/database/providers")
def list_providers():
    return {
        "providers": [asdict(g) for g in PROVIDER_GUIDES],
    }


@router.post("/api/database/migrate")
def run_safe_migrations(
    current_user: User = Depends(require_roles(["Super Admin", "Administrator"])),
):
    if not db_manager.is_configured():
        raise HTTPException(
            status_code=503,
            detail={
                "error": "database_unconfigured",
                "message": "Set DATABASE_URL before running Alembic migrations.",
            },
        )
    service_root = Path(__file__).resolve().parents[2]
    proc = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=str(service_root),
        capture_output=True,
        text=True,
        timeout=30,
    )
    if proc.returncode != 0:
        raise HTTPException(status_code=500, detail=f"Migration failed: {proc.stderr or proc.stdout}")
    with db_manager.SessionLocal() as db:
        seeded = seed_initial_roles_and_permissions(db)
    return {"status": "migrated", "output": proc.stdout, "seeded": seeded}
