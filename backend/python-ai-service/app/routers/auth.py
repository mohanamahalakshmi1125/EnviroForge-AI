from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.db.models import PasswordResetToken, Role, User, UserRole, UserSession
from app.db.seed import DEFAULT_ROLES, seed_initial_roles_and_permissions
from app.db.session import get_db
from app.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    ProfileUpdateRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserRoleUpdateRequest,
)
from app.security.auth import (
    create_access_token,
    create_refresh_token,
    create_user_session,
    decode_refresh_token,
    get_current_user,
    hash_password,
    record_audit_log,
    require_roles,
    verify_password,
)

router = APIRouter(tags=["Authentication & Users"])

VALID_ROLES = {r[0] for r in DEFAULT_ROLES}


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "full_name": user.full_name,
        "primary_role": user.primary_role,
        "is_active": user.is_active,
        "avatar_url": user.avatar_url,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


@router.post("/api/auth/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    if payload.role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Allowed: {sorted(VALID_ROLES)}")

    existing = (
        db.query(User)
        .filter((User.email == payload.email.lower()) | (User.username == payload.username))
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="User with this email or username already exists")

    seed_initial_roles_and_permissions(db)
    # First registered user becomes Super Admin if no Super Admin exists yet.
    # Once a Super Admin exists, public registration cannot self-assign privileged admin roles.
    has_super_admin = db.query(User).filter(User.primary_role == "Super Admin").first() is not None
    if has_super_admin and payload.role in {"Super Admin", "Administrator"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrative roles must be assigned by an existing Super Admin or Administrator",
        )
    assigned_role = payload.role if has_super_admin else "Super Admin"

    user = User(
        email=payload.email.lower(),
        username=payload.username,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        primary_role=assigned_role,
        is_active=True,
    )
    db.add(user)
    db.flush()

    role_obj = db.query(Role).filter(Role.name == assigned_role).first()
    if role_obj:
        db.add(UserRole(user_id=user.id, role_id=role_obj.id))
    db.commit()
    db.refresh(user)

    access_token = create_access_token(user)
    refresh_token, jti, exp = create_refresh_token(user)
    create_user_session(db, user, jti, exp, request)
    record_audit_log(db, "auth.register", "user", user.id, user.id, {"role": assigned_role}, request)

    return {
        "user": _serialize_user(user),
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
    }


@router.post("/api/auth/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower(), User.deleted_at.is_(None)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()

    access_token = create_access_token(user)
    refresh_token, jti, exp = create_refresh_token(user)
    create_user_session(db, user, jti, exp, request)
    record_audit_log(db, "auth.login", "user", user.id, user.id, {}, request)

    return {
        "user": _serialize_user(user),
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
    }


@router.post("/api/auth/refresh")
def refresh_tokens(payload: RefreshRequest, db: Session = Depends(get_db)):
    decoded = decode_refresh_token(payload.refresh_token)
    jti = decoded.get("jti")
    user_id = decoded.get("sub")

    session = db.query(UserSession).filter(UserSession.refresh_token_jti == jti).first()
    if not session or session.is_revoked:
        raise HTTPException(status_code=401, detail="Session expired or revoked")

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True), User.deleted_at.is_(None)).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found or inactive")

    return {
        "access_token": create_access_token(user),
        "token_type": "bearer",
    }


@router.post("/api/auth/logout")
def logout(
    payload: RefreshRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload and payload.refresh_token:
        try:
            decoded = decode_refresh_token(payload.refresh_token)
            session = db.query(UserSession).filter(UserSession.refresh_token_jti == decoded.get("jti")).first()
            if session:
                session.is_revoked = True
        except Exception:
            pass
    else:
        db.query(UserSession).filter(UserSession.user_id == current_user.id).update({"is_revoked": True})
    db.commit()
    return {"message": "Logged out successfully"}


@router.get("/api/auth/profile")
def get_profile(current_user: User = Depends(get_current_user)):
    return {"user": _serialize_user(current_user)}


@router.patch("/api/auth/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name
    if payload.avatar_url is not None:
        current_user.avatar_url = payload.avatar_url
    db.commit()
    db.refresh(current_user)
    return {"user": _serialize_user(current_user)}


@router.post("/api/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower(), User.deleted_at.is_(None)).first()
    if not user:
        return {"message": "If an account exists for that email, a password reset token has been generated."}

    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    reset_rec = PasswordResetToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
    )
    db.add(reset_rec)
    db.commit()
    # In production with SMTP configured, email is sent; never leak token in production mode
    return {
        "message": "Password reset requested. Check your configured notification/email channel.",
        "email_dispatched": False,
        "note": "Configure SMTP_* environment variables to send reset links via email.",
    }


@router.post("/api/auth/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    rec = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == token_hash, PasswordResetToken.used.is_(False))
        .first()
    )
    if not rec or rec.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    user = db.query(User).filter(User.id == rec.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.password_hash = hash_password(payload.new_password)
    rec.used = True
    db.commit()
    return {"message": "Password updated successfully"}


@router.get("/api/users")
def list_users(
    current_user: User = Depends(require_roles(["Super Admin", "Administrator", "Project Manager"])),
    db: Session = Depends(get_db),
):
    users = db.query(User).filter(User.deleted_at.is_(None)).order_by(User.created_at.desc()).all()
    return {"items": [_serialize_user(u) for u in users], "roles": sorted(VALID_ROLES)}


@router.patch("/api/users/{user_id}/role")
def update_user_role(
    user_id: str,
    payload: UserRoleUpdateRequest,
    request: Request,
    current_user: User = Depends(require_roles(["Super Admin", "Administrator"])),
    db: Session = Depends(get_db),
):
    if payload.primary_role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role: {payload.primary_role}")
    user = db.query(User).filter(User.id == user_id, User.deleted_at.is_(None)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.primary_role = payload.primary_role
    if payload.is_active is not None:
        user.is_active = payload.is_active
    db.commit()
    db.refresh(user)
    record_audit_log(
        db,
        "users.update_role",
        "user",
        user.id,
        current_user.id,
        {"primary_role": payload.primary_role, "is_active": user.is_active},
        request,
    )
    return {"user": _serialize_user(user)}
