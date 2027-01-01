"""REKHA Unified Intelligence Engine.

Aggregates independent signal providers (ML, Call Intelligence, Neo4j Graph,
Banking/PSP, and Telecom SIM-swap) without treating any single unverified
model score as proof of fraud. Critical interventions always require human
approval via the Guardian workflow.
"""
from __future__ import annotations

from typing import Any


def _clamp01(value: float | None) -> float | None:
    if value is None:
        return None
    return max(0.0, min(1.0, float(value)))


def aggregate_intelligence(payload: dict[str, Any]) -> dict[str, Any]:
    """Consolidate signals from ML, call intelligence, graph, and telecom rails."""
    tx_id = str(payload.get("transaction_id") or "TXN_UNKNOWN")
    ml_prob = _clamp01(payload.get("ml_fraud_probability"))
    deepfake_prob = _clamp01(payload.get("call_deepfake_probability"))
    call_intents = list(payload.get("call_scam_intents") or [])
    sim_swap = payload.get("sim_swap_detected")
    graph_risk = str(payload.get("graph_risk") or "UNKNOWN").upper()
    distinct_reporters = int(payload.get("distinct_reporters") or 0)

    score = 0
    explanations: list[str] = []
    available_signals: dict[str, Any] = {}

    if ml_prob is not None:
        available_signals["ml_fraud_probability"] = round(ml_prob, 4)
        if ml_prob >= 0.85:
            score += 40
            explanations.append(f"ML model reported high fraud probability ({ml_prob:.0%}).")
        elif ml_prob >= 0.55:
            score += 22
            explanations.append(f"ML model reported elevated fraud probability ({ml_prob:.0%}).")

    if deepfake_prob is not None:
        available_signals["call_deepfake_probability"] = round(deepfake_prob, 4)
        if deepfake_prob >= 0.75:
            # Never treat a deepfake score alone as proof of fraud (capped contribution).
            score += 20
            explanations.append(
                f"Voice authenticity check flagged potential synthetic speech ({deepfake_prob:.0%}); treated as one signal, not proof."
            )

    if call_intents:
        available_signals["call_scam_intents"] = call_intents
        if any(i in {"OTP_OR_PIN_REQUEST", "DIGITAL_ARREST"} for i in call_intents):
            score += 35
            explanations.append(f"Call transcript matched critical scam pattern(s): {', '.join(call_intents)}.")
        else:
            score += 20
            explanations.append(f"Call transcript matched suspicious pattern(s): {', '.join(call_intents)}.")

    if sim_swap is not None:
        available_signals["sim_swap_detected"] = bool(sim_swap)
        if sim_swap:
            score += 25
            explanations.append("Telecom signal indicates a recent SIM swap.")

    if graph_risk in {"HIGH", "MEDIUM", "LOW"} or distinct_reporters > 0:
        available_signals["graph_risk"] = graph_risk
        if graph_risk == "HIGH" or distinct_reporters >= 2:
            score += 25
            explanations.append(
                f"Graph intelligence flagged connected risk (graph_risk={graph_risk}, distinct_reporters={distinct_reporters})."
            )
        elif graph_risk == "MEDIUM":
            score += 12
            explanations.append("Graph intelligence reported moderate relationship risk.")

    score = min(100, score)

    if score >= 75:
        final_risk = "CRITICAL"
        recommended_action = "INITIATE_INVESTIGATION"
        human_approval_required = True
    elif score >= 45:
        final_risk = "HIGH"
        recommended_action = "HOLD_FOR_REVIEW"
        human_approval_required = True
    elif score >= 20:
        final_risk = "MEDIUM"
        recommended_action = "WARN_USER"
        human_approval_required = False
    else:
        final_risk = "LOW"
        recommended_action = "ALLOW"
        human_approval_required = False

    return {
        "transaction_id": tx_id,
        "risk_score": score,
        "final_risk": final_risk,
        "recommended_action": recommended_action,
        "human_approval_required": human_approval_required,
        "signals": available_signals,
        "explanations": explanations,
        "missing_signals_tolerated": True,
    }

