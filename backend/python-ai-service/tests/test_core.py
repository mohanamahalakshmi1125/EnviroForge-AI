from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient

from app.db.abstraction import DatabaseProvider, detect_provider_from_url, normalize_sqlalchemy_url
from app.db.session import db_manager
from app.main import app
from app.services.flaky_detector import analyze_test_flakiness


def test_database_provider_detection():
    assert detect_provider_from_url("") == DatabaseProvider.UNCONFIGURED
    assert (
        detect_provider_from_url("postgresql://u:p@ep-cool-123.us-east-2.aws.neon.tech/neondb?sslmode=require")
        == DatabaseProvider.NEON
    )
    assert (
        detect_provider_from_url("postgresql://postgres:p@containers-us-west-1.railway.app:5432/railway")
        == DatabaseProvider.RAILWAY
    )
    assert detect_provider_from_url("postgresql://postgres:p@localhost:5432/enviroforge") == DatabaseProvider.LOCAL_POSTGRES
    normalized = normalize_sqlalchemy_url("postgres://u:p@ep-cool.neon.tech/db")
    assert normalized.startswith("postgresql+psycopg://")
    assert "sslmode=require" in normalized


def test_unconfigured_database_reports_honest_status():
    db_manager.dispose()
    db_manager.provider = DatabaseProvider.UNCONFIGURED
    client = TestClient(app)
    resp = client.get("/api/database/status")
    assert resp.status_code == 200
    body = resp.json()
    assert body["primary"]["status"] == "unconfigured"
    assert body["primary"]["connected"] is False
    # Private DB route must return 503 when DB is unconfigured
    proj_resp = client.get("/api/projects")
    assert proj_resp.status_code == 503


def test_flaky_detector_evidence_thresholds():
    insufficient = analyze_test_flakiness("test_a", ["passed", "failed"], [0.1, 0.2])
    assert insufficient["classification"] == "insufficient_evidence"

    flaky = analyze_test_flakiness(
        "test_b",
        ["passed", "failed", "passed", "failed", "passed", "failed"],
        [0.1, 0.9, 0.1, 0.8, 0.15, 0.95],
    )
    assert flaky["classification"] == "flaky"
    assert flaky["flakiness_score"] >= 25.0


