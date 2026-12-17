from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class RegisterRequest(BaseModel):
    email: EmailStr
    username: str = Field(min_length=3, max_length=64)
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    role: str = "Developer"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    avatar_url: Optional[str] = None


class UserRoleUpdateRequest(BaseModel):
    primary_role: str
    is_active: Optional[bool] = None


# --- Database ---
class TestConnectionRequest(BaseModel):
    database_url: Optional[str] = None


# --- Projects & Repositories ---
class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    description: Optional[str] = None
    language: str = "Python"
    framework: Optional[str] = "FastAPI / Pytest"
    initialize_sample_workspace: bool = True


class ProjectUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    description: Optional[str] = None
    status: Optional[str] = None
    release_policy: Optional[Dict[str, Any]] = None


class RepoConnectRequest(BaseModel):
    provider: str = "github"
    full_name: str = Field(min_length=2, max_length=255)
    clone_url: Optional[str] = None
    default_branch: str = "main"


# --- AI & Analysis ---
class AnalyzeCodeRequest(BaseModel):
    project_id: str
    changed_files: List[str] = Field(default_factory=list)
    commit_sha: Optional[str] = None


class TestSelectionRequest(BaseModel):
    project_id: str
    analysis_id: Optional[str] = None
    changed_files: List[str] = Field(default_factory=list)


# --- Environments ---
class CreateEnvironmentRequest(BaseModel):
    project_id: str
    name: str = Field(min_length=2, max_length=150)
    orchestrator_type: str = "docker"
    image: str = "python:3.13-slim"
    cpu_limit: str = "0.5"
    memory_limit: str = "256m"
    env_vars: Dict[str, str] = Field(default_factory=dict)


# --- Testing & Data Generator ---
class ExecuteTestsRequest(BaseModel):
    project_id: str
    environment_id: Optional[str] = None
    analysis_id: Optional[str] = None
    framework: str = "pytest"
    selected_test_files: List[str] = Field(default_factory=list)


class GenerateDataRequest(BaseModel):
    project_id: Optional[str] = None
    name: str = "Synthetic Dataset"
    entity_type: str = "users"
    count: int = Field(default=15, ge=1, le=200)
    include_edge_cases: bool = True


# --- Pipelines & Releases ---
class CreatePipelineRequest(BaseModel):
    project_id: str
    name: str = "Default CI/CD Pipeline"
    require_prod_approval: bool = True


class CreateReleaseRequest(BaseModel):
    project_id: str
    version: str = Field(min_length=1, max_length=64)
    execution_id: Optional[str] = None
    target_stage: str = "Staging"
    artifact_ref: Optional[str] = None
    release_notes: Optional[str] = None


class ReleaseActionRequest(BaseModel):
    comment: Optional[str] = None


class RollbackRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)
    previous_release_id: Optional[str] = None
