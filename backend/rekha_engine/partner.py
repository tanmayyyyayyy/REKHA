"""Partner API: API key auth, idempotency, rate limiting, and signed webhooks."""

from __future__ import annotations

import hashlib
import hmac
import time
from collections import defaultdict
from dataclasses import dataclass

from fastapi import Header, HTTPException

PARTNER_KEYS: dict[str, dict[str, str]] = {
    "pk_sandbox_bank_alpha": {"partner_id": "bank_alpha", "webhook_secret": "whsec_alpha_123"},
    "pk_sandbox_upi_beta": {"partner_id": "upi_beta", "webhook_secret": "whsec_beta_456"},
}

RATE_LIMIT_PER_MIN = 60
_rate_buckets: dict[str, list[float]] = defaultdict(list)
_idempotency_cache: dict[tuple[str, str], dict] = {}


@dataclass
class PartnerContext:
    partner_id: str
    webhook_secret: str


def get_partner(x_api_key: str | None = Header(default=None)) -> PartnerContext:
    if not x_api_key or x_api_key not in PARTNER_KEYS:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key")
    info = PARTNER_KEYS[x_api_key]
    now = time.time()
    bucket = [t for t in _rate_buckets[info["partner_id"]] if now - t < 60]
    if len(bucket) >= RATE_LIMIT_PER_MIN:
        raise HTTPException(status_code=429, detail="Rate limit exceeded")
    bucket.append(now)
    _rate_buckets[info["partner_id"]] = bucket
    return PartnerContext(partner_id=info["partner_id"], webhook_secret=info["webhook_secret"])


def sign_webhook_payload(secret: str, body: str) -> str:
    return hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()


def check_idempotency(partner_id: str, key: str | None) -> dict | None:
    if not key:
        return None
    return _idempotency_cache.get((partner_id, key))


def save_idempotency(partner_id: str, key: str | None, response: dict) -> None:
    if key:
        _idempotency_cache[(partner_id, key)] = response

