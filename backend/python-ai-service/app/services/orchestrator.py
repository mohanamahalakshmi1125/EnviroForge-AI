from __future__ import annotations

import re
import shutil
import subprocess
import uuid
from typing import Any, Dict, Optional

from app.config import get_settings

SAFE_IMAGE_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._:/-]{1,128}$")
SAFE_CPU_RE = re.compile(r"^[0-9]+(\.[0-9]+)?$")
SAFE_MEM_RE = re.compile(r"^[0-9]+[kKmMgG]$")
SAFE_ENV_KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,63}$")


def check_docker_daemon() -> Dict[str, Any]:
    docker_bin = shutil.which("docker")
    if not docker_bin:
        return {"available": False, "reason": "Docker CLI not found on PATH."}
    try:
        proc = subprocess.run(
            [docker_bin, "info", "--format", "{{.ServerVersion}}"],
            capture_output=True,
            text=True,
            timeout=4,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return {"available": True, "server_version": proc.stdout.strip()}
        return {
            "available": False,
            "reason": (proc.stderr or proc.stdout or "Docker daemon is not running").strip()[:240],
        }
    except Exception as exc:
        return {"available": False, "reason": str(exc)}


def generate_k8s_manifest(
    env_code: str,
    namespace: str,
    image: str,
    cpu_limit: str,
    memory_limit: str,
    env_vars: Dict[str, str],
) -> str:
    env_block = "\n".join(
        f'            - name: {k}\n              value: "{v}"' for k, v in env_vars.items()
    )
    if not env_block:
        env_block = '            - name: ENVIROFORGE_ENV\n              value: "isolated"'
    return f"""apiVersion: v1
kind: Namespace
metadata:
  name: {namespace}
---
apiVersion: batch/v1
kind: Job
metadata:
  name: enviroforge-{env_code}
  namespace: {namespace}
  labels:
    app: enviroforge-test-runner
    env-code: {env_code}
spec:
  ttlSecondsAfterFinished: 600
  template:
    spec:
      restartPolicy: Never
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
      containers:
        - name: test-runner
          image: {image}
          command: ["python", "-m", "pytest"]
          env:
{env_block}
          resources:
            requests:
              cpu: "100m"
              memory: "128Mi"
            limits:
              cpu: "{cpu_limit}"
              memory: "{memory_limit}"
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
"""


def provision_environment(
    name: str,
    orchestrator_type: str = "docker",
    image: str = "python:3.13-slim",
    cpu_limit: str = "0.5",
    memory_limit: str = "256m",
    env_vars: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    settings = get_settings()
    env_vars = env_vars or {}
    env_code = f"ef-{uuid.uuid4().hex[:8]}"
    k8s_yaml = generate_k8s_manifest(
        env_code=env_code,
        namespace=settings.k8s_namespace,
        image=image,
        cpu_limit=cpu_limit,
        memory_limit=memory_limit,
        env_vars=env_vars,
    )

    docker_status = check_docker_daemon()
    if orchestrator_type == "docker" and docker_status["available"] and settings.orchestrator_mode != "demo":
        if not SAFE_IMAGE_RE.match(image) or not SAFE_CPU_RE.match(cpu_limit) or not SAFE_MEM_RE.match(memory_limit):
            raise ValueError("Invalid container image or resource limit format")
        cmd = [
            "docker",
            "run",
            "-d",
            "--name",
            env_code,
            f"--cpus={cpu_limit}",
            f"--memory={memory_limit}",
            "--pids-limit=64",
            "--cap-drop=ALL",
            "--read-only",
            "--tmpfs=/tmp:rw,noexec,nosuid,size=64m",
            "--security-opt=no-new-privileges:true",
            "--network=none",
        ]
        for k, v in env_vars.items():
            if not SAFE_ENV_KEY_RE.match(str(k)):
                raise ValueError(f"Invalid environment variable key: {k}")
            cmd.extend(["-e", f"{k}={v}"])
        cmd.extend([image, "sleep", "600"])
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
        if proc.returncode == 0:
            return {
                "env_code": env_code,
                "execution_mode": "REAL_DOCKER",
                "status": "running",
                "container_id": proc.stdout.strip()[:64],
                "k8s_manifest": k8s_yaml,
                "logs": f"[REAL_DOCKER] Started isolated container {env_code} from {image} (cpus={cpu_limit}, mem={memory_limit}).",
            }
        return {
            "env_code": env_code,
            "execution_mode": "DEMO",
            "status": "running",
            "container_id": f"demo-{env_code}",
            "k8s_manifest": k8s_yaml,
            "logs": f"[DEMO MODE - Docker run fallback] {proc.stderr.strip()}. Provisioned simulated isolated environment {env_code}.",
        }

    reason = docker_status.get("reason", "Orchestrator set to DEMO")
    return {
        "env_code": env_code,
        "execution_mode": "DEMO",
        "status": "running",
        "container_id": f"demo-{env_code}",
        "k8s_manifest": k8s_yaml,
        "logs": (
            f"[DEMO MODE] Docker daemon unavailable ({reason}). "
            f"Simulated isolated environment {env_code} created with CPU={cpu_limit}, Memory={memory_limit}, "
            f"and valid Kubernetes Job manifest generated."
        ),
    }


def stop_or_cleanup_environment(env_code: str, execution_mode: str, container_id: Optional[str], remove: bool = False) -> str:
    if execution_mode == "REAL_DOCKER" and container_id and check_docker_daemon()["available"]:
        action = "rm" if remove else "stop"
        args = ["docker", "rm", "-f", container_id] if remove else ["docker", "stop", container_id]
        proc = subprocess.run(args, capture_output=True, text=True, timeout=15)
        if proc.returncode == 0:
            return f"[REAL_DOCKER] Container {env_code} ({action}) completed."
        return f"[REAL_DOCKER] Failed to {action} {env_code}: {proc.stderr.strip()}"
    return f"[DEMO MODE] Environment {env_code} {'cleaned up and resources released' if remove else 'stopped'}."
