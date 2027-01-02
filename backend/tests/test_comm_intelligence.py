from ml_pipeline.comm_intelligence import analyze_sms, analyze_url, check_phishtank_feed


def test_analyze_sms_detects_scam_and_phishing():
    res = analyze_sms("Urgent: your KYC expired. Share OTP and open http://192.0.2.1/verify")
    assert res["risk_score"] >= 70
    assert res["threat_type"] == "HIGH_RISK_SMS_SCAM"
    assert res["requires_human_review"] is True
    assert res["external_feed_status"] == "unavailable"


def test_analyze_sms_benign_message():
    res = analyze_sms("Hey, see you at dinner around 8 pm.")
    assert res["risk_score"] == 0
    assert res["threat_type"] == "LOW_RISK_SMS"
    assert res["requires_human_review"] is False


def test_analyze_url_flags_ip_and_keeps_feed_unavailable():
    res = analyze_url("http://192.0.2.5/login")
    assert res["threat_type"] == "PHISHING_URL_SUSPECTED"
    assert res["external_feed_status"] == "unavailable"
    assert check_phishtank_feed("https://example.com")["verified_phishing"] is None
    assert analyze_url("not-a-url")["threat_type"] == "INVALID_URL"


def test_rekha_4_0_router_endpoints_auth_and_rbac():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    assert client.get("/api/v1/datasets").status_code == 401
    assert client.post("/api/v1/scam/sms/analyze", json={"text": "hello"}).status_code == 401

    payer_hdr = {"Authorization": f"Bearer {create_sandbox_token('p4', 'payer')}"}
    admin_hdr = {"Authorization": f"Bearer {create_sandbox_token('a4', 'admin')}"}

    ds = client.get("/api/v1/datasets", headers=payer_hdr)
    assert ds.status_code == 200 and ds.json()["count"] == 8
    assert client.get("/api/v1/datasets/unknown", headers=payer_hdr).status_code == 404

    sms = client.post("/api/v1/scam/sms/analyze", json={"text": "Share OTP immediately"}, headers=payer_hdr)
    assert sms.status_code == 200 and sms.json()["risk_score"] > 0

    url = client.post("/api/v1/scam/url/analyze", json={"url": "http://192.0.2.9/kyc"}, headers=payer_hdr)
    assert url.status_code == 200 and url.json()["external_feed_status"] == "unavailable"

    assert client.get("/api/v1/providers", headers=payer_hdr).status_code == 403
    assert client.get("/api/v1/providers", headers=admin_hdr).status_code == 200

