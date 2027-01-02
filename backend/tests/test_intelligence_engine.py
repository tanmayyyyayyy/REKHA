from intelligence_engine import aggregate_intelligence


def test_intelligence_handles_missing_signals():
    res = aggregate_intelligence({"transaction_id": "TXN_EMPTY"})
    assert res["transaction_id"] == "TXN_EMPTY"
    assert res["final_risk"] == "LOW"
    assert res["recommended_action"] == "ALLOW"
    assert res["human_approval_required"] is False
    assert res["missing_signals_tolerated"] is True


def test_deepfake_alone_is_not_critical():
    res = aggregate_intelligence({
        "transaction_id": "TXN_VOICE",
        "call_deepfake_probability": 0.92,
    })
    assert res["final_risk"] == "MEDIUM"
    assert res["human_approval_required"] is False
    assert any("not proof" in e for e in res["explanations"])


def test_multi_signal_escalates_to_critical_with_human_approval():
    res = aggregate_intelligence({
        "transaction_id": "TXN_10291",
        "ml_fraud_probability": 0.94,
        "call_deepfake_probability": 0.87,
        "sim_swap_detected": True,
        "graph_risk": "HIGH",
        "distinct_reporters": 3,
    })
    assert res["final_risk"] == "CRITICAL"
    assert res["recommended_action"] == "INITIATE_INVESTIGATION"
    assert res["human_approval_required"] is True
    assert res["risk_score"] == 100


def test_xgboost_live_predict_with_transaction_shap():
    from ml_pipeline.predict import predict_transaction

    res = predict_transaction({
        "transaction_id": "TXN_PAYSIM_1",
        "step": 400,
        "type": "TRANSFER",
        "amount": 150000,
        "oldbalanceOrg": 150000,
        "newbalanceOrig": 0,
        "oldbalanceDest": 0,
        "newbalanceDest": 0,
    })
    assert res["model_loaded"] is True
    assert 0.0 <= res["fraud_probability"] <= 1.0
    assert len(res["explanations"]) > 0
    assert {"feature", "shap_value", "impact"} <= set(res["explanations"][0].keys())


def test_investigate_workflow_and_monitoring():
    from ml_router import intelligence_investigate, ml_monitoring

    res = intelligence_investigate({
        "transaction_id": "TXN_E2E_1",
        "payee_upi_id": "unknown@upi",
        "step": 400,
        "type": "TRANSFER",
        "amount": 150000,
        "oldbalanceOrg": 150000,
        "newbalanceOrig": 0,
        "oldbalanceDest": 0,
        "newbalanceDest": 0,
    })
    assert "ml_prediction" in res
    assert "graph" in res
    assert "unified_assessment" in res
    assert res["unified_assessment"]["missing_signals_tolerated"] is True

    mon = ml_monitoring()
    assert mon["prediction_count"] >= 1
    assert "risk_distribution" in mon


def test_fraud_ring_detection_and_history():
    from ml_pipeline.neo4j_adapter import FraudGraphAdapter
    from ml_router import graph_rings, intelligence_history

    g = FraudGraphAdapter(uri="")
    g.record_transaction_relation("acct_1", "mule@upi", device_id="dev_x")
    g.record_transaction_relation("acct_2", "mule@upi", device_id="dev_x")
    g.record_transaction_relation("acct_3", "solo@upi", device_id="dev_y")
    rings = g.detect_fraud_rings(min_accounts=2)
    assert any(r["entity"] == "mule@upi" and r["account_count"] == 2 for r in rings["shared_payees"])
    assert any(r["entity"] == "dev_x" and r["account_count"] == 2 for r in rings["shared_devices"])
    assert "shared_payees" in graph_rings()
    assert "items" in intelligence_history()


