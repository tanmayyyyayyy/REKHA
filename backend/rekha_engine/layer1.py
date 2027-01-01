"""Layer 1: Single Payment Intelligence (PAY, COLLECT_REQUEST, QR)."""

from __future__ import annotations

import math
import time
from dataclasses import dataclass, field
from typing import Literal
from urllib.parse import parse_qs, urlparse

from .config import (
    HIGH_RISK_UPI_IDS,
    RISKY_QR_DESTINATIONS,
    SUSPICIOUS_COLLECT_KEYWORDS,
    SUSPICIOUS_FREQUENCY_COUNT,
    UNUSUAL_AMOUNT_MULTIPLIER,
)

RiskLevel = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
TransactionType = Literal["PAY", "COLLECT_REQUEST", "QR"]


def score_to_band(score: int) -> RiskLevel:
    if score < 30:
        return "LOW"
    if score < 60:
        return "MEDIUM"
    if score < 80:
        return "HIGH"
    return "CRITICAL"


def recommended_action_for_band(band: RiskLevel) -> str:
    return {
        "LOW": "ALLOW",
        "MEDIUM": "WARNING_EXTRA_VERIFICATION",
        "HIGH": "STRONG_WARNING_GUARDIAN_NOTICE_BANK_REVIEW",
        "CRITICAL": "SIMULATED_BANK_HOLD_GUARDIAN_ALERT",
    }[band]


def parse_upi_intent(
    transaction_type: TransactionType,
    payee_upi_id: str = "",
    amount: float = 0.0,
    note: str = "",
    qr_link: str | None = None,
) -> tuple[TransactionType, str, float, str]:
    """Extract type, payee UPI ID, amount, and note; parses upi://pay links for QR."""
    if qr_link and qr_link.strip().lower().startswith("upi://pay"):
        parsed = urlparse(qr_link.strip())
        qs = parse_qs(parsed.query)
        payee_upi_id = qs.get("pa", [payee_upi_id])[0]
        if "am" in qs:
            try:
                amount = float(qs["am"][0])
            except ValueError:
                raise ValueError("QR payment amount is invalid")
            if not math.isfinite(amount) or amount <= 0:
                raise ValueError("QR payment amount must be positive and finite")
        note = qs.get("tn", [note])[0]
        transaction_type = "QR"
    return transaction_type, payee_upi_id.strip(), amount, note.strip()


@dataclass
class Layer1Request:
    transaction_type: TransactionType
    payee_upi_id: str = ""
    amount: float = 0.0
    note: str = ""
    qr_link: str | None = None
    user_median_amount: float | None = None
    is_new_beneficiary: bool = True
    new_payee_tx_count_1h: int = 1
    active_unknown_call: bool = False  # opt-in, adds 0 points
    screen_share_on: bool = False      # opt-in, adds 0 points


@dataclass
class Layer1Result:
    layer: int = 1
    risk_level: RiskLevel = "LOW"
    risk_score: int = 0
    transaction_type: TransactionType = "PAY"
    amount: float = 0.0
    payee_upi_id: str = ""
    risk_factors: list[str] = field(default_factory=list)
    triggered_conditions: list[str] = field(default_factory=list)
    explanation: str = ""
    recommended_action: str = "ALLOW"
    guardian_alert: bool = False
    latency_ms: float = 0.0


def assess_layer1(req: Layer1Request) -> Layer1Result:
    """Score a single payment (PAY, COLLECT_REQUEST, QR) before user confirmation."""
    start = time.perf_counter()
    tx_type, payee_id, amount, note = parse_upi_intent(
        req.transaction_type, req.payee_upi_id, req.amount, req.note, req.qr_link
    )
    if not math.isfinite(amount) or amount <= 0:
        raise ValueError("Payment amount must be positive and finite")

    factors: list[str] = []
    conditions: list[str] = []
    explanation_parts: list[str] = []

    base_score = 0
    recipient_score = 0
    payee_lower = payee_id.lower()
    note_lower = note.lower()

    # 1. Deceptive/suspicious collect request (+25)
    is_suspicious_collect = tx_type == "COLLECT_REQUEST" and (
        any(kw in note_lower for kw in SUSPICIOUS_COLLECT_KEYWORDS)
        or payee_lower in HIGH_RISK_UPI_IDS
        or req.is_new_beneficiary
    )
    if is_suspicious_collect:
        base_score += 25
        factors.append("Deceptive/suspicious collect request")
        conditions.append("SUSPICIOUS_COLLECT (+25)")
        explanation_parts.append(
            "This is a payment request that debits your account, not a money-receiving request."
        )

    # 2. Confirmed high-risk beneficiary (+25) replaces new/unknown (+5)
    if payee_lower in HIGH_RISK_UPI_IDS:
        recipient_score += 25
        factors.append("Confirmed high-risk beneficiary")
        conditions.append("HIGH_RISK_BENEFICIARY (+25)")
        explanation_parts.append("This UPI ID is on the high-risk watchlist.")
    elif req.is_new_beneficiary:
        recipient_score += 5
        factors.append("New/unknown beneficiary")
        conditions.append("NEW_BENEFICIARY (+5)")
        explanation_parts.append("You have not paid this recipient before.")

    # 3. Confirmed risky QR destination (+20)
    if req.qr_link and req.qr_link.strip().lower() in RISKY_QR_DESTINATIONS:
        recipient_score += 20
        factors.append("Confirmed risky QR destination")
        conditions.append("RISKY_QR (+20)")
        explanation_parts.append("This QR destination is flagged as risky.")

    # Beneficiary + QR together max 35
    if recipient_score > 35:
        recipient_score = 35
        conditions.append("RECIPIENT_CAP (max 35)")

    # 4. Unusual amount (> 3x a supplied, usable median) (+15). This is a
    # heuristic signal, not a calibrated fraud probability. Missing baselines
    # stay unknown; never substitute a hardcoded customer median.
    if (req.user_median_amount is not None and math.isfinite(req.user_median_amount)
            and req.user_median_amount > 0
            and amount > req.user_median_amount * UNUSUAL_AMOUNT_MULTIPLIER):
        base_score += 15
        factors.append("Unusual amount")
        conditions.append("UNUSUAL_AMOUNT (+15)")
        explanation_parts.append("The amount is more than 3x the supplied median reference; this rule is heuristic.")

    # 5. Suspicious frequency (3+ payments to new payees in 1 hour) (+15)
    if req.new_payee_tx_count_1h >= SUSPICIOUS_FREQUENCY_COUNT:
        base_score += 15
        factors.append("Suspicious frequency")
        conditions.append("SUSPICIOUS_FREQUENCY (+15)")
        explanation_parts.append("Multiple payments to new payees in the last hour.")

    total_score = min(base_score + recipient_score, 100)
    band = score_to_band(total_score)
    action = recommended_action_for_band(band)

    if not explanation_parts:
        explanation = "No significant immediate risk signals detected."
    else:
        explanation = " ".join(explanation_parts)

    latency_ms = round((time.perf_counter() - start) * 1000, 3)

    return Layer1Result(
        layer=1,
        risk_level=band,
        risk_score=total_score,
        transaction_type=tx_type,
        amount=amount,
        payee_upi_id=payee_id,
        risk_factors=factors,
        triggered_conditions=conditions,
        explanation=explanation,
        recommended_action=action,
        guardian_alert=band in ("HIGH", "CRITICAL"),
        latency_ms=latency_ms,
    )
