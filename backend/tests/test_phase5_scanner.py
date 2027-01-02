import uuid

import pytest
from fastapi.testclient import TestClient

import main
from rekha_engine.auth import create_sandbox_token
from rekha_engine.scam_scanner import analyze_content, inspect_url


def enable_scanner(monkeypatch):
    monkeypatch.setenv("REKHA_V2_ENABLED", "true")
    monkeypatch.setenv("REKHA_V2_MULTIMODAL_SCANNER", "true")


def auth(role="payer", uid=None):
    return {"Authorization": "Bearer " + create_sandbox_token(uid or "scanner-test-" + uuid.uuid4().hex[:8], role)}


def test_scanner_disabled_by_default_and_api_is_gated(monkeypatch):
    monkeypatch.delenv("REKHA_V2_ENABLED", raising=False)
    monkeypatch.delenv("REKHA_V2_MULTIMODAL_SCANNER", raising=False)
    with TestClient(main.app, client=("127.0.0.1", 54341)) as client:
        response = client.post("/api/scam-scan", json={"input_type": "message", "content": "Pay now"})
    assert response.status_code == 404


def test_local_analysis_extracts_entities_and_explains_multilingual_patterns():
    text = "CBI officer says account block ho jayega. Abhi bhejo ₹20,000 to help@okaxis or victim@example.com. Call +919876543210 https://example.com/pay"
    result = analyze_content(text, "message", legacy_matcher=lambda value: ["account block ho jayega"])
    codes = {item["code"] for item in result["observations"]}
    assert {"COERCION_OR_THREAT", "ARTIFICIAL_URGENCY", "IMPERSONATION_CLAIM", "LEGACY_SCAM_PHRASE"} <= codes
    assert result["entities"]["amount_mentions"] == ["₹20,000"]
    assert "victim@example.com" in result["entities"]["email_addresses"]
    assert "+919876543210" in result["entities"]["phone_numbers"]
    assert result["url_analysis"][0]["network_accessed"] is False
    assert result["processing_status"] == "completed_local_rules"


def test_refund_qr_credentials_and_investment_observations_are_distinct():
    result = analyze_content("Scan this QR to receive refund. Share your OTP. Guaranteed returns, double your money.", "message")
    assert {item["code"] for item in result["observations"]} >= {
        "CREDENTIAL_REQUEST", "REFUND_PAYMENT_REQUEST", "INVESTMENT_SOLICITATION"
    }
    assert all(item["uncertainty"] for item in result["observations"])


def test_url_parser_never_fetches_and_does_not_flag_unknown_domain_as_fraud():
    unknown = inspect_url("https://new-merchant.example/pay?amount=500")
    assert unknown["valid"] and unknown["network_accessed"] is False
    assert unknown["domain"] == "new-merchant.example"
    assert not unknown["has_embedded_credentials"]
    local = inspect_url("http://127.0.0.1/admin")
    assert local["is_local_host"] and local["is_ip_address"]
    assert inspect_url("javascript:alert(1)")["valid"] is False


def test_qr_payload_decodes_upi_fields_without_starting_payment():
    result = analyze_content("upi://pay?pa=shop%40okaxis&pn=Sample%20Store&am=1500.00&tn=Invoice%2042", "qr")
    assert result["qr_payload"] == {
        "payload_type": "upi_payment_intent", "upi_id": "shop@okaxis", "merchant_name": "Sample Store",
        "amount": "1500.00", "note": "Invoice 42", "payment_started": False, "identity_verified": False,
    }


def test_scan_endpoint_returns_unverified_content_entities_and_bounded_errors(monkeypatch):
    enable_scanner(monkeypatch)
    with TestClient(main.app, client=("127.0.0.1", 54342)) as client:
        response = client.post("/api/scam-scan", json={
            "input_type": "invoice", "content": "Invoice ₹2,500. Pay refund@okaxis.", "extraction": "pdf_text",
        })
        oversized = client.post("/api/scam-scan", json={"input_type": "message", "content": "x" * 24_001})
    assert response.status_code == 200
    body = response.json()
    assert body["schema_version"] == "phase5-scan-v1"
    assert body["extraction_reliability"]["status"] == "pdf_text"
    assert body["entities"]["amount_mentions"] == ["₹2,500"]
    assert any("not verified" in item.lower() for item in body["missing_information"])
    assert oversized.status_code == 422


