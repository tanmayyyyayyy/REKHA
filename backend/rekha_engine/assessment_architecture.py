"""Versioned, privacy-minimal contracts for Phase 4 hybrid assessments.

This module composes provenance and availability metadata only. It does not
score payments, load model artifacts, infer missing features, or call a model.
"""

from __future__ import annotations

from collections import Counter, deque
from datetime import datetime, timezone
import math
from statistics import median
from threading import Lock
from time import perf_counter
from typing import Any, Iterable

ASSESSMENT_SCHEMA_VERSION = "phase4-assessment-v1"
COMPONENT_VERSIONS = {
    "current_payment": "payment-input-v1",
    "personal_financial_context": "profile-schema-1.1",
    "recipient_history": "profile-schema-1.1",
    "temporal_context": "layer2-72h-v1",
    "scam_evidence": "local-evidence-v1",
    "defensive_rules": "layer1-layer2-v1",
}

# Audited from the remote PaySim XGBoost pipeline. It describes a model
# contract, not an assertion that this branch has or should load that artifact.
PAYSIM_XGB_CONTRACT = {
    "model_version": "paysim_xgb_v1",
    "artifact_format": "xgboost-json",
    "feature_schema_version": "paysim-11-v1",
    "training_domain": "paysim_synthetic_mobile_money",
    "supported_domains": ["paysim_synthetic_mobile_money"],
    "required_features": [
        "step", "type_code", "amount", "oldbalanceOrg", "newbalanceOrig",
        "oldbalanceDest", "newbalanceDest", "orig_balance_delta",
        "dest_balance_delta", "orig_drained", "is_high_risk_type",
    ],
    "preprocessing": "backend/ml_pipeline/train_xgboost_paysim.py:engineer_features",
    "output_semantics": "PaySim-trained binary classifier output; not validated as an Indian UPI fraud probability.",
}

MODEL_STATES = {
    "ready_compatible", "unavailable", "incompatible", "insufficient_input",
    "inference_failure", "disabled",
}

VALIDATION_GATES = (
    "dataset_provenance_verified",
    "independent_label_quality_verified",
    "feature_compatibility_verified",
    "prepayment_availability_verified",
    "held_out_evaluation_verified",
    "false_positive_negative_reviewed",
    "cpu_inference_stable",
    "artifact_integrity_verified",
    "privacy_review_passed",
)


def _validation_status(report: dict[str, Any] | None) -> tuple[str, list[str]]:
    """Fail closed: an artifact is never sufficient to validate a model."""
    if not isinstance(report, dict):
        return "unvalidated", list(VALIDATION_GATES) + ["calibration_status"]
    if report.get("status") in {"experimental", "rejected"}:
        return str(report["status"]), []
    missing = [gate for gate in VALIDATION_GATES if report.get(gate) is not True]
    calibration = report.get("calibration_status")
    if calibration not in {"calibrated", "not_applicable_documented"}:
        missing.append("calibration_status")
    if report.get("status") != "validated":
        missing.append("status")
    return ("validated", []) if not missing else ("pending", missing)


