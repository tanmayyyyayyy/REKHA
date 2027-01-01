"""REKHA 2.0 Hybrid Risk Assessment Engine (explainable, rule + anomaly + intent)."""
from __future__ import annotations

import re
from typing import Any

SCAM_INTENT_PATTERNS: list[tuple[str, str, int]] = [
    ("DIGITAL_ARREST", r"\b(digital arrest|cbi|ncb|ed\b|cyber\s*police|customs|parcel seized|arrest warrant)\b", 40),
    ("OTP_OR_PIN_REQUEST", r"\b(share\s+otp|send\s+otp|tell\s+otp|upi\s*pin|enter\s+pin|cvv)\b", 45),
    ("KYC_IMPERSONATION", r"\b(kyc\s+(expired|blocked|update|suspend)|account\s+(blocked|frozen|suspended))\b", 30),
    ("REFUND_QR_TRAP", r"\b(refund|cashback|receive\s+(money|rs|₹)|claim\s+prize|lottery)\b", 35),
    ("JOB_OR_TASK_SCAM", r"\b(part[- ]time\s+job|telegram\s+task|like\s+and\s+earn|daily\s+income|prepaid\s+task)\b", 30),
    ("INVESTMENT_SCAM", r"\b(guaranteed\s+return|double\s+your\s+money|vip\s+trading|crypto\s+profit)\b", 30),
    ("URGENCY_SECRECY", r"\b(immediately|urgent|within\s+\d+\s+min|do\s+not\s+tell|keep\s+secret|don't\s+tell)\b", 20),
]


def assess_hybrid_risk(payload: dict[str, Any]) -> dict[str, Any]:
    """Combine behavioural anomaly, recipient signals, 72h context, scam intent, and network signals."""
    amount = float(payload.get("amount") or 0)
    median = float(payload.get("user_median_amount") or 1000)
    is_new_payee = bool(payload.get("is_new_payee"))
    is_watchlisted = bool(payload.get("is_watchlisted"))
    distinct_reports = int(payload.get("distinct_report_accounts") or 0)
    recent_events = set(payload.get("recent_events_72h") or [])
    message = str(payload.get("message") or "")
    tx_type = str(payload.get("transaction_type") or "PAY").upper()
    invoice_payee = str(payload.get("invoice_payee") or "").strip().lower()
    payee_upi = str(payload.get("payee_upi_id") or "").strip().lower()

    signals: list[dict[str, Any]] = []
    overrides: list[str] = []

    # 1. Transaction anomaly (individual baseline)
    ratio = amount / max(median, 1.0)
    if ratio >= 10:
        anomaly_pts = 20
        signals.append({"signal": "transaction_anomaly", "points": anomaly_pts, "reason": f"Amount is {ratio:.1f}x higher than your usual ₹{median:,.0f}."})
    elif ratio >= 4:
        anomaly_pts = 10
        signals.append({"signal": "transaction_anomaly", "points": anomaly_pts, "reason": f"Amount is {ratio:.1f}x higher than your usual ₹{median:,.0f}."})

    # 2. Recipient intelligence (distinct-account protection against false reports)
    if is_watchlisted:
        signals.append({"signal": "recipient_reputation", "points": 30, "reason": "Recipient UPI ID is on the high-risk watchlist."})
    elif distinct_reports >= 2:
        signals.append({"signal": "fraud_network", "points": 25, "reason": f"Reported by {distinct_reports} distinct signed-in accounts."})
    elif is_new_payee:
        signals.append({"signal": "new_recipient", "points": 8, "reason": "You have not paid this recipient before."})

    # 3. Invoice payee mismatch
    if invoice_payee and payee_upi and invoice_payee != payee_upi:
        signals.append({"signal": "invoice_mismatch", "points": 35, "reason": f"Invoice lists {invoice_payee}, but this payment goes to {payee_upi}."})
        overrides.append("INVOICE_PAYEE_MISMATCH")

    # 4. 72-hour contextual sequence
    ctx_map = {
        "FD_LIQUIDATION": (18, "A fixed deposit was broken in the last 72 hours."),
        "NEW_BENEFICIARY": (12, "A new beneficiary was added in the last 72 hours."),
        "LIMIT_INCREASE": (15, "Your transfer limit was increased in the last 72 hours."),
        "SAFETY_RULE_DISABLED": (20, "A safety rule was disabled in the last 72 hours."),
    }
    ctx_hits = [code for code in ctx_map if code in recent_events]
    for code in ctx_hits:
        pts, reason = ctx_map[code]
        signals.append({"signal": code.lower(), "points": pts, "reason": reason})
    if len(ctx_hits) >= 3:
        overrides.append("COERCION_SEQUENCE_72H")

    # 5. Multimodal / NLP scam intent detection
    matched_intents: list[str] = []
    for code, pattern, pts in SCAM_INTENT_PATTERNS:
        if re.search(pattern, message, flags=re.IGNORECASE):
            matched_intents.append(code)
            signals.append({"signal": code.lower(), "points": pts, "reason": f"Detected scam intent pattern: {code.replace('_', ' ').title()}."})
            if code in {"DIGITAL_ARREST", "OTP_OR_PIN_REQUEST"}:
                overrides.append(code)
            if code == "REFUND_QR_TRAP" and tx_type in {"PAY", "QR", "COLLECT_REQUEST"} and amount > 0:
                overrides.append("REFUND_OUTGOING_MISMATCH")

    raw_score = sum(s["points"] for s in signals)
    score = min(100, raw_score)
    if overrides:
        score = max(score, 80)

    if score >= 70 or overrides:
        level = "HIGH"
        action = "HOLD_AND_VERIFY"
        guidance = "Stop before paying. Verify independently or call 1930 if someone claims to be police or a bank."
    elif score >= 35:
        level = "MEDIUM"
        action = "WARN"
        guidance = "Pause and confirm the recipient and purpose through a trusted channel."
    else:
        level = "LOW"
        action = "ALLOW"
        guidance = "No major warning signs found. Still confirm who you are paying."

    return {
        "score": score,
        "risk_level": level,
        "recommended_action": action,
        "guidance": guidance,
        "overrides": sorted(set(overrides)),
        "matched_intents": matched_intents,
        "signal_breakdown": signals,
        "disclaimer": "Hybrid rule + anomaly prototype score. Critical coercion overrides the numeric score. Not a bank-enforced block.",
    }

