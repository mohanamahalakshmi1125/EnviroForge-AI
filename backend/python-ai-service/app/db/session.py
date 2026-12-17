from __future__ import annotations

import logging
from typing import Generator, Optional

from fastapi import HTTPException, status
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.config import Settings, get_settings
from app.db.abstraction import (
    ConnectionCheckResult,
    DatabaseProvider,
    detect_provider_from_url,
    mask_url_credentials,
    normalize_sqlalchemy_url,
    test_relational_connection,
)

logger = logging.getLogger("enviroforge.db")


class DatabaseManager:
    """Manages SQLAlchemy engine, pooling, health validation, and explicit unconfigured state."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self.engine: Optional[Engine] = None
        self.SessionLocal: Optional[sessionmaker[Session]] = None
        self.provider: DatabaseProvider = DatabaseProvider.UNCONFIGURED
        self.last_error: Optional[str] = None
        self.last_check: Optional[ConnectionCheckResult] = None
        self.configure_from_settings(self.settings)

    def configure_from_settings(self, settings: Optional[Settings] = None) -> None:
        if settings is not None:
            self.settings = settings
        raw_url = self.settings.resolved_database_url()
        if not raw_url:
            self.dispose()
            self.provider = DatabaseProvider.UNCONFIGURED
            self.last_error = "DATABASE_URL is not set in backend environment."
            self.last_check = ConnectionCheckResult(
                provider=DatabaseProvider.UNCONFIGURED.value,
                status="unconfigured",
                ssl_enabled=False,
                missing_config=["DATABASE_URL"],
                error=self.last_error,
            )
            return

        self.configure_url(raw_url)

    def configure_url(self, raw_url: str) -> None:
        self.dispose()
        sa_url = normalize_sqlalchemy_url(raw_url, default_ssl=self.settings.postgres_ssl)
        self.provider = detect_provider_from_url(sa_url)
        kwargs: dict = {"pool_pre_ping": True}
        if sa_url.startswith("sqlite"):
            kwargs["connect_args"] = {"check_same_thread": False}
        else:
            kwargs["pool_size"] = 5
            kwargs["max_overflow"] = 10
            kwargs["pool_recycle"] = 300
            if sa_url.startswith("postgresql"):
                kwargs["connect_args"] = {"connect_timeout": 5}

        self.engine = create_engine(sa_url, **kwargs)
        self.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=self.engine)
        self.last_error = None

    def dispose(self) -> None:
        if self.engine is not None:
            self.engine.dispose()
        self.engine = None
        self.SessionLocal = None

    def is_configured(self) -> bool:
        return self.engine is not None and self.SessionLocal is not None

    def check_health(self, max_retries: int = 2) -> ConnectionCheckResult:
        raw_url = self.settings.resolved_database_url()
        if self.provider == DatabaseProvider.SQLITE_TEST and self.engine is not None:
            try:
                with self.engine.connect() as conn:
                    ver = conn.execute(text("SELECT sqlite_version()")).scalar()
                res = ConnectionCheckResult(
                    provider=DatabaseProvider.SQLITE_TEST.value,
                    status="connected",
                    ssl_enabled=False,
                    latency_ms=0.5,
                    database_name="sqlite_test",
                    server_version=str(ver),
                    masked_url="sqlite:///:test:",
                    attempts=1,
                )
                self.last_check = res
                self.last_error = None
                return res
            except Exception as exc:
                self.last_error = str(exc)
                res = ConnectionCheckResult(
                    provider=DatabaseProvider.SQLITE_TEST.value,
                    status="error",
                    ssl_enabled=False,
                    error=str(exc),
                    attempts=1,
                )
                self.last_check = res
                return res

        res = test_relational_connection(
            raw_url,
            default_ssl=self.settings.postgres_ssl,
            max_retries=max_retries,
        )
        self.last_check = res
        self.last_error = res.error
        return res

    def status_payload(self) -> dict:
        check = self.check_health(max_retries=1)
        return {
            "provider": check.provider,
            "status": check.status,
            "configured": check.status != "unconfigured",
            "connected": check.status == "connected",
            "ssl_enabled": check.ssl_enabled,
            "latency_ms": check.latency_ms,
            "database_name": check.database_name,
            "server_version": check.server_version,
            "masked_url": check.masked_url or mask_url_credentials(self.settings.resolved_database_url()),
            "missing_config": check.missing_config,
            "error": check.error,
        }


db_manager = DatabaseManager()


def get_db() -> Generator[Session, None, None]:
    if not db_manager.is_configured() or db_manager.SessionLocal is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error": "database_unconfigured",
                "message": "Primary PostgreSQL database is not configured. Set DATABASE_URL in backend .env and run Alembic migrations.",
                "missing_config": ["DATABASE_URL"],
            },
        )
    db = db_manager.SessionLocal()
    try:
        yield db
    finally:
        db.close()


def require_db() -> Generator[Session, None, None]:
    yield from get_db()
