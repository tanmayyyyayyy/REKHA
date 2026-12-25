"""REKHA 2.0: Financial Behaviour DNA & Counterfactual Fraud Explanation."""

from __future__ import annotations

from dataclasses import dataclass

from .layer2 import EVENT_WEIGHTS, Layer2Request, SequenceEvent, assess_layer2


@dataclass
class BehaviourDNA:
    typical_daily_tx: int = 4
    median_amount: float = 1500.0
    regular_beneficiaries: int = 8
    security_changes_30d: int = 0


def adaptive_threshold(history: list[float]) -> tuple[float, float, float]:
    """Compute rolling median, MAD, and adaptive anomaly threshold (median + 3*1.4826*MAD)."""
    if not history:
        return 1500.0, 500.0, 3000.0
    s = sorted(history)
    n = len(s)
    med = s[n // 2] if n % 2 == 1 else (s[n // 2 - 1] + s[n // 2]) / 2.0
    devs = sorted(abs(x - med) for x in s)
    mad = devs[n // 2] if n % 2 == 1 else (devs[n // 2 - 1] + devs[n // 2]) / 2.0
    thresh = med + 3.0 * max(1.4826 * mad, 500.0)
    return round(med, 2), round(mad, 2), round(thresh, 2)


def counterfactual_explanations(req: Layer2Request) -> list[str]:
    """Compute counterfactuals: how much lower the score would be without each event."""
    base = assess_layer2(req).risk_score
    explanations: list[str] = []
    seen: set[str] = set()
    for ev in req.events:
        if ev.event_type in seen:
            continue
        seen.add(ev.event_type)
        without = [e for e in req.events if e.event_type != ev.event_type]
        new_score = assess_layer2(
            Layer2Request(
                events=without,
                is_declared_planned=req.is_declared_planned,
                declared_hours_in_advance=req.declared_hours_in_advance,
            )
        ).risk_score
        drop = base - new_score
        if drop > 0:
            explanations.append(
                f"If {ev.event_type.lower().replace('_', ' ')} had not occurred, your risk score would be {new_score} instead of {base} (-{drop})."
            )
    return explanations

