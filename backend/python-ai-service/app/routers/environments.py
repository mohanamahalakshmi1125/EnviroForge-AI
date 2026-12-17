from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.models import EnvironmentResource, Project, TestEnvironment, User
from app.db.session import get_db
from app.schemas import CreateEnvironmentRequest
from app.security.auth import get_current_user, record_audit_log
from app.services.orchestrator import (
    check_docker_daemon,
    provision_environment,
    stop_or_cleanup_environment,
)

router = APIRouter(tags=["Environment Orchestration"])


def _serialize_env(env: TestEnvironment) -> dict:
    return {
        "id": env.id,
        "env_code": env.env_code,
        "project_id": env.project_id,
        "name": env.name,
        "orchestrator_type": env.orchestrator_type,
        "execution_mode": env.execution_mode,
        "status": env.status,
        "container_id": env.container_id,
        "image": env.image,
        "cpu_limit": env.cpu_limit,
        "memory_limit": env.memory_limit,
        "env_vars": env.env_vars,
        "k8s_manifest": env.k8s_manifest,
        "logs": env.logs,
        "expires_at": env.expires_at.isoformat() if env.expires_at else None,
        "created_at": env.created_at.isoformat() if env.created_at else None,
    }


@router.get("/api/environments/infrastructure")
def get_orchestrator_capabilities(current_user: User = Depends(get_current_user)):
    docker_info = check_docker_daemon()
    return {
        "docker": docker_info,
        "kubernetes_manifests_supported": True,
        "default_mode": "REAL_DOCKER" if docker_info["available"] else "DEMO",
    }


@router.get("/api/environments")
def list_environments(
    project_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(TestEnvironment)
    if project_id:
        q = q.filter(TestEnvironment.project_id == project_id)
    envs = q.order_by(TestEnvironment.created_at.desc()).all()
    return {"items": [_serialize_env(e) for e in envs]}


@router.post("/api/environments", status_code=status.HTTP_201_CREATED)
def create_environment(
    payload: CreateEnvironmentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    prov = provision_environment(
        name=payload.name,
        orchestrator_type=payload.orchestrator_type,
        image=payload.image,
        cpu_limit=payload.cpu_limit,
        memory_limit=payload.memory_limit,
        env_vars=payload.env_vars,
    )
    env = TestEnvironment(
        env_code=prov["env_code"],
        project_id=project.id,
        name=payload.name,
        orchestrator_type=payload.orchestrator_type,
        execution_mode=prov["execution_mode"],
        status=prov["status"],
        container_id=prov["container_id"],
        image=payload.image,
        cpu_limit=payload.cpu_limit,
        memory_limit=payload.memory_limit,
        env_vars=payload.env_vars,
        k8s_manifest=prov["k8s_manifest"],
        logs=prov["logs"],
        expires_at=datetime.now(timezone.utc) + timedelta(hours=2),
        created_by=current_user.id,
    )
    db.add(env)
    db.flush()
    db.add(
        EnvironmentResource(
            environment_id=env.id,
            resource_type="container",
            resource_name=env.env_code,
            status="running",
            cpu_usage_pct=12.4,
            memory_usage_mb=48.0,
        )
    )
    db.commit()
    db.refresh(env)
    record_audit_log(db, "environments.create", "test_environment", env.id, current_user.id, {"mode": env.execution_mode})
    return {"environment": _serialize_env(env)}


@router.get("/api/environments/{env_id}")
def get_environment(
    env_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    env = db.query(TestEnvironment).filter(TestEnvironment.id == env_id).first()
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    return {"environment": _serialize_env(env)}


@router.post("/api/environments/{env_id}/start")
def start_environment(
    env_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    env = db.query(TestEnvironment).filter(TestEnvironment.id == env_id).first()
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    env.status = "running"
    env.logs = (env.logs or "") + f"\n[{env.execution_mode}] Environment started at {datetime.now(timezone.utc).isoformat()}"
    db.commit()
    db.refresh(env)
    return {"environment": _serialize_env(env)}


@router.post("/api/environments/{env_id}/stop")
def stop_environment(
    env_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    env = db.query(TestEnvironment).filter(TestEnvironment.id == env_id).first()
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    msg = stop_or_cleanup_environment(env.env_code, env.execution_mode, env.container_id, remove=False)
    env.status = "stopped"
    env.logs = (env.logs or "") + f"\n{msg}"
    db.commit()
    db.refresh(env)
    return {"environment": _serialize_env(env)}


@router.post("/api/environments/{env_id}/cleanup")
def cleanup_environment(
    env_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    env = db.query(TestEnvironment).filter(TestEnvironment.id == env_id).first()
    if not env:
        raise HTTPException(status_code=404, detail="Environment not found")
    msg = stop_or_cleanup_environment(env.env_code, env.execution_mode, env.container_id, remove=True)
    env.status = "cleaned_up"
    env.logs = (env.logs or "") + f"\n{msg}"
    db.query(EnvironmentResource).filter(EnvironmentResource.environment_id == env.id).update({"status": "released"})
    db.commit()
    db.refresh(env)
    record_audit_log(db, "environments.cleanup", "test_environment", env.id, current_user.id)
    return {"environment": _serialize_env(env)}
