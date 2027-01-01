"""Consented call transcript analysis & adapter contracts for Whisper / deepfake audio."""
from __future__ import annotations

from typing import Any
from risk_v2 import assess_hybrid_risk


def analyze_call_transcript(transcript: str, consent_granted: bool = False) -> dict[str, Any]:
    """Analyze a user-submitted call transcript ONLY with explicit consent."""
    if not consent_granted:
        raise PermissionError("Explicit user consent is required before analyzing call transcripts.")
    res = assess_hybrid_risk({
        "amount": 0,
        "user_median_amount": 1000,
        "message": transcript,
        "transaction_type": "PAY",
    })
    return {
        "consent_verified": True,
        "matched_intents": res["matched_intents"],
        "risk_level": res["risk_level"],
        "recommended_action": res["recommended_action"],
        "guidance": res["guidance"],
        "whisper_status": "adapter_ready_requires_model_weights",
        "deepfake_status": "adapter_ready_requires_audio_model_weights",
    }

