from __future__ import annotations

import re
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.db.models import Project, Repository, TestCase, TestSuite, User
from app.db.session import get_db
from app.schemas import ProjectCreateRequest, ProjectUpdateRequest, RepoConnectRequest
from app.security.auth import get_current_user, record_audit_log
from app.services.github_service import WORKSPACES_DIR, create_sample_project_workspace

router = APIRouter(tags=["Projects & Repositories"])


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or "project"


def _serialize_project(p: Project, repos: list[Repository] | None = None) -> dict:
    return {
        "id": p.id,
        "name": p.name,
        "slug": p.slug,
        "description": p.description,
        "language": p.language,
        "framework": p.framework,
        "status": p.status,
        "owner_id": p.owner_id,
        "workspace_path": p.workspace_path,
        "release_policy": p.release_policy,
        "created_at": p.created_at.isoformat() if p.created_at else None,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
        "repositories": [
            {
                "id": r.id,
                "provider": r.provider,
                "full_name": r.full_name,
                "default_branch": r.default_branch,
                "clone_url": r.clone_url,
                "is_connected": r.is_connected,
            }
            for r in (repos or [])
        ],
    }


def _discover_test_cases_for_project(db: Session, project: Project, workspace_path: str) -> int:
    root = Path(workspace_path)
    if not root.exists():
        return 0
    suite = db.query(TestSuite).filter(TestSuite.project_id == project.id).first()
    if not suite:
        suite = TestSuite(project_id=project.id, name="Automated Discovery Suite", framework="pytest")
        db.add(suite)
        db.flush()

    existing_paths = {tc.file_path for tc in db.query(TestCase).filter(TestCase.project_id == project.id).all()}
    added = 0
    for path in root.rglob("test_*.py"):
        rel = path.relative_to(root).as_posix()
        if rel in existing_paths:
            continue
        mod = rel.split("/")[0] if "/" in rel else "tests"
        tc_type = "api" if "api" in rel.lower() else ("integration" if "integration" in rel.lower() else "pytest")
        db.add(
            TestCase(
                project_id=project.id,
                suite_id=suite.id,
                name=path.stem,
                file_path=rel,
                module_name=mod,
                test_type=tc_type,
                priority="high" if tc_type == "api" else "medium",
                estimated_duration_sec=1.5,
                tags=[tc_type, "auto-discovered"],
            )
        )
        added += 1
    db.commit()
    return added


@router.get("/api/projects")
def list_projects(
    search: Optional[str] = None,
    status_filter: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Project).filter(Project.deleted_at.is_(None))
    if search:
        query = query.filter(Project.name.ilike(f"%{search}%"))
    if status_filter:
        query = query.filter(Project.status == status_filter)
    projects = query.order_by(Project.created_at.desc()).all()
    items = []
    for p in projects:
        repos = db.query(Repository).filter(Repository.project_id == p.id).all()
        items.append(_serialize_project(p, repos))
    return {"items": items, "total": len(items)}


