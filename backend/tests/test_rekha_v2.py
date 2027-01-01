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


def test_hybrid_phishing_ip_link_overrides_to_high():
    res = assess_hybrid_risk({
        "amount": 1000,
        "user_median_amount": 1000,
        "message": "Update KYC now at http://192.0.2.10/verify-bank",
    })
    assert res["risk_level"] == "HIGH"
    assert "PHISHING_LINK_DETECTED" in res["overrides"]
    assert any(s["signal"] == "phishing_ip_url" for s in res["signal_breakdown"])


def test_hybrid_phishing_shortener_and_tld_are_flagged():
    res = assess_hybrid_risk({
        "amount": 500,
        "user_median_amount": 1000,
        "message": "Claim reward via https://bit.ly/abc123 or https://bank-kyc.xyz/login",
    })
    names = {s["signal"] for s in res["signal_breakdown"]}
    assert "phishing_short_url" in names
    assert "phishing_suspicious_tld" in names
    assert res["score"] >= 35


def test_fraud_graph_adapter_distinct_accounts():
    from ml_pipeline.neo4j_adapter import FraudGraphAdapter

    graph = FraudGraphAdapter(uri="")
    assert graph.backend == "in_memory_fallback"
    assert graph.record_report("user_1", "scam@upi") == 1
    assert graph.record_report("user_1", "scam@upi") == 1
    assert graph.record_report("user_2", "scam@upi") == 2
    assert graph.distinct_reporter_count("scam@upi") == 2


def test_ml_benchmark_runs_cleanly():
    from ml_pipeline.train_hybrid_baseline import run_benchmark

    report = run_benchmark(n=200, seed=7)
    assert report["is_synthetic"] is True
    assert "hybrid_v2" in report["models"]
    assert 0.0 <= report["models"]["hybrid_v2"]["recall"] <= 1.0

