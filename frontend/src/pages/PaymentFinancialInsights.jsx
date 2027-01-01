import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { paymentInsightSummary, paymentInsightsEnabled } from "../payment-insights/summary.js";
import "./PaymentFinancialInsights.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const money = value => value == null ? "Unavailable" : new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 2,
}).format(value / 100);

export default function PaymentFinancialInsights({ amountMinor, recipientName }) {
  const enabled = paymentInsightsEnabled({ financialProfile: import.meta.env.VITE_REKHA_V2_FINANCIAL_PROFILE,
    paymentInsights: import.meta.env.VITE_REKHA_V2_PAYMENT_INSIGHTS });
  const token = localStorage.getItem("rekha_token") || "";
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState("idle");
  const [recipientInsight, setRecipientInsight] = useState(null);

  useEffect(() => {
    if (!enabled) return;
    if (!token) { setStatus("signed-out"); return; }
    const controller = new AbortController();
    setStatus("loading");
    fetch(`${API}/api/financial-profile/payment-insights-status`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error("feature unavailable");
      return response.json();
    }).then(async feature => {
      if (!feature.enabled) { setStatus("disabled"); return { disabled: true }; }
      const response = await fetch(`${API}/api/financial-profile`, {
        headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: controller.signal,
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("profile unavailable");
      return response.json();
    }).then(saved => {
      if (controller.signal.aborted) return;
      if (saved?.disabled) return;
      setProfile(saved);
      setStatus(saved ? "ready" : "missing");
    }).catch(() => { if (!controller.signal.aborted) setStatus("unavailable"); });
    return () => controller.abort();
  }, [enabled, token]);

  useEffect(() => {
    if (!enabled || !token || !profile || !recipientName?.trim()) { setRecipientInsight(null); return; }
    const controller = new AbortController();
    setRecipientInsight(null);
    fetch(`${API}/api/financial-profile/recipient-insights`, {
      method: "POST", cache: "no-store", signal: controller.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ recipient: recipientName.trim() }),
    }).then(response => response.ok ? response.json() : null)
      .then(result => { if (!controller.signal.aborted) setRecipientInsight(result); })
      .catch(() => { if (!controller.signal.aborted) setRecipientInsight(null); });
    return () => controller.abort();
  }, [enabled, token, profile, recipientName]);

  const insights = useMemo(() => paymentInsightSummary(profile, amountMinor, recipientName, recipientInsight),
    [profile, amountMinor, recipientName, recipientInsight]);
  if (!enabled || status === "disabled") return null;

  return <section className="pfi-card" aria-live="polite" aria-label="Personal payment insights">
    <div className="pfi-head"><div><p className="pfi-eyebrow">Your statement history</p><h3>Payment financial insights</h3></div>
      {profile && <span className={insights.isOutdated ? "pfi-tag pfi-stale" : "pfi-tag"}>{insights.isOutdated ? "Profile may be outdated" : `Profile v${profile.version}`}</span>}
    </div>
    {status === "loading" && <p className="pfi-muted">Loading your saved financial profile…</p>}
    {status === "unavailable" && <p className="pfi-muted">Saved insights are unavailable. Your transfer review still works.</p>}
    {(status === "missing" || status === "signed-out") && <div className="pfi-empty">
      <p>{status === "signed-out" ? "Sign in to REKHA and save a profile to see your own payment history." : "No saved financial profile is available yet."}</p>
      <Link to="/statements">Upload a statement or open My Financial Profile</Link>
    </div>}
    {insights.state === "invalid-amount" && <p className="pfi-muted">Enter a positive amount to compare it with your statement history.</p>}
    {profile && insights.state === "insufficient-history" && <p className="pfi-muted">There is not enough outgoing payment history for an amount comparison. No estimate is shown.</p>}
    {profile && insights.state === "limited-history" && <p className="pfi-muted">This comparison uses only {insights.historicalSampleCount} outgoing payment{insights.historicalSampleCount === 1 ? "" : "s"}; treat the summary as limited history.</p>}
    {profile && insights.state === "ready" && <>
      <p className="pfi-payment">Current payment <strong>{money(insights.amountMinor)}</strong>
        {recipientName?.trim() && <span>to {recipientName.trim()}</span>}</p>
      {insights.aboveHistoricalP95 ? <div className="pfi-history-alert pfi-history-alert--outlier" role="status">
        <strong>Personal history alert: this exceeds your historical 95th-percentile payment.</strong>
        <span>Your statement’s 95th-percentile reference is {money(insights.historicalP95Minor)} across {insights.historicalSampleCount} outgoing payments. This is an amount-pattern comparison, not proof of a scam. Verify the recipient and reason before confirming.</span>
      </div> : insights.aboveHistoricalAverage && <div className="pfi-history-alert" role="status">
        <strong>Review: this is above your historical average outgoing payment.</strong>
        <span>It is about {insights.averageMultiple}× your average of {money(insights.historicalMeanMinor)} across {insights.historicalSampleCount} outgoing payments. This comparison is descriptive; verify the recipient and reason before continuing.</span>
      </div>}
      <div className="pfi-comparison" role="img" aria-label={`Current payment ${money(insights.amountMinor)} compared with historical median ${money(insights.historicalMedianMinor)}`}>
        {[{ label: "Current payment", value: insights.amountMinor, color: "current" },
          { label: "Historical median", value: insights.historicalMedianMinor, color: "median" }].map(item => {
          const max = Math.max(insights.amountMinor, insights.historicalMedianMinor || 0, 1);
          return <div className="pfi-compare-row" key={item.label}><span>{item.label}</span><div><i className={`pfi-${item.color}`} style={{ width: `${Math.max(2, item.value / max * 100)}%` }} /></div><b>{money(item.value)}</b></div>;
        })}
      </div>
      <div className="pfi-metrics">
        <div><span>Historical median outgoing</span><strong>{money(insights.historicalMedianMinor)}</strong></div>
        <div><span>Historical average outgoing</span><strong>{money(insights.historicalMeanMinor)}</strong></div>
        <div><span>Average monthly debits</span><strong>{money(insights.averageMonthlyDebitMinor)}</strong></div>
        <div><span>Share of average monthly debits</span><strong>{insights.monthlySharePercent == null ? "Unavailable" : `${insights.monthlySharePercent}%`}</strong></div>
      </div>
      <p className="pfi-explain">The median is the middle outgoing amount. The average is the arithmetic mean. Monthly share compares this amount with the average debit total in months represented by your statement.</p>
      {insights.distribution.length > 0 && <div className="pfi-distribution">
        <h4>Historical outgoing payment distribution</h4>
        <div className="pfi-bars" role="img" aria-label="Counts of historical outgoing payments by amount range">
          {insights.distribution.map(item => {
            const max = Math.max(1, ...insights.distribution.map(row => row.count));
            return <div className="pfi-bar-row" key={item.label} title={`${item.label}: ${item.count} payments`}>
              <span>{item.label}</span><div><i style={{ width: `${Math.max(2, item.count / max * 100)}%` }} /></div><b>{item.count}</b>
            </div>;
          })}
        </div>
      </div>}
      <div className="pfi-recipient"><div><h4>Recipient payment history</h4><p>{insights.recipient.text}</p></div>
        {insights.recipientInsight && <dl><div><dt>Total sent</dt><dd>{money(insights.recipientInsight.total_amount_minor)}</dd></div>
          <div><dt>Most recent</dt><dd>{insights.recipientInsight.last_payment_date || "Unavailable"}</dd></div></dl>}
      </div>
      <footer>Profile covers {insights.profileStart || "unknown start"} to {insights.profileEnd || "unknown end"} · last updated {insights.generatedAt ? new Date(insights.generatedAt).toLocaleString() : "unavailable"}</footer>
      {insights.isOutdated && <p className="pfi-refresh">Refresh from your unlocked encrypted statement vault on <Link to="/statements">My Financial Profile</Link>.</p>}
    </>}
    <p className="pfi-disclaimer">The amount comparison and rule-based risk result are separate. The risk score is not a calibrated fraud probability; this local demo cannot verify a recipient or guarantee a safe payment.</p>
  </section>;
}
