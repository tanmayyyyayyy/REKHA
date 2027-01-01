from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
import pytest

import main
from rekha_engine.assessment_context import profile_assessment_context
from rekha_engine.auth import create_sandbox_token
from rekha_engine.layer1 import Layer1Request, assess_layer1


def profile(*, generated_at=None, count=40, median=100_000, p95=300_000, reliability="descriptive"):
    return {
        "version": 1,
        "generated_at": generated_at or datetime.now(timezone.utc).isoformat(),
        "reliability": {"level": reliability},
        "coverage": {"start_date": "2025-01-01", "end_date": "2026-12-01",
                     "transaction_count": count, "calendar_days": 700,
                     "optional_field_completeness_percent": 92.5},
        "summary": {"outgoing_amount_stats": {"count": count, "median": median, "mean": median + 1000},
                    "outgoing_percentiles": {"p95": p95}},
    }


def enable_profile_flags(monkeypatch, enabled=True):
    values = {
        "REKHA_V2_ENABLED": str(enabled).lower(),
        "REKHA_V2_STATEMENT_IMPORT": str(enabled).lower(),
        "REKHA_V2_FINANCIAL_PROFILE": str(enabled).lower(),
        "REKHA_V2_PAYMENT_INSIGHTS": str(enabled).lower(),
    }
    for name, value in values.items():
        monkeypatch.setenv(name, value)


def test_profile_context_uses_only_fresh_descriptive_aggregate_and_reports_match_status():
    recipient = {"match_available": True, "payment_count": 4,
                 "total_amount_minor": 1_250_000, "last_payment_date": "2026-11-20"}
    context, baseline = profile_assessment_context(profile(), recipient)
    assert context["status"] == "available"
    assert context["used_for_amount_baseline"] is True
    assert baseline == 1000
    assert context["recipient_history"] == {"status": "observed", "payment_count": 4,
        "total_amount_minor": 1_250_000, "last_payment_date": "2026-11-20"}
    assert "transactions" not in context


def test_stale_limited_missing_and_unknown_recipient_context_do_not_make_up_a_baseline():
    old = profile(generated_at=(datetime.now(timezone.utc) - timedelta(days=31)).isoformat())
    stale_context, stale_baseline = profile_assessment_context(old)
    assert stale_context["status"] == "outdated" and stale_baseline is None

    limited_context, limited_baseline = profile_assessment_context(profile(count=4, reliability="limited"))
    assert limited_context["status"] == "limited" and limited_baseline is None

    missing_context, missing_baseline = profile_assessment_context(None)
    assert missing_context["status"] == "missing" and missing_baseline is None

    no_recipient, _ = profile_assessment_context(profile(), {"match_available": False})
    assert no_recipient["recipient_history"]["status"] == "unavailable"


def test_missing_baseline_is_unknown_and_same_amount_signal_is_not_double_counted():
    no_baseline = assess_layer1(Layer1Request("PAY", "new@demo", 50_000, is_new_beneficiary=False))
    assert no_baseline.risk_score == 0
    assert "Unusual amount" not in no_baseline.risk_factors

    with_baseline = assess_layer1(Layer1Request("PAY", "known@demo", 50_000,
                                                user_median_amount=1_000, is_new_beneficiary=False))
    assert with_baseline.risk_score == 15
    assert with_baseline.risk_factors == ["Unusual amount"]
    assert with_baseline.triggered_conditions == ["UNUSUAL_AMOUNT (+15)"]


def test_ordinary_recurring_rent_and_new_payee_are_not_labeled_as_scam_evidence():
    rent = assess_layer1(Layer1Request("PAY", "landlord@demo", 50_000,
                                       user_median_amount=25_000, is_new_beneficiary=False))
    assert rent.risk_level == "LOW"
    assert rent.risk_factors == []

    new_payee = assess_layer1(Layer1Request("PAY", "new-shop@demo", 2_000,
                                            user_median_amount=2_000, is_new_beneficiary=True))
    assert new_payee.risk_score == 5
    assert new_payee.risk_level == "LOW"
    assert new_payee.risk_factors == ["New/unknown beneficiary"]


