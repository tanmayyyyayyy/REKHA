from fastapi.testclient import TestClient

import main


def test_lakshman_demo_is_gated(monkeypatch):
    monkeypatch.setattr(main, "DEMO_MODE", False)
    assert TestClient(main.app).post("/api/lakshman/sessions").status_code == 404


def test_lakshman_accounts_feed_rekha_and_enforce_transfer_decision(monkeypatch):
    monkeypatch.setattr(main, "DEMO_MODE", True)
    client = TestClient(main.app)
    prefix = "/api/lakshman"
    session = client.post(prefix + "/sessions").json()
    headers = {"X-Lakshman-Session": session["session"]}
    other = {"X-Lakshman-Session": client.post(prefix + "/sessions").json()["session"]}

    def post(path, body=None, auth=headers):
        return client.post(prefix + path, headers=auth, json=body or {})

    new_payee = {"name": "Example Merchant", "upi_id": "merchant@demo"}
    added = post("/beneficiaries", new_payee).json()
    beneficiary_id = next(key for key in added["beneficiaries"] if key != "existing")
    assert post("/beneficiaries", new_payee).status_code == 409
    transfer = {"beneficiary_id": beneficiary_id, "amount_minor": 50000}
    initial = post("/transfers", transfer).json()
    assert initial["decision"] == "ALLOW"
    assert post("/transfers/" + initial["review_id"] + "/confirm", auth=other).status_code == 404

    liquidated = post("/deposits/liquidate").json()
    assert liquidated["balance_minor"] == 37_500_000
    assert liquidated["statement"][-1]["direction"] == "CREDIT"
    assert post("/deposits/liquidate").status_code == 409
    assert post("/limits", {"amount_minor": 30_000_000}).status_code == 200
    assert post("/transfers/" + initial["review_id"] + "/confirm").status_code == 409

    held = post("/transfers", transfer).json()
    assert held["decision"] == "HOLD"
    assert held["result"]["fused_score"] == 55
    assert post("/transfers/" + held["review_id"] + "/confirm",
                {"independently_verified": True}).status_code == 409
    current = client.get(prefix + "/account", headers=headers).json()
    assert current["balance_minor"] == liquidated["balance_minor"]
    assert len(current["statement"]) == 2

    allowed = post("/transfers", {"beneficiary_id": "existing", "amount_minor": 50000}, other).json()
    assert allowed["decision"] == "ALLOW"
    confirm = "/transfers/" + allowed["review_id"] + "/confirm"
    first = post(confirm, auth=other).json()
    second = post(confirm, auth=other).json()
    assert first["balance_minor"] == second["balance_minor"] == 7_450_000
    assert first["statement"] == second["statement"]
    assert first["statement"][-1]["direction"] == "DEBIT"

def test_rapid_transfer_escalation_requires_completed_same_payee_debit(monkeypatch):
    monkeypatch.setattr(main, "DEMO_MODE", True)
    client = TestClient(main.app)
    root = "/api/lakshman"
    session = client.post(root + "/sessions").json()["session"]
    headers = {"X-Lakshman-Session": session}

    def post(path, data):
        return client.post(root + path, headers=headers, json=data)

    added = post("/beneficiaries", {"name": "Demo Shop", "upi_id": "escalation@demo"}).json()
    payee = next(key for key in added["beneficiaries"] if key != "existing")
    small = post("/transfers", {"beneficiary_id": payee, "amount_minor": 10_000}).json()
    transfer = {"beneficiary_id": payee, "amount_minor": 5_000_000}
    assert post("/transfers", transfer).json()["escalation"] is None
    assert post("/transfers/" + small["review_id"] + "/confirm", {}).status_code == 200
    larger = post("/transfers", transfer).json()
    assert larger["decision"] == "WARN"
    assert larger["escalation"]["previous_amount_minor"] == 10_000
    assert post("/transfers/" + larger["review_id"] + "/confirm", {}).status_code == 409
    other = post("/transfers", {**transfer, "beneficiary_id": "existing"}).json()
    assert other["escalation"] is None
