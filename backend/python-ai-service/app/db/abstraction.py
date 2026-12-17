from __future__ import annotations

import socket
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

from app.config import Settings


class DatabaseProvider(str, Enum):
    NEON = "neon"
    RAILWAY = "railway"
    SUPABASE = "supabase"
    LOCAL_POSTGRES = "local_postgres"
    POSTGRESQL = "postgresql"
    MYSQL = "mysql"
    SQLSERVER = "sqlserver"
    ORACLE = "oracle"
    SQLITE_TEST = "sqlite_test"
    UNCONFIGURED = "unconfigured"


@dataclass
class ProviderGuide:
    id: str
    name: str
    category: str
    env_vars: List[str]
    example_url: str
    ssl_required: bool
    notes: str


PROVIDER_GUIDES: List[ProviderGuide] = [
    ProviderGuide(
        id="neon",
        name="Neon Serverless PostgreSQL",
        category="primary_relational",
        env_vars=["DATABASE_URL"],
        example_url="postgresql://USER:PASSWORD@ep-cool-darkness-123456.us-east-2.aws.neon.tech/enviroforge?sslmode=require",
        ssl_required=True,
        notes="Copy the pooled or direct connection string from your Neon Console and ensure sslmode=require is included.",
    ),
    ProviderGuide(
        id="railway",
        name="Railway PostgreSQL",
        category="primary_relational",
        env_vars=["DATABASE_URL"],
        example_url="postgresql://postgres:PASSWORD@containers-us-west-10.railway.app:5432/railway?sslmode=require",
        ssl_required=True,
        notes="Use the public TCP proxy DATABASE_URL from Railway Variables when connecting externally.",
    ),
    ProviderGuide(
        id="supabase",
        name="Supabase PostgreSQL",
        category="primary_relational",
        env_vars=["DATABASE_URL"],
        example_url="postgresql://postgres.PROJECTREF:PASSWORD@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require",
        ssl_required=True,
        notes="Use the Supabase connection pooler URI with sslmode=require.",
    ),
    ProviderGuide(
        id="local_postgres",
        name="Local PostgreSQL",
        category="primary_relational",
        env_vars=["DATABASE_URL", "POSTGRES_HOST", "POSTGRES_PORT", "POSTGRES_DATABASE", "POSTGRES_USER", "POSTGRES_PASSWORD"],
        example_url="postgresql://postgres:postgres@localhost:5432/enviroforge",
        ssl_required=False,
        notes="Suitable for local Docker Compose PostgreSQL or native PostgreSQL installation.",
    ),
    ProviderGuide(
        id="mysql",
        name="MySQL (Optional Relational Adapter)",
        category="secondary_relational",
        env_vars=["MYSQL_URL"],
        example_url="mysql+pymysql://user:password@localhost:3306/enviroforge",
        ssl_required=False,
        notes="Optional relational adapter; PostgreSQL remains the authoritative schema owner.",
    ),
    ProviderGuide(
        id="sqlserver",
        name="Microsoft SQL Server (Optional Adapter)",
        category="secondary_relational",
        env_vars=["SQLSERVER_CONNECTION_STRING"],
        example_url="mssql+pyodbc://sa:Password123@localhost:1433/enviroforge?driver=ODBC+Driver+18+for+SQL+Server",
        ssl_required=False,
        notes="Requires ODBC Driver 18 for SQL Server.",
    ),
    ProviderGuide(
        id="oracle",
        name="Oracle Database (Optional Adapter)",
        category="secondary_relational",
        env_vars=["ORACLE_CONNECTION_STRING"],
        example_url="oracle+oracledb://user:password@localhost:1521/?service_name=XEPDB1",
        ssl_required=False,
        notes="Optional Oracle adapter via python-oracledb.",
    ),
    ProviderGuide(
        id="redis",
        name="Redis (Cache & Job Queues)",
        category="additional",
        env_vars=["REDIS_URL"],
        example_url="redis://localhost:6379/0",
        ssl_required=False,
        notes="Used for caching and asynchronous worker queue coordination when configured.",
    ),
    ProviderGuide(
        id="mongodb",
        name="MongoDB (Execution Documents)",
        category="additional",
        env_vars=["MONGODB_URI"],
        example_url="mongodb://localhost:27017/enviroforge",
        ssl_required=False,
        notes="Stores flexible execution documents and test payloads when configured.",
    ),
    ProviderGuide(
        id="elasticsearch",
        name="Elasticsearch (Searchable Logs)",
        category="additional",
        env_vars=["ELASTICSEARCH_URL"],
        example_url="http://localhost:9200",
        ssl_required=False,
        notes="Indexes searchable test and container logs when configured.",
    ),
    ProviderGuide(
        id="influxdb",
        name="InfluxDB (Time-Series Metrics)",
        category="additional",
        env_vars=["INFLUXDB_URL", "INFLUXDB_TOKEN", "INFLUXDB_ORG", "INFLUXDB_BUCKET"],
        example_url="http://localhost:8086",
        ssl_required=False,
        notes="Stores container CPU/memory and API latency metrics when configured.",
    ),
    ProviderGuide(
        id="cassandra",
        name="Apache Cassandra (High-Volume Events)",
        category="additional",
        env_vars=["CASSANDRA_CONTACT_POINTS"],
        example_url="127.0.0.1:9042",
        ssl_required=False,
        notes="High-volume test event telemetry sink when configured.",
    ),
]


