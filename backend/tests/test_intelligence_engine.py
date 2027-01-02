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
    import pytest

    pytest.importorskip("numpy")
    pytest.importorskip("xgboost")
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
    from ml_router import InvestigateRequest, intelligence_investigate, ml_monitoring
    from rekha_engine.auth import AuthUser

    user = AuthUser(uid="admin_1", role="admin")
    res = intelligence_investigate(
        InvestigateRequest(
            transaction_id="TXN_E2E_1",
            payee_upi_id="unknown@upi",
            step=400,
            type="TRANSFER",
            amount=150000,
            oldbalanceOrg=150000,
            newbalanceOrig=0,
            oldbalanceDest=0,
            newbalanceDest=0,
        ),
        user=user,
    )
    assert "ml_prediction" in res
    assert "graph" in res
    assert "unified_assessment" in res
    assert res["unified_assessment"]["missing_signals_tolerated"] is True

    mon = ml_monitoring(user=user)
    assert mon["prediction_count"] >= 1
    assert "risk_distribution" in mon


def test_fraud_ring_detection_and_history():
    from ml_pipeline.neo4j_adapter import FraudGraphAdapter
    from ml_router import graph_rings, intelligence_history
    from rekha_engine.auth import AuthUser

    user = AuthUser(uid="admin_1", role="admin")
    g = FraudGraphAdapter(uri="")
    g.record_transaction_relation("acct_1", "mule@upi", device_id="dev_x")
    g.record_transaction_relation("acct_2", "mule@upi", device_id="dev_x")
    g.record_transaction_relation("acct_3", "solo@upi", device_id="dev_y")
    rings = g.detect_fraud_rings(min_accounts=2)
    assert any(r["entity"] == "mule@upi" and r["account_count"] == 2 for r in rings["shared_payees"])
    assert any(r["entity"] == "dev_x" and r["account_count"] == 2 for r in rings["shared_devices"])
    assert "shared_payees" in graph_rings(min_accounts=2, user=user)
    assert "items" in intelligence_history(limit=20, offset=0, q=None, user=user)


def test_investigation_persistence_search_and_detail():
    from ml_router import (
        InvestigateRequest,
        intelligence_history,
        intelligence_history_detail,
        intelligence_investigate,
    )
    from rekha_engine.auth import AuthUser

    user = AuthUser(uid="admin_1", role="admin")
    created = intelligence_investigate(
        InvestigateRequest(
            transaction_id="TXN_PERSIST_99",
            account_id="acct_persist_1",
            payee_upi_id="merchant@upi",
            step=400,
            type="TRANSFER",
            amount=50000,
            oldbalanceOrg=50000,
            newbalanceOrig=0,
            oldbalanceDest=0,
            newbalanceDest=0,
        ),
        user=user,
    )
    inv_id = created["investigation_id"]
    assert inv_id.startswith("INV_")
    detail = intelligence_history_detail(inv_id, user=user)
    assert detail["transaction_id"] == "TXN_PERSIST_99"
    listed = intelligence_history(q="TXN_PERSIST_99", limit=10, offset=0, user=user)
    assert any(item["investigation_id"] == inv_id for item in listed["items"])


def test_ml_router_security_rbac_and_validation():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)

    # Missing auth -> 401
    assert client.get("/api/v1/ml/model/status").status_code == 401
    assert client.get("/api/v1/intelligence/history").status_code == 401

    # Invalid token -> 401
    assert client.get("/api/v1/ml/model/status", headers={"Authorization": "Bearer bad"}).status_code == 401

    # Insufficient role (payer cannot view monitoring or investigation history) -> 403
    payer_hdr = {"Authorization": f"Bearer {create_sandbox_token('payer_sec', 'payer')}"}
    assert client.get("/api/v1/ml/monitoring", headers=payer_hdr).status_code == 403
    assert client.get("/api/v1/intelligence/history", headers=payer_hdr).status_code == 403

    # Authorized payer can access model status; invalid payload -> 422
    assert client.get("/api/v1/ml/model/status", headers=payer_hdr).status_code == 200
    assert client.post("/api/v1/ml/predict", json={"amount": -50}, headers=payer_hdr).status_code == 422

    # Authorized admin can access monitoring & history -> 200
    admin_hdr = {"Authorization": f"Bearer {create_sandbox_token('admin_sec', 'admin')}"}
    assert client.get("/api/v1/ml/monitoring", headers=admin_hdr).status_code == 200
    assert client.get("/api/v1/intelligence/history", headers=admin_hdr).status_code == 200

    # Investigation ownership: guardian cannot read another user's investigation -> 403
    created = client.post(
        "/api/v1/intelligence/investigate",
        json={"transaction_id": "TXN_OWN_1", "amount": 1000},
        headers=payer_hdr,
    )
    assert created.status_code == 200
    inv_id = created.json()["investigation_id"]
    other_guardian_hdr = {"Authorization": f"Bearer {create_sandbox_token('other_g', 'guardian')}"}
    assert client.get(f"/api/v1/intelligence/history/{inv_id}", headers=other_guardian_hdr).status_code == 403
    assert client.get(f"/api/v1/intelligence/history/{inv_id}", headers=admin_hdr).status_code == 200


