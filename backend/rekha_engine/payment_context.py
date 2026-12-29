"""Context checks for customer-supplied payment evidence."""

import re

RECEIVE_REQUEST = re.compile(
    r"\b(?:scan|approve|accept|tap|enter)\b[^.!?\n]{0,100}?"
    r"\b(?:to (?:receive|claim|get)|and (?:receive|claim|get))\b[^.!?\n]{0,70}?"
    r"\b(?:refund|cashback|reward|prize|money|payment)\b",
    re.IGNORECASE,
)
NON_INSTRUCTION_PREFIX = re.compile(
    r"\b(?:never|do not|don't|not|avoid|shouldn't|mustn't|no need to|warns? (?:you )?not to)\b",
    re.IGNORECASE,
)
UPI_ID = re.compile(r"[a-z0-9_.+-]+@[a-z0-9.-]+", re.IGNORECASE)


def payment_context(message, original_payee, actual_payee, transaction_type, qr_link):
    evidence = {}
    if transaction_type == "COLLECT_REQUEST" or (
        transaction_type == "QR" and qr_link and qr_link.strip().lower().startswith("upi://pay?")
    ):
        for match in RECEIVE_REQUEST.finditer(message):
            prefix = re.split(r"[.!?\n]", message[:match.start()])[-1]
            if not NON_INSTRUCTION_PREFIX.search(prefix):
                evidence["PAYMENT_DIRECTION_MISMATCH"] = {
                    "message_excerpt": match.group(),
                    "direction": "OUTGOING",
                }
                break

    expected = original_payee.strip().lower()
    actual = actual_payee.strip().lower()
    if expected and not UPI_ID.fullmatch(expected):
        raise ValueError("Enter a valid UPI ID from the original invoice")
    if expected and UPI_ID.fullmatch(actual) and expected != actual:
        evidence["INVOICE_PAYEE_MISMATCH"] = {
            "invoice_payee": expected,
            "payment_payee": actual,
        }
    return evidence
