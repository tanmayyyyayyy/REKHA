from fastapi.testclient import TestClient

from main import app


def test_payment_check_returns_direction_and_invoice_mismatch_evidence():
    client = TestClient(app)
    payload = {
        "transaction_type": "QR",
        "qr_link": "upi://pay?pa=replacement@demo&am=2000",
        "invoice_payee": "original@demo",
        "request_message": "Scan this QR to receive your ₹2,000 refund.",
    }
    result = client.post("/api/checks", json=payload).json()
    evidence = {row["code"]: row for row in result["evidence"]}
    assert result["dont_pay_yet"] and result["verification"] == "refund_qr"
    assert evidence["PAYMENT_DIRECTION_MISMATCH"]["message_excerpt"] in payload["request_message"]
    assert evidence["PAYMENT_DIRECTION_MISMATCH"]["direction"] == "OUTGOING"
    assert evidence["INVOICE_PAYEE_MISMATCH"]["payment_payee"] == "replacement@demo"

    clean = client.post("/api/checks", json={
        **payload, "request_message": "Your refund has been credited.",
        "invoice_payee": "REPLACEMENT@DEMO",
    }).json()
    assert not clean["dont_pay_yet"]
    negated = client.post("/api/checks", json={
        **payload, "request_message": "Never scan a QR to receive a refund.",
    }).json()
    assert "PAYMENT_DIRECTION_MISMATCH" not in negated["reason_codes"]