def mask_url_credentials(raw_url: str) -> str:
    if not raw_url:
        return ""
    try:
        parsed = urlparse(raw_url)
        if parsed.password:
            netloc = parsed.netloc.replace(f":{parsed.password}@", ":***@")
            return urlunparse(parsed._replace(netloc=netloc))
        return raw_url
    except Exception:
        return "***"


def detect_provider_from_url(raw_url: str) -> DatabaseProvider:
    if not raw_url or not raw_url.strip():
        return DatabaseProvider.UNCONFIGURED
    lower = raw_url.strip().lower()
    if lower.startswith("sqlite"):
        return DatabaseProvider.SQLITE_TEST
    if lower.startswith("mysql"):
        return DatabaseProvider.MYSQL
    if lower.startswith("mssql") or "sqlserver" in lower:
        return DatabaseProvider.SQLSERVER
    if lower.startswith("oracle"):
        return DatabaseProvider.ORACLE
    if "neon.tech" in lower:
        return DatabaseProvider.NEON
    if "railway.app" in lower or "rlwy.net" in lower:
        return DatabaseProvider.RAILWAY
    if "supabase.co" in lower or "supabase.com" in lower:
        return DatabaseProvider.SUPABASE
    parsed = urlparse(lower)
    if parsed.hostname in ("localhost", "127.0.0.1", "postgres", "db"):
        return DatabaseProvider.LOCAL_POSTGRES
    return DatabaseProvider.POSTGRESQL


def normalize_sqlalchemy_url(raw_url: str, default_ssl: str = "require") -> str:
    if not raw_url:
        return ""
    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://") :]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]

    provider = detect_provider_from_url(url)
    if provider in (DatabaseProvider.NEON, DatabaseProvider.RAILWAY, DatabaseProvider.SUPABASE):
        parsed = urlparse(url)
        qs = parse_qs(parsed.query)
        if "sslmode" not in qs and default_ssl:
            qs["sslmode"] = [default_ssl]
            new_query = urlencode(qs, doseq=True)
            url = urlunparse(parsed._replace(query=new_query))
    return url


@dataclass
class ConnectionCheckResult:
    provider: str
    status: str  # connected | unconfigured | error
    ssl_enabled: bool
    latency_ms: Optional[float] = None
    database_name: Optional[str] = None
    server_version: Optional[str] = None
    masked_url: Optional[str] = None
    missing_config: List[str] = field(default_factory=list)
    error: Optional[str] = None
    attempts: int = 0


