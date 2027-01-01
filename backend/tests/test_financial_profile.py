from fastapi.testclient import TestClient

from main import app
from rekha_engine.auth import AuthUser, get_current_user


def payload(amount=35125):
    return {"rows": [
        {"transaction_id": "profile_tx_0001", "date": "2026-01-02", "direction": "debit",
         "amount_minor": amount, "recipient": "Example Cafe", "channel": "UPI"},
        {"transaction_id": "profile_tx_0002", "date": "2026-02-04", "direction": "credit",
         "amount_minor": 80000, "narration": "transfer"},
    ]}


def test_profile_generate_retrieve_refresh_and_delete_are_customer_scoped(monkeypatch):
    monkeypatch.setenv("REKHA_V2_ENABLED", "true")
    monkeypatch.setenv("REKHA_V2_STATEMENT_IMPORT", "true")
    monkeypatch.setenv("REKHA_V2_FINANCIAL_PROFILE", "true")
    client = TestClient(app, client=("127.0.0.1", 54000))
    try:
        app.dependency_overrides[get_current_user] = lambda: AuthUser(uid="profile-owner-a", role="payer")
        created = client.post("/api/financial-profile/generate", json=payload())
        assert created.status_code == 200
        first = created.json()
        assert first["version"] == 1
        assert first["schema_version"] == "1.1"
        assert first["coverage"]["transaction_count"] == 2
        assert "history" not in first["summary"]
        assert first["summary"]["amount_percentiles"]["p25"] is not None
        assert "name" not in first["summary"]["recipients"][0]
        assert first["summary"]["recipients"][0]["recipient_ref"]

        monkeypatch.setenv("REKHA_V2_PAYMENT_INSIGHTS", "true")
        matched = client.post("/api/financial-profile/recipient-insights", json={"recipient": "Example Cafe"})
        assert matched.status_code == 200
        assert matched.json() == {"match_available": True, "payment_count": 1,
                                  "total_amount_minor": 35125, "last_payment_date": "2026-01-02"}
        no_match = client.post("/api/financial-profile/recipient-insights", json={"recipient": "Another Cafe"})
        assert no_match.json()["payment_count"] == 0

        refreshed = client.post("/api/financial-profile/refresh", json=payload(77777)).json()
        assert refreshed["version"] == 2
        assert client.get("/api/financial-profile?version=1").json()["version"] == 1
        assert client.get("/api/financial-profile").json()["version"] == 2

        app.dependency_overrides[get_current_user] = lambda: AuthUser(uid="profile-owner-b", role="payer")
        assert client.get("/api/financial-profile").status_code == 404
        owner_b_payload = payload()
        owner_b_payload["rows"][0]["recipient"] = "Owner B Cafe"
        second = client.post("/api/financial-profile/generate", json=owner_b_payload).json()
        assert second["version"] == 1
        assert client.post("/api/financial-profile/recipient-insights", json={"recipient": "Example Cafe"}).json()["payment_count"] == 0
        assert client.delete("/api/financial-profile").json() == {"deleted_versions": 1}
        assert client.get("/api/financial-profile").status_code == 404

        app.dependency_overrides[get_current_user] = lambda: AuthUser(uid="profile-owner-a", role="payer")
        assert client.get("/api/financial-profile").json()["version"] == 2
        assert client.delete("/api/financial-profile").json() == {"deleted_versions": 2}
        assert client.get("/api/financial-profile").status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_profile_routes_require_loopback_and_feature_flag(monkeypatch):
    monkeypatch.setenv("REKHA_V2_ENABLED", "true")
    monkeypatch.setenv("REKHA_V2_STATEMENT_IMPORT", "true")
    monkeypatch.setenv("REKHA_V2_FINANCIAL_PROFILE", "false")
    app.dependency_overrides[get_current_user] = lambda: AuthUser(uid="profile-disabled", role="payer")
    try:
        with TestClient(app, client=("127.0.0.1", 54001)) as client:
            assert client.post("/api/financial-profile/generate", json=payload()).status_code == 404
            assert client.get("/api/financial-profile/payment-insights-status").json() == {"enabled": False}
        monkeypatch.setenv("REKHA_V2_FINANCIAL_PROFILE", "true")
        with TestClient(app, client=("203.0.113.8", 54002)) as client:
            assert client.post("/api/financial-profile/generate", json=payload()).status_code == 403
        monkeypatch.setenv("REKHA_V2_PAYMENT_INSIGHTS", "false")
        with TestClient(app, client=("127.0.0.1", 54003)) as client:
            assert client.post("/api/financial-profile/recipient-insights", json={"recipient": "Cafe"}).status_code == 404
            assert client.get("/api/financial-profile/payment-insights-status").json() == {"enabled": False}
    finally:
        app.dependency_overrides.clear()


def test_recipient_insights_report_missing_recipient_data_as_unavailable(monkeypatch):
    monkeypatch.setenv("REKHA_V2_ENABLED", "true")
    monkeypatch.setenv("REKHA_V2_STATEMENT_IMPORT", "true")
    monkeypatch.setenv("REKHA_V2_FINANCIAL_PROFILE", "true")
    monkeypatch.setenv("REKHA_V2_PAYMENT_INSIGHTS", "true")
    app.dependency_overrides[get_current_user] = lambda: AuthUser(uid="profile-no-recipient", role="payer")
    no_recipient = {"rows": [{"transaction_id": "profile_norec_01", "date": "2026-03-01",
                              "direction": "debit", "amount_minor": 10000}]}
    try:
        with TestClient(app, client=("127.0.0.1", 54004)) as client:
            assert client.post("/api/financial-profile/generate", json=no_recipient).status_code == 200
            response = client.post("/api/financial-profile/recipient-insights", json={"recipient": "Cafe"})
            assert response.json() == {"match_available": False, "payment_count": None,
                                       "total_amount_minor": None, "last_payment_date": None}
            client.delete("/api/financial-profile")
    finally:
        app.dependency_overrides.clear()
