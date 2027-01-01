"""REKHA 2.9 — Risk Calibration & Drift Monitoring Infrastructure.

Ready to evaluate real-world labelled UPI feedback once available.
Do NOT treat synthetic or PaySim results as production UPI performance.
"""
from __future__ import annotations

import math
from typing import Any


def compute_calibration_report(y_true: list[int], y_prob: list[float], bins: int = 10) -> dict[str, Any]:
    """Compute Brier score, expected calibration error (ECE), and per-bin stats."""
    if not y_true or len(y_true) != len(y_prob):
        return {"available": False, "reason": "Empty or mismatched label/probability arrays."}
    n = len(y_true)
    brier = sum((p - y) ** 2 for y, p in zip(y_true, y_prob)) / n

    ece = 0.0
    bin_stats: list[dict[str, Any]] = []
    for i in range(bins):
        lo, hi = i / bins, (i + 1) / bins
        bucket = [(y, p) for y, p in zip(y_true, y_prob) if (lo <= p < hi) or (i == bins - 1 and p == hi)]
        if not bucket:
            continue
        avg_p = sum(p for _, p in bucket) / len(bucket)
        avg_y = sum(y for y, _ in bucket) / len(bucket)
        ece += (len(bucket) / n) * abs(avg_p - avg_y)
        bin_stats.append({"range": f"{lo:.1f}-{hi:.1f}", "count": len(bucket), "avg_prob": round(avg_p, 4), "actual_rate": round(avg_y, 4)})

    return {
        "available": True,
        "sample_count": n,
        "brier_score": round(brier, 4),
        "ece": round(ece, 4),
        "bins": bin_stats,
        "note": "Requires real labelled UPI feedback for production calibration claims.",
    }


def compute_psi(expected: list[float], actual: list[float], bins: int = 10) -> dict[str, Any]:
    """Population Stability Index (PSI) for feature or score drift detection."""
    if not expected or not actual:
        return {"available": False, "reason": "Expected and actual distributions are required."}
    lo, hi = min(min(expected), min(actual)), max(max(expected), max(actual))
    if lo == hi:
        return {"available": True, "psi": 0.0, "drift_level": "NONE"}

    width = (hi - lo) / bins
    eps = 1e-6

    def _hist(vals: list[float]) -> list[float]:
        counts = [0] * bins
        for v in vals:
            idx = min(bins - 1, int((v - lo) / width))
            counts[idx] += 1
        return [max(c / len(vals), eps) for c in counts]

    e_pct, a_pct = _hist(expected), _hist(actual)
    psi = sum((a - e) * math.log(a / e) for e, a in zip(e_pct, a_pct))
    level = "HIGH" if psi >= 0.25 else "MODERATE" if psi >= 0.1 else "NONE"
    return {
        "available": True,
        "psi": round(psi, 4),
        "drift_level": level,
        "retraining_recommended": level == "HIGH",
    }

