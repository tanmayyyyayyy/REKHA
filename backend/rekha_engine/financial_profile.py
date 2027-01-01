"""Versioned, descriptive customer financial profiles over validated transactions."""
from datetime import datetime, timezone
import hashlib
import hmac
import os
from uuid import uuid4

from sqlalchemy import delete, func, select

from .db import FinancialProfileRow, SessionLocal
from .financial_analytics import AnalyticsRequest, calculate

PROFILE_SCHEMA_VERSION = "1.1"


def recipient_reference(owner_uid: str, name: str) -> str:
    """Stable, owner-scoped keyed reference; plaintext recipient is not persisted."""
    from .auth import AUTH_SECRET

    key = os.getenv("REKHA_PROFILE_RECIPIENT_KEY", AUTH_SECRET).encode("utf-8")
    normalized = " ".join(name.casefold().split())
    message = f"{owner_uid}:{normalized}".encode("utf-8")
    return hmac.new(key, message, hashlib.sha256).hexdigest()


def _protect_recipient_names(summary: dict, owner_uid: str) -> dict:
    """Replace recipient labels with scoped references before DB persistence."""
    for recipient in summary.get("recipients", []):
        name = recipient.pop("name", None)
        if name:
            recipient["recipient_ref"] = recipient_reference(owner_uid, name)
    return summary


def create_summary(payload: AnalyticsRequest, version: int, owner_uid: str, profile_id: str | None = None,
                   created_at: datetime | None = None) -> dict:
    analytics = calculate(payload)
    # The stored profile holds aggregates, not a copy of each transaction row.
    for key in ("history", "largest_incoming", "largest_outgoing"):
        analytics.pop(key, None)
    _protect_recipient_names(analytics, owner_uid)
    dates = sorted(row.date for row in payload.rows)
    quality = analytics["quality"]
    missing_optional = sum(quality.get(key, 0) for key in (
        "missing_recipient", "missing_channel", "missing_balance", "missing_narration"))
    optional_slots = analytics["count"] * 4
    period_days = (dates[-1] - dates[0]).days + 1 if dates else 0
    return {
        "profile_id": profile_id or str(uuid4()),
        "schema_version": PROFILE_SCHEMA_VERSION,
        "version": version,
        "generated_at": (created_at or datetime.now(timezone.utc)).isoformat(),
        "coverage": {
            "transaction_count": analytics["count"],
            "start_date": dates[0].isoformat() if dates else None,
            "end_date": dates[-1].isoformat() if dates else None,
            "calendar_days": period_days,
            "timestamped_count": quality.get("timestamped", 0),
            "balance_count": analytics["count"] - quality.get("missing_balance", 0),
            "recipients_available": len(analytics["recipients"]),
            "optional_field_completeness_percent": round((optional_slots - missing_optional) / optional_slots * 100, 1) if optional_slots else None,
        },
        "reliability": {
            "level": "limited" if analytics["count"] < 30 or period_days < 30 else "descriptive",
            "basis": "Statement coverage and sample size. This is not a fraud or risk score.",
        },
        "summary": analytics,
    }


def save_profile(owner_uid: str, payload: AnalyticsRequest) -> dict:
    with SessionLocal.begin() as session:
        current = session.scalar(select(func.max(FinancialProfileRow.version)).where(
            FinancialProfileRow.owner_uid == owner_uid)) or 0
        profile = create_summary(payload, current + 1, owner_uid)
        session.add(FinancialProfileRow(
            profile_id=profile["profile_id"], owner_uid=owner_uid, version=profile["version"],
            schema_version=profile["schema_version"], summary=profile, created_at=datetime.fromisoformat(profile["generated_at"]),
        ))
    return profile


def retrieve_profile(owner_uid: str, version: int | None = None) -> dict | None:
    query = select(FinancialProfileRow).where(FinancialProfileRow.owner_uid == owner_uid)
    if version is not None:
        query = query.where(FinancialProfileRow.version == version)
    query = query.order_by(FinancialProfileRow.version.desc()).limit(1)
    with SessionLocal() as session:
        row = session.scalar(query)
        if row is None:
            return None
        # Backfill any pre-1.1 profile created during a local Phase 3A preview.
        if row.schema_version != PROFILE_SCHEMA_VERSION:
            row.summary = _protect_recipient_names(row.summary, owner_uid)
            row.summary["schema_version"] = PROFILE_SCHEMA_VERSION
            row.schema_version = PROFILE_SCHEMA_VERSION
            session.commit()
        return row.summary


def recipient_insights(owner_uid: str, name: str) -> dict:
    profile = retrieve_profile(owner_uid)
    if not profile:
        return {"match_available": False, "payment_count": None, "total_amount_minor": None,
                "last_payment_date": None}
    if not name.strip() or not profile["summary"].get("recipients"):
        return {"match_available": False, "payment_count": None, "total_amount_minor": None,
                "last_payment_date": None}
    reference = recipient_reference(owner_uid, name)
    match = next((row for row in profile["summary"].get("recipients", [])
                  if hmac.compare_digest(row.get("recipient_ref", ""), reference)), None)
    return {"match_available": True, "payment_count": match["count"] if match else 0,
            "total_amount_minor": match["amount"] if match else 0,
            "last_payment_date": match["last_payment_date"] if match else None}


def delete_profiles(owner_uid: str) -> int:
    with SessionLocal.begin() as session:
        result = session.execute(delete(FinancialProfileRow).where(FinancialProfileRow.owner_uid == owner_uid))
        return result.rowcount or 0
