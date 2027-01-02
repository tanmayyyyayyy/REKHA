import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import RekhaLine from "../components/RekhaLine";
import SidebarLayout from "../components/SidebarLayout";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

export function PublicHomePage() {
  return (
    <div className="p-6 md:p-12 max-w-4xl space-y-10">
      <div className="space-y-4">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
          Lakshman Rekha for your money.
        </h1>
        <p className="text-lg text-[#151A2D]/80 max-w-2xl">
          REKHA checks UPI payments for fraud and potential coercion before money leaves your account, explains the risk in plain language, and alerts a trusted Guardian.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link to="/demo" className="px-5 py-2.5 rounded bg-[#151A2D] text-white text-sm font-medium">
            Try the demo
          </Link>
          <Link to="/signin" className="px-5 py-2.5 rounded border border-[#151A2D]/25 text-sm font-medium">
            Sign in
          </Link>
        </div>
      </div>

      <RekhaLine status="held" amount={25000} />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-[#151A2D]/10">
        <div>
          <h2 className="font-semibold">1. Check</h2>
          <p className="text-sm text-[#151A2D]/75 mt-1">
            Inspects collect requests, QR links, and multi-day preparation before you confirm.
          </p>
        </div>
        <div>
          <h2 className="font-semibold">2. Hold</h2>
          <p className="text-sm text-[#151A2D]/75 mt-1">
            Stops high-risk payments at the line and hides details if screen-sharing is active.
          </p>
        </div>
        <div>
          <h2 className="font-semibold">3. Confirm with someone you trust</h2>
          <p className="text-sm text-[#151A2D]/75 mt-1">
            Notifies a trusted Guardian with advisory controls, while logging every step.
          </p>
        </div>
      </div>
    </div>
  );
}

export function SignInPage() {
  const [uid, setUid] = useState("payer_demo");
  const [role, setRole] = useState("payer");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const r = await fetch(`${API}/api/auth/sandbox-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, role }),
      });
      if (!r.ok) throw new Error("Sign in failed");
      const data = await r.json();
      localStorage.setItem("rekha_token", data.access_token);
      setToken(data.access_token);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-md space-y-5">
      <h1 className="text-2xl font-semibold">Sign in (Sandbox)</h1>
      <form onSubmit={handleSignIn} className="space-y-4 bg-[#F3F5F8] p-5 rounded-lg">
        <label className="block text-sm">
          <span className="font-medium">User ID</span>
          <input
            value={uid}
            onChange={(e) => setUid(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Role</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded border border-[#151A2D]/20 bg-white"
          >
            <option value="payer">Account holder (payer)</option>
            <option value="guardian">Trusted Guardian</option>
            <option value="bank_reviewer">Bank reviewer</option>
          </select>
        </label>
        <button type="submit" className="w-full py-2 rounded bg-[#151A2D] text-white text-sm font-medium cursor-pointer">
          Sign in
        </button>
      </form>
      {error && <p className="text-sm text-[#C8322D]">{error}</p>}
      {token && <p className="text-sm text-[#1B7A4E]">Signed in as {uid} ({role}).</p>}
    </div>
  );
}

export function GuardianPage() {
  const [lang, setLang] = useState(() => localStorage.getItem("rekha_language") === "hi" ? "hi" : "en");
  useEffect(() => {
    const onLanguage = (event) => setLang(event.detail === "hi" ? "hi" : "en");
    window.addEventListener("rekha:language", onLanguage);
    return () => window.removeEventListener("rekha:language", onLanguage);
  }, []);
  const [status, setStatus] = useState("");
  const t = {
    en: {
      title: "Guardian requests",
      alert: "Potential coercion alert: ₹4,80,000 transfer",
      note: "Advisory only. Guardian approval never releases a critical hold.",
      approve: "Advise: Approve",
      reject: "Advise: Reject",
    },
    hi: {
      title: "गार्जियन अनुरोध",
      alert: "संभावित दबाव चेतावनी: ₹4,80,000 ट्रांसफर",
      note: "केवल सलाह। गार्जियन की मंजूरी से क्रिटिकल होल्ड नहीं हटता।",
      approve: "सलाह: मंजूर करें",
      reject: "सलाह: रोकें",
    },
  }[lang];

  const sendAdvice = async (action) => {
    const r = await fetch(`${API}/api/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor: "GUARDIAN", action, risk_level: "HIGH", risk_score: 65 }),
    });
    if (r.ok) setStatus(`Recorded: ${action}`);
  };

  return (
    <SidebarLayout title={t.title} subtitle={lang === "hi" ? "सुरक्षित सलाह, भुगतान जारी करने का नियंत्रण नहीं" : "Advisory input only; it does not release a payment"} lang={lang}>
    <div className="p-2 md:p-4 max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <button
          onClick={() => setLang((l) => (l === "en" ? "hi" : "en"))}
          className="px-3 py-1 rounded border border-[#151A2D]/25 text-sm cursor-pointer"
        >
          {lang === "en" ? "हिन्दी" : "English"}
        </button>
      </div>
      <div className="p-5 rounded-lg bg-[#F3F5F8] space-y-3">
        <div className="font-semibold text-[#C8322D]">{t.alert}</div>
        <p className="text-sm text-[#151A2D]/80">{t.note}</p>
        <div className="flex gap-3">
          <button onClick={() => sendAdvice("GUARDIAN_DENY")} className="px-4 py-2 rounded bg-[#C8322D] text-white text-sm font-medium cursor-pointer">
            {t.reject}
          </button>
          <button onClick={() => sendAdvice("GUARDIAN_APPROVE")} className="px-4 py-2 rounded border border-[#151A2D]/25 text-sm font-medium cursor-pointer">
            {t.approve}
          </button>
        </div>
        {status && <div className="text-sm text-[#1B7A4E]">{status}</div>}
      </div>
    </div>
    </SidebarLayout>
  );
}