@router.post("/api/projects", status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    base_slug = _slugify(payload.name)
    slug = base_slug
    counter = 1
    while db.query(Project).filter(Project.slug == slug).first() is not None:
        counter += 1
        slug = f"{base_slug}-{counter}"

    workspace_path = None
    if payload.initialize_sample_workspace:
        workspace_path = create_sample_project_workspace(slug)

    project = Project(
        name=payload.name,
        slug=slug,
        description=payload.description,
        language=payload.language,
        framework=payload.framework,
        status="active",
        owner_id=current_user.id,
        workspace_path=workspace_path,
    )
    db.add(project)
    db.flush()

    if workspace_path:
        db.add(
            Repository(
                project_id=project.id,
                provider="sample",
                full_name=f"sample/{slug}",
                default_branch="main",
                local_path=workspace_path,
                is_connected=True,
                last_synced_at=datetime.now(timezone.utc),
            )
        )
    db.commit()
    db.refresh(project)

    if workspace_path:
        _discover_test_cases_for_project(db, project, workspace_path)

    repos = db.query(Repository).filter(Repository.project_id == project.id).all()
    record_audit_log(db, "projects.create", "project", project.id, current_user.id, {"slug": slug}, request)
    return {"project": _serialize_project(project, repos)}


@router.get("/api/projects/{project_id}")
def get_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    repos = db.query(Repository).filter(Repository.project_id == project.id).all()
    return {"project": _serialize_project(project, repos)}


@router.patch("/api/projects/{project_id}")
def update_project(
    project_id: str,
    payload: ProjectUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if payload.name is not None:
        project.name = payload.name
    if payload.description is not None:
        project.description = payload.description
    if payload.status is not None:
        project.status = payload.status
    if payload.release_policy is not None:
        project.release_policy = payload.release_policy
    db.commit()
    db.refresh(project)
    repos = db.query(Repository).filter(Repository.project_id == project.id).all()
    return {"project": _serialize_project(project, repos)}


@router.delete("/api/projects/{project_id}")
def delete_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    project.deleted_at = datetime.now(timezone.utc)
    project.status = "archived"
    db.commit()
    return {"message": "Project archived"}


@router.post("/api/projects/{project_id}/repositories", status_code=status.HTTP_201_CREATED)
def attach_repository(
    project_id: str,
    payload: RepoConnectRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    normalized_name = payload.full_name.strip()
    existing = (
        db.query(Repository)
        .filter(
            Repository.project_id == project.id,
            Repository.full_name == normalized_name,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Repository '{normalized_name}' is already connected to project '{project.name}'",
        )

    if not project.workspace_path:
        project.workspace_path = create_sample_project_workspace(project.slug)

    repo = Repository(
        project_id=project.id,
        provider=payload.provider,
        full_name=normalized_name,
        clone_url=payload.clone_url,
        default_branch=payload.default_branch,
        local_path=project.workspace_path,
        is_connected=True,
        last_synced_at=datetime.now(timezone.utc),
    )
    db.add(repo)
    db.commit()
    db.refresh(repo)
    _discover_test_cases_for_project(db, project, project.workspace_path)
    record_audit_log(
        db,
        "repositories.connect",
        "repository",
        repo.id,
        current_user.id,
        {"project_id": project.id, "full_name": repo.full_name, "provider": repo.provider},
        request,
    )
    return {
        "repository": {
            "id": repo.id,
            "project_id": repo.project_id,
            "project_name": project.name,
            "provider": repo.provider,
            "full_name": repo.full_name,
            "clone_url": repo.clone_url,
            "default_branch": repo.default_branch,
            "is_connected": repo.is_connected,
        }
    }


@router.delete("/api/projects/{project_id}/repositories/{repo_id}")
def disconnect_repository(
    project_id: str,
    repo_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    repo = (
        db.query(Repository)
        .filter(Repository.id == repo_id, Repository.project_id == project.id)
        .first()
    )
    if not repo:
        raise HTTPException(status_code=404, detail="Connected repository not found in this workspace")

    full_name = repo.full_name
    db.delete(repo)
    db.commit()
    record_audit_log(
        db,
        "repositories.disconnect",
        "repository",
        repo_id,
        current_user.id,
        {"project_id": project.id, "full_name": full_name},
        request,
    )
    return {"message": f"Disconnected '{full_name}' from '{project.name}'", "id": repo_id}


@router.post("/api/projects/{project_id}/upload-zip")
async def upload_project_zip(
    project_id: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id, Project.deleted_at.is_(None)).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Only .zip archives are accepted")

    target_dir = WORKSPACES_DIR / f"{project.slug}-upload"
    if target_dir.exists():
        shutil.rmtree(target_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    zip_path = target_dir / "upload.zip"
    raw_bytes = await file.read()
    max_zip_bytes = 25 * 1024 * 1024
    if len(raw_bytes) > max_zip_bytes:
        raise HTTPException(status_code=413, detail="Archive exceeds 25 MB upload limit")
    zip_path.write_bytes(raw_bytes)

    # Prevent zip-slip path traversal
    try:
        with zipfile.ZipFile(zip_path, "r") as zf:
            for member in zf.namelist():
                member_path = (target_dir / member).resolve()
                if not str(member_path).startswith(str(target_dir.resolve())):
                    raise HTTPException(status_code=400, detail="Unsafe archive path detected")
            zf.extractall(target_dir)
    except zipfile.BadZipFile:
        zip_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="Invalid or corrupted .zip archive")
    zip_path.unlink(missing_ok=True)

    project.workspace_path = str(target_dir)
    repo = Repository(
        project_id=project.id,
        provider="local_upload",
        full_name=f"upload/{file.filename}",
        default_branch="main",
        local_path=str(target_dir),
        is_connected=True,
        last_synced_at=datetime.now(timezone.utc),
    )
    db.add(repo)
    db.commit()
    discovered = _discover_test_cases_for_project(db, project, str(target_dir))
    return {"message": "Archive extracted safely", "workspace_path": str(target_dir), "discovered_tests": discovered}
