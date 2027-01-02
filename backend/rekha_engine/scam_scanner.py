"""Local, explainable scanner helpers. No network access or model inference."""

from __future__ import annotations

import ipaddress
import re
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit
from typing import Any, Callable


MAX_SCAN_CHARS = 24_000
URL_RE = re.compile(r"(?i)\b(?:https?://|www\.)[^\s<>\]\[(){}\"']{1,2048}")
EMAIL_RE = re.compile(r"(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b")
UPI_RE = re.compile(r"(?i)(?<![\w.-])[\w.-]{2,}@[a-z][a-z0-9]{1,30}\b")
PHONE_RE = re.compile(r"(?<!\w)(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\w)")
AMOUNT_RE = re.compile(r"(?i)(?:₹|\bINR\s*|\bRs\.?\s*)(\d[\d,]*(?:\.\d{1,2})?)")
REFERENCE_RE = re.compile(r"(?i)\b(?:utr|ref(?:erence)?|txn|transaction)\s*(?:no\.?|id|number)?\s*[:#-]?\s*([A-Z0-9-]{6,32})\b")
INVOICE_RE = re.compile(r"(?i)\binvoice\s*(?:no\.?|id|number|#)?\s*[:#-]?\s*([A-Z0-9-]{3,32})\b")
DATE_RE = re.compile(r"\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b")

PATTERNS: tuple[tuple[str, str, str, str], ...] = (
    ("CREDENTIAL_REQUEST", r"\b(?:share|send|tell|provide|enter|confirm)\s+(?:your\s+)?(?:otp|upi\s*pin|pin|password|passcode)\b|\b(?:otp|upi\s*pin|password)\s+(?:batao|bhejo|send|share)\b|\bओटीपी\s*(?:बताओ|भेजो)\b|\bपिन\s*(?:बताओ|भेजो)\b", "The content asks for an authentication secret.", "Do not share a PIN, OTP, password or passcode. Contact the bank using its official app or number."),
    ("COERCION_OR_THREAT", r"\b(?:digital arrest|arrest warrant|police case|account will be blocked|account blocked|account block ho jayega|legal action|custody|keep this secret|do not tell anyone)\b|\b(?:गिरफ्तार|डिजिटल अरेस्ट|पुलिस केस|खाता बंद|किसी को मत बताना)\b", "The content contains threatening or secrecy language.", "Pause. End unexpected calls and verify the claim independently with the organization."),
    ("ARTIFICIAL_URGENCY", r"\b(?:immediately|right now|urgent|within \d+ minutes|act now|abhi bhejo|jaldi karo|तुरंत|अभी भेजो)\b", "The message pressures the reader to act quickly.", "Do not let a deadline prevent an independent check."),
    ("REFUND_PAYMENT_REQUEST", r"\b(?:scan|approve|pay|send)\b.{0,50}\b(?:refund|cashback|money back)\b|\b(?:refund|cashback)\b.{0,50}\b(?:scan|approve|pay|send)\b|\b(?:रिफंड|वापसी)\b.{0,30}\b(?:स्कैन|भेजो|भुगतान)\b", "A refund is paired with an outgoing payment instruction.", "A UPI collect request or payment sends money out. Verify refunds in the original order or bank app."),
    ("IMPERSONATION_CLAIM", r"\b(?:rbi|cbi|police|customs|income tax|bank officer|cyber cell|court)\b.{0,60}\b(?:pay|transfer|otp|account|arrest|verify)\b|\b(?:pay|transfer|otp|account|arrest|verify)\b.{0,60}\b(?:rbi|cbi|police|customs|income tax|bank officer|cyber cell|court)\b", "The text combines an authority or institution claim with a payment or account instruction.", "The text alone does not verify who sent it. Call the organization using a number you already trust."),
    ("INVESTMENT_SOLICITATION", r"\b(?:guaranteed returns?|risk[- ]free investment|double your money|send funds to unlock profit|fixed daily profit)\b|\b(?:गारंटीड रिटर्न|पैसा दोगुना)\b", "The content promises unusually certain investment returns or asks for funds to unlock profit.", "Do not transfer funds based on a message. Verify the provider and offer independently."),
    ("JOB_OR_TASK_PAYMENT", r"\b(?:job|task|work from home|review tasks?)\b.{0,60}\b(?:registration fee|deposit|recharge|unlock|pay first)\b|\b(?:registration fee|deposit|recharge|unlock task)\b.{0,60}\b(?:job|task|work)\b", "A job or task claim is paired with an upfront payment instruction.", "Verify the employer through independently found contact details. Do not pay to unlock earnings."),
    ("SUPPORT_PAYMENT_INSTRUCTION", r"\b(?:customer support|helpline|support agent|bank support)\b.{0,60}\b(?:install|screen share|pay|transfer|otp|remote access)\b", "A support claim is paired with a sensitive or payment-related instruction.", "Banks do not need your OTP or UPI PIN. Open the official app yourself."),
)


def _unique_matches(pattern: re.Pattern[str], text: str, *, limit: int = 12) -> list[str]:
    seen: set[str] = set()
    values: list[str] = []
    for match in pattern.finditer(text):
        value = match.group(0).strip().rstrip(".,;:!?\u0964")
        if value and value.casefold() not in seen:
            values.append(value[:160])
            seen.add(value.casefold())
        if len(values) >= limit:
            break
    return values


def inspect_url(value: str) -> dict[str, Any]:
    """Parse structure only. Never resolves DNS, visits, or downloads a URL."""
    candidate = value.strip()
    if candidate.lower().startswith("www."):
        candidate = "https://" + candidate
    try:
        parsed = urlsplit(candidate)
        host = (parsed.hostname or "").rstrip(".").lower()
        scheme = parsed.scheme.lower()
        port = parsed.port
    except ValueError:
        return {"raw": value[:300], "valid": False, "reason": "Malformed URL structure."}
    if scheme not in {"http", "https"} or not host:
        return {"raw": value[:300], "valid": False, "reason": "Only complete HTTP or HTTPS URLs can be inspected."}
    try:
        ipaddress.ip_address(host.strip("[]"))
        is_ip = True
    except ValueError:
        is_ip = False
    labels = host.split(".")
    subdomain = ".".join(labels[:-2]) if len(labels) > 2 else ""
    return {
        "raw": value[:300], "valid": True, "scheme": scheme, "domain": host,
        "subdomain": subdomain or None, "port": port, "path_present": bool(parsed.path),
        "query_present": bool(parsed.query), "has_embedded_credentials": bool(parsed.username or parsed.password),
        "is_ip_address": is_ip, "is_local_host": host in {"localhost", "127.0.0.1", "::1"} or host.endswith(".local"),
        "network_accessed": False,
    }


def analyze_content(
    text: str,
    input_type: str,
    *,
    legacy_matcher: Callable[[str], list[str]] | None = None,
    extraction: str = "user_provided_text",
) -> dict[str, Any]:
    if not isinstance(text, str):
        raise ValueError("Submitted content must be text")
    content = text.strip()
    if not content:
        raise ValueError("Enter or extract some content first")
    if len(content) > MAX_SCAN_CHARS:
        raise ValueError(f"Content exceeds the {MAX_SCAN_CHARS:,} character limit")

    observations: list[dict[str, str]] = []
    lower = content.casefold()
    for code, pattern, meaning, action in PATTERNS:
        match = re.search(pattern, lower, re.IGNORECASE)
        if match:
            start, end = match.span()
            excerpt = content[max(0, start - 45): min(len(content), end + 65)].strip()
            observations.append({"code": code, "what": meaning, "excerpt": excerpt[:180], "source": "local_rule", "uncertainty": "A text pattern is present; this does not verify the sender, claim, or intent.", "action": action})
    legacy_hits = legacy_matcher(content) if legacy_matcher else []
    if legacy_hits:
        phrase = str(legacy_hits[0])[:80]
        if not any(item["code"] == "LEGACY_SCAM_PHRASE" for item in observations):
            observations.append({"code": "LEGACY_SCAM_PHRASE", "what": "A phrase used by REKHA's existing message rules was found.", "excerpt": phrase, "source": "existing_message_rules", "uncertainty": "Phrase rules can miss reworded content and can match benign context.", "action": "Verify the request through an official channel before acting."})

    urls = _unique_matches(URL_RE, content)
    url_details = [inspect_url(url) for url in urls]
    for item in url_details:
        if item.get("valid") and (item.get("has_embedded_credentials") or item.get("scheme") == "http" or item.get("is_ip_address") or item.get("is_local_host")):
            observations.append({"code": "URL_STRUCTURE_REVIEW", "what": "The URL has a structure that merits a careful check.", "excerpt": str(item["raw"])[:180], "source": "local_url_parser", "uncertainty": "Structure does not establish who controls a site or whether it is malicious.", "action": "Do not open it from the message. Navigate to the organization using a saved or independently verified address."})

    emails = _unique_matches(EMAIL_RE, content)
    upi_ids = _unique_matches(UPI_RE, content)
    amounts = _unique_matches(AMOUNT_RE, content)
    org_terms = re.compile(r"(?i)\b(?:RBI|CBI|ED|NPCI|UIDAI|Police|Customs|Income Tax|Bank|Paytm|Google Pay|PhonePe)\b|(?:आरबीआई|पुलिस|बैंक)")
    organizations = _unique_matches(org_terms, content)
    entities = {
        "amount_mentions": amounts,
        "upi_identifiers": upi_ids,
        "phone_numbers": _unique_matches(PHONE_RE, content),
        "email_addresses": emails,
        "urls": urls,
        "organization_mentions": organizations,
        "invoice_numbers": [m.group(1) for m in INVOICE_RE.finditer(content)][:12],
        "payment_references": [m.group(1) for m in REFERENCE_RE.finditer(content)][:12],
        "date_mentions": _unique_matches(DATE_RE, content),
    }
    qr_payload = None
    if input_type == "qr":
        try:
            parsed_qr = urlsplit(content)
            if parsed_qr.scheme.casefold() == "upi" and parsed_qr.netloc.casefold() == "pay":
                query = parse_qs(parsed_qr.query, keep_blank_values=False)
                qr_payload = {
                    "payload_type": "upi_payment_intent",
                    "upi_id": (query.get("pa") or [None])[0],
                    "merchant_name": (query.get("pn") or [None])[0],
                    "amount": (query.get("am") or [None])[0],
                    "note": (query.get("tn") or [None])[0],
                    "payment_started": False,
                    "identity_verified": False,
                }
            elif parsed_qr.scheme.casefold() in {"http", "https"}:
                qr_payload = {"payload_type": "url", "url": content[:300], "opened": False}
            else:
                qr_payload = {"payload_type": "other_text", "opened": False}
        except ValueError:
            qr_payload = {"payload_type": "malformed_or_unsupported", "opened": False}
    return {
        "schema_version": "phase5-scan-v1",
        "input_type": input_type,
        "extracted_content": content,
        "entities": entities,
        "observations": observations,
        "analysis_source": ["local_rules", "local_url_parser"],
        "extraction_reliability": {"status": extraction, "note": "Extracted entities and text are unverified customer-submitted content."},
        "missing_information": ["Sender identity and message authenticity are not verified.", "No external URL reputation, bank, telecom, or recipient directory check was performed.",
                                *(["Some PDF pages could not be read; review the original document."] if extraction == "pdf_text_partial" else [])],
        "recommendations": list(dict.fromkeys(item["action"] for item in observations)) or ["No configured text indicator matched. This is not a safety guarantee; verify the sender and payment details independently."],
        "url_analysis": url_details,
        "qr_payload": qr_payload,
        "processed_at": datetime.now(timezone.utc).isoformat(),
        "processing_status": "completed_local_rules",
    }