def test_direct_watchlist_evidence_requires_pause_even_if_numeric_band_is_low(monkeypatch):
    enable_profile_flags(monkeypatch, enabled=False)
    with TestClient(main.app, client=("127.0.0.1", 54106)) as client:
        flagged = client.post("/api/checks", json={
            "transaction_type": "PAY", "payee_upi_id": "refund.support@okaxis", "amount": 500,
            "is_new_beneficiary": False,
        }).json()
        assert flagged["risk_score"] == 25
        assert flagged["risk_level"] == "LOW"
        assert flagged["dont_pay_yet"] is True
        assert flagged["assessment_context"]["direct_safety_warning"] is True
        assert "WATCHLIST_PAYEE" in flagged["reason_codes"]


def test_lakshman_watchlist_is_warned_independently_of_an_amount_baseline(monkeypatch):
    enable_profile_flags(monkeypatch, enabled=False)
    monkeypatch.setattr(main, "DEMO_MODE", True)
    with TestClient(main.app, client=("127.0.0.1", 54107)) as client:
        session = client.post("/api/lakshman/sessions").json()["session"]
        headers = {"X-Lakshman-Session": session}
        added = client.post("/api/lakshman/beneficiaries", headers=headers,
                            json={"name": "Refund Support", "upi_id": "refund.support@okaxis"}).json()
        payee_id = next(key for key in added["beneficiaries"] if key != "existing")
        review = client.post("/api/lakshman/transfers", headers=headers,
                             json={"beneficiary_id": payee_id, "amount_minor": 50_000}).json()
        assert review["decision"] == "WARN"
        assert review["result"]["layer1"]["risk_score"] == 25
        refused = client.post(f"/api/lakshman/transfers/{review['review_id']}/confirm", headers=headers,
                              json={"independently_verified": False})
        assert refused.status_code == 409


def test_lakshman_owner_binding_blocks_cross_user_review_confirmation_and_api_bypass(monkeypatch):
    enable_profile_flags(monkeypatch)
    monkeypatch.setattr(main, "DEMO_MODE", True)
    monkeypatch.setattr(main, "retrieve_profile", lambda uid: profile() if uid == "owner-a" else None)
    with TestClient(main.app, client=("127.0.0.1", 54108)) as client:
        owner = create_sandbox_token("owner-a", "payer")
        other = create_sandbox_token("owner-b", "payer")
        session = client.post("/api/lakshman/sessions", headers={"Authorization": f"Bearer {owner}"}).json()["session"]
        headers = {"X-Lakshman-Session": session, "Authorization": f"Bearer {owner}"}
        review = client.post("/api/lakshman/transfers", headers=headers,
                             json={"beneficiary_id": "existing", "amount_minor": 50_000}).json()
        other_headers = {"X-Lakshman-Session": session, "Authorization": f"Bearer {other}"}
        assert client.get("/api/lakshman/account", headers=other_headers).status_code == 403
        assert client.post("/api/lakshman/transfers", headers=other_headers,
                           json={"beneficiary_id": "existing", "amount_minor": 50_000}).status_code == 403
        assert client.post(f"/api/lakshman/transfers/{review['review_id']}/confirm", headers=other_headers,
                           json={"independently_verified": True}).status_code == 403
        assert client.post(f"/api/lakshman/transfers/{review['review_id']}/confirm",
                           headers={"X-Lakshman-Session": session},
                           json={"independently_verified": True}).status_code == 401


@pytest.mark.parametrize("change", ["refresh", "delete"])
def test_profile_refresh_or_deletion_requires_a_fresh_payment_review(monkeypatch, change):
    enable_profile_flags(monkeypatch)
    monkeypatch.setattr(main, "DEMO_MODE", True)
    saved = {"value": profile()}
    monkeypatch.setattr(main, "retrieve_profile", lambda uid: saved["value"] if uid == "owner-a" else None)
    with TestClient(main.app, client=("127.0.0.1", 54110)) as client:
        token = create_sandbox_token("owner-a", "payer")
        headers = {"Authorization": f"Bearer {token}"}
        session = client.post("/api/lakshman/sessions", headers=headers).json()["session"]
        bank_headers = {**headers, "X-Lakshman-Session": session}
        review = client.post("/api/lakshman/transfers", headers=bank_headers,
                             json={"beneficiary_id": "existing", "amount_minor": 50_000}).json()
        saved["value"] = None if change == "delete" else {**profile(), "version": 2}
        confirmation = client.post(f"/api/lakshman/transfers/{review['review_id']}/confirm",
                                   headers=bank_headers, json={"independently_verified": False})
        assert confirmation.status_code == 409
        assert "Run a fresh REKHA check" in confirmation.json()["detail"]
        account = client.get("/api/lakshman/account", headers=bank_headers).json()
        assert account["balance_minor"] == 7_500_000


