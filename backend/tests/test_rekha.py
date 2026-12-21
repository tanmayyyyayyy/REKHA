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


def test_phase0_event_exactly_72h_old_is_ignored():
    res = assess_layer2(
        Layer2Request(events=[SequenceEvent("FD_LIQUIDATION", hours_ago=72.0)])
    )
    assert res.risk_score == 0
    assert res.triggered_events == []
