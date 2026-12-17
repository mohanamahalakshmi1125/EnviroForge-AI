from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List


def select_intelligent_tests(
    analysis: Dict[str, Any],
    candidate_tests: List[Dict[str, Any]],
    historical_stats: Dict[str, Dict[str, Any]] | None = None,
    total_historical_executions: int = 0,
) -> Dict[str, Any]:
    """
    Transparent weighted test selection engine.
    Starts with deterministic AST/module/route/history scoring.
    Explicitly reports ranking_mode so ML ranking is never claimed without sufficient data.
    """
    historical_stats = historical_stats or {}
    changed_files = [f.lower() for f in analysis.get("changed_files", [])]
    affected_modules = {m.lower() for m in analysis.get("affected_modules", [])}
    reverse_impacted = {f.lower() for f in analysis.get("reverse_impacted_files", [])}
    api_change_files = {ep["file"].lower() for ep in analysis.get("api_changes", [])}
    dep_graph = {k.lower(): [i.lower() for i in v] for k, v in analysis.get("dependency_graph", {}).items()}

    changed_stems = {Path(f).stem.lower() for f in changed_files if Path(f).stem}
    has_sufficient_ml_data = total_historical_executions >= 30
    ranking_mode = "hybrid_historical_weighted" if has_sufficient_ml_data else "deterministic_weighted"

    recommendations: List[Dict[str, Any]] = []

    for tc in candidate_tests:
        name = tc.get("name", "")
        file_path = tc.get("file_path", "").replace("\\", "/").lower()
        module_name = (tc.get("module_name") or "").lower()
        test_type = tc.get("test_type", "pytest")
        est_duration = float(tc.get("estimated_duration_sec", 2.0))

        score = 10.0  # Base sanity score
        reasons: List[str] = []

        # 1. Direct file/stem match
        test_imports = " ".join(dep_graph.get(file_path, []))
        matched_stems = [s for s in changed_stems if s in file_path or s in name.lower() or s in test_imports]
        if matched_stems:
            score += 40.0
            reasons.append(f"Directly references or imports changed component(s): {', '.join(sorted(matched_stems))}")

        # 2. Module overlap
        if module_name and module_name in affected_modules:
            score += 20.0
            reasons.append(f"Targets affected module '{module_name}'")

        # 3. API contract impact
        if api_change_files and (test_type in {"api", "integration"} or "api" in file_path or "route" in name.lower()):
            score += 18.0
            reasons.append("Covers API/integration behavior while API routes are in the impacted change set")

        # 4. Reverse dependency impact
        if file_path in reverse_impacted:
            score += 15.0
            reasons.append("Test file itself is in the reverse dependency impact graph")

        # 5. Historical failure signal
        hist = historical_stats.get(name, {})
        failures = int(hist.get("failures", 0))
        runs = int(hist.get("runs", 0))
        if runs > 0 and failures > 0:
            fail_rate = failures / runs
            hist_boost = min(25.0, round(fail_rate * 30.0, 1))
            score += hist_boost
            reasons.append(f"Historical failure rate {failures}/{runs} ({round(fail_rate * 100)}%) adds +{hist_boost} risk weight")

        if not reasons:
            reasons.append("Baseline regression smoke check")

        risk_score = min(100, int(round(score)))
        if risk_score >= 70:
            priority = "critical"
        elif risk_score >= 45:
            priority = "high"
        elif risk_score >= 25:
            priority = "medium"
        else:
            priority = "low"

        recommendations.append({
            "test_case_id": tc.get("id"),
            "name": name,
            "file_path": tc.get("file_path"),
            "test_type": test_type,
            "priority": priority,
            "risk_score": risk_score,
            "estimated_duration_sec": est_duration,
            "reasons": reasons,
        })

    recommendations.sort(key=lambda r: r["risk_score"], reverse=True)
    return {
        "ranking_mode": ranking_mode,
        "ml_training_status": (
            f"Historical weighting active ({total_historical_executions} historical executions)."
            if has_sufficient_ml_data
            else f"Deterministic weighted rules active (need >= 30 historical executions for ML ranking; currently {total_historical_executions})."
        ),
        "recommended_tests": recommendations,
        "total_estimated_duration_sec": round(sum(r["estimated_duration_sec"] for r in recommendations), 2),
    }
