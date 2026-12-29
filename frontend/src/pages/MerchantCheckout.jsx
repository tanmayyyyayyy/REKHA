import { useState } from "react";
import LiveCheckout from "./LiveCheckout";
import SidebarLayout from "../components/SidebarLayout";
import { ShieldCheck, AlertTriangle, ShieldAlert, ShoppingBag } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const PRESETS = {
  allow: {
    label: "Normal Order (Allow)",
    payee_upi_id: "store.verified@okicici",
    amount: 1200,
    is_new_beneficiary: false,
    active_unknown_call: false,
    new_payee_tx_count_1h: 0,
    sequence_events: [],
  },
  warn: {
    label: "Unusual Payee (Warn)",
    payee_upi_id: "quick.deals@ybl",
    amount: 18000,
    is_new_beneficiary: true,
    active_unknown_call: true,
    new_payee_tx_count_1h: 3,
    sequence_events: [],
  },
  hold: {
    label: "55-pt Slow-Prep Coercion (Hold)",
    payee_upi_id: "cbi.escrow@okaxis",
    amount: 5000,
    is_new_beneficiary: true,
    active_unknown_call: false,
    new_payee_tx_count_1h: 0,
    sequence_events: [
      { event_type: "FD_LIQUIDATION", hours_ago: 36 },
      { event_type: "NEW_BENEFICIARY", hours_ago: 24 },
      { event_type: "LIMIT_INCREASE", hours_ago: 12 },
    ],
  },
};

const ACTION_LABELS = {
  ALLOW: "Allowed",
  WARN: "Proceed with caution",
  WARNING_EXTRA_VERIFICATION: "Please verify before paying",
  INDEPENDENT_VERIFICATION: "Independent verification required",
  BANK_SIDE_HOLD_REVIEW: "Payment held for bank review",
};

const EVENT_COPY = {
  FD_LIQUIDATION: "A fixed deposit was broken recently.",
  NEW_BENEFICIARY: "A new payee was added recently.",
  LIMIT_INCREASE: "The payment limit was increased recently.",
  SAFETY_RULE_DISABLED: "A safety setting was turned off recently.",
};

