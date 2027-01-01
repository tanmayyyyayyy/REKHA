"""Descriptive account analytics for confirmed statement transactions."""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
import re
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

IST = timezone(timedelta(hours=5, minutes=30))
Minor = Annotated[int, Field(strict=True, gt=0, le=99_999_999_999)]
CATEGORIES = ("Food & dining", "Transport", "Bills & utilities", "Health", "Subscriptions", "Shopping",
              "Transfer", "Refund / reversal", "Income-like credit", "Unknown credit", "Unknown debit")


class AnalyticsRow(BaseModel):
    model_config = ConfigDict(extra="forbid")
    transaction_id: Annotated[str, Field(min_length=8, max_length=64)]
    date: date
    direction: Literal["credit", "debit"]
    amount_minor: Minor
    recipient: Annotated[str, Field(max_length=160)] = ""
    narration: Annotated[str, Field(max_length=500)] = ""
    channel: Annotated[str, Field(max_length=60)] = ""
    balance_minor: Annotated[int, Field(strict=True, ge=-99_999_999_999, le=99_999_999_999)] | None = None
    occurred_at: AwareDatetime | None = None
    category_override: Annotated[str | None, Field(max_length=80)] = None

    @model_validator(mode="after")
    def valid_override(self):
        if self.category_override and self.category_override not in CATEGORIES:
            raise ValueError("Unknown manual category")
        return self


class AnalyticsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    rows: Annotated[list[AnalyticsRow], Field(max_length=25000)]
    start: date | None = None
    end: date | None = None
    category: Annotated[str | None, Field(max_length=80)] = None

    @model_validator(mode="after")
    def check_input(self):
        if self.start and self.end and self.start > self.end:
            raise ValueError("Start must be on or before end")
        if self.category and self.category not in CATEGORIES:
            raise ValueError("Unknown category filter")
        if len({r.transaction_id for r in self.rows}) != len(self.rows):
            raise ValueError("Duplicate transaction IDs must be resolved before analysis")
        return self


RULES = [
    ("Food & dining", r"grocery|grocer|restaurant|cafe|coffee|food|swiggy|zomato"),
    ("Transport", r"fuel|petrol|uber|\bola\b|metro|rail|transport|parking"),
    ("Bills & utilities", r"electric|water bill|utility|broadband|recharge|gas bill|\brent\b"),
    ("Health", r"hospital|pharmacy|medical|clinic|health"),
    ("Subscriptions", r"subscription|netflix|spotify|prime video"),
    ("Shopping", r"shopping|retail|amazon|flipkart|clothing"),
]


def classify(row: AnalyticsRow) -> str:
    if row.category_override:
        return row.category_override
    text = f"{row.recipient} {row.narration}"
    if re.search(r"\b(refund|reversal|reversed)\b", text, re.I):
        return "Refund / reversal"
    if re.search(r"\b(internal transfer|self transfer|own account|account transfer|transfer to self)\b", text, re.I):
        return "Transfer"
    if row.direction == "credit":
        return "Income-like credit" if re.search(r"\b(salary|payroll|pension|dividend|interest paid|interest credit)\b", text, re.I) else "Unknown credit"
    return next((name for name, pattern in RULES if re.search(pattern, text, re.I)), "Unknown debit")


