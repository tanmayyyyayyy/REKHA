"""Safe, aggregate-only statement context for explainable payment reviews."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

STALE_PROFILE_DAYS = 30


def profile_assessment_context(
    profile: dict[str, Any] | None,
    recipient: dict[str, Any] | None = None,
    now: datetime | None = None,
) -> tuple[dict[str, Any], float | None]:
    """Return display-safe profile provenance and a usable median in rupees.

    A statement baseline is eligible for the heuristic only when the existing
    profile service calls it descriptive and it is no more than 30 days old.
    Sparse or stale summaries remain visible as historical information but do
    not silently act as a current baseline. No transaction rows are returned.
    """
    empty = {
        "status": "missing",
        "used_for_amount_baseline": False,
        "version": None,
        "generated_at": None,
        "age_days": None,
        "coverage": None,
        "reliability": None,
        "outgoing_payment_count": None,
        "historical_median_minor": None,
        "historical_mean_minor": None,
        "historical_p95_minor": None,
        "recipient_history": {"status": "unavailable", "payment_count": None,
                              "total_amount_minor": None, "last_payment_date": None},
        "limitations": ["No saved statement profile was available to this assessment."],
    }
    if not profile:
        return empty, None

    summary = profile.get("summary") or {}
    stats = summary.get("outgoing_amount_stats") or {}
    coverage_raw = profile.get("coverage") or {}
    generated_at = profile.get("generated_at")
    generated = None
    try:
        generated = datetime.fromisoformat(str(generated_at).replace("Z", "+00:00"))
        if generated.tzinfo is None:
            generated = generated.replace(tzinfo=timezone.utc)
        else:
            generated = generated.astimezone(timezone.utc)
    except (TypeError, ValueError):
        generated = None
    now_value = now or datetime.now(timezone.utc)
    if now_value.tzinfo is None:
        now_value = now_value.replace(tzinfo=timezone.utc)
    else:
        now_value = now_value.astimezone(timezone.utc)
    age_days = max(0, (now_value.date() - generated.date()).days) if generated else None

    count = stats.get("count") if isinstance(stats.get("count"), int) and stats.get("count") >= 0 else None
    median = stats.get("median") if isinstance(stats.get("median"), int) and stats.get("median") > 0 else None
    mean = stats.get("mean") if isinstance(stats.get("mean"), (int, float)) and stats.get("mean") >= 0 else None
    p95_raw = (summary.get("outgoing_percentiles") or {}).get("p95")
    p95 = p95_raw if isinstance(p95_raw, int) and p95_raw > 0 else None
    reliability = (profile.get("reliability") or {}).get("level") or "unknown"
    stale = age_days is None or age_days > STALE_PROFILE_DAYS
    if stale:
        status = "outdated"
    elif reliability != "descriptive" or count is None or count == 0 or median is None:
        status = "limited"
    else:
        status = "available"

    coverage = {
        key: coverage_raw.get(key)
        for key in ("start_date", "end_date", "transaction_count", "calendar_days",
                    "timestamped_count", "optional_field_completeness_percent")
        if key in coverage_raw
    }
    if recipient is None or not recipient.get("match_available"):
        recipient_history = {"status": "unavailable", "payment_count": None,
                             "total_amount_minor": None, "last_payment_date": None}
    elif int(recipient.get("payment_count") or 0) > 0:
        recipient_history = {"status": "observed", "payment_count": recipient.get("payment_count"),
                             "total_amount_minor": recipient.get("total_amount_minor"),
                             "last_payment_date": recipient.get("last_payment_date")}
    else:
        recipient_history = {"status": "not_observed", "payment_count": 0,
                             "total_amount_minor": 0, "last_payment_date": None}

    limitations = [
        "Statement history is descriptive and does not verify the current recipient’s identity or intent.",
        "This rule-based assessment is not a calibrated probability and cannot guarantee a safe payment.",
    ]
    if stale:
        limitations.append("The saved profile is more than 30 days old or has no usable update time; it was not used as a current amount baseline.")
    elif status == "limited":
        limitations.append("The profile has limited coverage or no usable outgoing median; it was not used as an amount baseline.")
    if recipient_history["status"] == "unavailable":
        limitations.append("Recipient history could not be matched from available statement fields.")

    context = {
        "status": status,
        "used_for_amount_baseline": status == "available",
        "version": profile.get("version"),
        "generated_at": generated_at,
        "age_days": age_days,
        "coverage": coverage or None,
        "reliability": reliability,
        "outgoing_payment_count": count,
        "historical_median_minor": median,
        "historical_mean_minor": mean,
        "historical_p95_minor": p95,
        "recipient_history": recipient_history,
        "limitations": limitations,
    }
    baseline_rupees = median / 100 if status == "available" and median is not None else None
    return context, baseline_rupees
