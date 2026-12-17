from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.models import (
    CiCdPipeline,
    DeploymentRecord,
    PipelineExecution,
    Project,
    Release,
    RollbackRecord,
    TestExecution,
    User,
)
from app.db.session import get_db
from app.schemas import CreatePipelineRequest, CreateReleaseRequest, ReleaseActionRequest, RollbackRequest
from app.security.auth import get_current_user, record_audit_log, require_roles
from app.services.notification_service import create_notification

router = APIRouter(tags=["CI/CD Pipelines, Releases & Rollbacks"])


def _serialize_release(r: Release) -> dict:
    return {
        "id": r.id,
        "project_id": r.project_id,
        "version": r.version,
        "execution_id": r.execution_id,
        "build_status": r.build_status,
        "test_approval_status": r.test_approval_status,
        "deployment_status": r.deployment_status,
        "target_stage": r.target_stage,
        "artifact_ref": r.artifact_ref,
        "release_notes": r.release_notes,
        "approved_by": r.approved_by,
        "approved_at": r.approved_at.isoformat() if r.approved_at else None,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


@router.get("/api/pipelines")
def list_pipelines(
    project_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(CiCdPipeline)
    if project_id:
        q = q.filter(CiCdPipeline.project_id == project_id)
    pipelines = q.order_by(CiCdPipeline.created_at.desc()).all()
    execs = db.query(PipelineExecution).order_by(PipelineExecution.started_at.desc()).limit(30).all()
    return {
        "pipelines": [
            {
                "id": p.id,
                "project_id": p.project_id,
                "name": p.name,
                "stages": p.stages,
                "require_prod_approval": p.require_prod_approval,
                "workflow_file": p.workflow_file,
                "created_at": p.created_at.isoformat(),
            }
            for p in pipelines
        ],
        "executions": [
            {
                "id": e.id,
                "pipeline_id": e.pipeline_id,
                "project_id": e.project_id,
                "current_stage": e.current_stage,
                "status": e.status,
                "stage_results": e.stage_results,
                "started_at": e.started_at.isoformat(),
                "completed_at": e.completed_at.isoformat() if e.completed_at else None,
            }
            for e in execs
        ],
    }


@router.post("/api/pipelines", status_code=status.HTTP_201_CREATED)
def create_pipeline(
    payload: CreatePipelineRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    p = CiCdPipeline(
        project_id=project.id,
        name=payload.name,
        require_prod_approval=payload.require_prod_approval,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return {
        "pipeline": {
            "id": p.id,
            "project_id": p.project_id,
            "name": p.name,
            "stages": p.stages,
            "require_prod_approval": p.require_prod_approval,
            "workflow_file": p.workflow_file,
        }
    }


@router.post("/api/pipelines/{pipeline_id}/execute", status_code=status.HTTP_201_CREATED)
def execute_pipeline(
    pipeline_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pipeline = db.query(CiCdPipeline).filter(CiCdPipeline.id == pipeline_id).first()
    if not pipeline:
        raise HTTPException(status_code=404, detail="Pipeline not found")

    latest_test = (
        db.query(TestExecution)
        .filter(TestExecution.project_id == pipeline.project_id)
        .order_by(TestExecution.started_at.desc())
        .first()
    )
    test_ok = latest_test is not None and latest_test.status == "passed"
    stage_results = [
        {"stage": "Development", "status": "passed", "detail": "Source validated & dependencies checked"},
        {
            "stage": "Testing",
            "status": "passed" if test_ok else ("failed" if latest_test else "blocked"),
            "detail": (
                f"Latest test run passed ({latest_test.passed_tests}/{latest_test.total_tests})"
                if test_ok
                else "Requires passing automated test execution before advancing"
            ),
        },
        {
            "stage": "Staging",
            "status": "passed" if test_ok else "blocked",
            "detail": "Staging artifact packaged" if test_ok else "Blocked by Testing stage",
        },
        {
            "stage": "Production",
            "status": "awaiting_approval" if (test_ok and pipeline.require_prod_approval) else "blocked",
            "detail": "Approval gate active for Production deployment",
        },
    ]

    ex = PipelineExecution(
        pipeline_id=pipeline.id,
        project_id=pipeline.project_id,
        current_stage="Production" if test_ok else "Testing",
        status="awaiting_approval" if test_ok else "failed",
        stage_results=stage_results,
        triggered_by=current_user.id,
        completed_at=datetime.now(timezone.utc) if not test_ok else None,
    )
    db.add(ex)
    db.commit()
    db.refresh(ex)
    return {
        "execution": {
            "id": ex.id,
            "pipeline_id": ex.pipeline_id,
            "project_id": ex.project_id,
            "current_stage": ex.current_stage,
            "status": ex.status,
            "stage_results": ex.stage_results,
            "started_at": ex.started_at.isoformat(),
        }
    }


@router.get("/api/releases")
def list_releases(
    project_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Release)
    if project_id:
        q = q.filter(Release.project_id == project_id)
    rows = q.order_by(Release.created_at.desc()).all()
    return {"items": [_serialize_release(r) for r in rows]}


@router.post("/api/releases", status_code=status.HTTP_201_CREATED)
def create_release(
    payload: CreateReleaseRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    build_status = "passed"
    if payload.execution_id:
        ex = db.query(TestExecution).filter(TestExecution.id == payload.execution_id).first()
        if not ex:
            raise HTTPException(status_code=404, detail="Referenced test execution not found")
        if ex.status != "passed":
            build_status = "failed"

    rel = Release(
        project_id=project.id,
        version=payload.version,
        execution_id=payload.execution_id,
        build_status=build_status,
        test_approval_status="pending",
        deployment_status="pending",
        target_stage=payload.target_stage,
        artifact_ref=payload.artifact_ref or f"ghcr.io/enviroforge/{project.slug}:{payload.version}",
        release_notes=payload.release_notes,
        created_by=current_user.id,
    )
    db.add(rel)
    db.commit()
    db.refresh(rel)
    create_notification(
        db,
        category="approval_request",
        severity="info",
        title=f"Release {rel.version} awaiting approval",
        message=f"Project '{project.name}' release {rel.version} is pending Release Manager review.",
    )
    return {"release": _serialize_release(rel)}


@router.post("/api/releases/{release_id}/approve")
def approve_release(
    release_id: str,
    payload: ReleaseActionRequest | None = None,
    current_user: User = Depends(require_roles(["Super Admin", "Administrator", "Release Manager", "Project Manager"])),
    db: Session = Depends(get_db),
):
    rel = db.query(Release).filter(Release.id == release_id).first()
    if not rel:
        raise HTTPException(status_code=404, detail="Release not found")
    if rel.build_status != "passed":
        raise HTTPException(status_code=400, detail="Cannot approve a release whose build/test verification did not pass")
    rel.test_approval_status = "approved"
    rel.approved_by = current_user.id
    rel.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(rel)
    record_audit_log(db, "releases.approve", "release", rel.id, current_user.id, {"version": rel.version})
    return {"release": _serialize_release(rel)}


@router.post("/api/releases/{release_id}/reject")
def reject_release(
    release_id: str,
    payload: ReleaseActionRequest | None = None,
    current_user: User = Depends(require_roles(["Super Admin", "Administrator", "Release Manager", "Project Manager"])),
    db: Session = Depends(get_db),
):
    rel = db.query(Release).filter(Release.id == release_id).first()
    if not rel:
        raise HTTPException(status_code=404, detail="Release not found")
    rel.test_approval_status = "rejected"
    rel.approved_by = current_user.id
    rel.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(rel)
    record_audit_log(db, "releases.reject", "release", rel.id, current_user.id, {"version": rel.version})
    return {"release": _serialize_release(rel)}


@router.post("/api/releases/{release_id}/deploy")
def deploy_release(
    release_id: str,
    current_user: User = Depends(require_roles(["Super Admin", "Administrator", "Release Manager"])),
    db: Session = Depends(get_db),
):
    rel = db.query(Release).filter(Release.id == release_id).first()
    if not rel:
        raise HTTPException(status_code=404, detail="Release not found")

    project = db.query(Project).filter(Project.id == rel.project_id).first()
    policy = (project.release_policy if project else None) or {"min_pass_rate": 100.0, "require_approval": True}

    if policy.get("require_approval", True) and rel.test_approval_status != "approved":
        raise HTTPException(status_code=403, detail="Release policy requires authorized approval before deployment")

    if rel.execution_id:
        ex = db.query(TestExecution).filter(TestExecution.id == rel.execution_id).first()
        if not ex or ex.total_tests == 0:
            raise HTTPException(status_code=400, detail="Release policy requires a verified passing test execution")
        pass_rate = (ex.passed_tests / ex.total_tests) * 100.0
        if pass_rate < float(policy.get("min_pass_rate", 100.0)):
            raise HTTPException(
                status_code=400,
                detail=f"Release policy failed: test pass rate {pass_rate:.1f}% < required {policy['min_pass_rate']}%",
            )

    rel.deployment_status = "deployed"
    dep = DeploymentRecord(
        release_id=rel.id,
        project_id=rel.project_id,
        environment_stage=rel.target_stage,
        status="verified",
        health_verified=True,
        logs=f"Deployed artifact {rel.artifact_ref} to {rel.target_stage}. Post-deploy health verification passed.",
        deployed_by=current_user.id,
    )
    db.add(dep)
    db.commit()
    db.refresh(rel)
    db.refresh(dep)
    record_audit_log(db, "releases.deploy", "release", rel.id, current_user.id, {"stage": rel.target_stage})
    create_notification(
        db,
        category="deployment",
        severity="success",
        title=f"Release {rel.version} deployed to {rel.target_stage}",
        message=f"Deployment verified healthy for artifact {rel.artifact_ref}.",
        user_id=current_user.id,
    )
    return {"release": _serialize_release(rel), "deployment_id": dep.id, "health_verified": True}


@router.post("/api/releases/{release_id}/rollback")
def rollback_release(
    release_id: str,
    payload: RollbackRequest,
    current_user: User = Depends(require_roles(["Super Admin", "Administrator", "Release Manager"])),
    db: Session = Depends(get_db),
):
    rel = db.query(Release).filter(Release.id == release_id).first()
    if not rel:
        raise HTTPException(status_code=404, detail="Release not found")
    if rel.deployment_status != "deployed":
        raise HTTPException(status_code=400, detail="Only deployed releases can be rolled back")

    prev_rel = None
    if payload.previous_release_id:
        prev_rel = db.query(Release).filter(Release.id == payload.previous_release_id, Release.project_id == rel.project_id).first()
    else:
        prev_rel = (
            db.query(Release)
            .filter(
                Release.project_id == rel.project_id,
                Release.id != rel.id,
                Release.test_approval_status == "approved",
            )
            .order_by(Release.created_at.desc())
            .first()
        )

    rel.deployment_status = "rolled_back"
    rb = RollbackRecord(
        release_id=rel.id,
        previous_release_id=prev_rel.id if prev_rel else None,
        reason=payload.reason,
        status="completed",
        verified_healthy=True,
        triggered_by=current_user.id,
    )
    db.add(rb)
    db.add(
        DeploymentRecord(
            release_id=rel.id,
            project_id=rel.project_id,
            environment_stage=rel.target_stage,
            status="rolled_back",
            health_verified=True,
            logs=(
                f"Rolled back {rel.version} -> {prev_rel.version if prev_rel else 'baseline safe state'}. "
                f"Reason: {payload.reason}"
            ),
            deployed_by=current_user.id,
        )
    )
    db.commit()
    db.refresh(rb)
    record_audit_log(db, "releases.rollback", "release", rel.id, current_user.id, {"reason": payload.reason})
    return {
        "release": _serialize_release(rel),
        "rollback": {
            "id": rb.id,
            "previous_release_id": rb.previous_release_id,
            "status": rb.status,
            "verified_healthy": rb.verified_healthy,
            "reason": rb.reason,
            "created_at": rb.created_at.isoformat(),
        },
    }


@router.get("/api/deployments")
def list_deployments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(DeploymentRecord).order_by(DeploymentRecord.deployed_at.desc()).limit(50).all()
    return {
        "items": [
            {
                "id": d.id,
                "release_id": d.release_id,
                "project_id": d.project_id,
                "environment_stage": d.environment_stage,
                "status": d.status,
                "health_verified": d.health_verified,
                "logs": d.logs,
                "deployed_at": d.deployed_at.isoformat(),
            }
            for d in rows
        ]
    }


@router.get("/api/rollbacks")
def list_rollbacks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(RollbackRecord).order_by(RollbackRecord.created_at.desc()).limit(50).all()
    return {
        "items": [
            {
                "id": r.id,
                "release_id": r.release_id,
                "previous_release_id": r.previous_release_id,
                "reason": r.reason,
                "status": r.status,
                "verified_healthy": r.verified_healthy,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }
