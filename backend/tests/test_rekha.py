"""Phase 1 Acceptance & Unit Tests for REKHA Layer 1, Layer 2, and Fusion."""

from rekha_engine.layer1 import Layer1Request, assess_layer1
from rekha_engine.layer2 import (
    Layer2Request,
    SequenceEvent,
    assess_layer2,
    fuse_layers,
)


def _score_at_day(schedule: list[tuple[int, str]], day: int, planned: bool = False) -> int:
    """Evaluate Layer 2 at a given day (same time each day, so 24h * (day - d))."""
    events = [
        SequenceEvent(event_type=ev, hours_ago=(day - d) * 24.0)
        for d, ev in schedule
        if d <= day
    ]
    return assess_layer2(
        Layer2Request(events=events, is_declared_planned=planned, declared_hours_in_advance=24.0)
    ).risk_score


def test_acceptance_normal_user():
    schedule = [(2, "NEW_BENEFICIARY")]
    scores = [_score_at_day(schedule, d) for d in (1, 2, 3, 4)]
    assert scores == [0, 15, 15, 15]


def test_acceptance_coerced_all_data():
    schedule = [
        (1, "FD_LIQUIDATION"),
        (2, "NEW_BENEFICIARY"),
        (2, "LIMIT_INCREASE"),
        (2, "SAFETY_RULE_DISABLED"),
        (3, "SMALL_TRANSFERS"),
        (4, "LARGE_FIRST_TRANSFER"),
    ]
    scores = [_score_at_day(schedule, d) for d in (1, 2, 3, 4)]
    assert scores == [10, 85, 100, 100]


def test_acceptance_coerced_transactions_only():
    schedule = [
        (2, "NEW_BENEFICIARY"),
        (3, "SMALL_TRANSFERS"),
        (4, "LARGE_FIRST_TRANSFER"),
    ]
    scores = [_score_at_day(schedule, d) for d in (1, 2, 3, 4)]
    assert scores == [0, 15, 30, 65]


def test_acceptance_wedding_not_planned():
    schedule = [
        (1, "FD_LIQUIDATION"),
        (2, "NEW_BENEFICIARY"),
        (3, "LIMIT_INCREASE"),
        (4, "LARGE_FIRST_TRANSFER"),
    ]
    scores = [_score_at_day(schedule, d) for d in (1, 2, 3, 4)]
    assert scores == [10, 25, 55, 70]


def test_acceptance_wedding_planned():
    schedule = [
        (1, "FD_LIQUIDATION"),
        (2, "NEW_BENEFICIARY"),
        (3, "LIMIT_INCREASE"),
        (4, "LARGE_FIRST_TRANSFER"),
    ]
    scores = [_score_at_day(schedule, d, planned=True) for d in (1, 2, 3, 4)]
    assert scores == [4, 10, 22, 28]


def test_demo1_fake_collect_request():
    res = assess_layer1(
        Layer1Request(
            transaction_type="COLLECT_REQUEST",
            payee_upi_id="refund.support@okaxis",
            amount=25000,
            note="Refund pending. Approve to receive.",
            user_median_amount=2500,
            is_new_beneficiary=True,
        )
    )
    assert res.risk_score == 65
    assert res.risk_level == "HIGH"


def test_demo2_digital_arrest_same_day():
    l1 = assess_layer1(
        Layer1Request(
            transaction_type="PAY",
            payee_upi_id="new.mule@okaxis",
            amount=480000,
            user_median_amount=4000,
            is_new_beneficiary=True,
            screen_share_on=True,
        )
    )
    # 5 (new) + 15 (unusual amount) = 20
    l2 = assess_layer2(
        Layer2Request(
            events=[
                SequenceEvent("FD_LIQUIDATION", 2),
                SequenceEvent("NEW_BENEFICIARY", 1),
                SequenceEvent("LIMIT_INCREASE", 0.5),
                SequenceEvent("LARGE_FIRST_TRANSFER", 0),
            ]
        )
    )
    # 10 + 15 + 20 + 25 + 20 (4+ types) = 90
    fused_score, fused_level, _ = fuse_layers(l1.risk_score, l2.risk_score)
    assert fused_score == 90
    assert fused_level == "CRITICAL"


def test_qr_upi_link_parsing():
    res = assess_layer1(
        Layer1Request(
            transaction_type="QR",
            qr_link="upi://pay?pa=refund.support@okaxis&am=15000&tn=Cashback",
            user_median_amount=2000,
        )
    )
    assert res.payee_upi_id == "refund.support@okaxis"
    assert res.amount == 15000.0
    assert res.risk_score == 40  # 25 (high-risk) + 15 (unusual)


def test_phase0_planned_discount_requires_24h_and_no_tamper_floor():
    # Declared < 24h in advance -> no 0.4x discount
    res_late = assess_layer2(
        Layer2Request(
            events=[SequenceEvent("FD_LIQUIDATION", 10), SequenceEvent("NEW_BENEFICIARY", 5)],
            is_declared_planned=True,
            declared_hours_in_advance=12.0,
        )
    )
    assert res_late.risk_score == 25

    # Tamper floor active (LIMIT_INCREASE + SAFETY_RULE_DISABLED) -> never discounted
    res_tamper = assess_layer2(
        Layer2Request(
            events=[
                SequenceEvent("LIMIT_INCREASE", 5),
                SequenceEvent("SAFETY_RULE_DISABLED", 2),
            ],
            is_declared_planned=True,
            declared_hours_in_advance=48.0,
        )
    )
    assert res_tamper.risk_score == 60


def test_phase0_beneficiary_plus_qr_capped_at_35():
    res = assess_layer1(
        Layer1Request(
            transaction_type="QR",
            payee_upi_id="refund.support@okaxis",  # +25
            qr_link="qr://fast-refund-portal",     # +20 -> capped at 35
            amount=1000,
            user_median_amount=2000,
        )
    )
    assert res.risk_score == 35


def test_phase0_guardian_cannot_release_critical_hold():
    from fastapi.testclient import TestClient
    from main import app

    client = TestClient(app)
    r = client.post(
        "/api/decision",
        json={
            "actor": "GUARDIAN",
            "action": "GUARDIAN_APPROVE",
            "risk_level": "CRITICAL",
            "risk_score": 90,
        },
    )
    assert r.status_code == 403


def test_phase0_edited_ledger_row_fails_verification():
    from rekha_engine.ledger import DutyOfCareLedger

    led = DutyOfCareLedger()
    led.append("TEST_EVENT", {"risk_score": 65})
    assert led.verify_chain()[0] is True
    led.tamper_row(0)
    ok, msg = led.verify_chain()
    assert ok is False
    assert "tampering detected" in msg.lower()
    led.reset()


def test_phase0_event_exactly_72h_old_is_ignored():
    res = assess_layer2(
        Layer2Request(events=[SequenceEvent("FD_LIQUIDATION", hours_ago=72.0)])
    )
    assert res.risk_score == 0
    assert res.triggered_events == []


def test_self_reported_questions_trigger_dont_pay_without_adding_points():
    from fastapi.testclient import TestClient
    from main import app

    client = TestClient(app)
    for field in ("active_unknown_call", "told_keep_secret", "asked_screen_share"):
        r = client.post(
            "/api/checks",
            json={
                "transaction_type": "PAY",
                "payee_upi_id": "friend@okicici",
                "amount": 500,
                "is_new_beneficiary": False,
                field: True,
            },
        )
        assert r.status_code == 200
        data = r.json()
        assert data["risk_score"] == 0
        assert data["dont_pay_yet"] is True


def test_counterfactual_explanations_and_benchmark():
    from rekha_engine.coercion_dna import counterfactual_explanations
    from rekha_engine.benchmark import run_benchmark

    cf = counterfactual_explanations(
        Layer2Request(
            events=[
                SequenceEvent("FD_LIQUIDATION", 36),
                SequenceEvent("NEW_BENEFICIARY", 24),
                SequenceEvent("LIMIT_INCREASE", 12),
                SequenceEvent("SAFETY_RULE_DISABLED", 2),
            ]
        )
    )
    assert len(cf) == 4
    assert any("instead of 85" in line for line in cf)

    bench = run_benchmark(300)
    assert len(bench["models"]) == 3
    model_c = bench["models"][2]
    assert model_c["fpr"] < bench["models"][0]["fpr"]
    assert model_c["avg_lead_time_h"] > bench["models"][0]["avg_lead_time_h"]


def test_rekha_2_2_contextual_slow_prep_and_risk_evolution():
    from fastapi.testclient import TestClient
    from main import app

    res = assess_layer2(
        Layer2Request(
            events=[
                SequenceEvent("FD_LIQUIDATION", 60),
                SequenceEvent("NEW_BENEFICIARY", 40),
                SequenceEvent("LIMIT_INCREASE", 15),
            ],
            is_declared_planned=False,
        )
    )
    assert res.risk_score == 55
    assert res.recommended_action == "INDEPENDENT_VERIFICATION"

    client = TestClient(app)
    evo = client.post(
        "/api/risk-evolution",
        json={
            "events": [
                {"event_type": "FD_LIQUIDATION", "hours_ago": 60},
                {"event_type": "NEW_BENEFICIARY", "hours_ago": 40},
                {"event_type": "LIMIT_INCREASE", "hours_ago": 15},
            ],
            "is_declared_planned": False,
        },
    )
    assert evo.status_code == 200
    assert [s["updated_score"] for s in evo.json()] == [10, 25, 55]


def test_scam_intelligence_graph():
    from rekha_engine.scam_graph import build_scam_graph

    res = build_scam_graph()
    assert res["nodes"] >= 7
    assert res["suspicious_hubs"][0]["entity"] == "refund.support@okaxis"
    assert res["suspicious_hubs"][0]["connections"] == 3


def test_complete_investigation_flow():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    g_h = {"Authorization": f"Bearer {create_sandbox_token('g_flow', 'guardian')}"}
    c = client.post("/api/cases", json={"amount": 25000, "payee_upi_id": "refund.support@okaxis"}, headers=g_h).json()
    cid = c["case_id"]
    assert c["status"] == "PENDING"

    # Reject without reason -> 400
    bad = client.post(f"/api/cases/{cid}/action", json={"action": "REJECT", "reason": ""}, headers=g_h)
    assert bad.status_code == 400

    # Escalate then Reject with reason
    esc = client.post(f"/api/cases/{cid}/action", json={"action": "ESCALATE", "reason": "Coercion suspected"}, headers=g_h).json()
    assert esc["status"] == "ESCALATED"
    rej = client.post(f"/api/cases/{cid}/action", json={"action": "REJECT", "reason": "Confirmed mule", "actor": "GUARDIAN"}, headers=g_h).json()
    assert rej["status"] == "RESOLVED"
    assert client.get("/api/ledger/verify").json()["verified"] is True


def test_phase5_auth_rbac_and_expired_token():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    assert client.post("/api/auth/login", json={"username": "admin", "password": "wrong"}).status_code == 401

    adm = create_sandbox_token("admin", "admin")
    inv = create_sandbox_token("investigator1", "bank_reviewer")

    # Non-admin cannot register users
    assert client.post(
        "/api/auth/register",
        json={"username": "u2", "password": "p2", "role": "guardian"},
        headers={"Authorization": f"Bearer {inv}"},
    ).status_code == 403

    import uuid
    uname = f"u2_{uuid.uuid4().hex[:6]}"
    # Admin can register users
    assert client.post(
        "/api/auth/register",
        json={"username": uname, "password": "p2", "role": "guardian"},
        headers={"Authorization": f"Bearer {adm}"},
    ).status_code == 200

    # Expired token rejected
    expired = create_sandbox_token("admin", "admin", expires_seconds=-10)
    assert client.get("/api/payer/assessments", headers={"Authorization": f"Bearer {expired}"}).status_code == 401

    # Investigator cannot approve a case
    c = client.post("/api/cases", json={"amount": 25000, "payee_upi_id": "refund.support@okaxis"}, headers={"Authorization": f"Bearer {inv}"}).json()
    assert client.post(
        f"/api/cases/{c['case_id']}/action",
        json={"action": "APPROVE", "reason": "Looks fine"},
        headers={"Authorization": f"Bearer {inv}"},
    ).status_code == 403

    # Logout revokes token
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {adm}"}).status_code == 200
    assert client.get("/api/payer/assessments", headers={"Authorization": f"Bearer {adm}"}).status_code == 401


def test_phase8_end_to_end_journey():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    # 1. Admin token
    adm_tok = create_sandbox_token("admin", "admin")
    import uuid
    gname = f"e2e_guard_{uuid.uuid4().hex[:6]}"
    iname = f"e2e_inv_{uuid.uuid4().hex[:6]}"
    # 2. Creates users
    assert client.post(
        "/api/auth/register",
        json={"username": gname, "password": "pw", "role": "guardian"},
        headers={"Authorization": f"Bearer {adm_tok}"},
    ).status_code == 200
    assert client.post(
        "/api/auth/register",
        json={"username": iname, "password": "pw", "role": "bank_reviewer"},
        headers={"Authorization": f"Bearer {adm_tok}"},
    ).status_code == 200
    # 3. Investigator logs in
    inv_tok = client.post("/api/auth/login", json={"username": iname, "password": "pw"}).json()["access_token"]
    assert inv_tok
    # 4. Suspicious transaction is created
    c = client.post("/api/cases", json={"amount": 25000, "payee_upi_id": "refund.support@okaxis"}, headers={"Authorization": f"Bearer {inv_tok}"}).json()
    cid = c["case_id"]
    # 5. Case appears in investigation queue
    q = client.get("/api/cases", headers={"Authorization": f"Bearer {inv_tok}"}).json()
    assert any(item["case_id"] == cid for item in q)
    # 6. Guardian logs in
    g_tok = client.post("/api/auth/login", json={"username": gname, "password": "pw"}).json()["access_token"]
    # 7-8. Guardian reviews & holds the transaction
    held = client.post(
        f"/api/cases/{cid}/action",
        json={"action": "HOLD", "reason": "Reviewing", "actor": "GUARDIAN"},
        headers={"Authorization": f"Bearer {g_tok}"},
    ).json()
    assert held["status"] == "UNDER_INVESTIGATION"
    # 9-11. Audit ledger records action, dashboard metrics update, audit verification succeeds
    metrics = client.get("/api/dashboard/metrics", headers={"Authorization": f"Bearer {g_tok}"}).json()
    assert metrics["total_flagged"] >= 1
    assert client.get("/api/audit/verify").json()["verified"] is True
    # 12-13. Guardian logs out & revoked token is rejected
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {g_tok}"}).status_code == 200
    assert client.get("/api/payer/assessments", headers={"Authorization": f"Bearer {g_tok}"}).status_code == 401


def test_phase11_audit_persists_and_detects_tampering():
    from rekha_engine.ledger import DutyOfCareLedger

    led = DutyOfCareLedger()
    led.reset()
    led.append("TEST_PERSIST", {"amount": 5000})
    # New instance simulating restart
    led2 = DutyOfCareLedger()
    ok, _ = led2.verify_chain()
    assert ok is True
    assert len(led2.entries()) == 1
    led2.tamper_row(0)
    ok2, msg = led2.verify_chain()
    assert ok2 is False
    assert "tampering detected" in msg.lower()
    led2.reset()


def test_coached_victim_all_no_answers_and_reverse_legit_case():
    from fastapi.testclient import TestClient
    from main import app

    client = TestClient(app)
    # Coached victim answers "No" to all 3 questions, but simulated bank feed has 3 slow-prep events
    res = client.post(
        "/api/assess/fused",
        json={
            "layer1": {
                "transaction_type": "PAY",
                "payee_upi_id": "unknown@okaxis",
                "amount": 5000,
                "is_new_beneficiary": True,
                "active_unknown_call": False,
                "told_keep_secret": False,
                "asked_screen_share": False,
            },
            "layer2": {
                "events": [
                    {"event_type": "FD_LIQUIDATION", "hours_ago": 48},
                    {"event_type": "NEW_BENEFICIARY", "hours_ago": 24},
                    {"event_type": "LIMIT_INCREASE", "hours_ago": 12},
                ],
                "is_declared_planned": False,
            },
        },
    ).json()
    assert res["layer2"]["recommended_action"] == "INDEPENDENT_VERIFICATION"
    assert client.get("/api/audit/verify").json()["verified"] is True

    # Reverse case: legitimate user declares planned house deposit 24h+ in advance
    legit = client.post(
        "/api/assess/fused",
        json={
            "layer1": {
                "transaction_type": "PAY",
                "payee_upi_id": "landlord@okicici",
                "amount": 50000,
                "user_median_amount": 20000,
                "is_new_beneficiary": True,
                "active_unknown_call": False,
                "told_keep_secret": False,
                "asked_screen_share": False,
            },
            "layer2": {
                "events": [
                    {"event_type": "FD_LIQUIDATION", "hours_ago": 48},
                    {"event_type": "NEW_BENEFICIARY", "hours_ago": 24},
                    {"event_type": "LARGE_FIRST_TRANSFER", "hours_ago": 1},
                ],
                "is_declared_planned": True,
                "declared_hours_in_advance": 24.0,
            },
        },
    ).json()
    assert legit["layer2"]["risk_level"] == "LOW"


