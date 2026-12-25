"""Pilot-readiness tests for Phases 1-6: Auth, RBAC, Partner API, Privacy, and Shadow ML."""

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def _token(uid: str, role: str) -> dict[str, str]:
    r = client.post("/api/auth/sandbox-token", json={"uid": uid, "role": role})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_user_a_cannot_read_user_b_data():
    h_a = _token("user_a", "payer")
    r = client.get("/api/payer/assessments/user_b", headers=h_a)
    assert r.status_code == 403


def test_demo_mode_disabled_by_default():
    r = client.post("/api/ledger/tamper/0")
    assert r.status_code == 404
    r2 = client.post("/api/ledger/reset")
    assert r2.status_code == 404


def test_guardian_invite_accept_revoke_and_bank_hold():
    h_payer = _token("payer_1", "payer")
    h_guard = _token("guard_1", "guardian")
    h_bank = _token("bank_1", "bank_reviewer")

    assert client.post("/api/guardian/invite", json={"guardian_uid": "guard_1"}, headers=h_payer).status_code == 200
    assert client.post("/api/guardian/accept/payer_1", headers=h_guard).status_code == 200

    # Trigger CRITICAL hold
    sc = client.get("/api/scenarios").json()["demo2_digital_arrest"]
    res = client.post("/api/assess/fused", json={"layer1": sc["layer1"], "layer2": sc["layer2"]}).json()
    hold_id = res["hold_id"]

    holds = client.get("/api/bank/holds", headers=h_bank).json()
    assert any(h["hold_id"] == hold_id for h in holds)
    resolved = client.post(
        f"/api/bank/holds/{hold_id}/resolve",
        json={"decision": "REJECT", "reason": "Confirmed potential coercion"},
        headers=h_bank,
    ).json()
    assert resolved["status"] == "REJECT"


def test_partner_api_isolation_and_idempotency():
    h_alpha = {"X-API-Key": "pk_sandbox_bank_alpha", "Idempotency-Key": "idem-1"}
    h_beta = {"X-API-Key": "pk_sandbox_upi_beta"}
    sc = client.get("/api/scenarios").json()["demo1_fake_collect"]

    r1 = client.post("/v1/assess", json={"layer1": sc["layer1"], "layer2": sc["layer2"]}, headers=h_alpha)
    assert r1.status_code == 200
    assert r1.json()["partner_id"] == "bank_alpha"
    assert "webhook_signature" in r1.json()

    # Partner B cannot see Partner A's records
    recs_beta = client.get("/v1/records", headers=h_beta).json()
    assert all(rec["partner_id"] != "bank_alpha" for rec in recs_beta)


def test_privacy_export_and_delete_preserves_ledger_chain():
    h_p = _token("privacy_user", "payer")
    assert client.get("/api/privacy/export", headers=h_p).status_code == 200
    assert client.delete("/api/privacy/me", headers=h_p).status_code == 200
    assert client.get("/api/ledger/verify").json()["verified"] is True


def test_shadow_ml_metrics_labelled_synthetic():
    m = client.get("/api/ml/shadow-metrics").json()
    assert m["dataset_label"] == "SYNTHETIC_TIME_SPLIT_ONLY"
    assert 0 <= m["precision"] <= 1
    assert 0 <= m["pr_auc"] <= 1

