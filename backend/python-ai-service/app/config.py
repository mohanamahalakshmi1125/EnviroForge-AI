from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


_resolved = Path(__file__).resolve()
ROOT_DIR = _resolved.parents[3] if len(_resolved.parents) > 3 else _resolved.parents[1]
DEFAULT_ENV_FILE = ROOT_DIR / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(DEFAULT_ENV_FILE) if DEFAULT_ENV_FILE.exists() else None,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "EnviroForge AI Python Core & AI Engine"
    app_env: str = "development"
    log_level: str = "info"

    # Primary Relational Database (PostgreSQL / Neon / Railway / Supabase)
    database_url: str = ""
    postgres_host: str = ""
    postgres_port: int = 5432
    postgres_database: str = "enviroforge"
    postgres_user: str = ""
    postgres_password: str = ""
    postgres_ssl: str = "require"

    # Optional Secondary Database Adapters
    mysql_url: str = ""
    sqlserver_connection_string: str = ""
    oracle_connection_string: str = ""
    redis_url: str = ""
    mongodb_uri: str = ""
    elasticsearch_url: str = ""
    influxdb_url: str = ""
    influxdb_token: str = ""
    influxdb_org: str = ""
    influxdb_bucket: str = ""
    cassandra_contact_points: str = ""

    # Security & JWT
    jwt_secret: str = "dev-insecure-jwt-secret-change-before-production-64chars"
    jwt_refresh_secret: str = "dev-insecure-refresh-secret-change-before-production"
    jwt_access_expires_minutes: int = 30
    jwt_refresh_expires_days: int = 7
    internal_service_token: str = "dev-internal-service-token"

    # Ports, Service URLs & CORS
    python_ai_service_port: int = 8000
    python_ai_service_url: str = "http://127.0.0.1:8000"
    java_core_service_url: str = "http://127.0.0.1:8080"
    api_gateway_url: str = "http://127.0.0.1:4000"
    frontend_url: str = "http://127.0.0.1:5173"
    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://localhost:4000"

    # GitHub Integration
    github_client_id: str = ""
    github_client_secret: str = ""
    github_app_id: str = ""
    github_webhook_secret: str = ""
    github_default_token: str = ""

    # Email / SMTP
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "noreply@enviroforge.local"

    # Orchestration & Sandbox Isolation
    orchestrator_mode: str = "auto"
    k8s_namespace: str = "enviroforge-testing"
    allow_untrusted_host_execution: bool = False

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    def resolved_database_url(self) -> str:
        if self.database_url and self.database_url.strip():
            return self.database_url.strip()
        if self.postgres_host and self.postgres_user and self.postgres_database:
            ssl_part = f"?sslmode={self.postgres_ssl}" if self.postgres_ssl else ""
            pwd = f":{self.postgres_password}" if self.postgres_password else ""
            return (
                f"postgresql+psycopg://{self.postgres_user}{pwd}@"
                f"{self.postgres_host}:{self.postgres_port}/{self.postgres_database}{ssl_part}"
            )
        return ""


@lru_cache()
def get_settings() -> Settings:
    return Settings()
