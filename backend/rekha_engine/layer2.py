"""Layer 2: Multi-Day Sequence Engine & Dual-Layer Risk Fusion."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Literal

from .config import PLANNED_MIN_ADVANCE_HOURS, WINDOW_HOURS
from .layer1 import RiskLevel, recommended_action_for_band, score_to_band

SequenceEventType = Literal[
    "FD_LIQUIDATION",
    "NEW_BENEFICIARY",
    "LIMIT_INCREASE",
    "SAFETY_RULE_DISABLED",
    "SMALL_TRANSFERS",
    "LARGE_FIRST_TRANSFER",
]

EVENT_WEIGHTS: dict[SequenceEventType, int] = {
    "FD_LIQUIDATION": 10,
    "NEW_BENEFICIARY": 15,
    "LIMIT_INCREASE": 20,
    "SAFETY_RULE_DISABLED": 20,
    "SMALL_TRANSFERS": 15,
    "LARGE_FIRST_TRANSFER": 25,
}


@dataclass
class SequenceEvent:
    event_type: SequenceEventType
    hours_ago: float = 0.0  # strictly < 72h: 0 <= hours_ago < 72


@dataclass
class Layer2Request:
    events: list[SequenceEvent]
    is_declared_planned: bool = False
    declared_hours_in_advance: float = 24.0


@dataclass
class Layer2Result:
    layer: int = 2
    risk_level: RiskLevel = "LOW"
    risk_score: int = 0
    triggered_events: list[str] = field(default_factory=list)
    triggered_conditions: list[str] = field(default_factory=list)
    explanation: str = ""
    recommended_action: str = "ALLOW"
    guardian_alert: bool = False
    latency_ms: float = 0.0


def assess_layer2(req: Layer2Request) -> Layer2Result:
    """Score multi-day sequence events strictly within < 72h window."""
    start = time.perf_counter()

    # Window: only events with now - event_time < 72h (strictly less)
    window_events = [e for e in req.events if 0 <= e.hours_ago < WINDOW_HOURS]
    unique_types: list[SequenceEventType] = []
    for e in window_events:
        if e.event_type not in unique_types:
            unique_types.append(e.event_type)

    score = sum(EVENT_WEIGHTS[et] for et in unique_types)
    conditions: list[str] = []

    # Bonus: +10 for 3 event types, +20 for 4 or more
    if len(unique_types) >= 4:
        score += 20
        conditions.append("4+ event types in <72h (+20)")
    elif len(unique_types) == 3:
        score += 10
        conditions.append("3 event types in <72h (+10)")

    # Tamper floor: LIMIT_INCREASE and SAFETY_RULE_DISABLED both present -> at least 60
    tamper_floor_applies = (
        "LIMIT_INCREASE" in unique_types and "SAFETY_RULE_DISABLED" in unique_types
    )
    if tamper_floor_applies:
        if score < 60:
            score = 60
        conditions.append("TAMPER_FLOOR: LIMIT_INCREASE + SAFETY_RULE_DISABLED (min 60)")

    # Planned payment: x0.4 only if declared >= 24h in advance, and NEVER when tamper floor applies
    if (
        req.is_declared_planned
        and req.declared_hours_in_advance >= PLANNED_MIN_ADVANCE_HOURS
        and not tamper_floor_applies
    ):
        score = round(score * 0.4)
        conditions.append("PLANNED_PAYMENT_DISCOUNT (x0.4)")

    score = min(score, 100)
    band = score_to_band(score)
    action = recommended_action_for_band(band)

    # Contextual Sequence Rule (REKHA 2.2): FD_LIQUIDATION + NEW_BENEFICIARY + LIMIT_INCREASE in <72h
    contextual_slow_prep = (
        "FD_LIQUIDATION" in unique_types
        and "NEW_BENEFICIARY" in unique_types
        and "LIMIT_INCREASE" in unique_types
        and not req.is_declared_planned
    )
    if contextual_slow_prep and score < 60:
        action = "INDEPENDENT_VERIFICATION"
        conditions.append(
            "CONTEXTUAL_SEQUENCE: FD_LIQUIDATION + NEW_BENEFICIARY + LIMIT_INCREASE (independent verification)"
        )

    if band in ("HIGH", "CRITICAL"):
        explanation = (
            f"Potential coercion sequence detected across {len(unique_types)} event types "
            f"within 72 hours ({', '.join(unique_types)})."
        )
    elif unique_types:
        explanation = f"Observed {len(unique_types)} sequence event(s) in 72h window."
    else:
        explanation = "No sequence risk events in the 72h window."

    latency_ms = round((time.perf_counter() - start) * 1000, 3)

    return Layer2Result(
        layer=2,
        risk_level=band,
        risk_score=score,
        triggered_events=list(unique_types),
        triggered_conditions=conditions,
        explanation=explanation,
        recommended_action=action,
        guardian_alert=band in ("HIGH", "CRITICAL"),
        latency_ms=latency_ms,
    )


def fuse_layers(l1_score: int, l2_score: int) -> tuple[int, RiskLevel, str]:
    """final = max(L1, L2) + 10 if both >= 30, cap 100."""
    final = max(l1_score, l2_score)
    if l1_score >= 30 and l2_score >= 30:
        final += 10
    final = min(final, 100)
    band = score_to_band(final)
    return final, band, recommended_action_for_band(band)
