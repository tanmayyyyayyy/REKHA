from risk_v2 import assess_hybrid_risk


def test_hybrid_normal_payment_is_low_risk():
    res = assess_hybrid_risk({
        "amount": 500,
        "user_median_amount": 800,
        "is_new_payee": False,
        "distinct_report_accounts": 0,
        "recent_events_72h": [],
        "message": "",
    })
    assert res["risk_level"] == "LOW"
    assert res["recommended_action"] == "ALLOW"
    assert res["overrides"] == []


def test_hybrid_refund_qr_mismatch_overrides_to_high():
    res = assess_hybrid_risk({
        "amount": 20000,
        "user_median_amount": 1000,
        "transaction_type": "QR",
        "message": "Scan this QR to receive your Rs 20,000 refund immediately",
    })
    assert res["risk_level"] == "HIGH"
    assert res["recommended_action"] == "HOLD_AND_VERIFY"
    assert "REFUND_OUTGOING_MISMATCH" in res["overrides"]
    assert res["score"] >= 80


def test_hybrid_single_report_does_not_flag_fraud_network():
    res = assess_hybrid_risk({
        "amount": 500,
        "user_median_amount": 1000,
        "distinct_report_accounts": 1,
    })
    assert not any(s["signal"] == "fraud_network" for s in res["signal_breakdown"])


def test_hybrid_72h_coercion_sequence_and_digital_arrest():
    res = assess_hybrid_risk({
        "amount": 85000,
        "user_median_amount": 1500,
        "is_new_payee": True,
        "recent_events_72h": ["FD_LIQUIDATION", "NEW_BENEFICIARY", "LIMIT_INCREASE"],
        "message": "You are under digital arrest by CBI. Keep secret.",
    })
    assert res["risk_level"] == "HIGH"
    assert "COERCION_SEQUENCE_72H" in res["overrides"]
    assert "DIGITAL_ARREST" in res["overrides"]

