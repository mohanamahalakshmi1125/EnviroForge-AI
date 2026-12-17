from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List, Optional


def analyze_failure_traceback(test_name: str, error_message: str, traceback_text: str) -> str:
    combined = f"{error_message}\n{traceback_text}".lower()
    if "assertionerror" in combined:
        return (
            f"Test '{test_name}' failed an assertion. Compare expected vs actual return value in "
            f"the failing module and verify recent logic changes."
        )
    if "keyerror" in combined or "attributeerror" in combined:
        return (
            f"Test '{test_name}' encountered a missing key or attribute ({error_message[:120]}). "
            f"Verify API payload contract or schema field renames."
        )
    if "importerror" in combined or "modulenotfounderror" in combined:
        return (
            f"Test '{test_name}' could not resolve an import/dependency. Check requirements and module paths."
        )
    if "timeout" in combined or "connection" in combined:
        return (
            f"Test '{test_name}' timed out or failed to connect to a dependency. Check service health and retry settings."
        )
    return (
        f"Test '{test_name}' raised an unhandled exception: {error_message[:160]}. "
        f"Inspect the captured traceback to isolate the root cause."
    )


def execute_pytest_suite(
    workspace_path: str,
    selected_test_files: Optional[List[str]] = None,
    extra_env: Optional[Dict[str, str]] = None,
    timeout_seconds: int = 120,
) -> Dict[str, Any]:
    """
    Executes real pytest inside an isolated temporary copy of the target workspace
    so untrusted or tested code never mutates the main repository workspace.
    """
    source_root = Path(workspace_path)
    if not source_root.exists():
        raise FileNotFoundError(f"Workspace path not found: {workspace_path}")

    start_time = time.perf_counter()
    with tempfile.TemporaryDirectory(prefix="enviroforge_run_") as tmp_dir:
        sandbox_root = Path(tmp_dir) / "repo"
        shutil.copytree(
            source_root,
            sandbox_root,
            ignore=shutil.ignore_patterns(".git", "__pycache__", ".venv", "node_modules", "*.pyc"),
        )
        junit_path = Path(tmp_dir) / "junit-report.xml"

        cmd = [
            sys.executable,
            "-m",
            "pytest",
            "-v",
            f"--junitxml={junit_path}",
        ]
        if selected_test_files:
            valid_targets = [tf for tf in selected_test_files if (sandbox_root / tf).exists()]
            if valid_targets:
                cmd.extend(valid_targets)

        import os

        # Never leak backend secrets (DATABASE_URL, JWT_SECRET, tokens) into tested subprocesses
        proc_env: Dict[str, str] = {
            "PATH": os.environ.get("PATH", ""),
            "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHONUNBUFFERED": "1",
            "TMP": tmp_dir,
            "TEMP": tmp_dir,
            "TMPDIR": tmp_dir,
        }
        for win_var in ("SYSTEMROOT", "COMSPEC", "WINDIR"):
            if win_var in os.environ:
                proc_env[win_var] = os.environ[win_var]
        if extra_env:
            for k, v in extra_env.items():
                key_str = str(k)
                if key_str.upper() in {"DATABASE_URL", "JWT_SECRET", "JWT_REFRESH_SECRET", "GITHUB_DEFAULT_TOKEN"}:
                    continue
                proc_env[key_str] = str(v)

        try:
            proc = subprocess.run(
                cmd,
                cwd=str(sandbox_root),
                env=proc_env,
                capture_output=True,
                text=True,
                timeout=timeout_seconds,
            )
            exit_code = proc.returncode
            logs = (proc.stdout or "") + ("\n--- STDERR ---\n" + proc.stderr if proc.stderr else "")
        except subprocess.TimeoutExpired as exc:
            duration = round(time.perf_counter() - start_time, 3)
            return {
                "status": "error",
                "exit_code": -1,
                "total_tests": 0,
                "passed_tests": 0,
                "failed_tests": 0,
                "skipped_tests": 0,
                "duration_seconds": duration,
                "logs": f"Execution timed out after {timeout_seconds}s.\n{exc.stdout or ''}",
                "results": [],
                "ai_failure_summary": f"Execution exceeded timeout limit ({timeout_seconds}s); inspect for blocking loops or external network calls.",
            }

        duration = round(time.perf_counter() - start_time, 3)
        results: List[Dict[str, Any]] = []
        passed = failed = skipped = 0

        if junit_path.exists():
            tree = ET.parse(junit_path)
            root = tree.getroot()
            for tc in root.iter("testcase"):
                name = tc.attrib.get("name", "unknown_test")
                classname = tc.attrib.get("classname", "")
                full_name = f"{classname}::{name}" if classname else name
                tc_time = float(tc.attrib.get("time", "0") or 0)

                failure_el = tc.find("failure")
                error_el = tc.find("error")
                skipped_el = tc.find("skipped")

                if failure_el is not None:
                    outcome = "failed"
                    failed += 1
                    err_msg = failure_el.attrib.get("message", "Assertion failed")
                    tb = failure_el.text or ""
                elif error_el is not None:
                    outcome = "error"
                    failed += 1
                    err_msg = error_el.attrib.get("message", "Test error")
                    tb = error_el.text or ""
                elif skipped_el is not None:
                    outcome = "skipped"
                    skipped += 1
                    err_msg = skipped_el.attrib.get("message", "Skipped")
                    tb = ""
                else:
                    outcome = "passed"
                    passed += 1
                    err_msg = None
                    tb = None

                results.append({
                    "test_name": full_name,
                    "outcome": outcome,
                    "duration_seconds": round(tc_time, 4),
                    "error_message": err_msg,
                    "traceback": tb,
                })

        total = len(results)
        if exit_code == 0 and total > 0:
            status_str = "passed"
        elif failed > 0 or exit_code != 0:
            status_str = "failed"
        else:
            status_str = "error"

        failure_notes = [
            analyze_failure_traceback(r["test_name"], r["error_message"] or "", r["traceback"] or "")
            for r in results
            if r["outcome"] in {"failed", "error"}
        ]
        ai_summary = (
            " ".join(failure_notes)
            if failure_notes
            else f"All {passed} executed test(s) passed cleanly in {duration}s with no regression indicators."
        )

        return {
            "status": status_str,
            "exit_code": exit_code,
            "total_tests": total,
            "passed_tests": passed,
            "failed_tests": failed,
            "skipped_tests": skipped,
            "duration_seconds": duration,
            "logs": logs,
            "results": results,
            "ai_failure_summary": ai_summary,
        }
