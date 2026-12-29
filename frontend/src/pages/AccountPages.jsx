import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RekhaLine from "../components/RekhaLine";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

export function AccountHomePage() {
  const [ledger, setLedger] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API}/api/ledger`)
      .then((r) => r.json())
      .then((d) => setLedger(d.entries || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-6 md:p-8 max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Account overview</h1>
        <p className="text-sm text-[#151A2D]/70 mt-1">
          Protection is active. Every payment is checked before money leaves your account.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-[#151A2D]/10">
        <div>
          <div className="text-xs text-[#151A2D]/60">Protection status</div>
          <div className="text-base font-semibold text-[#1B7A4E] mt-0.5">Active</div>
        </div>
        <div>
          <div className="text-xs text-[#151A2D]/60">Trusted Guardian</div>
          <div className="text-base font-semibold mt-0.5">Configured in Settings</div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold">Recent checks</h2>
          <Link to="/send" className="px-4 py-2 rounded bg-[#151A2D] text-white text-sm font-medium">
            Send money
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-[#151A2D]/65">Loading recent activity...</p>
        ) : ledger.length === 0 ? (
          <div className="p-6 rounded-lg bg-[#F3F5F8] text-sm">
            No payments checked yet. Use <strong>Send money</strong> to test a payment.
          </div>
        ) : (
          <div className="divide-y divide-[#151A2D]/10 border-y border-[#151A2D]/10">
            {ledger.slice(-5).reverse().map((e) => (
              <div key={e.index} className="py-3 flex items-center justify-between text-sm">
                <span>{e.event_type}</span>
                <span className="tabular-nums text-[#151A2D]/70">
                  {e.payload?.risk_level || "Recorded"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SendMoneyPage() {
  const [txType, setTxType] = useState("PAY");
  const [payee, setPayee] = useState("refund.support@okaxis");
  const [amount, setAmount] = useState("25000");
  const [note, setNote] = useState("Refund pending. Approve to receive.");
  const [qrLink, setQrLink] = useState("");
  const [result, setResult] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [overridePwd, setOverridePwd] = useState("");
  const [loading, setLoading] = useState(false);

  const handleCheck = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatusMsg("");
    try {
      const r = await fetch(`${API}/api/assess/fused`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          layer1: {
            transaction_type: txType,
            payee_upi_id: payee,
            amount: Number(amount) || 0,
            note,
            qr_link: qrLink || null,
            user_median_amount: 2500,
            is_new_beneficiary: true,
          },
          layer2: { events: [], is_declared_planned: false },
        }),
      });
      setResult(await r.json());
    } finally {
      setLoading(false);
    }
  };

  const recordAction = async (action, notes = "") => {
    await fetch(`${API}/api/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor: "USER",
        action,
        risk_level: result?.risk_level || "LOW",
        risk_score: result?.fused_score || 0,
        notes,
      }),
    });
    setStatusMsg(`Action recorded: ${action}`);
  };

  const lineStatus = !result ? "idle" : result.risk_level === "LOW" ? "safe" : "held";

  return (
    <div className="p-6 md:p-8 max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Send money</h1>
        <p className="text-sm text-[#151A2D]/70 mt-1">
          Simulated bank. Synthetic data.
        </p>
      </div>

      <RekhaLine status={lineStatus} amount={amount} />

      <form onSubmit={handleCheck} className="space-y-4 bg-[#F3F5F8] p-5 rounded-lg">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium">Payment type</span>
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white"
            >
              <option value="PAY">UPI Pay</option>
              <option value="COLLECT_REQUEST">Incoming collect request</option>
              <option value="QR">QR / upi://pay link</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="font-medium">Amount (₹)</span>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white tabular-nums"
            />
          </label>
        </div>

        <label className="block text-sm">
          <span className="font-medium">Recipient UPI ID</span>
          <input
            value={payee}
            onChange={(e) => setPayee(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white"
          />
        </label>

        {txType === "QR" ? (
          <label className="block text-sm">
            <span className="font-medium">upi://pay link</span>
            <input
              value={qrLink}
              onChange={(e) => setQrLink(e.target.value)}
              placeholder="upi://pay?pa=refund.support@okaxis&am=15000&tn=Cashback"
              className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white"
            />
          </label>
        ) : (
          <label className="block text-sm">
            <span className="font-medium">Note</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white"
            />
          </label>
        )}

        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded bg-[#151A2D] text-white text-sm font-medium cursor-pointer"
        >
          {loading ? "Checking..." : "Check payment"}
        </button>
      </form>

      {result && (
        <div className="p-5 rounded-lg border border-[#151A2D]/20 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              {result.risk_level === "CRITICAL" ? "Payment held" : `Risk: ${result.risk_level}`}
            </h2>
            <span className="font-bold tabular-nums">{result.fused_score}/100</span>
          </div>
          <p className="text-sm">{result.layer1?.explanation}</p>
          <div className="flex flex-wrap gap-2 text-sm">
            <button onClick={() => recordAction("VERIFY_RECIPIENT")} className="px-3 py-1.5 rounded border border-[#151A2D]/25 cursor-pointer">
              Verify recipient
            </button>
            <button onClick={() => recordAction("CONTACT_GUARDIAN")} className="px-3 py-1.5 rounded border border-[#151A2D]/25 cursor-pointer">
              Contact Guardian
            </button>
            <button onClick={() => recordAction("REPORT")} className="px-3 py-1.5 rounded border border-[#151A2D]/25 cursor-pointer">
              Report
            </button>
            <button onClick={() => recordAction("CANCEL")} className="px-4 py-1.5 rounded bg-[#C8322D] text-white font-medium cursor-pointer">
              Cancel payment
            </button>
          </div>

          {result.risk_level === "CRITICAL" && (
            <div className="pt-3 border-t border-[#151A2D]/10 space-y-2 text-sm">
              <div className="font-semibold">Payment held — what happens next</div>
              <p className="text-[#151A2D]/75">
                Primary Guardian (0–60s) → Secondary Guardian (60–120s) → Bank review. Guardian approval never releases a critical hold.
              </p>
              <div className="flex gap-2 items-center">
                <input
                  type="password"
                  placeholder="Re-enter password for emergency override"
                  value={overridePwd}
                  onChange={(e) => setOverridePwd(e.target.value)}
                  className="px-3 py-1.5 rounded border border-[#151A2D]/20 text-sm flex-1"
                />
                <button
                  onClick={() => overridePwd && recordAction("EMERGENCY_OVERRIDE", "Re-authenticated")}
                  className="px-3 py-1.5 rounded border border-[#C8322D] text-[#C8322D] text-sm cursor-pointer"
                >
                  Emergency override
                </button>
              </div>
            </div>
          )}

          {statusMsg && <div className="text-sm text-[#1B7A4E] font-medium">{statusMsg}</div>}
        </div>
      )}
    </div>
  );
}

export function ActivityPage() {
  const [timeline, setTimeline] = useState([]);
  useEffect(() => {
    fetch(`${API}/api/timeline/demo2_digital_arrest`)
      .then((r) => r.json())
      .then((d) => setTimeline(Array.isArray(d) ? d : []))
      .catch(() => {});
  }, []);

  return (
    <div className="p-6 md:p-8 max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Activity &amp; risk timeline</h1>
        <p className="text-sm text-[#151A2D]/70 mt-1">
          Multi-day sequence risk computed by the Layer 2 engine.
        </p>
      </div>
      <div className="space-y-4">
        {timeline.map((row) => (
          <div key={row.day} className="p-4 rounded-lg bg-[#F3F5F8] space-y-2">
            <div className="flex justify-between text-sm font-semibold tabular-nums">
              <span>{row.day}</span>
              <span>{row.score}/100 ({row.level})</span>
            </div>
            <div className="w-full h-2 bg-[#151A2D]/10 rounded overflow-hidden">
              <div
                className={`h-full ${row.score >= 80 ? "bg-[#C8322D]" : row.score >= 60 ? "bg-[#B86E00]" : "bg-[#1B7A4E]"}`}
                style={{ width: `${row.score}%` }}
              />
            </div>
            <div className="text-xs text-[#151A2D]/70">
              Events: {row.events?.join(", ") || "None"}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const [limit, setLimit] = useState(10000);
  const [minutes, setMinutes] = useState(30);
  const [saved, setSaved] = useState("");

  useEffect(() => {
    fetch(`${API}/api/rules`)
      .then((r) => r.json())
      .then((d) => {
        setLimit(d.new_payee_cooling_off_limit);
        setMinutes(d.cooling_off_minutes);
      })
      .catch(() => {});
  }, []);

  const saveRules = async (e) => {
    e.preventDefault();
    await fetch(`${API}/api/rules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        new_payee_cooling_off_limit: Number(limit),
        cooling_off_minutes: Number(minutes),
      }),
    });
    setSaved("Rules updated.");
  };

  return (
    <div className="p-6 md:p-8 max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Settings &amp; Rekha Rules</h1>
      <form onSubmit={saveRules} className="space-y-4 bg-[#F3F5F8] p-5 rounded-lg">
        <label className="block text-sm">
          <span className="font-medium">New-payee cooling-off limit (₹)</span>
          <input
            type="number"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white tabular-nums"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Cooling-off duration (minutes)</span>
          <input
            type="number"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white tabular-nums"
          />
        </label>
        <button type="submit" className="px-4 py-2 rounded bg-[#151A2D] text-white text-sm font-medium cursor-pointer">
          Save rules
        </button>
        {saved && <div className="text-sm text-[#1B7A4E]">{saved}</div>}
      </form>
    </div>
  );
}