def test_features_2_to_7_end_to_end():
    from fastapi.testclient import TestClient
    from main import app

    client = TestClient(app)

    # Feature 2: Fake collect explainer
    col = client.post(
        "/api/checks",
        json={
            "transaction_type": "COLLECT_REQUEST",
            "payee_upi_id": "refund.support@okaxis",
            "amount": 25000,
            "note": "Refund pending. Approve to receive.",
        },
    ).json()
    assert "debits your account" in col["explanation"].lower()

    # Feature 3: Merchant checkout allow / warn / hold via /v1/assess
    h = {"X-API-Key": "pk_sandbox_bank_alpha"}
    allow = client.post("/v1/assess", json={"layer1": {"transaction_type": "PAY", "payee_upi_id": "shop@okicici", "amount": 500, "is_new_beneficiary": False}, "layer2": {"events": []}}, headers=h).json()
    warn = client.post("/v1/assess", json={"layer1": {"transaction_type": "PAY", "payee_upi_id": "refund.support@okaxis", "amount": 25000}, "layer2": {"events": []}}, headers=h).json()
    hold = client.post("/v1/assess", json={"layer1": {"transaction_type": "PAY", "payee_upi_id": "new@okaxis", "amount": 480000}, "layer2": {"events": [{"event_type": "FD_LIQUIDATION", "hours_ago": 2}, {"event_type": "NEW_BENEFICIARY", "hours_ago": 1}, {"event_type": "LIMIT_INCREASE", "hours_ago": 0.5}, {"event_type": "LARGE_FIRST_TRANSFER", "hours_ago": 0}]}}, headers=h).json()
    assert allow["risk_level"] == "LOW"
    assert warn["risk_level"] in ("MEDIUM", "HIGH")
    assert hold["risk_level"] == "CRITICAL"

    # Feature 5: Scam message checker (EN + HI + genuine)
    scam_en = client.post("/api/message-check", json={"text": "You are under digital arrest, pay now"}).json()
    scam_hi = client.post("/api/message-check", json={"text": "आप डिजिटल अरेस्ट में हैं"}).json()
    gen_en = client.post("/api/message-check", json={"text": "Your A/c XX1234 is credited with Rs 500"}).json()
    assert scam_en["flagged"] is True
    assert scam_hi["flagged"] is True
    assert gen_en["flagged"] is False
    assert "safe" not in gen_en["verdict"].lower()

    # Hinglish scam + genuine look-alike
    hinglish_scam = client.post("/api/message-check", json={"text": "Aapka account block ho jayega, abhi bhejo"}).json()
    hinglish_legit = client.post("/api/message-check", json={"text": "Aapka parcel delivered ho gaya"}).json()
    assert hinglish_scam["flagged"] is True
    assert hinglish_legit["flagged"] is False


def test_merchant_hold_on_55_point_slow_prep():
    from fastapi.testclient import TestClient
    from main import app

    client = TestClient(app)
    res = client.post(
        "/v1/assess",
        json={
            "layer1": {"transaction_type": "PAY", "payee_upi_id": "new@okaxis", "amount": 5000},
            "layer2": {
                "events": [
                    {"event_type": "FD_LIQUIDATION", "hours_ago": 48},
                    {"event_type": "NEW_BENEFICIARY", "hours_ago": 24},
                    {"event_type": "LIMIT_INCREASE", "hours_ago": 12},
                ]
            },
        },
        headers={"X-API-Key": "pk_sandbox_bank_alpha"},
    ).json()
    assert res["recommended_action"] == "BANK_SIDE_HOLD_REVIEW"
    assert "hold_id" in res


def test_hinglish_negation_awareness():
    from fastapi.testclient import TestClient
    from main import app

    client = TestClient(app)
    for safe_msg in (
        "Kisi ko bhi OTP batao mat, bank kabhi nahi maangta.",
        "Fraud se bachein: police case ke naam par paise na bhejein.",
        "Screen share karo mat, chahe caller bank ka ho.",
    ):
        assert client.post("/api/message-check", json={"text": safe_msg}).json()["flagged"] is False

    # "mat" before kaato must NOT clear OTP batao
    assert client.post("/api/message-check", json={"text": "Phone mat kaato, OTP batao"}).json()["flagged"] is True

    # Threats with "nahi toh", "na bheja to", "karo na", "der mat karo" must still be flagged
    for threat in (
        "OTP batao nahi toh account block ho jayega.",
        "Abhi bhejo, na bheja to police case hoga.",
        "Screen share karo na, sir.",
        "OTP batao, der mat karo",
        "Share OTP now or your account will be blocked",
        "Your KYC is suspended. Click the link",
    ):
        assert client.post("/api/message-check", json={"text": threat}).json()["flagged"] is True

    assert client.post("/api/message-check", json={"text": "Never share your screen with anyone"}).json()["flagged"] is False