def test_evidence_requires_consent_is_owner_scoped_and_does_not_store_source_text(monkeypatch):
    enable_scanner(monkeypatch)
    owner = auth(uid="scanner-owner")
    other = auth(uid="scanner-other")
    scan_id = "scan_" + uuid.uuid4().hex
    payload = {"scan_id": scan_id, "input_type": "screenshot", "indicator_codes": ["CREDENTIAL_REQUEST"], "consent": False}
    with TestClient(main.app, client=("127.0.0.1", 54343)) as client:
        no_consent = client.post("/api/scam-evidence", json=payload, headers=owner)
        missing_auth = client.post("/api/scam-evidence", json={**payload, "consent": True})
        saved = client.post("/api/scam-evidence", json={**payload, "consent": True}, headers=owner)
        repeated = client.post("/api/scam-evidence", json={**payload, "consent": True}, headers=owner)
        own_list = client.get("/api/scam-evidence", headers=owner)
        other_list = client.get("/api/scam-evidence", headers=other)
        other_delete = client.delete(f"/api/scam-evidence/{scan_id}", headers=other)
        cross_owner_payment = client.post("/api/checks", json={
            "transaction_type": "PAY", "payee_upi_id": "merchant@demo", "amount": 100,
            "is_new_beneficiary": False, "scan_evidence_ids": [scan_id],
        }, headers=other)
        own_delete = client.delete(f"/api/scam-evidence/{scan_id}", headers=owner)
    assert no_consent.status_code == 400
    assert missing_auth.status_code == 401
    assert saved.status_code == repeated.status_code == 200
    assert saved.json()["scan_id"] == repeated.json()["scan_id"]
    assert saved.json()["content_retained"] is False
    assert scan_id in {item["scan_id"] for item in own_list.json()}
    assert scan_id not in {item["scan_id"] for item in other_list.json()}
    assert other_delete.status_code == 404
    assert cross_owner_payment.status_code == 404
    assert own_delete.status_code == 200


def test_scan_evidence_attaches_to_payment_context_without_changing_payment_score(monkeypatch):
    enable_scanner(monkeypatch)
    token = auth(uid="scanner-payment-owner")
    scan_id = "scan_" + uuid.uuid4().hex
    body = {"scan_id": scan_id, "input_type": "message", "indicator_codes": ["ARTIFICIAL_URGENCY"], "consent": True}
    payment = {"transaction_type": "PAY", "payee_upi_id": "merchant@demo", "amount": 100,
               "is_new_beneficiary": False}
    with TestClient(main.app, client=("127.0.0.1", 54344)) as client:
        client.post("/api/scam-evidence", json=body, headers=token).raise_for_status()
        baseline = client.post("/api/checks", json=payment, headers=token).json()
        anonymous = client.post("/api/checks", json={**payment, "scan_evidence_ids": [scan_id]})
        attached = client.post("/api/checks", json={**payment, "scan_evidence_ids": [scan_id]}, headers=token)
    assert anonymous.status_code == 401
    assert attached.status_code == 200
    result = attached.json()
    assert result["risk_score"] == baseline["risk_score"]
    assert result["assessment_context"]["saved_scan_evidence"][0]["scan_id"] == scan_id
    assert any(item["code"] == "ARTIFICIAL_URGENCY" and item["source"] == "customer_saved_scan" for item in result["evidence"])


def test_scanner_evidence_rejects_unrecognized_codes_and_non_payer_roles(monkeypatch):
    enable_scanner(monkeypatch)
    payload = {"scan_id": "scan_" + uuid.uuid4().hex, "input_type": "url", "indicator_codes": ["FRAUD_CONFIRMED"], "consent": True}
    with TestClient(main.app, client=("127.0.0.1", 54345)) as client:
        invalid = client.post("/api/scam-evidence", json=payload, headers=auth())
        reviewer = client.get("/api/scam-evidence", headers=auth("bank_reviewer"))
    assert invalid.status_code == 422
    assert reviewer.status_code == 403