def test_full_end_to_end_lifecycle_with_alembic_and_real_pytest():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_file = Path(tmpdir) / "test_enviroforge.db"
        sqlite_url = f"sqlite:///{db_file.as_posix()}"

        # Run real Alembic migrations against the test DB
        alembic_ini = Path(__file__).resolve().parents[1] / "alembic.ini"
        cfg = Config(str(alembic_ini))
        cfg.set_main_option("sqlalchemy.url", sqlite_url)
        command.upgrade(cfg, "head")

        db_manager.configure_url(sqlite_url)
        client = TestClient(app)

        # 1. Register user (first user gets Super Admin)
        reg = client.post(
            "/api/auth/register",
            json={
                "email": "architect@enviroforge.dev",
                "username": "architect",
                "full_name": "Lead Architect",
                "password": "StrongPassword!123",
                "role": "Developer",
            },
        )
        assert reg.status_code == 201, reg.text
        token = reg.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 2. Create project with sample workspace
        proj_res = client.post(
            "/api/projects",
            headers=headers,
            json={
                "name": "Commerce Checkout Core",
                "description": "Sample microservice for E2E verification",
                "language": "Python",
                "framework": "FastAPI / Pytest",
                "initialize_sample_workspace": True,
            },
        )
        assert proj_res.status_code == 201, proj_res.text
        project = proj_res.json()["project"]
        project_id = project["id"]

        # 3. AI Code Analysis & Test Selection
        analysis_res = client.post(
            "/api/ai/analyze",
            headers=headers,
            json={"project_id": project_id, "changed_files": ["src/pricing.py"]},
        )
        assert analysis_res.status_code == 200, analysis_res.text
        analysis = analysis_res.json()["analysis"]
        assert "src" in analysis["affected_modules"]
        assert len(analysis["recommended_tests"]) >= 3
        assert analysis["ranking_mode"] == "deterministic_weighted"

        # 4. Provision isolated environment
        env_res = client.post(
            "/api/environments",
            headers=headers,
            json={
                "project_id": project_id,
                "name": "isolated-pr-101",
                "orchestrator_type": "docker",
                "cpu_limit": "0.5",
                "memory_limit": "256m",
            },
        )
        assert env_res.status_code == 201, env_res.text
        env = env_res.json()["environment"]
        assert env["status"] == "running"

        # 5. Execute real pytest suite against sample workspace
        exec_res = client.post(
            "/api/tests/execute",
            headers=headers,
            json={
                "project_id": project_id,
                "environment_id": env["id"],
                "analysis_id": analysis["id"],
                "framework": "pytest",
            },
        )
        assert exec_res.status_code == 201, exec_res.text
        execution = exec_res.json()["execution"]
        assert execution["status"] == "passed"
        assert execution["total_tests"] == 6
        assert execution["passed_tests"] == 6
        assert execution["failed_tests"] == 0

        # 6. Synthetic data generation
        data_res = client.post(
            "/api/data-generator/generate",
            headers=headers,
            json={"project_id": project_id, "name": "Orders Edge Suite", "entity_type": "orders", "count": 6},
        )
        assert data_res.status_code == 201, data_res.text
        assert data_res.json()["dataset"]["validation_passed"] is True

        # 7. Release policy enforcement: deploy before approval must fail (403)
        rel_res = client.post(
            "/api/releases",
            headers=headers,
            json={"project_id": project_id, "version": "v1.0.0", "execution_id": execution["id"]},
        )
        assert rel_res.status_code == 201, rel_res.text
        release_id = rel_res.json()["release"]["id"]

        blocked_deploy = client.post(f"/api/releases/{release_id}/deploy", headers=headers)
        assert blocked_deploy.status_code == 403

        # 8. Approve -> Deploy -> Verify -> Rollback -> Cleanup environment
        approve_res = client.post(f"/api/releases/{release_id}/approve", headers=headers)
        assert approve_res.status_code == 200
        assert approve_res.json()["release"]["test_approval_status"] == "approved"

        deploy_res = client.post(f"/api/releases/{release_id}/deploy", headers=headers)
        assert deploy_res.status_code == 200
        assert deploy_res.json()["health_verified"] is True

        rb_res = client.post(
            f"/api/releases/{release_id}/rollback",
            headers=headers,
            json={"reason": "Simulated latency spike check"},
        )
        assert rb_res.status_code == 200
        assert rb_res.json()["rollback"]["verified_healthy"] is True

        cleanup_res = client.post(f"/api/environments/{env['id']}/cleanup", headers=headers)
        assert cleanup_res.status_code == 200
        assert cleanup_res.json()["environment"]["status"] == "cleaned_up"

        # 9. Dashboard KPIs reflect real DB records
        dash_res = client.get("/api/analytics/dashboard", headers=headers)
        assert dash_res.status_code == 200
        kpis = dash_res.json()["kpis"]
        assert kpis["total_projects"] == 1
        assert kpis["successful_executions"] == 1

        # 10. Verify GitHub status reports honest fallback when token absent
        gh_res = client.get("/api/github/status")
        assert gh_res.status_code == 200
        assert gh_res.json()["sample_workflow_available"] is True

        # 11. Verify all 6 RBAC roles & privilege-escalation prevention
        # Public registration cannot self-assign Super Admin or Administrator once Super Admin exists
        blocked_admin_reg = client.post(
            "/api/auth/register",
            json={
                "email": "attacker@enviroforge.dev",
                "username": "attacker",
                "full_name": "Unauthorized Admin",
                "password": "StrongPassword!123",
                "role": "Administrator",
            },
        )
        assert blocked_admin_reg.status_code == 403

        role_tokens = {}
        for idx, role_name in enumerate(["Developer", "QA Engineer", "Project Manager", "Release Manager"]):
            r_reg = client.post(
                "/api/auth/register",
                json={
                    "email": f"user{idx}@enviroforge.dev",
                    "username": f"user_{idx}",
                    "full_name": f"Test {role_name}",
                    "password": "StrongPassword!123",
                    "role": role_name,
                },
            )
            assert r_reg.status_code == 201, r_reg.text
            role_tokens[role_name] = r_reg.json()["access_token"]

        # Super Admin promotes a user to Administrator (6th role)
        users_res = client.get("/api/users", headers=headers)
        assert users_res.status_code == 200
        dev_user = next(u for u in users_res.json()["items"] if u["primary_role"] == "Developer")

        # Developer cannot list users or approve releases
        assert client.get("/api/users", headers={"Authorization": f"Bearer {role_tokens['Developer']}"}).status_code == 403
        assert client.post(f"/api/releases/{release_id}/approve", headers={"Authorization": f"Bearer {role_tokens['Developer']}"}).status_code == 403
        assert client.post(f"/api/releases/{release_id}/approve", headers={"Authorization": f"Bearer {role_tokens['QA Engineer']}"}).status_code == 403

        # Release Manager CAN approve releases
        rm_approve = client.post(
            f"/api/releases/{release_id}/approve",
            headers={"Authorization": f"Bearer {role_tokens['Release Manager']}"},
        )
        assert rm_approve.status_code == 200

        # Project Manager CAN list users, Super Admin CAN assign Administrator role
        assert client.get("/api/users", headers={"Authorization": f"Bearer {role_tokens['Project Manager']}"}).status_code == 200
        promote_res = client.patch(
            f"/api/users/{dev_user['id']}/role",
            headers=headers,
            json={"primary_role": "Administrator"},
        )
        assert promote_res.status_code == 200
        assert promote_res.json()["user"]["primary_role"] == "Administrator"

        # 12. Audit log scoping: QA Engineer sees only own logs with ip_address scrubbed
        qa_audits = client.get("/api/audit-logs", headers={"Authorization": f"Bearer {role_tokens['QA Engineer']}"})
        assert qa_audits.status_code == 200
        assert all(item["ip_address"] is None for item in qa_audits.json()["items"])

        # 13. Repository attach, duplicate prevention (409), listing with project_name, and disconnect
        attach_res = client.post(
            f"/api/projects/{project_id}/repositories",
            headers=headers,
            json={
                "provider": "github",
                "full_name": "acme/payments-service",
                "clone_url": "https://github.com/acme/payments-service.git",
                "default_branch": "main",
            },
        )
        assert attach_res.status_code == 201, attach_res.text
        attached_repo = attach_res.json()["repository"]
        assert attached_repo["full_name"] == "acme/payments-service"
        assert attached_repo["project_name"] == "Commerce Checkout Core"

        dup_res = client.post(
            f"/api/projects/{project_id}/repositories",
            headers=headers,
            json={
                "provider": "github",
                "full_name": "acme/payments-service",
                "default_branch": "main",
            },
        )
        assert dup_res.status_code == 409

        list_repos_res = client.get("/api/github/repositories", headers=headers)
        assert list_repos_res.status_code == 200
        connected_names = [
            r["full_name"] for r in list_repos_res.json()["connected_project_repositories"]
        ]
        assert "acme/payments-service" in connected_names

        disc_res = client.delete(
            f"/api/projects/{project_id}/repositories/{attached_repo['id']}",
            headers=headers,
        )
        assert disc_res.status_code == 200

        after_disc_res = client.get("/api/github/repositories", headers=headers)
        after_names = [
            r["full_name"] for r in after_disc_res.json()["connected_project_repositories"]
        ]
        assert "acme/payments-service" not in after_names

        db_manager.dispose()


