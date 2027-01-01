export const STALE_PROFILE_DAYS = 30;

export function paymentInsightsEnabled(flags) {
  return flags.financialProfile === "true" && flags.paymentInsights === "true";
}

export function recipientLabel(insight, recipientName) {
  if (!recipientName?.trim()) return { kind: "unavailable", text: "Enter a recipient to compare payment history." };
  if (!insight) return { kind: "loading", text: "Checking this recipient against the saved profile…" };
  if (!insight.match_available) return { kind: "unavailable", text: "Recipient history is not available in this profile." };
  if (insight.payment_count === 0) return { kind: "no-match", text: "No matching recipient history was found in this profile." };
  return { kind: "matched", text: `${insight.payment_count} previous payment${insight.payment_count === 1 ? "" : "s"}` };
}

export function paymentInsightSummary(profile, amountMinor, recipientName, recipientInsight, now = Date.now()) {
  if (!profile) return { state: "missing-profile" };
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) return { state: "invalid-amount" };

  const summary = profile.summary || {};
  const outgoing = summary.outgoing_amount_stats || {};
  const historicalMeanMinor = Number.isFinite(outgoing.mean) && outgoing.mean > 0 ? outgoing.mean : null;
  const historicalP95Minor = summary.outgoing_percentiles?.p95 ?? null;
  const averageMonthlyDebitMinor = summary.average_monthly_debit_minor;
  const monthlySharePercent = Number.isSafeInteger(averageMonthlyDebitMinor) && averageMonthlyDebitMinor > 0
    ? Math.round(amountMinor / averageMonthlyDebitMinor * 1000) / 10 : null;
  const generatedAt = Date.parse(profile.generated_at || "");
  const profileAgeDays = Number.isFinite(generatedAt) ? Math.max(0, Math.floor((now - generatedAt) / 86400000)) : null;
  const isOutdated = profileAgeDays !== null && profileAgeDays > STALE_PROFILE_DAYS;
  const reliableProfile = profile.reliability?.level === "descriptive" && !isOutdated;
  const coverage = profile.coverage || {};

  return {
    state: !Number.isSafeInteger(outgoing.count) || outgoing.count <= 0 ? "insufficient-history"
      : outgoing.count < 3 ? "limited-history" : "ready",
    historicalSampleCount: Number.isSafeInteger(outgoing.count) ? outgoing.count : 0,
    amountMinor,
    historicalMedianMinor: outgoing.median ?? null,
    historicalMeanMinor,
    aboveHistoricalAverage: historicalMeanMinor !== null && amountMinor > historicalMeanMinor,
    averageMultiple: historicalMeanMinor !== null ? Math.round(amountMinor / historicalMeanMinor * 10) / 10 : null,
    historicalP95Minor: Number.isSafeInteger(historicalP95Minor) && historicalP95Minor > 0 ? historicalP95Minor : null,
    aboveHistoricalP95: reliableProfile && Number.isSafeInteger(historicalP95Minor) && historicalP95Minor > 0 && amountMinor > historicalP95Minor,
    averageMonthlyDebitMinor: Number.isSafeInteger(averageMonthlyDebitMinor) ? averageMonthlyDebitMinor : null,
    monthlySharePercent,
    distribution: Array.isArray(summary.payment_amount_distribution) ? summary.payment_amount_distribution : [],
    profileStart: coverage.start_date || null,
    profileEnd: coverage.end_date || null,
    generatedAt: profile.generated_at || null,
    profileAgeDays,
    isOutdated,
    recipient: recipientLabel(recipientInsight, recipientName),
    recipientInsight: recipientInsight?.match_available && recipientInsight.payment_count > 0 ? recipientInsight : null,
  };
}