export default function MerchantCheckout() {
  const [preset, setPreset] = useState("allow");
  const [payee, setPayee] = useState(PRESETS.allow.payee_upi_id);
  const [amount, setAmount] = useState(String(PRESETS.allow.amount));
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(false);

  const applyPreset = (key) => {
    const p = PRESETS[key];
    setPreset(key);
    setPaused(false);
    setPayee(p.payee_upi_id);
    setAmount(String(p.amount));
    setResult(null);
    setError("");
  };

  const handlePay = async (e) => {
    e.preventDefault();
    if (paused || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    const p = PRESETS[preset];
    try {
      const r = await fetch(`${API}/v1/assess`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": "pk_sandbox_bank_alpha",
          "Idempotency-Key": `chk_${Date.now()}`,
        },
        body: JSON.stringify({
          layer1: {
            transaction_type: "PAY",
            payee_upi_id: payee.trim(),
            amount: Number(amount) || 0,
            is_new_beneficiary: p.is_new_beneficiary,
            active_unknown_call: p.active_unknown_call,
            new_payee_tx_count_1h: p.new_payee_tx_count_1h,
          },
          layer2: { events: p.sequence_events },
        }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        setError(err.detail || `API returned ${r.status}`);
        return;
      }
      setResult(await r.json());
    } catch {
      setError("REKHA risk API is unreachable. Fallback: hold high-value checkout or retry.");
    } finally {
      setLoading(false);
    }
  };

  const decision = !result
    ? null
    : result.recommended_action === "INDEPENDENT_VERIFICATION" ||
      result.recommended_action === "BANK_SIDE_HOLD_REVIEW" ||
      Boolean(result.hold_id) ||
      result.risk_level === "CRITICAL" ||
      result.risk_level === "HIGH"
    ? "HOLD"
    : result.risk_level === "MEDIUM"
    ? "WARN"
    : "ALLOW";

  return (
    <SidebarLayout
      title="Merchant Checkout"
      subtitle="Partner checkout integration calling /v1/assess (Allow, Warn, or Hold)."
    >
      <LiveCheckout />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handlePay} className="bg-white rounded-xl border border-[#151A2D]/10 p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <ShoppingBag className="w-4 h-4 text-[#1D4ED8]" />
            <span>Simulated Merchant Order</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {Object.entries(PRESETS).map(([k, v]) => (
              <button
                key={k}
                type="button"
                onClick={() => applyPreset(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  preset === k
                    ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                    : "bg-[#F8FAFC] text-[#0F172A] border-[#0F172A]/15"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Merchant / Payee UPI ID</label>
            <input
              value={payee}
              onChange={(e) => {
                setPayee(e.target.value);
                setResult(null);
                setError("");
              }}
              className="w-full px-3 py-2 rounded-lg border border-[#151A2D]/20 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Amount (₹)</label>
            <input
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setResult(null);
                setError("");
              }}
              className="w-full px-3 py-2 rounded-lg border border-[#151A2D]/20 text-sm"
            />
          </div>
          <p className="text-xs text-[#475569]">
            Simulation only: in production, the partner API key stays on the merchant&apos;s server.
          </p>

          <button
            type="submit"
            disabled={loading || paused}
            className="w-full py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1e40af] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {loading ? "Assessing via /v1/assess..." : "Pay Now (Assess with REKHA)"}
          </button>
        </form>

        <div className="bg-white rounded-xl border border-[#151A2D]/10 p-6 space-y-4">
          <h2 className="text-base font-semibold text-[#0F172A]">Checkout Decision</h2>
          {error && (
            <div className="p-4 rounded-xl border border-[#B91C1C]/30 bg-[#B91C1C]/5 text-sm text-[#B91C1C]">
              {error}
            </div>
          )}
          {!result && !error && (
            <p className="text-sm text-[#475569]">
              Select a preset and click Pay Now to see how /v1/assess responds with ALLOW, WARN, or HOLD.
            </p>
          )}
          {result && (
            <div
              className={`p-5 rounded-xl border-2 space-y-3 ${
                decision === "HOLD"
                  ? "border-[#B91C1C] bg-[#B91C1C]/5"
                  : decision === "WARN"
                  ? "border-[#E39F1F] bg-[#FEF3C7]/40"
                  : "border-[#475569]/30 bg-[#F8FAFC]"
              }`}
            >
              <div className="flex items-center gap-2">
                {decision === "HOLD" ? (
                  <ShieldAlert className="w-5 h-5 text-[#B91C1C]" />
                ) : decision === "WARN" ? (
                  <AlertTriangle className="w-5 h-5 text-[#92400E]" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-[#475569]" />
                )}
                <span className="text-lg font-bold text-[#0F172A]">
                  {decision} · Score {result.fused_score ?? result.risk_score ?? 0}/100
                </span>
              </div>
              <p className="text-sm text-[#0F172A]/80">
                Action:{" "}
                <span className="font-semibold">
                  {ACTION_LABELS[result.recommended_action] || result.recommended_action}
                </span>{" "}
                · Risk Level: <span className="font-semibold">{result.risk_level}</span>
              </p>
              {decision !== "ALLOW" && (
                <div className="space-y-2 text-sm">
                  <p><strong>Next step.</strong> {decision === "HOLD"
                    ? "Leave this simulated checkout on hold and contact your bank through its official app."
                    : "Confirm the merchant and amount using the original order before continuing."}</p>
                  {paused ? (
                    <p role="status" className="font-semibold">Simulated checkout paused. Choose a preset to start a new assessment.</p>
                  ) : (
                    <button type="button" onClick={() => setPaused(true)}
                      className="rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white">Pause checkout</button>
                  )}
                </div>
              )}
              {(() => {
                const reasons = [];
                const l2Events = result.layer2?.triggered_events || [];
                for (const ev of l2Events) {
                  reasons.push("Simulated bank event · " + (EVENT_COPY[ev] || ev));
                }
                const l1Reasons = result.layer1?.reasons || [];
                for (const r of l1Reasons) {
                  if (!reasons.includes(r)) reasons.push(r);
                }
                if (reasons.length === 0 && result.layer1?.explanation) {
                  reasons.push(result.layer1.explanation);
                }
                return reasons.length > 0 ? (
                  <ul className="space-y-1 text-sm text-[#0F172A]/85 list-disc pl-5">
                    {reasons.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                ) : null;
              })()}
            </div>
          )}
        </div>
      </div>
    </SidebarLayout>
  );
}