def model_readiness(
    *,
    enabled: bool,
    transaction_domain: str,
    available_features: Iterable[str] = (),
    artifact_available: bool = False,
    manifest_verified: bool = False,
    inference_failed: bool = False,
    validation_report: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Return model readiness only. Never loads or executes the artifact."""
    required = set(PAYSIM_XGB_CONTRACT["required_features"])
    supplied = set(available_features)
    missing = sorted(required - supplied)
    validation_status, validation_missing = _validation_status(validation_report)
    if not enabled:
        state = "disabled"
        reason = "Optional model inference is disabled; no model output was used."
    elif inference_failed:
        state = "inference_failure"
        reason = "The model adapter reported a failure; no model output was used."
    elif transaction_domain not in PAYSIM_XGB_CONTRACT["supported_domains"]:
        state = "incompatible"
        reason = "The available PaySim contract does not support this payment domain."
    elif missing:
        state = "insufficient_input"
        reason = "One or more training-time features are unavailable; no values were invented."
    elif not artifact_available:
        state = "unavailable"
        reason = "No validated model artifact is installed in this integration branch."
    elif not manifest_verified:
        state = "incompatible"
        reason = "Artifact metadata and preprocessing compatibility have not been verified."
    elif validation_status != "validated":
        state = "incompatible"
        reason = ("Model validation was rejected; experimental results cannot be used for payment assessment."
                  if validation_status == "rejected" else
                  "No model passed the required validation gates; no model output was used.")
    else:
        state = "ready_compatible"
        reason = "Artifact, feature contract, preprocessing, transaction domain, and validation gates passed."
    return {
        "state": state,
        "model_version": PAYSIM_XGB_CONTRACT["model_version"],
        "feature_schema_version": PAYSIM_XGB_CONTRACT["feature_schema_version"],
        "artifact_format": PAYSIM_XGB_CONTRACT["artifact_format"],
        "training_domain": PAYSIM_XGB_CONTRACT["training_domain"],
        "required_inputs": list(PAYSIM_XGB_CONTRACT["required_features"]),
        "missing_inputs": missing,
        "reason": reason,
        "output_semantics": PAYSIM_XGB_CONTRACT["output_semantics"],
        "availability": "available" if artifact_available else "unavailable",
        "compatibility_status": "compatible" if state == "ready_compatible" else "incompatible",
        "validation_status": validation_status,
        "validation_missing_gates": validation_missing,
        "application_allowed": state == "ready_compatible",
        "prediction": None,
    }


def _utc_timestamp(value: Any) -> tuple[str | None, str]:
    if value is None:
        return None, "not_provided"
    if not isinstance(value, str):
        return None, "invalid"
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            return None, "timezone_missing"
        return parsed.astimezone(timezone.utc).isoformat(), "available"
    except ValueError:
        return None, "invalid"


def _verification_from_source(source: str) -> str:
    normalized = source.casefold()
    if any(part in normalized for part in ("synthetic", "sandbox", "simulated")):
        return "simulated"
    if "profile" in normalized or "statement" in normalized:
        return "historical_observation"
    if any(part in normalized for part in ("submitted", "user_report", "message")):
        return "unverified_user_input"
    if "community" in normalized:
        return "unverified_community_input"
    return "rule_derived"


def normalize_evidence(items: Iterable[dict[str, Any]]) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Strip private/raw fields and dedupe only when a stable observation id exists."""
    normalized: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    duplicate_count = 0
    raw_count = 0
    for item in items:
        if not isinstance(item, dict):
            continue
        code = str(item.get("code") or "UNKNOWN")[:80]
        source = str(item.get("source") or "unspecified")[:80]
        raw_count += 1
        observation_id = item.get("observation_id")
        if isinstance(observation_id, str) and observation_id:
            key = (source, observation_id[:128])
            if key in seen:
                duplicate_count += 1
                continue
            seen.add(key)
        observed_at, timestamp_status = _utc_timestamp(item.get("observed_at"))
        age_hours = item.get("age_hours")
        if not isinstance(age_hours, (int, float)) or not math.isfinite(float(age_hours)) or age_hours < 0:
            age_hours = None
        # Do not copy arbitrary source text, payee ids, narration, or model inputs.
        normalized.append({
            "code": code,
            "source": source,
            "verification": _verification_from_source(source),
            "observed_at": observed_at,
            "timestamp_status": timestamp_status,
            "age_hours": float(age_hours) if age_hours is not None else None,
            "relevance": "historical_comparison" if "profile" in source.casefold() or "statement" in source.casefold()
            else "current_payment_context",
            "meaning": str(item.get("what") or item.get("meaning") or code)[:240],
        })
    return normalized, {
        "input_count": raw_count,
        "included_count": len(normalized),
        "deduplicated_count": duplicate_count,
        "timestamped_count": sum(item["observed_at"] is not None for item in normalized),
        "timestamp_unavailable_count": sum(item["observed_at"] is None for item in normalized),
    }


def _component(name: str, state: str, *, available: Iterable[str] = (),
               missing: Iterable[str] = (), reason: str = "") -> dict[str, Any]:
    return {
        "name": name,
        "state": state,
        "version": COMPONENT_VERSIONS.get(name, "phase4-v1"),
        "available_fields": list(available),
        "missing_fields": list(missing),
        "reason": reason,
    }


def build_assessment_envelope(
    *,
    assessment_id: str,
    transaction_domain: str,
    amount_minor: int,
    transaction_type: str,
    profile: dict[str, Any] | None,
    temporal_available: bool,
    scam_inputs: Iterable[str],
    evidence: Iterable[dict[str, Any]],
    hybrid_enabled: bool,
    model_enabled: bool,
    available_model_features: Iterable[str] = (),
    model_artifact_available: bool = False,
    model_manifest_verified: bool = False,
    model_validation_report: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Compose explainability/provenance metadata; leave scores untouched."""
    started = perf_counter()
    if amount_minor <= 0:
        raise ValueError("Assessment envelope requires a positive amount in minor units")
    profile = profile or {"status": "unavailable"}
    profile_status = profile.get("status", "unavailable")
    profile_state = {
        "available": "available", "outdated": "outdated", "limited": "insufficient_data",
        "disabled": "disabled", "signed_out": "unavailable", "local_only": "unavailable",
    }.get(profile_status, "unavailable")
    profile_fields = []
    if profile.get("used_for_amount_baseline"):
        profile_fields.extend(["outgoing_median", "outgoing_mean", "historical_p95", "coverage"])
    recipient = profile.get("recipient_history") or {"status": "unavailable"}
    recipient_status = recipient.get("status", "unavailable")
    recipient_state = "available" if recipient_status in {"observed", "not_observed"} else "unavailable"
    scam_sources = sorted({str(source)[:80] for source in scam_inputs if source})
    normalized, quality = normalize_evidence(evidence)
    model = model_readiness(
        enabled=model_enabled,
        transaction_domain=transaction_domain,
        available_features=available_model_features,
        artifact_available=model_artifact_available,
        manifest_verified=model_manifest_verified,
        validation_report=model_validation_report,
    )
    components = [
        _component("current_payment", "available", available=["amount_minor", "transaction_type"],
                   missing=["live_bank_authorization", "current_recipient_ownership"],
                   reason="Bound to this assessment request; recipient identity is not independently verified."),
        _component("personal_financial_context", profile_state,
                   available=profile_fields,
                   missing=profile.get("limitations", []),
                   reason=f"Statement profile state: {profile_status}."),
        _component("recipient_history", recipient_state,
                   available=["payment_count", "total_amount", "last_payment_date"] if recipient_status == "observed" else [],
                   missing=[] if recipient_status != "unavailable" else ["exact_owner_scoped_match"],
                   reason=f"Recipient history state: {recipient_status}; familiarity is not a safety claim."),
        _component("temporal_context", "available" if temporal_available else "unavailable",
                   available=["event_type", "relative_age_hours"] if temporal_available else [],
                   missing=["trusted_event_timestamp", "independent_event_verification"],
                   reason="Existing 72-hour rules consume event types and relative ages; timestamps are reported only when supplied."),
        _component("scam_evidence", "available" if scam_sources else "unavailable",
                   available=scam_sources,
                   missing=[] if scam_sources else ["message_or_qr_or_customer_report"],
                   reason="Only evidence submitted to this payment review is included; absence means unavailable, not clear."),
        _component("defensive_rules", "available", available=["layer1", "layer2"],
                   reason="Existing rule score retains its documented heuristic meaning."),
        _component("optional_model", model["state"], available=["validation_status"],
                   missing=model["validation_missing_gates"], reason=model["reason"]),
    ]
    if model["state"] not in MODEL_STATES:
        raise RuntimeError("Invalid optional model status")
    # Keep feature names, paths, and artifact internals in developer tooling;
    # customer-facing assessment responses carry only availability and meaning.
    customer_model_status = {
        "state": model["state"],
        "version": model["model_version"],
        "availability": model["availability"],
        "compatibility_status": model["compatibility_status"],
        "validation_status": model["validation_status"],
        "application_allowed": model["application_allowed"],
        "reason": {
            "disabled": "Optional model assessment is disabled; no model output was used.",
            "incompatible": "No compatible model assessment was used for this payment.",
            "insufficient_input": "Required information was unavailable; no model output was used.",
            "unavailable": "No validated compatible model was available; no model output was used.",
            "inference_failure": "Model assessment failed; no model output was used.",
            "ready_compatible": "A model passed the documented compatibility and validation gates; no prediction was generated by this assessment envelope.",
        }[model["state"]],
        "prediction": None,
    }
    envelope = {
        "schema_version": ASSESSMENT_SCHEMA_VERSION,
        "assessment_id": assessment_id,
        "transaction_domain": transaction_domain,
        "payment": {
            "amount_minor": amount_minor,
            "currency": "INR",
            "transaction_type": transaction_type,
            "recipient_binding": "same_assessment_request",
        },
        "hybrid_enabled": hybrid_enabled,
        "components": components,
        "evidence": normalized,
        "evidence_quality": quality,
        "model": customer_model_status,
        "score_interpretation": "existing_rule_score_is_not_a_calibrated_probability",
    }
    ASSESSMENT_MONITOR.record(components, (perf_counter() - started) * 1000)
    return envelope


class AssessmentMonitor:
    """Bounded aggregate-only in-process metrics; stores no per-payment data."""

    def __init__(self, sample_limit: int = 512) -> None:
        self._lock = Lock()
        self._count = 0
        self._states: Counter[str] = Counter()
        self._latencies: deque[float] = deque(maxlen=sample_limit)

    def record(self, components: Iterable[dict[str, Any]], duration_ms: float) -> None:
        with self._lock:
            self._count += 1
            for component in components:
                self._states[f"{component.get('name', 'unknown')}:{component.get('state', 'unknown')}"] += 1
            if math.isfinite(duration_ms) and duration_ms >= 0:
                self._latencies.append(float(duration_ms))

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            values = sorted(self._latencies)
            p95 = values[max(0, math.ceil(len(values) * 0.95) - 1)] if values else None
            return {
                "assessment_count": self._count,
                "component_state_counts": dict(self._states),
                "assembly_latency_sample_count": len(values),
                "assembly_latency_median_ms": round(median(values), 3) if values else None,
                "assembly_latency_p95_ms": round(p95, 3) if p95 is not None else None,
                "contains_customer_or_payment_identifiers": False,
            }


ASSESSMENT_MONITOR = AssessmentMonitor()
