from __future__ import annotations

import statistics
from typing import Any, Dict, List


MIN_RUNS_FOR_FLAKY_ANALYSIS = 5


def analyze_test_flakiness(
    test_name: str,
    outcomes: List[str],
    durations: List[float],
) -> Dict[str, Any]:
    """
    Analyzes historical test results to detect flaky behavior.
    Never classifies a test as flaky if total runs < MIN_RUNS_FOR_FLAKY_ANALYSIS.
    """
    total = len(outcomes)
    failures = sum(1 for o in outcomes if o in {"failed", "error"})

    if total < MIN_RUNS_FOR_FLAKY_ANALYSIS:
        return {
            "test_name": test_name,
            "total_runs": total,
            "failure_count": failures,
            "flakiness_score": 0.0,
            "classification": "insufficient_evidence",
            "possible_causes": [
                f"Only {total} historical execution(s) recorded; minimum {MIN_RUNS_FOR_FLAKY_ANALYSIS} runs required before classifying flakiness."
            ],
            "investigation_steps": [
                "Execute the test suite multiple times across isolated runs to collect sufficient statistical evidence."
            ],
        }

    # Count outcome transitions (pass -> fail or fail -> pass)
    transitions = 0
    for idx in range(1, total):
        prev_ok = outcomes[idx - 1] == "passed"
        curr_ok = outcomes[idx] == "passed"
        if prev_ok != curr_ok:
            transitions += 1

    transition_rate = transitions / max(1, total - 1)
    fail_rate = failures / total
    duration_cv = 0.0
    if len(durations) >= 2 and statistics.mean(durations) > 0:
        duration_cv = statistics.pstdev(durations) / statistics.mean(durations)

    if failures == 0:
        classification = "stable"
        score = 0.0
        causes = ["Consistent pass history across all recorded runs."]
        steps = ["No action required."]
    elif failures == total:
        classification = "failing"
        score = 15.0
        causes = ["Deterministic failure on every recorded execution (not intermittent flakiness)."]
        steps = ["Inspect the latest failure traceback and fix the underlying defect or broken assertion."]
    else:
        raw_score = (transition_rate * 65.0) + (min(fail_rate, 1.0 - fail_rate) * 2.0 * 25.0) + min(10.0, duration_cv * 15.0)
        score = round(min(100.0, raw_score), 1)
        classification = "flaky" if score >= 25.0 else "stable"
        causes = [
            f"Intermittent outcome transitions ({transitions} flip(s) across {total} runs).",
            "Potential shared state leakage, timing/async race condition, or external dependency variance.",
        ]
        if duration_cv > 0.4:
            causes.append(f"High execution duration variance (CV={round(duration_cv, 2)}) suggests timeout/resource contention.")
        steps = [
            "Run test in isolation with fresh database/sandbox state.",
            "Check for unseeded randomness, wall-clock assumptions, or async wait timeouts.",
            "Pin container CPU/memory limits and verify deterministic fixture teardown.",
        ]

    return {
        "test_name": test_name,
        "total_runs": total,
        "failure_count": failures,
        "flakiness_score": score,
        "classification": classification,
        "possible_causes": causes,
        "investigation_steps": steps,
    }
