from datetime import date

import pytest
from pydantic import ValidationError

from rekha_engine.financial_analytics import AnalyticsRequest, calculate, percentile


def tx(i, day, direction, amount, **kwargs):
    return {"transaction_id": f"transaction_{i:04d}", "date": day, "direction": direction,
            "amount_minor": amount, **kwargs}


def rows():
    return [tx(1, "2026-01-01", "credit", 500001, narration="salary", balance_minor=500001),
            tx(2, "2026-01-02", "debit", 10001, recipient="Example Cafe", channel="UPI", balance_minor=490000),
            tx(3, "2026-02-02", "debit", 10001, recipient="Example Cafe", channel="UPI"),
            tx(4, "2026-03-02", "debit", 10001, recipient="Example Cafe", channel="UPI"),
            tx(5, "2026-03-03", "credit", 200, narration="refund reversal"),
            tx(6, "2026-03-04", "debit", 40000, narration="self transfer")]


def test_totals_and_chart_series_reconcile():
    data = calculate(AnalyticsRequest(rows=rows()))
    assert (data["credit"], data["debit"], data["net"]) == (500201, 70003, 430198)
    for key in ("monthly", "yearly"):
        assert sum(item["credit"] for item in data[key]) == data["credit"]
        assert sum(item["debit"] for item in data[key]) == data["debit"]
    assert sum(data["histogram"]) == data["count"]
    assert sum(item["count"] for item in data["channels"]) == data["count"]
    assert sum(item["count"] for item in data["frequency"]["daily"]) == data["count"]
    assert sum(item["amount"] for item in data["categories"]) == data["debit"]
    assert data["balances"][0]["balance"] == 490000
    assert data["categories_by_month"][0]["categories"][0]["name"] == "Food & dining"
    assert data["outgoing_amount_stats"]["count"] == 4
    assert data["recipients"][0]["last_payment_date"] == "2026-03-02"
    assert sum(item["count"] for item in data["payment_amount_distribution"]) == 4


def test_percentiles_and_monetary_precision():
    assert percentile([1, 2], 50) == 2
    assert percentile([100, 200, 300], 95) == 290
    data = calculate(AnalyticsRequest(rows=[tx(1, "2026-01-01", "debit", 10001),
                                                tx(2, "2026-01-02", "credit", 10002)]))
    assert data["amount_stats"] == {"mean": 10002, "median": 10002, "min": 10001, "max": 10002}
    assert data["outgoing_percentiles"] == {"p90": 10001, "p95": 10001, "p99": 10001}
    assert data["amount_percentiles"] == {"p25": 10001, "p50": 10002, "p75": 10002,
                                           "p90": 10002, "p95": 10002, "p99": 10002}
    assert data["expenditure_averages"]["active_days"] == 1
    assert data["expenditure_averages"]["daily_active_period_mean_minor"] == 10001


def test_inclusive_date_and_category_filters():
    data = calculate(AnalyticsRequest(rows=rows(), start=date(2026, 2, 2), end=date(2026, 3, 2), category="Food & dining"))
    assert data["count"] == 2 and data["debit"] == 20002
    with pytest.raises(ValidationError):
        AnalyticsRequest(rows=rows(), start="2026-03-02", end="2026-02-01")


def test_manual_category_correction_and_unknowns():
    data = calculate(AnalyticsRequest(rows=[tx(1, "2026-01-01", "debit", 300, narration="mystery", category_override="Transfer"),
                                                tx(2, "2026-01-02", "credit", 900, narration="cashback")]))
    assert data["categories"] == [{"name": "Transfer", "amount": 300}]
    assert next(item for item in data["history"] if item["direction"] == "credit")["category"] == "Unknown credit"
    with pytest.raises(ValidationError):
        AnalyticsRequest(rows=[tx(3, "2026-01-01", "debit", 1, category_override="Fraud")])


def test_missing_values_duplicate_ids_and_timestamps():
    data = calculate(AnalyticsRequest(rows=[tx(i, "2026-01-01", "debit", 100,
        occurred_at="2026-01-01T15:00:00+05:30") for i in range(1, 11)]))
    assert data["quality"]["missing_balance"] == 10
    assert data["heatmap"] == [{"weekday": 3, "hour": 15, "count": 10}]
    assert calculate(AnalyticsRequest(rows=[]))["outgoing_percentiles"]["p99"] is None
    dup = tx(1, "2026-01-01", "debit", 100)
    with pytest.raises(ValidationError):
        AnalyticsRequest(rows=[dup, dup])
    with pytest.raises(ValidationError):
        AnalyticsRequest(rows=[tx(2, "2026-01-01", "debit", 0)])
