import pytest
from fastapi.testclient import TestClient

import main
from rekha_engine.assessment_architecture import (
    AssessmentMonitor,
    build_assessment_envelope,
    model_readiness,
    normalize_evidence,
)


PAYSIM_FEATURES = {
    "step", "type_code", "amount", "oldbalanceOrg", "newbalanceOrig", "oldbalanceDest",
    "newbalanceDest", "orig_balance_delta", "dest_balance_delta", "orig_drained", "is_high_risk_type",
}
PASSING_VALIDATION = {
    "status": "validated",
    "dataset_provenance_verified": True,
    "independent_label_quality_verified": True,
    "feature_compatibility_verified": True,
    "prepayment_availability_verified": True,
    "held_out_evaluation_verified": True,
    "false_positive_negative_reviewed": True,
    "cpu_inference_stable": True,
    "artifact_integrity_verified": True,
    "privacy_review_passed": True,
    "calibration_status": "not_applicable_documented",
}


@pytest.mark.parametrize(
    ("kwargs", "expected"),
    [
        ({"enabled": False, "transaction_domain": "upi_payment"}, "disabled"),
        ({"enabled": True, "transaction_domain": "upi_payment", "available_features": PAYSIM_FEATURES,
          "artifact_available": True, "manifest_verified": True}, "incompatible"),
        ({"enabled": True, "transaction_domain": "paysim_synthetic_mobile_money", "available_features": {"amount"}},
          "insufficient_input"),
        ({"enabled": True, "transaction_domain": "paysim_synthetic_mobile_money", "available_features": PAYSIM_FEATURES},
          "unavailable"),
        ({"enabled": True, "transaction_domain": "paysim_synthetic_mobile_money", "available_features": PAYSIM_FEATURES,
          "artifact_available": True, "manifest_verified": True, "inference_failed": True}, "inference_failure"),
        ({"enabled": True, "transaction_domain": "paysim_synthetic_mobile_money", "available_features": PAYSIM_FEATURES,
          "artifact_available": True, "manifest_verified": True}, "incompatible"),
        ({"enabled": True, "transaction_domain": "paysim_synthetic_mobile_money", "available_features": PAYSIM_FEATURES,
          "artifact_available": True, "manifest_verified": False}, "incompatible"),
    ],
)
def test_model_compatibility_gate_has_explicit_states_and_never_makes_a_prediction(kwargs, expected):
    status = model_readiness(**kwargs)
    assert status["state"] == expected
    assert status["prediction"] is None
    if expected == "incompatible" and kwargs.get("transaction_domain") == "upi_payment":
        assert "does not support" in status["reason"]
    if expected == "incompatible" and kwargs.get("manifest_verified") is False:
        assert "not been verified" in status["reason"]
    if expected == "insufficient_input":
        assert "step" in status["missing_inputs"]
    if expected == "incompatible" and kwargs.get("artifact_available"):
        assert status["application_allowed"] is False
        assert status["validation_status"] == "unvalidated"


def test_model_requires_every_validation_gate_in_addition_to_artifact_and_schema():
    common = {"enabled": True, "transaction_domain": "paysim_synthetic_mobile_money",
              "available_features": PAYSIM_FEATURES, "artifact_available": True, "manifest_verified": True}
    status = model_readiness(**common, validation_report=PASSING_VALIDATION)
    assert status["state"] == "ready_compatible"
    assert status["application_allowed"] is True
    assert status["validation_status"] == "validated"
    assert status["prediction"] is None

    incomplete = {**PASSING_VALIDATION, "privacy_review_passed": False}
    status = model_readiness(**common, validation_report=incomplete)
    assert status["state"] == "incompatible"
    assert status["validation_status"] == "pending"
    assert "privacy_review_passed" in status["validation_missing_gates"]
    assert status["application_allowed"] is False


@pytest.mark.parametrize("rejected_status", ["experimental", "rejected"])
def test_rejected_model_never_passes_validation_gate(rejected_status):
    status = model_readiness(
        enabled=True, transaction_domain="paysim_synthetic_mobile_money", available_features=PAYSIM_FEATURES,
        artifact_available=True, manifest_verified=True,
        validation_report={**PASSING_VALIDATION, "status": rejected_status},
    )
    assert status["state"] == "incompatible"
    assert status["validation_status"] == rejected_status
    assert status["application_allowed"] is False
    assert status["prediction"] is None


def test_evidence_is_minimized_and_only_stable_observation_ids_are_deduplicated():
    evidence = [
        {"code": "ACTIVE_CALL", "source": "user_report", "observation_id": "event-a",
         "observed_at": "2027-01-02T03:04:05+05:30", "meaning": "Customer reported a call",
         "payee_upi_id": "private@example", "message": "secret message"},
        {"code": "ACTIVE_CALL", "source": "user_report", "observation_id": "event-a",
         "observed_at": "2027-01-02T03:04:05+05:30"},
        {"code": "ACTIVE_CALL", "source": "user_report", "meaning": "Another report"},
    ]
    normalized, quality = normalize_evidence(evidence)
    assert quality == {"input_count": 3, "included_count": 2, "deduplicated_count": 1,
                       "timestamped_count": 1, "timestamp_unavailable_count": 1}
    assert normalized[0]["observed_at"] == "2027-01-01T21:34:05+00:00"
    assert normalized[0]["timestamp_status"] == "available"
    assert normalized[0]["verification"] == "unverified_user_input"
    assert all("private@example" not in str(item) and "secret message" not in str(item) for item in normalized)


