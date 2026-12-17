from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import (
    Project,
    Repository,
    SyntheticDataset,
    TestCase,
    TestEnvironment,
    TestExecution,
    TestResult,
    User,
)
from app.db.session import get_db
from app.schemas import ExecuteTestsRequest, GenerateDataRequest
from app.security.auth import get_current_user, record_audit_log
from app.services.github_service import create_sample_project_workspace
from app.services.notification_service import create_notification
from app.services.orchestrator import check_docker_daemon
from app.services.synthetic_data import generate_synthetic_dataset
from app.services.test_runner import execute_pytest_suite

router = APIRouter(tags=["Automated Testing & Synthetic Data"])


def _serialize_execution(ex: TestExecution, results: list[TestResult] | None = None) -> dict:
    return {
        "id": ex.id,
        "project_id": ex.project_id,
        "environment_id": ex.environment_id,
        "analysis_id": ex.analysis_id,
        "status": ex.status,
        "framework": ex.framework,
        "total_tests": ex.total_tests,
        "passed_tests": ex.passed_tests,
        "failed_tests": ex.failed_tests,
        "skipped_tests": ex.skipped_tests,
        "duration_seconds": ex.duration_seconds,
        "logs": ex.logs,
        "ai_failure_summary": ex.ai_failure_summary,
        "started_at": ex.started_at.isoformat() if ex.started_at else None,
        "completed_at": ex.completed_at.isoformat() if ex.completed_at else None,
        "results": [
            {
                "id": r.id,
                "test_name": r.test_name,
                "outcome": r.outcome,
                "duration_seconds": r.duration_seconds,
                "error_message": r.error_message,
                "traceback": r.traceback,
                "executed_at": r.executed_at.isoformat() if r.executed_at else None,
            }
            for r in (results or [])
        ],
    }


