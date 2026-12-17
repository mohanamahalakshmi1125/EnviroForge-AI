from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx

from app.config import ROOT_DIR, get_settings

WORKSPACES_DIR = ROOT_DIR / "workspaces"


def create_sample_project_workspace(project_slug: str) -> str:
    """
    Materializes an authorized sample Python microservice project on disk
    so the complete code-analysis, test-selection, pytest-execution, and release
    lifecycle works even when GitHub OAuth/App credentials are not configured.
    """
    target = WORKSPACES_DIR / project_slug
    (target / "src").mkdir(parents=True, exist_ok=True)
    (target / "tests").mkdir(parents=True, exist_ok=True)

    (target / "src" / "__init__.py").write_text("", encoding="utf-8")
    (target / "src" / "pricing.py").write_text(
        '''def calculate_order_total(subtotal: float, discount_pct: float = 0.0, tax_rate: float = 0.08) -> float:
    if subtotal < 0:
        raise ValueError("Subtotal cannot be negative")
    if not 0.0 <= discount_pct <= 100.0:
        raise ValueError("Discount percentage must be between 0 and 100")
    discounted = subtotal * (1.0 - discount_pct / 100.0)
    return round(discounted * (1.0 + tax_rate), 2)
''',
        encoding="utf-8",
    )

    (target / "src" / "order_service.py").write_text(
        '''from src.pricing import calculate_order_total


def create_order_payload(user_id: str, items: list[dict], discount_pct: float = 0.0) -> dict:
    if not user_id:
        raise ValueError("user_id is required")
    if not items:
        raise ValueError("Order must contain at least one item")
    subtotal = sum(float(i["price"]) * int(i.get("qty", 1)) for i in items)
    total = calculate_order_total(subtotal, discount_pct=discount_pct)
    return {
        "user_id": user_id,
        "item_count": sum(int(i.get("qty", 1)) for i in items),
        "subtotal": round(subtotal, 2),
        "total": total,
        "status": "created",
    }
''',
        encoding="utf-8",
    )

    (target / "src" / "api_routes.py").write_text(
        '''from src.order_service import create_order_payload


class RouterStub:
    def post(self, path: str):
        return lambda fn: fn


router = RouterStub()


@router.post("/api/v1/orders")
def post_order(body: dict) -> dict:
    return create_order_payload(
        user_id=body.get("user_id", ""),
        items=body.get("items", []),
        discount_pct=float(body.get("discount_pct", 0.0)),
    )


@router.post("/api/v1/health")
def post_health() -> dict:
    return {"status": "ok"}
''',
        encoding="utf-8",
    )

    (target / "tests" / "test_pricing.py").write_text(
        '''import pytest
from src.pricing import calculate_order_total


def test_standard_order_total():
    assert calculate_order_total(100.0, discount_pct=10.0, tax_rate=0.10) == 99.0


def test_negative_subtotal_raises():
    with pytest.raises(ValueError):
        calculate_order_total(-5.0)
''',
        encoding="utf-8",
    )

    (target / "tests" / "test_orders.py").write_text(
        '''import pytest
from src.order_service import create_order_payload


def test_create_order_payload_success():
    order = create_order_payload("usr_101", [{"price": 25.0, "qty": 2}], discount_pct=0.0)
    assert order["subtotal"] == 50.0
    assert order["total"] == 54.0
    assert order["status"] == "created"


def test_create_order_requires_items():
    with pytest.raises(ValueError):
        create_order_payload("usr_101", [])
''',
        encoding="utf-8",
    )

    (target / "tests" / "test_api_contract.py").write_text(
        '''from src.api_routes import post_health, post_order


def test_health_endpoint_contract():
    res = post_health()
    assert res["status"] == "ok"


def test_post_order_endpoint_contract():
    res = post_order({"user_id": "usr_202", "items": [{"price": 40.0, "qty": 1}], "discount_pct": 10})
    assert res["total"] == 38.88
''',
        encoding="utf-8",
    )

    return str(target)


async def fetch_github_repositories(token_override: Optional[str] = None) -> Dict[str, Any]:
    settings = get_settings()
    token = (token_override or settings.github_default_token or "").strip()
    if not token:
        return {
            "connected": False,
            "mode": "sample_fallback",
            "missing_config": ["GITHUB_DEFAULT_TOKEN (or OAuth connection)"],
            "repositories": [],
            "message": "GitHub token is not configured in backend environment. Use the Sample Project / ZIP Upload workflow or configure GITHUB_DEFAULT_TOKEN.",
        }

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get("https://api.github.com/user/repos?per_page=30&sort=updated", headers=headers)
        if resp.status_code != 200:
            return {
                "connected": False,
                "mode": "error",
                "error": f"GitHub API returned {resp.status_code}: {resp.text[:200]}",
                "repositories": [],
            }
        items = resp.json()
        repos: List[Dict[str, Any]] = [
            {
                "id": r.get("id"),
                "full_name": r.get("full_name"),
                "name": r.get("name"),
                "private": r.get("private"),
                "default_branch": r.get("default_branch", "main"),
                "html_url": r.get("html_url"),
                "clone_url": r.get("clone_url"),
                "language": r.get("language") or "Unknown",
                "updated_at": r.get("updated_at"),
            }
            for r in items
        ]
        return {"connected": True, "mode": "github_api", "repositories": repos}


async def fetch_github_repo_details(full_name: str, token_override: Optional[str] = None) -> Dict[str, Any]:
    settings = get_settings()
    token = (token_override or settings.github_default_token or "").strip()
    if not token:
        return {"connected": False, "branches": [], "commits": [], "pull_requests": [], "error": "GITHUB_DEFAULT_TOKEN not configured"}

    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        branches_r = await client.get(f"https://api.github.com/repos/{full_name}/branches?per_page=15", headers=headers)
        commits_r = await client.get(f"https://api.github.com/repos/{full_name}/commits?per_page=10", headers=headers)
        prs_r = await client.get(f"https://api.github.com/repos/{full_name}/pulls?state=all&per_page=10", headers=headers)

        branches = [
            {"name": b.get("name"), "sha": (b.get("commit") or {}).get("sha"), "protected": b.get("protected", False)}
            for b in (branches_r.json() if branches_r.status_code == 200 else [])
        ]
        commits = [
            {
                "sha": c.get("sha"),
                "message": (c.get("commit") or {}).get("message", "").splitlines()[0],
                "author": ((c.get("commit") or {}).get("author") or {}).get("name"),
                "date": ((c.get("commit") or {}).get("author") or {}).get("date"),
            }
            for c in (commits_r.json() if commits_r.status_code == 200 else [])
        ]
        prs = [
            {
                "number": p.get("number"),
                "title": p.get("title"),
                "state": p.get("state"),
                "source_branch": (p.get("head") or {}).get("ref"),
                "target_branch": (p.get("base") or {}).get("ref"),
                "author": (p.get("user") or {}).get("login"),
            }
            for p in (prs_r.json() if prs_r.status_code == 200 else [])
        ]
        return {"connected": True, "branches": branches, "commits": commits, "pull_requests": prs}
