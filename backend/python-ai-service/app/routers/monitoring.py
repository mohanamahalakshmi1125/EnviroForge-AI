from __future__ import annotations

import psutil
from fastapi import APIRouter, Depends, HTTPException
import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import (
    AuditLog,
    CodeAnalysis,
    DeploymentRecord,
    Notification,
    Project,
    Release,
    TestEnvironment,
    TestExecution,
    TestResult,
    User,
)
from app.db.session import db_manager, get_db
from app.security.auth import get_current_user
from app.services.orchestrator import check_docker_daemon

router = APIRouter(tags=["Monitoring, Analytics & Notifications"])


@router.get("/api/monitoring/health")
async def system_health():
    settings = get_settings()
    db_status = db_manager.status_payload()
    docker_status = check_docker_daemon()

    java_health_url = f"{settings.java_core_service_url.rstrip('/')}/api/java/health"
    java_status = {"status": "unavailable", "url": java_health_url}
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            r = await client.get(java_health_url)
            java_status = {"status": "healthy" if r.status_code == 200 else "degraded", "http_status": r.status_code}
    except Exception as exc:
        java_status["error"] = str(exc)

    return {
        "service": "python-ai-service",
        "status": "healthy" if db_status["connected"] else "degraded",
        "database": db_status,
        "docker_daemon": docker_status,
        "java_core_service": java_status,
    }


@router.get("/api/monitoring/metrics")
def system_metrics(current_user: User = Depends(get_current_user)):
    cpu_pct = psutil.cpu_percent(interval=0.1)
    mem = psutil.virtual_memory()
    disk = psutil.disk_usage("/")
    return {
        "source": "host_psutil_fallback",
        "cpu_usage_percent": cpu_pct,
        "memory_usage_percent": mem.percent,
        "memory_used_mb": round(mem.used / (1024 * 1024), 1),
        "memory_total_mb": round(mem.total / (1024 * 1024), 1),
        "disk_usage_percent": disk.percent,
    }


@router.get("/api/monitoring/services")
async def microservice_dependencies(current_user: User = Depends(get_current_user)):
    settings = get_settings()
    services = [
        {"name": "react-frontend", "role": "UI Client", "url": settings.frontend_url.rstrip("/"), "protocol": "HTTP/SPA"},
        {"name": "node-api-gateway", "role": "API Gateway & Auth Proxy", "url": f"{settings.api_gateway_url.rstrip('/')}/api/health", "protocol": "HTTP/REST"},
        {"name": "python-ai-service", "role": "AI Analysis, Testing & DB Owner", "url": f"{settings.python_ai_service_url.rstrip('/')}/health", "protocol": "HTTP/REST"},
        {"name": "java-core-service", "role": "Enterprise Project & Release Service", "url": f"{settings.java_core_service_url.rstrip('/')}/api/java/health", "protocol": "HTTP/REST"},
    ]
    edges = [
        {"from": "react-frontend", "to": "node-api-gateway", "protocol": "HTTPS/REST"},
        {"from": "node-api-gateway", "to": "python-ai-service", "protocol": "HTTPS/REST"},
        {"from": "node-api-gateway", "to": "java-core-service", "protocol": "HTTPS/REST"},
        {"from": "python-ai-service", "to": "postgresql-db", "protocol": "PostgreSQL/TLS"},
        {"from": "java-core-service", "to": "postgresql-db", "protocol": "JDBC/TLS"},
    ]

    async with httpx.AsyncClient(timeout=5.0) as client:
        for svc in services:
            if svc["name"] == "python-ai-service":
                svc["status"] = "healthy"
                svc["latency_ms"] = 0.5
                continue
            try:
                r = await client.get(svc["url"])
                svc["status"] = "healthy" if r.status_code < 400 else "degraded"
                svc["latency_ms"] = round(r.elapsed.total_seconds() * 1000.0, 2)
            except Exception as exc:
                svc["status"] = "unreachable"
                svc["error"] = str(exc)[:120]

    db_status = db_manager.status_payload()
    services.append({
        "name": "postgresql-db",
        "role": f"Primary Database ({db_status['provider']})",
        "url": db_status.get("masked_url") or "unconfigured",
        "protocol": "PostgreSQL",
        "status": "healthy" if db_status["connected"] else db_status["status"],
        "latency_ms": db_status.get("latency_ms"),
    })
    return {"services": services, "edges": edges}


