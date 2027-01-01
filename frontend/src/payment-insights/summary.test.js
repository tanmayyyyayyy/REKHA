import test from "node:test";
import assert from "node:assert/strict";
import { paymentInsightSummary, paymentInsightsEnabled, recipientLabel } from "./summary.js";

test("disabled profile or payment insights flags keep the feature off", () => {
  assert.equal(paymentInsightsEnabled({ financialProfile: "true", paymentInsights: "false" }), false);
  assert.equal(paymentInsightsEnabled({ financialProfile: "false", paymentInsights: "true" }), false);
  assert.equal(paymentInsightsEnabled({ financialProfile: "true", paymentInsights: "true" }), true);
});

const profile = {
  generated_at: "2026-12-01T00:00:00Z",
  coverage: { start_date: "2025-12-01", end_date: "2026-11-30", transaction_count: 80 },
  summary: { outgoing_amount_stats: { count: 20, median: 25000, mean: 35000 },
    average_monthly_debit_minor: 200000,
    payment_amount_distribution: [{ label: "Under ₹500", count: 8 }, { label: "₹500–₹999", count: 12 }] },
};

test("compares a valid amount with outgoing median, mean, monthly debits and distribution", () => {
  const result = paymentInsightSummary(profile, 50000, "Cafe", { match_available: true, payment_count: 2,
    total_amount_minor: 85000, last_payment_date: "2026-11-10" }, Date.parse("2026-12-10T00:00:00Z"));
  assert.equal(result.state, "ready");
  assert.equal(result.historicalMedianMinor, 25000);
  assert.equal(result.historicalMeanMinor, 35000);
  assert.equal(result.monthlySharePercent, 25);
  assert.equal(result.distribution[1].count, 12);
  assert.equal(result.recipient.kind, "matched");
  assert.equal(result.recipientInsight.last_payment_date, "2026-11-10");
  assert.equal(result.isOutdated, false);
});

test("new and missing recipient data stay descriptive and do not create a trust label", () => {
  assert.equal(recipientLabel({ match_available: true, payment_count: 0 }, "New Merchant").kind, "no-match");
  assert.equal(recipientLabel({ match_available: false }, "Merchant").kind, "unavailable");
  assert.equal(recipientLabel(null, "").kind, "unavailable");
  assert.equal(recipientLabel({ match_available: true, payment_count: 1 }, "Merchant").text, "1 previous payment");
});

test("handles a missing profile, insufficient history and invalid or zero amounts", () => {
  assert.equal(paymentInsightSummary(null, 100, "Cafe").state, "missing-profile");
  assert.equal(paymentInsightSummary(profile, 0, "Cafe").state, "invalid-amount");
  assert.equal(paymentInsightSummary(profile, -1, "Cafe").state, "invalid-amount");
  assert.equal(paymentInsightSummary(profile, 1.5, "Cafe").state, "invalid-amount");
  assert.equal(paymentInsightSummary({ summary: { outgoing_amount_stats: { count: 0 } }, coverage: {} }, 100, "Cafe").state,
    "insufficient-history");
  assert.equal(paymentInsightSummary({ summary: { outgoing_amount_stats: { count: 1, median: 100, mean: 100 } }, coverage: {} }, 200, "Cafe").state,
    "limited-history");
});

test("detects outdated profiles and updated amount inputs without stale comparison values", () => {
  const now = Date.parse("2026-12-10T00:00:00Z");
  const result = paymentInsightSummary({ ...profile, generated_at: "2026-10-01T00:00:00Z" }, 70000, "Cafe", null, now);
  assert.equal(result.amountMinor, 70000);
  assert.equal(result.monthlySharePercent, 35);
  assert.equal(result.isOutdated, true);
});

test("flags a current amount above a reliable statement P95 as a separate descriptive observation", () => {
  const now = Date.parse("2026-12-10T00:00:00Z");
  const reliable = { ...profile, reliability: { level: "descriptive" },
    summary: { ...profile.summary, outgoing_percentiles: { p95: 45000 } } };
  const result = paymentInsightSummary(reliable, 50000, "Cafe", null, now);
  assert.equal(result.aboveHistoricalP95, true);
  assert.equal(result.historicalP95Minor, 45000);
  assert.equal(result.aboveHistoricalAverage, true);

  const smallSample = paymentInsightSummary({ ...reliable, reliability: { level: "limited" } }, 50000, "Cafe", null, now);
  assert.equal(smallSample.aboveHistoricalP95, false);
});