def test_feedback_requires_analyst_role():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    payer_tok = create_sandbox_token("payer_x", "payer")
    inv_tok = create_sandbox_token("inv_x", "bank_reviewer")
    assert client.post("/api/cases/case_demo/feedback", json={"label": "FALSE_ALARM"}, headers={"Authorization": f"Bearer {payer_tok}"}).status_code == 403
    assert client.post("/api/cases/case_demo/feedback", json={"label": "FALSE_ALARM"}, headers={"Authorization": f"Bearer {inv_tok}"}).status_code == 200


def test_unrelated_guardian_refused_and_cooling_off():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    p_tok = create_sandbox_token("payer_g", "payer")
    g1_tok = create_sandbox_token("guard_1", "guardian")
    g2_tok = create_sandbox_token("guard_2", "guardian")

    client.post("/api/guardian/invite", json={"guardian_uid": "guard_1"}, headers={"Authorization": f"Bearer {p_tok}"})
    # Unrelated guardian2 cannot accept
    assert client.post("/api/guardian/accept/payer_g", headers={"Authorization": f"Bearer {g2_tok}"}).status_code == 404
    # Intended guardian1 enters 24h COOLING_OFF (not immediately ACTIVE)
    acc = client.post("/api/guardian/accept/payer_g", headers={"Authorization": f"Bearer {g1_tok}"}).json()
    assert acc["status"] == "COOLING_OFF"


def test_p0_security_requires_auth_and_role():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    # Sandbox token disabled when DEMO_MODE=false
    assert client.post("/api/auth/sandbox-token", json={"uid": "x", "role": "admin"}).status_code == 404

    # Unauthenticated requests -> 401
    assert client.post("/api/cases", json={"amount": 1000}).status_code == 401
    assert client.get("/api/cases").status_code == 401
    assert client.post("/api/cases/c1/action", json={"action": "APPROVE", "reason": "ok"}).status_code == 401
    assert client.post("/api/rules", json={"new_payee_cooling_off_limit": 5000, "cooling_off_minutes": 10}).status_code == 401
    assert client.get("/api/ledger").status_code == 401
    assert client.get("/api/checks").status_code == 401
    assert client.get("/api/dashboard/metrics").status_code == 401
    assert client.post("/api/guardian/reply/chk_1", json={"reply": "DONT_PAY"}).status_code == 401

    # Wrong role -> 403
    payer_tok = create_sandbox_token("p1", "payer")
    assert client.post("/api/rules", json={"new_payee_cooling_off_limit": 5000, "cooling_off_minutes": 10}, headers={"Authorization": f"Bearer {payer_tok}"}).status_code == 403
    assert client.get("/api/cases", headers={"Authorization": f"Bearer {payer_tok}"}).status_code == 403
    assert client.get("/api/ledger", headers={"Authorization": f"Bearer {payer_tok}"}).status_code == 403


def test_payment_check_reads_server_bank_feed():
    from fastapi.testclient import TestClient
    import main
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(main.app)
    assert client.post("/api/bank-feed/load-coercion").status_code == 401

    prev_demo = main.DEMO_MODE
    main.DEMO_MODE = True
    try:
        adm_tok = create_sandbox_token("admin_feed_test", "admin")
        adm_hdr = {"Authorization": f"Bearer {adm_tok}"}
        assert client.post("/api/bank-feed/load-coercion", headers=adm_hdr).status_code == 200
        assert client.get("/api/bank-feed", headers=adm_hdr).json()["loaded"] == 4

        res = client.post(
            "/api/checks",
            headers=adm_hdr,
            json={
                "transaction_type": "PAY",
                "payee_upi_id": "friend@okicici",
                "amount": 500,
                "is_new_beneficiary": False,
                "active_unknown_call": False,
                "told_keep_secret": False,
                "asked_screen_share": False,
            },
        ).json()
        assert res["dont_pay_yet"] is True
        assert "FD_LIQUIDATION" in res["reason_codes"]
        assert res["bank_context"] == "simulated"
        assert res["verification"] == "bank"
        assert {"code": "FD_LIQUIDATION", "source": "simulated_bank_feed"} in res["evidence"]

        other_tok = create_sandbox_token("other_payer", "payer")
        other_res = client.post(
            "/api/checks",
            headers={"Authorization": f"Bearer {other_tok}"},
            json={
                "transaction_type": "PAY",
                "payee_upi_id": "friend@okicici",
                "amount": 500,
                "is_new_beneficiary": False,
                "active_unknown_call": False,
                "told_keep_secret": False,
                "asked_screen_share": False,
            },
        ).json()
        assert other_res["dont_pay_yet"] is False
        assert other_res["bank_context"] == "unavailable"
        assert other_res["verification"] is None

        client.post("/api/bank-feed/clear", headers=adm_hdr)
        clean = client.post(
            "/api/checks",
            headers=adm_hdr,
            json={
                "transaction_type": "PAY",
                "payee_upi_id": "friend@okicici",
                "amount": 500,
                "is_new_beneficiary": False,
                "active_unknown_call": False,
                "told_keep_secret": False,
                "asked_screen_share": False,
            },
        ).json()
        assert clean["dont_pay_yet"] is False
    finally:
        main.DEMO_MODE = prev_demo