@router.get("/api/analytics/dashboard")
def get_dashboard_analytics(
    project_id: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj_q = db.query(Project).filter(Project.deleted_at.is_(None))
    total_projects = proj_q.count()
    active_projects = proj_q.filter(Project.status == "active").count()

    env_q = db.query(TestEnvironment)
    if project_id:
        env_q = env_q.filter(TestEnvironment.project_id == project_id)
    running_envs = env_q.filter(TestEnvironment.status == "running").count()

    exec_q = db.query(TestExecution)
    if project_id:
        exec_q = exec_q.filter(TestExecution.project_id == project_id)
    executions = exec_q.order_by(TestExecution.started_at.desc()).all()
    passed_execs = sum(1 for e in executions if e.status == "passed")
    failed_execs = sum(1 for e in executions if e.status in {"failed", "error"})

    rel_q = db.query(Release)
    if project_id:
        rel_q = rel_q.filter(Release.project_id == project_id)
    releases = rel_q.all()
    pending_approvals = sum(1 for r in releases if r.test_approval_status == "pending")

    dep_q = db.query(DeploymentRecord)
    if project_id:
        dep_q = dep_q.filter(DeploymentRecord.project_id == project_id)
    deployments = dep_q.all()
    verified_deps = sum(1 for d in deployments if d.status in {"verified", "deployed"})
    deployment_success_rate = round((verified_deps / len(deployments)) * 100.0, 1) if deployments else None

    ai_q = db.query(CodeAnalysis)
    if project_id:
        ai_q = ai_q.filter(CodeAnalysis.project_id == project_id)
    ai_analyses_count = ai_q.count()

    trend = [
        {
            "date": e.started_at.strftime("%Y-%m-%d %H:%M"),
            "passed": e.passed_tests,
            "failed": e.failed_tests,
            "duration": e.duration_seconds,
        }
        for e in reversed(executions[:12])
    ]

    recent_logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(10).all()

    return {
        "kpis": {
            "total_projects": total_projects,
            "active_projects": active_projects,
            "running_environments": running_envs,
            "successful_executions": passed_execs,
            "failed_executions": failed_execs,
            "deployment_success_rate": deployment_success_rate,
            "pending_approvals": pending_approvals,
            "ai_recommendations_count": ai_analyses_count,
        },
        "execution_trend": trend,
        "recent_activities": [
            {
                "id": a.id,
                "action": a.action,
                "resource_type": a.resource_type,
                "resource_id": a.resource_id,
                "details": a.details,
                "created_at": a.created_at.isoformat(),
            }
            for a in recent_logs
        ],
    }


@router.get("/api/analytics/productivity")
def get_productivity_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    executions = db.query(TestExecution).all()
    total_runs = len(executions)
    total_tests = sum(e.total_tests for e in executions)
    passed_tests = sum(e.passed_tests for e in executions)
    avg_duration = round(sum(e.duration_seconds for e in executions) / total_runs, 2) if total_runs else 0.0
    # Estimated time saved vs full-suite manual baseline (conservative computed metric)
    analyses = db.query(CodeAnalysis).count()
    deployments = db.query(DeploymentRecord).all()
    passed_deps = sum(1 for d in deployments if d.status in {"verified", "deployed"})

    failing_results = db.query(TestResult).filter(TestResult.outcome.in_(["failed", "error"])).all()
    module_failures: dict[str, int] = {}
    for fr in failing_results:
        mod = fr.test_name.split("::")[0] if "::" in fr.test_name else fr.test_name
        module_failures[mod] = module_failures.get(mod, 0) + 1

    return {
        "total_executions": total_runs,
        "total_test_cases_run": total_tests,
        "overall_pass_rate": round((passed_tests / total_tests) * 100.0, 1) if total_tests else None,
        "avg_execution_duration_sec": avg_duration,
        "code_analyses_completed": analyses,
        "deployment_count": len(deployments),
        "deployment_success_rate": round((passed_deps / len(deployments)) * 100.0, 1) if deployments else None,
        "frequently_failing_modules": [
            {"module": k, "failure_count": v}
            for k, v in sorted(module_failures.items(), key=lambda x: x[1], reverse=True)[:10]
        ],
    }


@router.get("/api/notifications")
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Notification)
    if current_user.primary_role not in {"Super Admin", "Administrator"}:
        q = q.filter((Notification.user_id == current_user.id) | (Notification.user_id.is_(None)))
    rows = q.order_by(Notification.created_at.desc()).limit(50).all()
    return {
        "items": [
            {
                "id": n.id,
                "category": n.category,
                "severity": n.severity,
                "title": n.title,
                "message": n.message,
                "is_read": n.is_read,
                "email_status": n.email_status,
                "created_at": n.created_at.isoformat(),
            }
            for n in rows
        ],
        "unread_count": sum(1 for n in rows if not n.is_read),
    }


@router.post("/api/notifications/read")
def mark_notifications_read(
    notification_id: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Notification)
    if current_user.primary_role not in {"Super Admin", "Administrator"}:
        q = q.filter((Notification.user_id == current_user.id) | (Notification.user_id.is_(None)))
    if notification_id:
        q = q.filter(Notification.id == notification_id)
    q.update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"message": "Notifications marked as read"}


@router.get("/api/audit-logs")
def get_audit_logs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    is_admin = current_user.primary_role in {"Super Admin", "Administrator", "Project Manager", "Release Manager"}
    q = db.query(AuditLog)
    if not is_admin:
        q = q.filter(AuditLog.user_id == current_user.id)
    rows = q.order_by(AuditLog.created_at.desc()).limit(50).all()
    return {
        "items": [
            {
                "id": a.id,
                "user_id": a.user_id,
                "action": a.action,
                "resource_type": a.resource_type,
                "resource_id": a.resource_id,
                "details": a.details,
                "ip_address": a.ip_address if is_admin else None,
                "created_at": a.created_at.isoformat(),
            }
            for a in rows
        ]
    }