def test_check_flow_uses_same_authenticated_profile_and_shows_p95_as_non_score_evidence(monkeypatch):
    enable_profile_flags(monkeypatch)
    seen = []
    monkeypatch.setattr(main, "retrieve_profile", lambda uid: seen.append(uid) or (profile() if uid == "owner-a" else None))
    token = create_sandbox_token("owner-a", "payer")
    with TestClient(main.app, client=("127.0.0.1", 54100)) as client:
        response = client.post("/api/checks", headers={"Authorization": f"Bearer {token}"}, json={
            "transaction_type": "PAY", "payee_upi_id": "new-shop@demo", "amount": 10_000,
            "request_message": "", "active_unknown_call": False, "told_keep_secret": False,
            "asked_screen_share": False,
        })
        assert response.status_code == 200
        body = response.json()
        assert seen == ["owner-a"]
        assert body["user_median_amount"] == 1000
        assert body["assessment_context"]["profile"]["used_for_amount_baseline"] is True
        assert body["assessment_context"]["historical_p95_outlier"] is True
        p95 = next(evidence for evidence in body["evidence"] if evidence["code"] == "HISTORICAL_P95_AMOUNT")
        assert p95["current_amount_minor"] == 1_000_000
        assert p95["historical_p95_minor"] == 300_000
        # Historical outlier is an explanation only; no synthetic risk points or block.
        assert body["risk_score"] == 20  # +15 amount rule and +5 unknown recipient
        assert body["dont_pay_yet"] is False


def test_cross_user_and_disabled_feature_never_receive_another_profile(monkeypatch):
    enable_profile_flags(monkeypatch)
    seen = []
    monkeypatch.setattr(main, "retrieve_profile", lambda uid: seen.append(uid) or (profile() if uid == "owner-a" else None))
    with TestClient(main.app, client=("127.0.0.1", 54101)) as client:
        other = create_sandbox_token("owner-b", "payer")
        response = client.post("/api/checks", headers={"Authorization": f"Bearer {other}"}, json={
            "transaction_type": "PAY", "payee_upi_id": "shop@demo", "amount": 50_000,
        })
        assert response.status_code == 200
        assert seen == ["owner-b"]
        assert response.json()["assessment_context"]["profile"]["status"] == "missing"
        assert response.json()["user_median_amount"] is None

    seen.clear()
    enable_profile_flags(monkeypatch, enabled=False)
    with TestClient(main.app, client=("127.0.0.1", 54102)) as client:
        owner = create_sandbox_token("owner-a", "payer")
        response = client.post("/api/checks", headers={"Authorization": f"Bearer {owner}"}, json={
            "transaction_type": "PAY", "payee_upi_id": "shop@demo", "amount": 50_000,
        })
        assert response.status_code == 200
        assert seen == []
        assert response.json()["assessment_context"]["profile"]["status"] == "disabled"


