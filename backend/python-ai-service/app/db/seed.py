from __future__ import annotations

from sqlalchemy.orm import Session

from app.db.models import Permission, Role, RolePermission

DEFAULT_ROLES = [
    ("Super Admin", "Full platform administration, security, database, and infrastructure control"),
    ("Administrator", "Organization user, project, and pipeline administration"),
    ("Project Manager", "Project lifecycle, test strategy, and milestone oversight"),
    ("Developer", "Code analysis, repository connection, test execution, and environments"),
    ("QA Engineer", "Automated testing, synthetic data, flaky test analysis, and reports"),
    ("Release Manager", "Release policy verification, approval gates, deployments, and rollbacks"),
]

DEFAULT_PERMISSIONS = [
    ("projects:read", "View projects and repositories"),
    ("projects:write", "Create and modify projects"),
    ("tests:execute", "Run automated test suites"),
    ("environments:manage", "Create, start, stop, and cleanup test environments"),
    ("releases:approve", "Approve or reject releases"),
    ("releases:deploy", "Deploy and rollback releases"),
    ("users:manage", "Manage users and role assignments"),
    ("database:manage", "Inspect database connections and run safe migrations"),
]


def seed_initial_roles_and_permissions(db: Session) -> dict:
    """Idempotently inserts default RBAC roles and permissions without modifying existing user data."""
    created_roles = 0
    created_perms = 0

    existing_roles = {r.name: r for r in db.query(Role).all()}
    for name, desc in DEFAULT_ROLES:
        if name not in existing_roles:
            role = Role(name=name, description=desc)
            db.add(role)
            existing_roles[name] = role
            created_roles += 1

    existing_perms = {p.code: p for p in db.query(Permission).all()}
    for code, desc in DEFAULT_PERMISSIONS:
        if code not in existing_perms:
            perm = Permission(code=code, description=desc)
            db.add(perm)
            existing_perms[code] = perm
            created_perms += 1

    db.flush()

    # Map Super Admin and Administrator to all permissions idempotently
    existing_links = {(rp.role_id, rp.permission_id) for rp in db.query(RolePermission).all()}
    for admin_role_name in ("Super Admin", "Administrator"):
        role = existing_roles[admin_role_name]
        for perm in existing_perms.values():
            if (role.id, perm.id) not in existing_links:
                db.add(RolePermission(role_id=role.id, permission_id=perm.id))
                existing_links.add((role.id, perm.id))

    db.commit()
    return {"created_roles": created_roles, "created_permissions": created_perms}