@router.get("/api/tests")
def list_test_cases(
    project_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(TestCase)
    if project_id:
        q = q.filter(TestCase.project_id == project_id)
    cases = q.order_by(TestCase.created_at.desc()).all()
    return {
        "items": [
            {
                "id": c.id,
                "project_id": c.project_id,
                "name": c.name,
                "file_path": c.file_path,
                "module_name": c.module_name,
                "test_type": c.test_type,
                "priority": c.priority,
                "estimated_duration_sec": c.estimated_duration_sec,
                "tags": c.tags,
            }
            for c in cases
        ]
    }


@router.post("/api/tests/execute", status_code=status.HTTP_201_CREATED)
def execute_tests(
    payload: ExecuteTestsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    if not project.workspace_path:
        project.workspace_path = create_sample_project_workspace(project.slug)
        db.commit()

    settings = get_settings()
    if settings.app_env.lower() == "production" and not settings.allow_untrusted_host_execution:
        untrusted_repo = (
            db.query(Repository)
            .filter(Repository.project_id == project.id, Repository.provider.in_(["local_upload", "github"]))
            .first()
        )
        if untrusted_repo is not None and not check_docker_daemon()["available"]:
            raise HTTPException(
                status_code=403,
                detail=(
                    "Public production execution of uploaded/external repository code requires an isolated "
                    "Docker container runner. Built-in sample workspaces remain enabled."
                ),
            )

    env_vars = {}
    env_mode = "sandbox"
    if payload.environment_id:
        env = db.query(TestEnvironment).filter(TestEnvironment.id == payload.environment_id).first()
        if env:
            env_vars = env.env_vars or {}
            env_mode = env.execution_mode

    execution = TestExecution(
        project_id=project.id,
        environment_id=payload.environment_id,
        analysis_id=payload.analysis_id,
        triggered_by=current_user.id,
        status="running",
        framework=payload.framework,
    )
    db.add(execution)
    db.commit()
    db.refresh(execution)

    run_output = execute_pytest_suite(
        workspace_path=project.workspace_path,
        selected_test_files=payload.selected_test_files or None,
        extra_env=env_vars,
    )

    execution.status = run_output["status"]
    execution.total_tests = run_output["total_tests"]
    execution.passed_tests = run_output["passed_tests"]
    execution.failed_tests = run_output["failed_tests"]
    execution.skipped_tests = run_output["skipped_tests"]
    execution.duration_seconds = run_output["duration_seconds"]
    execution.logs = run_output["logs"]
    execution.ai_failure_summary = run_output["ai_failure_summary"]
    execution.completed_at = datetime.now(timezone.utc)

    saved_results: list[TestResult] = []
    for item in run_output["results"]:
        res = TestResult(
            execution_id=execution.id,
            test_name=item["test_name"],
            outcome=item["outcome"],
            duration_seconds=item["duration_seconds"],
            error_message=item.get("error_message"),
            traceback=item.get("traceback"),
            environment_mode=env_mode,
        )
        db.add(res)
        saved_results.append(res)

    db.commit()
    db.refresh(execution)
    record_audit_log(
        db,
        "tests.execute",
        "test_execution",
        execution.id,
        current_user.id,
        {"status": execution.status, "passed": execution.passed_tests, "failed": execution.failed_tests},
    )

    if execution.status == "failed":
        create_notification(
            db,
            category="test_failure",
            severity="error",
            title=f"Test failure in {project.name}",
            message=f"{execution.failed_tests} of {execution.total_tests} test(s) failed. {execution.ai_failure_summary or ''}",
            user_id=current_user.id,
        )

    return {"execution": _serialize_execution(execution, saved_results)}


@router.get("/api/tests/results")
def list_test_results(
    execution_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(TestResult)
    if execution_id:
        q = q.filter(TestResult.execution_id == execution_id)
    rows = q.order_by(TestResult.executed_at.desc()).limit(100).all()
    return {
        "items": [
            {
                "id": r.id,
                "execution_id": r.execution_id,
                "test_name": r.test_name,
                "outcome": r.outcome,
                "duration_seconds": r.duration_seconds,
                "error_message": r.error_message,
                "traceback": r.traceback,
                "environment_mode": r.environment_mode,
                "executed_at": r.executed_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.get("/api/tests/history")
def list_test_history(
    project_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(TestExecution)
    if project_id:
        q = q.filter(TestExecution.project_id == project_id)
    executions = q.order_by(TestExecution.started_at.desc()).limit(50).all()
    items = []
    for ex in executions:
        results = db.query(TestResult).filter(TestResult.execution_id == ex.id).all()
        items.append(_serialize_execution(ex, results))
    return {"items": items}


@router.post("/api/data-generator/generate", status_code=status.HTTP_201_CREATED)
def create_synthetic_data(
    payload: GenerateDataRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    generated = generate_synthetic_dataset(
        entity_type=payload.entity_type,
        count=payload.count,
        include_edge_cases=payload.include_edge_cases,
    )
    rec = SyntheticDataset(
        project_id=payload.project_id,
        name=payload.name,
        entity_type=payload.entity_type,
        record_count=generated["record_count"],
        include_edge_cases=payload.include_edge_cases,
        validation_passed=generated["validation_passed"],
        sample_records=generated["records"],
        created_by=current_user.id,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {
        "dataset": {
            "id": rec.id,
            "name": rec.name,
            "entity_type": rec.entity_type,
            "record_count": rec.record_count,
            "validation_passed": rec.validation_passed,
            "pii_safe": True,
            "records": rec.sample_records,
            "created_at": rec.created_at.isoformat(),
        }
    }


@router.get("/api/data-generator/datasets")
def list_synthetic_datasets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(SyntheticDataset).order_by(SyntheticDataset.created_at.desc()).limit(30).all()
    return {
        "items": [
            {
                "id": r.id,
                "project_id": r.project_id,
                "name": r.name,
                "entity_type": r.entity_type,
                "record_count": r.record_count,
                "validation_passed": r.validation_passed,
                "sample_records": r.sample_records,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }
