"""REKHA 3.13 — Communication Threat Intelligence (SMS & Phishing URLs).

Never automatically visits submitted URLs. Never treats an unavailable external
threat feed (PhishTank) as a clean/safe result.
"""
from __future__ import annotations

import os
import re
from typing import Any
from urllib.parse import urlparse

from risk_v2 import SCAM_INTENT_PATTERNS, analyze_phishing_links


def normalize_sms(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip())


def analyze_sms(text: str) -> dict[str, Any]:
    cleaned = normalize_sms(text)
    indicators: list[dict[str, Any]] = []
    score = 0

    for code, pattern, pts in SCAM_INTENT_PATTERNS:
        if re.search(pattern, cleaned, flags=re.IGNORECASE):
            indicators.append({"code": code, "points": pts, "source": "sms_pattern"})
            score += pts

    for link_finding in analyze_phishing_links(cleaned):
        indicators.append({"code": link_finding["signal"].upper(), "points": link_finding["points"], "source": "url_analysis"})
        score += link_finding["points"]

    score = min(100, score)
    if score >= 70:
        threat_type = "HIGH_RISK_SMS_SCAM"
        action = "BLOCK_AND_VERIFY"
        requires_review = True
    elif score >= 30:
        threat_type = "SUSPICIOUS_SMS"
        action = "WARN_USER"
        requires_review = True
    else:
        threat_type = "LOW_RISK_SMS"
        action = "ALLOW"
        requires_review = False

    return {
        "threat_type": threat_type,
        "risk_score": score,
        "confidence": "rule_based_heuristic",
        "detection_source": "rekha_sms_engine_v1",
        "model_version": "sms_rules_v1",
        "matched_indicators": indicators,
        "external_feed_status": "unavailable",
        "recommended_action": action,
        "requires_human_review": requires_review,
    }


def check_phishtank_feed(url: str) -> dict[str, Any]:
    """External PhishTank feed adapter. Never returns 'safe' when unavailable."""
    api_key = os.getenv("REKHA_PHISHTANK_API_KEY", "").strip()
    if not api_key:
        return {
            "provider": "phishtank",
            "status": "unavailable",
            "verified_phishing": None,
            "reason": "REKHA_PHISHTANK_API_KEY not configured.",
        }
    return {
        "provider": "phishtank",
        "status": "unavailable",
        "verified_phishing": None,
        "reason": "Live PhishTank HTTP client not enabled in offline mode.",
    }


def analyze_url(url: str) -> dict[str, Any]:
    raw = (url or "").strip()
    parsed = urlparse(raw)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        return {
            "threat_type": "INVALID_URL",
            "risk_score": 0,
            "confidence": "invalid_input",
            "detection_source": "rekha_url_engine_v1",
            "matched_indicators": [],
            "external_feed_status": "unavailable",
            "recommended_action": "WARN_USER",
            "requires_human_review": False,
        }

    findings = analyze_phishing_links(raw)
    score = min(100, sum(f["points"] for f in findings))
    feed = check_phishtank_feed(raw)

    if score >= 30:
        threat_type = "PHISHING_URL_SUSPECTED"
        action = "HOLD_AND_VERIFY"
        requires_review = True
    elif score > 0:
        threat_type = "SUSPICIOUS_URL"
        action = "WARN_USER"
        requires_review = True
    else:
        threat_type = "NO_LOCAL_INDICATORS"
        action = "ALLOW_WITH_CAUTION"
        requires_review = False

    return {
        "threat_type": threat_type,
        "risk_score": score,
        "confidence": "heuristic_only_feed_unavailable",
        "detection_source": "rekha_url_engine_v1",
        "model_version": "url_rules_v1",
        "matched_indicators": findings,
        "external_feed_status": feed["status"],
        "recommended_action": action,
        "requires_human_review": requires_review,
        "note": "URL was NOT visited. Missing from PhishTank never guarantees safety.",
    }

