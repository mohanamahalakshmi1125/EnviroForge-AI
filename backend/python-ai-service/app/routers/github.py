from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db.models import IntegrationConfig, Project, Repository, User
from app.db.session import get_db
from app.security.auth import get_current_user, verify_github_signature
from app.services.github_service import fetch_github_repo_details, fetch_github_repositories

router = APIRouter(tags=["GitHub Integration"])


class GitHubConnectPayload(BaseModel):
    access_token: Optional[str] = None
    organization: Optional[str] = None


@router.get("/api/github/status")
def github_status():
    settings = get_settings()
    has_token = bool(settings.github_default_token)
    has_oauth = bool(settings.github_client_id and settings.github_client_secret)
    return {
        "configured": has_token or has_oauth,
        "auth_mode": "oauth" if has_oauth else ("token" if has_token else "unconfigured"),
        "webhook_secret_configured": bool(settings.github_webhook_secret),
        "sample_workflow_available": True,
        "missing_config": [] if (has_token or has_oauth) else ["GITHUB_DEFAULT_TOKEN or GITHUB_CLIENT_ID/SECRET"],
    }


@router.post("/api/github/connect")
async def connect_github(
    payload: GitHubConnectPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = await fetch_github_repositories(token_override=payload.access_token)
    cfg = db.query(IntegrationConfig).filter(IntegrationConfig.provider == "github").first()
    if not cfg:
        cfg = IntegrationConfig(provider="github", is_enabled=result["connected"], config_metadata={}, updated_by=current_user.id)
        db.add(cfg)
    else:
        cfg.is_enabled = result["connected"]
        cfg.updated_by = current_user.id
    cfg.config_metadata = {
        "organization": payload.organization,
        "connected": result["connected"],
        "mode": result.get("mode"),
    }
    db.commit()
    return result


@router.get("/api/github/repositories")
async def list_github_repositories(
    project_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gh = await fetch_github_repositories()
    q = (
        db.query(Repository, Project.name)
        .join(Project, Repository.project_id == Project.id)
        .filter(Project.deleted_at.is_(None))
    )
    if project_id:
        q = q.filter(Repository.project_id == project_id)
    local_repos = q.order_by(Repository.created_at.desc()).all()
    return {
        "github": gh,
        "connected_project_repositories": [
            {
                "id": r.id,
                "project_id": r.project_id,
                "project_name": proj_name,
                "provider": r.provider,
                "full_name": r.full_name,
                "clone_url": r.clone_url,
                "default_branch": r.default_branch,
                "is_connected": r.is_connected,
                "last_synced_at": r.last_synced_at.isoformat() if r.last_synced_at else None,
            }
            for r, proj_name in local_repos
        ],
    }


@router.get("/api/github/repositories/{owner}/{repo}/details")
async def get_repo_details(
    owner: str,
    repo: str,
    current_user: User = Depends(get_current_user),
):
    return await fetch_github_repo_details(f"{owner}/{repo}")


@router.post("/api/github/webhooks")
async def github_webhook(
    request: Request,
    x_hub_signature_256: Optional[str] = Header(default=None),
    x_github_event: Optional[str] = Header(default="ping"),
):
    settings = get_settings()
    body = await request.body()
    if settings.app_env.lower() == "production" and not settings.github_webhook_secret:
        raise HTTPException(
            status_code=503,
            detail="GITHUB_WEBHOOK_SECRET must be configured in production before accepting webhooks",
        )
    if settings.github_webhook_secret:
        if not verify_github_signature(body, x_hub_signature_256, settings.github_webhook_secret):
            raise HTTPException(status_code=401, detail="Invalid GitHub webhook signature")
    return {
        "received": True,
        "event": x_github_event,
        "signature_verified": bool(settings.github_webhook_secret),
    }