def test_timestamp_without_timezone_is_not_silently_assigned_one():
    normalized, quality = normalize_evidence([{"code": "EVENT", "source": "simulated_bank_feed",
                                               "observed_at": "2027-01-02T03:04:05"}])
    assert normalized[0]["observed_at"] is None
    assert normalized[0]["timestamp_status"] == "timezone_missing"
    assert quality["timestamp_unavailable_count"] == 1


def test_envelope_binds_exact_amount_marks_unavailable_context_and_keeps_model_output_empty():
    report = build_assessment_envelope(
        assessment_id="fictional-review-1", transaction_domain="upi_payment", amount_minor=1250,
        transaction_type="PAY", profile={"status": "outdated", "limitations": ["Profile is old."],
            "recipient_history": {"status": "unavailable"}}, temporal_available=False,
        scam_inputs=[], evidence=[{"code": "UNUSUAL_AMOUNT", "source": "statement_profile"}],
        hybrid_enabled=True, model_enabled=True,
        available_model_features={"amount_minor", "transaction_type", "recipient_identifier"},
    )
    assert report["schema_version"] == "phase4-assessment-v1"
    assert report["payment"]["amount_minor"] == 1250
    assert report["components"][1]["state"] == "outdated"
    assert report["components"][2]["state"] == "unavailable"
    assert report["components"][3]["state"] == "unavailable"
    assert report["model"]["state"] == "incompatible"
    assert report["model"]["prediction"] is None
    assert report["model"]["application_allowed"] is False
    assert report["model"]["validation_status"] == "unvalidated"
    assert any(component["name"] == "optional_model" and component["state"] == "incompatible"
               for component in report["components"])
    assert report["evidence"][0]["verification"] == "historical_observation"
    assert report["score_interpretation"] == "existing_rule_score_is_not_a_calibrated_probability"
    with pytest.raises(ValueError):
        build_assessment_envelope(
            assessment_id="bad", transaction_domain="upi_payment", amount_minor=0, transaction_type="PAY",
            profile=None, temporal_available=False, scam_inputs=[], evidence=[], hybrid_enabled=True,
            model_enabled=False,
        )


def test_monitor_is_bounded_aggregate_only_and_reports_local_assembly_latency():
    monitor = AssessmentMonitor(sample_limit=2)
    components = [{"name": "model", "state": "disabled"}]
    for value in (2.0, 4.0, 1000.0):
        monitor.record(components, value)
    summary = monitor.snapshot()
    assert summary["assessment_count"] == 3
    assert summary["component_state_counts"] == {"model:disabled": 3}
    assert summary["assembly_latency_sample_count"] == 2
    assert summary["assembly_latency_median_ms"] == 502.0
    assert summary["contains_customer_or_payment_identifiers"] is False


def set_phase4_flags(monkeypatch, *, hybrid=True, model=True):
    monkeypatch.setenv("REKHA_V2_ENABLED", "true")
    monkeypatch.setenv("REKHA_V2_HYBRID_ASSESSMENT", str(hybrid).lower())
    monkeypatch.setenv("REKHA_V2_MODEL_INFERENCE", str(model).lower())


def test_model_flag_requires_hybrid_master_flag(monkeypatch):
    from rekha_engine.v2_flags import V2Flags

    monkeypatch.setenv("REKHA_V2_ENABLED", "true")
    monkeypatch.setenv("REKHA_V2_MODEL_INFERENCE", "true")
    assert not V2Flags.from_env().model_inference
    monkeypatch.setenv("REKHA_V2_HYBRID_ASSESSMENT", "true")
    assert V2Flags.from_env().model_inference


def test_disabled_phase4_flag_preserves_phase3c_response_shape(monkeypatch):
    set_phase4_flags(monkeypatch, hybrid=False, model=True)
    with TestClient(main.app, client=("127.0.0.1", 54221)) as client:
        response = client.post("/api/checks", json={
            "transaction_type": "PAY", "payee_upi_id": "merchant@demo", "amount": 500,
            "is_new_beneficiary": False,
        })
    assert response.status_code == 200
    body = response.json()
    assert body["risk_score"] == 0
    assert "hybrid_assessment" not in body["assessment_context"]


def test_phase4_response_reports_upi_model_incompatibility_without_changing_rules(monkeypatch):
    set_phase4_flags(monkeypatch)
    with TestClient(main.app, client=("127.0.0.1", 54222)) as client:
        response = client.post("/api/checks", json={
            "transaction_type": "PAY", "payee_upi_id": "merchant@demo", "amount": 500,
            "is_new_beneficiary": False,
        })
    assert response.status_code == 200
    body = response.json()
    hybrid = body["assessment_context"]["hybrid_assessment"]
    assert body["risk_score"] == 0
    assert hybrid["assessment_id"] == body["check_id"]
    assert hybrid["payment"]["amount_minor"] == 50_000
    assert hybrid["model"]["state"] == "incompatible"
    assert hybrid["model"]["prediction"] is None
    assert any(component["name"] == "temporal_context" and component["state"] == "unavailable"
               for component in hybrid["components"])


def test_phase4_lakshman_envelope_uses_review_id_and_current_amount(monkeypatch):
    set_phase4_flags(monkeypatch)
    monkeypatch.setattr(main, "DEMO_MODE", True)
    with TestClient(main.app, client=("127.0.0.1", 54223)) as client:
        session = client.post("/api/lakshman/sessions").json()["session"]
        response = client.post("/api/lakshman/transfers", headers={"X-Lakshman-Session": session},
                               json={"beneficiary_id": "existing", "amount_minor": 12_500})
    assert response.status_code == 200
    review = response.json()
    report = review["result"]["assessment_context"]["hybrid_assessment"]
    assert report["assessment_id"] == review["review_id"]
    assert report["payment"]["amount_minor"] == 12_500
    assert report["model"]["state"] == "incompatible"
    assert report["model"]["prediction"] is None