def test_github_webhook_hmac_and_production_secret_guard():
    import hashlib
    import hmac
    from types import SimpleNamespace
    from app.main import validate_production_security
    from app.security.auth import verify_github_signature

    secret = "super-secret-webhook-key"
    body = b'{"ref":"refs/heads/main"}'
    good_sig = "sha256=" + hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    assert verify_github_signature(body, good_sig, secret) is True
    assert verify_github_signature(body, "sha256=bad", secret) is False

    bad_prod = SimpleNamespace(
        app_env="production",
        jwt_secret="dev-insecure-jwt-secret-change-before-production-64chars",
        jwt_refresh_secret="x" * 40,
        internal_service_token="y" * 40,
    )
    with pytest.raises(RuntimeError):
        validate_production_security(bad_prod)

    good_prod = SimpleNamespace(
        app_env="production",
        jwt_secret="a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8",
        jwt_refresh_secret="z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4j3i2",
        internal_service_token="m1n2o3p4q5r6s7t8u9v0w1x2y3z4a5b6c7d8",
    )
    validate_production_security(good_prod)


def test_subprocess_env_isolation_strips_secrets(monkeypatch):
    from app.services.test_runner import execute_pytest_suite

    monkeypatch.setenv("DATABASE_URL", "postgresql://secret:secret@neon.tech/db")
    monkeypatch.setenv("JWT_SECRET", "top-secret-jwt-value")

    with tempfile.TemporaryDirectory() as tmpdir:
        repo = Path(tmpdir)
        (repo / "test_env_leak.py").write_text(
            "import os\n"
            "def test_no_secret_env_leak():\n"
            "    assert 'DATABASE_URL' not in os.environ\n"
            "    assert 'JWT_SECRET' not in os.environ\n",
            encoding="utf-8",
        )
        res = execute_pytest_suite(
            str(repo),
            extra_env={"DATABASE_URL": "blocked", "SAFE_TEST_FLAG": "1"},
        )
        assert res["status"] == "passed"
        assert res["passed_tests"] == 1