def test_relational_connection(
    raw_url: str,
    default_ssl: str = "require",
    max_retries: int = 3,
    base_delay_seconds: float = 0.5,
) -> ConnectionCheckResult:
    if not raw_url or not raw_url.strip():
        return ConnectionCheckResult(
            provider=DatabaseProvider.UNCONFIGURED.value,
            status="unconfigured",
            ssl_enabled=False,
            missing_config=["DATABASE_URL (or POSTGRES_HOST, POSTGRES_USER, POSTGRES_DATABASE)"],
            error="Primary database is not configured. Provide DATABASE_URL in backend .env.",
        )

    provider = detect_provider_from_url(raw_url)
    sa_url = normalize_sqlalchemy_url(raw_url, default_ssl=default_ssl)
    ssl_enabled = "sslmode=require" in sa_url.lower() or "sslmode=verify" in sa_url.lower()
    masked = mask_url_credentials(sa_url)

    last_error: Optional[str] = None
    for attempt in range(1, max_retries + 1):
        engine: Optional[Engine] = None
        try:
            start = time.perf_counter()
            connect_args: Dict[str, Any] = {}
            if sa_url.startswith("postgresql"):
                connect_args["connect_timeout"] = 5
            engine = create_engine(sa_url, pool_pre_ping=True, connect_args=connect_args)
            with engine.connect() as conn:
                if provider == DatabaseProvider.SQLITE_TEST:
                    ver_row = conn.execute(text("SELECT sqlite_version()")).scalar()
                    db_name = "sqlite_test"
                elif provider == DatabaseProvider.MYSQL:
                    ver_row = conn.execute(text("SELECT VERSION()")).scalar()
                    db_name = conn.execute(text("SELECT DATABASE()")).scalar()
                else:
                    ver_row = conn.execute(text("SELECT version()")).scalar()
                    db_name = conn.execute(text("SELECT current_database()")).scalar()
            latency_ms = round((time.perf_counter() - start) * 1000.0, 2)
            return ConnectionCheckResult(
                provider=provider.value,
                status="connected",
                ssl_enabled=ssl_enabled,
                latency_ms=latency_ms,
                database_name=str(db_name) if db_name else None,
                server_version=str(ver_row)[:120] if ver_row else None,
                masked_url=masked,
                attempts=attempt,
            )
        except Exception as exc:
            last_error = str(exc)
            if attempt < max_retries:
                time.sleep(base_delay_seconds * (2 ** (attempt - 1)))
        finally:
            if engine is not None:
                engine.dispose()

    return ConnectionCheckResult(
        provider=provider.value,
        status="error",
        ssl_enabled=ssl_enabled,
        masked_url=masked,
        error=last_error or "Connection failed",
        attempts=max_retries,
    )


def _probe_tcp(host: str, port: int, timeout: float = 1.5) -> tuple[bool, Optional[str], Optional[float]]:
    start = time.perf_counter()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            latency = round((time.perf_counter() - start) * 1000.0, 2)
            return True, None, latency
    except Exception as exc:
        return False, str(exc), None


def inspect_secondary_adapters(settings: Settings) -> List[Dict[str, Any]]:
    adapters = [
        ("mysql", "MySQL Adapter", "MYSQL_URL", settings.mysql_url, 3306),
        ("sqlserver", "SQL Server Adapter", "SQLSERVER_CONNECTION_STRING", settings.sqlserver_connection_string, 1433),
        ("oracle", "Oracle Adapter", "ORACLE_CONNECTION_STRING", settings.oracle_connection_string, 1521),
        ("redis", "Redis Cache & Queues", "REDIS_URL", settings.redis_url, 6379),
        ("mongodb", "MongoDB Document Store", "MONGODB_URI", settings.mongodb_uri, 27017),
        ("elasticsearch", "Elasticsearch Log Index", "ELASTICSEARCH_URL", settings.elasticsearch_url, 9200),
        ("influxdb", "InfluxDB Time-Series Metrics", "INFLUXDB_URL", settings.influxdb_url, 8086),
        ("cassandra", "Apache Cassandra Events", "CASSANDRA_CONTACT_POINTS", settings.cassandra_contact_points, 9042),
    ]
    results: List[Dict[str, Any]] = []
    for adapter_id, name, env_var, value, default_port in adapters:
        if not value or not value.strip():
            results.append({
                "id": adapter_id,
                "name": name,
                "env_var": env_var,
                "status": "unconfigured",
                "configured": False,
                "latency_ms": None,
                "error": None,
                "missing_config": [env_var],
            })
            continue
        raw = value.strip()
        host = "localhost"
        port = default_port
        if "://" in raw:
            parsed = urlparse(raw)
            host = parsed.hostname or host
            port = parsed.port or default_port
        elif ":" in raw:
            parts = raw.split(",")[0].split(":")
            host = parts[0].strip()
            try:
                port = int(parts[1].strip())
            except ValueError:
                port = default_port
        else:
            host = raw.split(",")[0].strip()
        ok, err, latency = _probe_tcp(host, port)
        results.append({
            "id": adapter_id,
            "name": name,
            "env_var": env_var,
            "status": "connected" if ok else "unreachable",
            "configured": True,
            "latency_ms": latency,
            "masked_url": mask_url_credentials(raw),
            "error": err,
            "missing_config": [],
        })
    return results
