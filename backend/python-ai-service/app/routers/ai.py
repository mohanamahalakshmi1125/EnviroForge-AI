from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.models import CodeAnalysis, FlakyTestRecord, Project, TestCase, TestExecution, TestResult, User
from app.db.session import get_db
from app.schemas import AnalyzeCodeRequest, TestSelectionRequest
from app.security.auth import get_current_user, record_audit_log
from app.services.code_analyzer import analyze_workspace
from app.services.flaky_detector import analyze_test_flakiness
from app.services.github_service import create_sample_project_workspace
from app.services.test_selector import select_intelligent_tests

router = APIRouter(tags=["AI Analysis & Test Intelligence"])


def _build_historical_test_stats(db: Session, project_id: str) -> tuple[dict, int]:
    executions = db.query(TestExecution).filter(TestExecution.project_id == project_id).all()
    exec_ids = [e.id for e in executions]
    if not exec_ids:
        return {}, 0
    results = db.query(TestResult).filter(TestResult.execution_id.in_(exec_ids)).all()
    stats: dict[str, dict] = {}
    for r in results:
        entry = stats.setdefault(r.test_name, {"runs": 0, "failures": 0})
        entry["runs"] += 1
        if r.outcome in {"failed", "error"}:
            entry["failures"] += 1
    return stats, len(executions)


@router.post("/api/ai/analyze")
def run_code_analysis(
    payload: AnalyzeCodeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    if not project.workspace_path:
        project.workspace_path = create_sample_project_workspace(project.slug)
        db.commit()

    analysis_data = analyze_workspace(project.workspace_path, changed_files=payload.changed_files or None)
    test_cases = db.query(TestCase).filter(TestCase.project_id == project.id).all()
    candidate_list = [
        {
            "id": tc.id,
            "name": tc.name,
            "file_path": tc.file_path,
            "module_name": tc.module_name,
            "test_type": tc.test_type,
            "estimated_duration_sec": tc.estimated_duration_sec,
        }
        for tc in test_cases
    ]
    hist_stats, total_execs = _build_historical_test_stats(db, project.id)
    selection = select_intelligent_tests(analysis_data, candidate_list, hist_stats, total_execs)

    record = CodeAnalysis(
        project_id=project.id,
        commit_sha=payload.commit_sha,
        changed_files=analysis_data["changed_files"],
        affected_modules=analysis_data["affected_modules"],
        dependency_graph=analysis_data["dependency_graph"],
        api_changes=analysis_data["api_changes"],
        regression_risks=analysis_data["regression_risks"],
        recommended_tests=selection["recommended_tests"],
        ranking_mode=selection["ranking_mode"],
        summary=analysis_data["summary"],
        created_by=current_user.id,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    record_audit_log(db, "ai.analyze", "code_analysis", record.id, current_user.id, {"project_id": project.id})

    return {
        "analysis": {
            "id": record.id,
            "project_id": record.project_id,
            "changed_files": record.changed_files,
            "affected_modules": record.affected_modules,
            "dependency_graph": record.dependency_graph,
            "api_changes": record.api_changes,
            "regression_risks": record.regression_risks,
            "recommended_tests": record.recommended_tests,
            "ranking_mode": record.ranking_mode,
            "ml_training_status": selection["ml_training_status"],
            "summary": record.summary,
            "created_at": record.created_at.isoformat(),
        }
    }


@router.get("/api/ai/analyses")
def list_analyses(
    project_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(CodeAnalysis)
    if project_id:
        q = q.filter(CodeAnalysis.project_id == project_id)
    rows = q.order_by(CodeAnalysis.created_at.desc()).limit(30).all()
    return {
        "items": [
            {
                "id": r.id,
                "project_id": r.project_id,
                "changed_files": r.changed_files,
                "affected_modules": r.affected_modules,
                "api_changes": r.api_changes,
                "regression_risks": r.regression_risks,
                "recommended_tests": r.recommended_tests,
                "ranking_mode": r.ranking_mode,
                "summary": r.summary,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.post("/api/ai/test-selection")
def recommend_tests(
    payload: TestSelectionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not project.workspace_path:
        project.workspace_path = create_sample_project_workspace(project.slug)
        db.commit()

    analysis_data = analyze_workspace(project.workspace_path, changed_files=payload.changed_files or None)
    test_cases = db.query(TestCase).filter(TestCase.project_id == project.id).all()
    candidates = [
        {
            "id": tc.id,
            "name": tc.name,
            "file_path": tc.file_path,
            "module_name": tc.module_name,
            "test_type": tc.test_type,
            "estimated_duration_sec": tc.estimated_duration_sec,
        }
        for tc in test_cases
    ]
    hist_stats, total_execs = _build_historical_test_stats(db, project.id)
    return select_intelligent_tests(analysis_data, candidates, hist_stats, total_execs)


@router.post("/api/ai/risk-analysis")
def risk_analysis(
    payload: AnalyzeCodeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == payload.project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not project.workspace_path:
        project.workspace_path = create_sample_project_workspace(project.slug)
        db.commit()
    analysis_data = analyze_workspace(project.workspace_path, changed_files=payload.changed_files or None)
    return {
        "project_id": project.id,
        "regression_risks": analysis_data["regression_risks"],
        "api_changes": analysis_data["api_changes"],
        "affected_modules": analysis_data["affected_modules"],
    }


@router.get("/api/ai/flaky-tests")
def get_flaky_tests(
    project_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    exec_q = db.query(TestExecution)
    if project_id:
        exec_q = exec_q.filter(TestExecution.project_id == project_id)
    executions = exec_q.all()
    exec_map = {e.id: e.project_id for e in executions}
    if not exec_map:
        return {"items": [], "note": "No test executions recorded yet."}

    results = (
        db.query(TestResult)
        .filter(TestResult.execution_id.in_(list(exec_map.keys())))
        .order_by(TestResult.executed_at.asc())
        .all()
    )
    grouped: dict[tuple[str, str], dict] = {}
    for r in results:
        pid = exec_map.get(r.execution_id, "")
        key = (pid, r.test_name)
        bucket = grouped.setdefault(key, {"outcomes": [], "durations": []})
        bucket["outcomes"].append(r.outcome)
        bucket["durations"].append(r.duration_seconds)

    analyses = []
    for (pid, test_name), data in grouped.items():
        res = analyze_test_flakiness(test_name, data["outcomes"], data["durations"])
        res["project_id"] = pid
        analyses.append(res)

        if project_id:
            existing = (
                db.query(FlakyTestRecord)
                .filter(FlakyTestRecord.project_id == pid, FlakyTestRecord.test_name == test_name)
                .first()
            )
            if not existing:
                db.add(
                    FlakyTestRecord(
                        project_id=pid,
                        test_name=test_name,
                        total_runs=res["total_runs"],
                        failure_count=res["failure_count"],
                        flakiness_score=res["flakiness_score"],
                        classification=res["classification"],
                        possible_causes=res["possible_causes"],
                        investigation_steps=res["investigation_steps"],
                    )
                )
            else:
                existing.total_runs = res["total_runs"]
                existing.failure_count = res["failure_count"]
                existing.flakiness_score = res["flakiness_score"]
                existing.classification = res["classification"]
                existing.possible_causes = res["possible_causes"]
                existing.investigation_steps = res["investigation_steps"]
    db.commit()
    analyses.sort(key=lambda a: a["flakiness_score"], reverse=True)
    return {"items": analyses}