def percentile(values: list[int], p: int) -> int | None:
    if not values:
        return None
    ordered = sorted(values)
    position = Decimal(len(ordered) - 1) * Decimal(p) / 100
    lower, upper = int(position), min(int(position) + 1, len(ordered) - 1)
    result = Decimal(ordered[lower]) + (position - lower) * (ordered[upper] - ordered[lower])
    return int(result.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def calculate(payload: AnalyticsRequest) -> dict:
    rows = [r for r in payload.rows if (not payload.start or r.date >= payload.start)
            and (not payload.end or r.date <= payload.end)
            and (not payload.category or classify(r) == payload.category)]
    months, years, days, weeks, channels, categories = {}, {}, Counter(), Counter(), Counter(), Counter()
    daily_debit, weekly_debit = Counter(), Counter()
    channel_amounts = defaultdict(list)
    categories_by_month = defaultdict(Counter)
    balances, recipients = {}, {}
    credit = debit = 0
    history = []
    histogram = [0] * 5
    quality = {"missing_recipient": 0, "missing_channel": 0, "missing_balance": 0,
               "missing_narration": 0, "timestamped": 0, "unknown_category": 0}
    for row in rows:
        day, month = row.date.isoformat(), row.date.strftime("%Y-%m")
        category = classify(row)
        channel = row.channel.strip().upper() or "Unknown"
        for group, key in ((months, month), (years, str(row.date.year))):
            item = group.setdefault(key, {"period": key, "credit": 0, "debit": 0, "count": 0})
            item[row.direction] += row.amount_minor
            item["count"] += 1
        if row.direction == "credit":
            credit += row.amount_minor
        else:
            debit += row.amount_minor
            categories[category] += row.amount_minor
            categories_by_month[month][category] += row.amount_minor
            daily_debit[day] += row.amount_minor
            weekly_debit[(row.date - timedelta(days=row.date.weekday())).isoformat()] += row.amount_minor
        days[day] += 1
        weeks[(row.date - timedelta(days=row.date.weekday())).isoformat()] += 1
        channels[channel] += 1
        channel_amounts[channel].append(row.amount_minor)
        histogram[sum(row.amount_minor >= limit for limit in (50_000, 100_000, 500_000, 1_000_000))] += 1
        quality["missing_recipient"] += not bool(row.recipient.strip())
        quality["missing_channel"] += not bool(row.channel.strip())
        quality["missing_balance"] += row.balance_minor is None
        quality["missing_narration"] += not bool(row.narration.strip())
        quality["timestamped"] += row.occurred_at is not None
        quality["unknown_category"] += category.startswith("Unknown")
        if row.balance_minor is not None:
            order = (day, row.occurred_at.timestamp() if row.occurred_at else float("-inf"))
            if month not in balances or order >= balances[month][0]:
                balances[month] = (order, {"month": month, "date": day, "balance": row.balance_minor})
        name = row.recipient.strip()
        if name and row.direction == "debit":
            recipient_key = " ".join(name.casefold().split())
            person = recipients.setdefault(recipient_key, {"name": name, "count": 0, "amount": 0,
                                                               "amounts": [], "months": defaultdict(list),
                                                               "last_payment_date": day})
            person["count"] += 1
            person["amount"] += row.amount_minor
            person["amounts"].append(row.amount_minor)
            person["months"][month].append(row.amount_minor)
            person["last_payment_date"] = max(person["last_payment_date"], day)
        history.append({"id": row.transaction_id, "date": day, "direction": row.direction, "amount_minor": row.amount_minor,
                        "recipient": name, "channel": channel, "category": category,
                        "occurred_at": row.occurred_at.astimezone(IST).isoformat() if row.occurred_at else None})
    monthly = [months[k] for k in sorted(months)]
    yearly = [years[k] for k in sorted(years)]
    for item in monthly + yearly:
        item["net"] = item["credit"] - item["debit"]
    payees = []
    for person in recipients.values():
        month_data = person.pop("months")
        values = person.pop("amounts")
        month_medians = [percentile(values, 50) for values in month_data.values()]
        typical = percentile(month_medians, 50)
        keys = sorted(int(k[:4]) * 12 + int(k[5:]) for k in month_data)
        recurring = len(keys) >= 3 and all(b == a + 1 for a, b in zip(keys, keys[1:])) and all(abs(v - typical) <= typical * .2 for v in month_medians)
        payees.append({**person, "months": len(keys), "median_amount_minor": percentile(values, 50),
                       "mean_amount_minor": int((Decimal(sum(values)) / len(values)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)),
                       "possible_recurring": recurring})
    deviations = []
    for i, month in enumerate(monthly):
        prior = [x["debit"] for x in monthly[max(0, i - 3):i]]
        baseline = percentile(prior, 50) if len(prior) >= 2 else None
        deviations.append({"month": month["period"], "debit": month["debit"], "baseline": baseline,
                           "change_percent": round((month["debit"] - baseline) / baseline * 100, 1) if baseline else None})
    heatmap = Counter()
    for item in history:
        if item["occurred_at"]:
            moment = datetime.fromisoformat(item["occurred_at"])
            heatmap[(moment.weekday(), moment.hour)] += 1
    amounts = [r.amount_minor for r in rows]
    outgoing = [r.amount_minor for r in rows if r.direction == "debit"]
    monthly_debits = [item["debit"] for item in monthly]
    def frequencies(source):
        return [{"period": key, "count": source[key]} for key in sorted(source)]
    def mean_minor(values):
        return int((Decimal(sum(values)) / len(values)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)) if values else None
    channel_summary = [{"name": name, "count": count, "mean_amount_minor": mean_minor(channel_amounts[name]),
                        "median_amount_minor": percentile(channel_amounts[name], 50),
                        "p90_amount_minor": percentile(channel_amounts[name], 90)} for name, count in channels.most_common()]
    return {"count": len(rows), "credit": credit, "debit": debit, "net": credit - debit,
            "monthly": monthly, "yearly": yearly,
            "balances": [balances[k][1] for k in sorted(balances)],
            "amount_stats": {"mean": int((Decimal(sum(amounts)) / len(amounts)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)) if amounts else None,
                             "median": percentile(amounts, 50), "min": min(amounts, default=None), "max": max(amounts, default=None)},
            "outgoing_amount_stats": {"count": len(outgoing), "mean": mean_minor(outgoing),
                                      "median": percentile(outgoing, 50), "min": min(outgoing, default=None),
                                      "max": max(outgoing, default=None)},
            "average_monthly_debit_minor": mean_minor(monthly_debits),
            "amount_percentiles": {f"p{p}": percentile(amounts, p) for p in (25, 50, 75, 90, 95, 99)},
            "expenditure_averages": {"daily_active_period_mean_minor": mean_minor(list(daily_debit.values())),
                                     "weekly_active_period_mean_minor": mean_minor(list(weekly_debit.values())),
                                     "active_days": len(daily_debit), "active_weeks": len(weekly_debit)},
            "outgoing_percentiles": {f"p{p}": percentile(outgoing, p) for p in (90, 95, 99)},
            "histogram": histogram,
            "payment_amount_distribution": [
                {"label": label, "count": sum(1 for value in outgoing if low <= value < high)}
                for label, low, high in (("Under ₹500", 0, 50_000), ("₹500–₹999", 50_000, 100_000),
                                         ("₹1,000–₹4,999", 100_000, 500_000), ("₹5,000–₹9,999", 500_000, 1_000_000),
                                         ("₹10,000+", 1_000_000, 100_000_000_000))],
            "frequency": {"daily": frequencies(days), "weekly": frequencies(weeks),
                          "monthly": [{"period": m["period"], "count": m["count"]} for m in monthly]},
            "recipients": sorted(payees, key=lambda p: (-p["count"], -p["amount"], p["name"])),
            "channels": channel_summary,
            "categories": [{"name": k, "amount": v} for k, v in categories.most_common()],
            "categories_by_month": [{"month": month["period"], "categories": [
                {"name": name, "amount": amount} for name, amount in categories_by_month[month["period"]].most_common()]}
                for month in monthly],
            "deviations": deviations, "quality": quality,
            "heatmap": [{"weekday": d, "hour": h, "count": n} for (d, h), n in sorted(heatmap.items())] if quality["timestamped"] >= 10 else [],
            "largest_incoming": sorted((h for h in history if h["direction"] == "credit"), key=lambda h: -h["amount_minor"])[:5],
            "largest_outgoing": sorted((h for h in history if h["direction"] == "debit"), key=lambda h: -h["amount_minor"])[:5],
            "history": sorted(history, key=lambda h: h["date"], reverse=True)}