def test_payment_check_collect_request_warns_money_leaves():
    from fastapi.testclient import TestClient
    from main import app

    client = TestClient(app)
    res = client.post(
        "/api/checks",
        json={
            "transaction_type": "COLLECT_REQUEST",
            "payee_upi_id": "unknown.shop@ybl",
            "amount": 5000,
            "note": "",
            "is_new_beneficiary": True,
            "active_unknown_call": False,
            "told_keep_secret": False,
            "asked_screen_share": False,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["transaction_type"] == "COLLECT_REQUEST"
    assert data["dont_pay_yet"] is True
    assert data["risk_level"] != "LOW"
    assert "SUSPICIOUS_COLLECT" in data["reason_codes"]
    assert data["verification"] == "collect"
    assert {"code": "SUSPICIOUS_COLLECT", "source": "payment_input"} in data["evidence"]


def test_hindi_collect_request_logs_lang_and_reason_codes():
    from fastapi.testclient import TestClient
    import main

    client = TestClient(main.app)
    res = client.post(
        "/api/checks",
        json={
            "transaction_type": "COLLECT_REQUEST",
            "payee_upi_id": "unknown.shop@ybl",
            "amount": 5000,
            "note": "",
            "is_new_beneficiary": True,
            "active_unknown_call": False,
            "told_keep_secret": False,
            "asked_screen_share": False,
            "lang": "hi",
        },
    )
    assert res.status_code == 200
    check_id = res.json()["check_id"]
    entries = [e for e in main.ledger.entries() if e.get("payload", {}).get("check_id") == check_id]
    assert len(entries) == 1
    p = entries[0]["payload"]
    assert p["lang"] == "hi"
    assert "SUSPICIOUS_COLLECT" in p["reason_codes"]


def test_assess_layer1_endpoint_returns_200():
    from fastapi.testclient import TestClient
    from main import app

    client = TestClient(app)
    res = client.post("/api/assess/layer1", json={"transaction_type": "PAY", "payee_upi_id": "friend@okicici", "amount": 500})
    assert res.status_code == 200


def test_prior_assessments_are_not_misreported_as_completed_payments_or_profile_baselines(monkeypatch):
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    monkeypatch.setenv("REKHA_V2_ENABLED", "false")

    client = TestClient(app)
    hdr = {"Authorization": f"Bearer {create_sandbox_token('hist_user_1', 'payer')}"}

    # A completed REKHA check is not evidence that a bank payment occurred.
    r1 = client.post(
        "/api/checks",
        headers=hdr,
        json={
            "transaction_type": "PAY",
            "payee_upi_id": "tea.shop@okicici",
            "amount": 1000,
            "is_new_beneficiary": False,
            "active_unknown_call": False,
            "told_keep_secret": False,
            "asked_screen_share": False,
        },
    ).json()
    assert r1["dont_pay_yet"] is False

    # No statement profile is configured, so recipient and amount history stay unknown.
    r2 = client.post(
        "/api/checks",
        headers=hdr,
        json={
            "transaction_type": "PAY",
            "payee_upi_id": "tea.shop@okicici",
            "amount": 1000,
            "active_unknown_call": False,
            "told_keep_secret": False,
            "asked_screen_share": False,
        },
    ).json()
    assert r2["payee_history_used"] is False
    assert r2["is_new_beneficiary"] is True
    assert r2["user_median_amount"] is None

    # Do not claim an amount anomaly without a customer-owned statement baseline.
    r3 = client.post(
        "/api/checks",
        headers=hdr,
        json={
            "transaction_type": "PAY",
            "payee_upi_id": "brand.new@ybl",
            "amount": 10000,
            "active_unknown_call": False,
            "told_keep_secret": False,
            "asked_screen_share": False,
        },
    ).json()
    assert r3["is_new_beneficiary"] is True
    assert r3["user_median_amount"] is None
    assert "HIGH_AMOUNT" not in r3["reason_codes"]


def test_community_flagged_upi_after_two_reports():
    from fastapi.testclient import TestClient
    from main import app
    from rekha_engine.auth import create_sandbox_token

    client = TestClient(app)
    upi = "community.scam@ybl"

    def headers(name, role="payer"):
        return {"Authorization": f"Bearer {create_sandbox_token(name, role)}"}

    destination = {"upi_id": upi}
    payment = {"transaction_type": "PAY", "payee_upi_id": upi, "amount": 500}
    assert client.post("/api/reports", json=destination).status_code == 200
    first = client.post("/api/reports", json=destination, headers=headers("reporter1")).json()
    duplicate = client.post("/api/reports", json=destination, headers=headers("reporter1")).json()
    assert duplicate == {"status": "duplicate", "report_id": first["report_id"]}
    assert "COMMUNITY_FLAGGED" not in client.post("/api/checks", json=payment).json()["reason_codes"]
    assert client.post("/api/reports", json=destination, headers=headers("reporter2")).status_code == 200
    result = client.post("/api/checks", json=payment).json()
    assert result["dont_pay_yet"] and result["risk_level"] == "LOW"
    assert "COMMUNITY_FLAGGED" in result["reason_codes"]

    review = "/api/reports/" + first["report_id"] + "/review"
    assert client.post(review, headers=headers("reporter1"), json={"evidence_checked": True}).status_code == 403
    reviewer = headers("report_reviewer", "bank_reviewer")
    assert client.post(review, headers=reviewer, json={"evidence_checked": True}).status_code == 200
    groups = client.get("/api/report-destinations", headers=reviewer).json()
    group = next(group for group in groups if group["upi_id"] == upi)
    assert group["distinct_accounts"] == 2 and group["anonymous_count"] == 1
    assert any(report["review_status"] == "EVIDENCE_CHECKED" for report in group["reports"])

    # Coached 24h+ advance declaration with 4 coercion events (including tamper floor)
    coached_decl = client.post(
        "/api/assess/fused",
        json={
            "layer1": {
                "transaction_type": "PAY",
                "payee_upi_id": "mule@okaxis",
                "amount": 100000,
                "is_new_beneficiary": True,
                "active_unknown_call": False,
                "told_keep_secret": False,
                "asked_screen_share": False,
            },
            "layer2": {
                "events": [
                    {"event_type": "FD_LIQUIDATION", "hours_ago": 48},
                    {"event_type": "NEW_BENEFICIARY", "hours_ago": 36},
                    {"event_type": "LIMIT_INCREASE", "hours_ago": 24},
                    {"event_type": "SAFETY_RULE_DISABLED", "hours_ago": 12},
                ],
                "is_declared_planned": True,
                "declared_hours_in_advance": 24.0,
            },
        },
    ).json()
    assert coached_decl["fused_score"] >= 80
    assert coached_decl["risk_level"] == "CRITICAL"

def test_live_checkout_reassesses_and_checks_current_revision(monkeypatch):
    import main
    from fastapi.testclient import TestClient

    monkeypatch.setattr(main, "DEMO_MODE", True)
    client = TestClient(main.app)
    headers = {"X-API-Key": "pk_sandbox_bank_alpha"}
    for coercion, expected_score in ((True, 55), (False, 35)):
        events = [{"event_type": "NEW_BENEFICIARY", "hours_ago": 24}]
        if coercion:
            events.append({"event_type": "FD_LIQUIDATION", "hours_ago": 36})
        response = client.post("/v1/demo/checkouts", headers=headers, json={
            "layer1": {"transaction_type": "PAY", "amount": 50000, "payee_upi_id": "merchant@test"},
            "layer2": {"events": events},
        })
        assert response.status_code == 200
        initial = response.json()
        assert initial["result"]["risk_level"] == "LOW"
        path = "/v1/demo/checkouts/" + initial["checkout_id"]
        assert client.get(path).status_code in (401, 403)
        assert client.post(path + "/limit-increase", headers=headers).json() == {"revision": 1}
        assert client.post(path + "/limit-increase", headers=headers).json() == {"revision": 1}
        updated = client.get(path, headers=headers).json()
        assert updated["result"]["fused_score"] == expected_score
        assert client.post(path + "/confirm", headers=headers, json={"revision": 0}).status_code == 409
        assert client.post(path + "/confirm", headers=headers, json={"revision": 1}).status_code == 409
        decision = client.post(path + "/confirm", headers=headers, json={
            "revision": 1, "independently_verified": True,
        })
        assert decision.status_code == (409 if coercion else 200)
        if not coercion:
            assert decision.json()["confirmed"]