def test_investigation_persistence_search_and_detail():
    from ml_router import intelligence_history, intelligence_history_detail, intelligence_investigate

    created = intelligence_investigate({
        "transaction_id": "TXN_PERSIST_99",
        "account_id": "acct_persist_1",
        "payee_upi_id": "merchant@upi",
        "step": 400,
        "type": "TRANSFER",
        "amount": 50000,
        "oldbalanceOrg": 50000,
        "newbalanceOrig": 0,
        "oldbalanceDest": 0,
        "newbalanceDest": 0,
    })
    inv_id = created["investigation_id"]
    assert inv_id.startswith("INV_")
    detail = intelligence_history_detail(inv_id)
    assert detail["transaction_id"] == "TXN_PERSIST_99"
    listed = intelligence_history(q="TXN_PERSIST_99", limit=10)
    assert any(item["investigation_id"] == inv_id for item in listed["items"])


def test_multihop_graph_traversal():
    from ml_pipeline.neo4j_adapter import FraudGraphAdapter

    g = FraudGraphAdapter(uri="")
    g.record_transaction_relation("acct_a", "p1@upi", device_id="dev_x")
    g.record_transaction_relation("acct_b", "mule@upi", device_id="dev_x")
    g.record_transaction_relation("acct_c", "mule@upi", device_id="dev_z")
    res = g.discover_connected_accounts("acct_a", max_hops=2)
    ids = {c["account_id"]: c["hops"] for c in res["connected_accounts"]}
    assert ids.get("acct_b") == 1
    assert ids.get("acct_c") == 2


def test_calibration_and_drift_helpers():
    from ml_pipeline.calibration_and_drift import compute_calibration_report, compute_psi

    cal = compute_calibration_report([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9])
    assert cal["available"] is True
    assert 0.0 <= cal["brier_score"] < 0.1

    stable = compute_psi([0.1, 0.2, 0.3, 0.4], [0.1, 0.2, 0.3, 0.4])
    assert stable["drift_level"] == "NONE"

    shifted = compute_psi([0.1, 0.1, 0.2, 0.2], [0.8, 0.9, 0.9, 1.0])
    assert shifted["drift_level"] == "HIGH"
    assert shifted["retraining_recommended"] is True


def test_call_audio_validation_and_unavailable_models(tmp_path):
    from ml_pipeline.call_and_deepfake import (
        analyze_call_audio,
        detect_deepfake_audio,
        transcribe_audio,
        validate_audio_file,
    )

    assert validate_audio_file(str(tmp_path / "missing.wav"))["valid"] is False
    bad = tmp_path / "bad.txt"
    bad.write_text("not audio")
    assert validate_audio_file(str(bad))["valid"] is False

    wav = tmp_path / "sample.wav"
    wav.write_bytes(b"RIFF\x00\x00\x00\x00WAVEfmt ")
    assert validate_audio_file(str(wav))["valid"] is True
    assert transcribe_audio(str(wav), consent_granted=True)["status"] == "unavailable"
    assert detect_deepfake_audio(str(wav), consent_granted=True)["status"] == "unavailable"

    res = analyze_call_audio(str(wav), consent_granted=True, transaction_id="TXN_AUDIO_1")
    assert res["status"] == "ok"
    assert res["unified_assessment"]["final_risk"] == "LOW"
    assert res["unified_assessment"]["human_approval_required"] is False


def test_bank_provider_registry_explicit_sandbox_status():
    from ml_pipeline.bank_rails_adapter import ProviderRegistry

    reg = ProviderRegistry()
    assert reg.status()["mode"] == "sandbox_only"
    assert reg.status()["psp_adapter"] == "SandboxPspPaymentAdapter"
    hold = reg.bank.place_hold("TXN_1", "Guardian review")
    assert hold["enforced_by_bank"] is False
    psp = reg.psp.verify_payment_status("UPI_REF_1")
    assert psp["status"] == "unavailable"
    assert psp["verified"] is None
    sim = reg.telecom.check_recent_sim_swap("hash_abc")
    assert sim["status"] == "unavailable"
    assert sim["sim_swap_detected"] is None