def test_audio_binary_signature_rejects_spoofed_extension(tmp_path):
    from ml_pipeline.call_and_deepfake import validate_audio_file

    fake_wav = tmp_path / "spoofed.wav"
    fake_wav.write_bytes(b"NOT_A_REAL_WAV_FILE")
    res = validate_audio_file(str(fake_wav))
    assert res["valid"] is False
    assert "signature" in res["error"]


def test_prepare_wav_for_spoof_model(tmp_path):
    import wave
    from ml_pipeline.call_and_deepfake import prepare_wav_for_spoof_model

    wav_path = tmp_path / "pcm16.wav"
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(b"\x00\x00" * 16000)
    prep = prepare_wav_for_spoof_model(str(wav_path))
    assert prep["ready"] is True
    assert prep["needs_resample"] is False
    assert prep["needs_mono_mix"] is False
    assert prep["duration_seconds"] == 1.0


def test_ml_router_rate_limiter_enforces_429():
    import pytest
    from fastapi import HTTPException
    from ml_router import check_rate_limit

    key = "test_rl_user_unique"
    check_rate_limit(key, limit_per_min=2)
    check_rate_limit(key, limit_per_min=2)
    with pytest.raises(HTTPException) as exc:
        check_rate_limit(key, limit_per_min=2)
    assert exc.value.status_code == 429


def test_persistent_monitoring_and_health():
    from monitoring_store import get_monitoring_health, get_monitoring_summary, record_monitoring_event

    assert record_monitoring_event(event_type="prediction", risk_level="LOW", latency_ms=1.5) is True
    assert record_monitoring_event(event_type="investigation", risk_level="HIGH", recommended_action="HOLD_FOR_REVIEW", human_approval_required=True) is True
    summary = get_monitoring_summary()
    assert summary["prediction_count"] >= 1
    assert summary["investigation_count"] >= 1
    health = get_monitoring_health("in_memory_fallback")
    assert health["database"]["status"] == "ok"
    assert health["graph"]["status"] == "fallback_only"


def test_audio_api_status_and_consent_enforcement(monkeypatch):
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    monkeypatch.delenv("REKHA_WHISPER_MODEL", raising=False)
    client = TestClient(app)
    assert client.get("/api/v1/audio/models/status").status_code == 401
    hdr = {"Authorization": f"Bearer {create_sandbox_token('aud_u', 'payer')}"}
    st = client.get("/api/v1/audio/models/status", headers=hdr)
    assert st.status_code == 200 and st.json()["whisper"]["status"] == "unavailable"
    assert client.post("/api/v1/audio/transcribe", json={"transcript": "hi", "consent_granted": False}, headers=hdr).status_code == 403
    ok = client.post("/api/v1/audio/transcribe", json={"transcript": "Share OTP now", "consent_granted": True}, headers=hdr)
    assert ok.status_code == 200 and "OTP_OR_PIN_REQUEST" in ok.json()["matched_intents"]

    # Multipart audio upload tests
    assert client.post("/api/v1/audio/upload").status_code == 401
    no_consent = client.post(
        "/api/v1/audio/upload",
        files={"file": ("sample.wav", b"RIFF\x00\x00\x00\x00WAVEfmt ", "audio/wav")},
        data={"consent_granted": "false"},
        headers=hdr,
    )
    assert no_consent.status_code == 403
    spoofed = client.post(
        "/api/v1/audio/upload",
        files={"file": ("fake.wav", b"NOT_REAL_AUDIO", "audio/wav")},
        data={"consent_granted": "true"},
        headers=hdr,
    )
    assert spoofed.status_code == 400
    valid = client.post(
        "/api/v1/audio/upload",
        files={"file": ("ok.wav", b"RIFF\x00\x00\x00\x00WAVEfmt ", "audio/wav")},
        data={"consent_granted": "true"},
        headers=hdr,
    )
    assert valid.status_code == 200
    assert valid.json()["transcription"]["status"] == "unavailable"
    assert valid.json()["deepfake"]["status"] == "unavailable"

    from monitoring_store import get_monitoring_history

    daily = get_monitoring_history(interval="daily")
    assert daily["interval"] == "daily"
    assert daily["bucket_count"] >= 1
    hourly = get_monitoring_history(interval="hourly")
    assert hourly["interval"] == "hourly"
    assert hourly["bucket_count"] >= 1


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


def test_call_audio_validation_and_unavailable_models(tmp_path, monkeypatch):
    from ml_pipeline.call_and_deepfake import (
        analyze_call_audio,
        detect_deepfake_audio,
        transcribe_audio,
        validate_audio_file,
    )

    monkeypatch.delenv("REKHA_WHISPER_MODEL", raising=False)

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