def test_lakshman_review_is_bound_to_entered_amount_and_reports_context_without_claiming_safety(monkeypatch):
    enable_profile_flags(monkeypatch)
    monkeypatch.setattr(main, "DEMO_MODE", True)
    monkeypatch.setattr(main, "retrieve_profile", lambda uid: profile() if uid == "owner-a" else None)
    monkeypatch.setattr(main, "recipient_insights", lambda uid, name: {"match_available": True,
        "payment_count": 2, "total_amount_minor": 80_000, "last_payment_date": "2026-11-15"})
    with TestClient(main.app, client=("127.0.0.1", 54103)) as client:
        session = client.post("/api/lakshman/sessions").json()["session"]
        headers = {"X-Lakshman-Session": session, "Authorization": f"Bearer {create_sandbox_token('owner-a', 'payer')}"}
        first = client.post("/api/lakshman/transfers", headers=headers,
                            json={"beneficiary_id": "existing", "amount_minor": 5_000_000}).json()
        context = first["result"]["assessment_context"]
        assert first["amount_minor"] == 5_000_000
        assert context["recipient_history"]["payment_count"] == 2
        assert context["amount_observation"]["status"] == "above_historical_p95"
        assert context["score_basis"] == "rule_based_heuristic_not_probability"
        assert "does not show" in context["observations"][0]["why"]
        assert "message" in context["missing_inputs"][0]

        second = client.post("/api/lakshman/transfers", headers=headers,
                             json={"beneficiary_id": "existing", "amount_minor": 50_000}).json()
        assert second["amount_minor"] == 50_000
        assert first["amount_minor"] == 5_000_000
        # The old review remains immutable and confirmation debits exactly its reviewed amount.
        confirmed = client.post(f"/api/lakshman/transfers/{second['review_id']}/confirm", headers=headers,
                                json={"independently_verified": False})
        assert confirmed.status_code == 200
        assert confirmed.json()["balance_minor"] == 7_450_000


def test_message_coercion_evidence_survives_missing_profile_and_invalid_amounts_are_rejected(monkeypatch):
    enable_profile_flags(monkeypatch, enabled=False)
    with TestClient(main.app, client=("127.0.0.1", 54104)) as client:
        response = client.post("/api/checks", json={
            "transaction_type": "QR", "payee_upi_id": "shop@demo", "amount": 100,
            "qr_link": "upi://pay?pa=shop%40demo&am=100",
            "request_message": "Approve this payment to receive your refund.",
            "active_unknown_call": True, "told_keep_secret": True,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["dont_pay_yet"] is True
        assert "PAYMENT_DIRECTION_MISMATCH" in body["reason_codes"]
        assert "ACTIVE_CALL" in body["reason_codes"]
        assert body["assessment_context"]["profile"]["status"] == "disabled"

        assert client.post("/api/checks", json={"transaction_type": "PAY", "amount": 0}).status_code == 422
        assert client.post("/api/checks", json={"transaction_type": "QR", "amount": 100,
            "qr_link": "upi://pay?pa=shop%40demo&am=NaN"}).status_code == 422


def test_message_scanner_signals_are_connected_to_payment_review_without_storing_message_text():
    client = TestClient(main.app, client=("127.0.0.1", 54109))
    for message, expected in (
        ("They say there is a digital arrest and demand immediate transfer.", "digital arrest"),
        ("Guaranteed returns if you pay today.", "guaranteed returns"),
        ("Share OTP with customer support to fix KYC.", "share otp"),
    ):
        response = client.post("/api/checks", json={
            "transaction_type": "PAY", "payee_upi_id": "unknown@demo", "amount": 500,
            "is_new_beneficiary": False, "request_message": message,
        })
        assert response.status_code == 200
        body = response.json()
        assert body["dont_pay_yet"] is True
        evidence = next(item for item in body["evidence"] if item["code"] == "SUSPICIOUS_MESSAGE_LANGUAGE")
        assert expected in evidence["matched_signals"]
        assert message not in str(evidence)
        assert evidence["source"] == "submitted_message"


def test_saved_payment_assessment_preserves_decimal_paise(monkeypatch):
    enable_profile_flags(monkeypatch, enabled=False)
    token = create_sandbox_token("decimal-user", "payer")
    with TestClient(main.app, client=("127.0.0.1", 54105)) as client:
        response = client.post("/api/checks", headers={"Authorization": f"Bearer {token}"}, json={
            "transaction_type": "PAY", "payee_upi_id": "merchant@demo", "amount": 12.50,
        })
        assert response.status_code == 200
        assert response.json()["amount"] == 12.5
        rows = client.get("/api/checks", headers={"Authorization": f"Bearer {token}"}).json()
        saved = next(row for row in rows if row["check_id"] == response.json()["check_id"])
        assert saved["amount_minor"] == 1250
        assert saved["amount"] == 12.5