export function BankReviewPage() {
  const [holds, setHolds] = useState([]);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");

  const loadHolds = async () => {
    const r = await fetch(`${API}/api/auth/sandbox-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid: "bank_1", role: "bank_reviewer" }),
    });
    const { access_token } = await r.json();
    const h = await fetch(`${API}/api/bank/holds`, {
      headers: { Authorization: `Bearer ${access_token}` },
    }).then((res) => res.json());
    setHolds(Array.isArray(h) ? h : []);
  };

  useEffect(() => {
    loadHolds().catch(() => {});
  }, []);

  const resolveHold = async (holdId, decision) => {
    if (!note.trim()) {
      setMsg("A note is required to release or block.");
      return;
    }
    const r = await fetch(`${API}/api/auth/sandbox-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid: "bank_1", role: "bank_reviewer" }),
    });
    const { access_token } = await r.json();
    await fetch(`${API}/api/bank/holds/${holdId}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${access_token}` },
      body: JSON.stringify({ decision, reason: note }),
    });
    setMsg(`Hold ${holdId}: ${decision}`);
    loadHolds();
  };

  return (
    <div className="p-6 md:p-8 max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold">Bank review queue</h1>
      <input
        placeholder="Required reviewer note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-full px-3 py-2 rounded border border-[#151A2D]/20 text-sm"
      />
      {msg && <div className="text-sm text-[#1B7A4E]">{msg}</div>}
      {holds.length === 0 ? (
        <p className="text-sm text-[#151A2D]/65">No held payments in queue. Run Demo 2 to create one.</p>
      ) : (
        <div className="space-y-3">
          {holds.map((h) => (
            <div key={h.hold_id} className="p-4 rounded-lg bg-[#F3F5F8] flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm">
                <div className="font-semibold tabular-nums">
                  {h.hold_id} · ₹{Number(h.amount).toLocaleString("en-IN")} ({h.status})
                </div>
                <div className="text-xs text-[#151A2D]/70">Risk score: {h.risk_score}/100</div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => resolveHold(h.hold_id, "RELEASE")} className="px-3 py-1.5 rounded border border-[#151A2D]/25 text-sm cursor-pointer">
                  Release
                </button>
                <button onClick={() => resolveHold(h.hold_id, "REJECT")} className="px-3 py-1.5 rounded bg-[#C8322D] text-white text-sm cursor-pointer">
                  Block
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LedgerPage() {
  const [data, setData] = useState({ verified: true, message: "", entries: [] });
  const [demoMode, setDemoMode] = useState(false);

  const load = () => {
    fetch(`${API}/api/ledger`).then((r) => r.json()).then(setData).catch(() => {});
    fetch(`${API}/api/health`).then((r) => r.json()).then((h) => setDemoMode(Boolean(h.demo_mode))).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const tamperZero = async () => {
    await fetch(`${API}/api/ledger/tamper/0`, { method: "POST" });
    load();
  };

  return (
    <div className="p-6 md:p-8 max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Duty-of-Care Ledger</h1>
        <div className="flex items-center gap-2">
          <span className={`text-sm font-semibold ${data.verified ? "text-[#1B7A4E]" : "text-[#C8322D]"}`}>
            {data.verified ? "Chain verified" : data.message}
          </span>
          {demoMode && data.entries.length > 0 && (
            <button onClick={tamperZero} className="px-3 py-1.5 rounded border border-[#C8322D] text-[#C8322D] text-sm cursor-pointer">
              Tamper with a row
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto border border-[#151A2D]/15 rounded-lg">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F3F5F8]">
            <tr>
              <th className="p-3">Index</th>
              <th className="p-3">Event</th>
              <th className="p-3">Time</th>
              <th className="p-3">Short hash</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#151A2D]/10">
            {data.entries.map((e) => (
              <tr key={e.index}>
                <td className="p-3 tabular-nums">#{e.index}</td>
                <td className="p-3">{e.event_type}</td>
                <td className="p-3 text-xs text-[#151A2D]/70">{e.timestamp}</td>
                <td className="p-3 tabular-nums text-xs">{e.hash.slice(0, 14)}…</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ApiDocsPage() {
  return (
    <div className="p-6 md:p-8 max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold">Partner API (v1)</h1>
      <p className="text-sm text-[#151A2D]/80">
        Call <code className="bg-[#F3F5F8] px-1.5 py-0.5 rounded">POST /v1/assess</code> with your <code className="bg-[#F3F5F8] px-1.5 py-0.5 rounded">X-API-Key</code> header before user confirmation.
      </p>
      <pre className="p-4 rounded-lg bg-[#151A2D] text-white text-xs overflow-x-auto">
{`curl -X POST http://localhost:8000/v1/assess \\
  -H "X-API-Key: pk_sandbox_bank_alpha" \\
  -H "Idempotency-Key: req-123" \\
  -H "Content-Type: application/json" \\
  -d '{"layer1":{"transaction_type":"COLLECT_REQUEST","payee_upi_id":"refund.support@okaxis","amount":25000},"layer2":{"events":[]}}'`}
      </pre>
    </div>
  );
}

