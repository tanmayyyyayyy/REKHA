import { useEffect, useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  PhoneCall,
  EyeOff,
  Lock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  FileWarning,
  Clock,
} from "lucide-react";

const API = "http://localhost:8000";

const TIMELINE_DATA = [
  { day: "Day 1", coercedAll: 10, txOnly: 0, weddingUnplanned: 10, weddingPlanned: 4 },
  { day: "Day 2", coercedAll: 85, txOnly: 15, weddingUnplanned: 25, weddingPlanned: 10 },
  { day: "Day 3", coercedAll: 100, txOnly: 30, weddingUnplanned: 55, weddingPlanned: 22 },
  { day: "Day 4", coercedAll: 100, txOnly: 65, weddingUnplanned: 70, weddingPlanned: 28 },
];

export default function App() {
  const [scenarios, setScenarios] = useState(null);
  const [activeDemo, setActiveDemo] = useState("idle");
  const [assessment, setAssessment] = useState(null);
  const [ledger, setLedger] = useState({ count: 0, verified: true, message: "", entries: [] });
  const [victimStatus, setVictimStatus] = useState("Awaiting transaction...");
  const [guardianStatus, setGuardianStatus] = useState("Standby");
  const [showWhy, setShowWhy] = useState(false);
  const [timeoutSec, setTimeoutSec] = useState(0);

  const fetchLedger = async () => {
    try {
      const r = await fetch(`${API}/api/ledger`);
      if (r.ok) setLedger(await r.json());
    } catch {
      // backend not running yet
    }
  };

  useEffect(() => {
    fetch(`${API}/api/scenarios`)
      .then((r) => r.json())
      .then(setScenarios)
      .catch(() => {});
    fetchLedger();
  }, []);

  useEffect(() => {
    if (!assessment?.guardian_alert) {
      setTimeoutSec(0);
      return;
    }
    const id = setInterval(() => setTimeoutSec((s) => (s < 125 ? s + 1 : s)), 1000);
    return () => clearInterval(id);
  }, [assessment]);

  const runScenario = async (key) => {
    if (!scenarios?.[key]) return;
    setActiveDemo(key);
    setShowWhy(false);
    setTimeoutSec(0);
    const sc = scenarios[key];
    const r = await fetch(`${API}/api/assess/fused`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layer1: sc.layer1, layer2: sc.layer2 }),
    });
    const data = await r.json();
    setAssessment(data);
    setVictimStatus(
      data.silent_guardian_decoy
        ? "Silent Guardian active: Security review in progress."
        : `Flagged ${data.risk_level} (${data.fused_score}/100)`
    );
    setGuardianStatus(
      data.guardian_alert
        ? `ALERT: ${data.risk_level} (${data.fused_score}/100) — Potential coercion`
        : "No alert required"
    );
    fetchLedger();
  };

  const resetAll = async () => {
    await fetch(`${API}/api/ledger/reset`, { method: "POST" });
    setActiveDemo("idle");
    setAssessment(null);
    setVictimStatus("Awaiting transaction...");
    setGuardianStatus("Standby");
    setShowWhy(false);
    setTimeoutSec(0);
    fetchLedger();
  };

  const recordDecision = async (actor, action, notes = "") => {
    const r = await fetch(`${API}/api/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actor,
        action,
        scenario: activeDemo,
        risk_level: assessment?.risk_level || "LOW",
        risk_score: assessment?.fused_score || 0,
        notes,
      }),
    });
    if (!r.ok) {
      const err = await r.json();
      setGuardianStatus(`BLOCKED: ${err.detail}`);
    } else {
      if (actor === "USER") setVictimStatus(`User action: ${action}`);
      if (actor === "GUARDIAN") setGuardianStatus(`Guardian action: ${action}`);
      if (actor === "BANK") setGuardianStatus(`Bank action: ${action}`);
    }
    fetchLedger();
  };

  const tamperRowZero = async () => {
    await fetch(`${API}/api/ledger/tamper/0`, { method: "POST" });
    fetchLedger();
  };

  const timeoutStage =
    timeoutSec < 60
      ? `Primary Guardian (0–60s): ${timeoutSec}s`
      : timeoutSec < 120
      ? `Secondary Guardian (60–120s): ${timeoutSec}s`
      : "Bank Review Escalated (120s+)";

  return (
    <div className="min-h-screen bg-[#F7F3E9] text-[#151A2D] p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#151A2D]/15 pb-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              REKHA <span className="text-[#CF3A36]">— Lakshman Rekha for your money</span>
            </h1>
            <p className="text-sm text-[#151A2D]/75 mt-1">
              Pre-authorisation fraud &amp; potential coercion defence · Synthetic data &amp; simulated bank
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => runScenario("demo1_fake_collect")}
              className="px-4 py-2 rounded-lg bg-[#151A2D] text-[#F7F3E9] text-sm font-medium hover:opacity-90 cursor-pointer"
            >
              Demo 1: Fake Collect (₹25,000)
            </button>
            <button
              onClick={() => runScenario("demo2_digital_arrest")}
              className="px-4 py-2 rounded-lg bg-[#CF3A36] text-white text-sm font-medium hover:opacity-90 cursor-pointer"
            >
              Demo 2: Digital Arrest (₹4.8L)
            </button>
            <button
              onClick={resetAll}
              className="px-3 py-2 rounded-lg border border-[#151A2D]/30 text-sm font-medium flex items-center gap-1 hover:bg-[#151A2D]/5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
          </div>
        </header>

        {/* Three Live Views */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 1. Requester / Scammer */}
          <section className="bg-white rounded-xl border border-[#151A2D]/15 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold">1. Requester / Scammer</h2>
                <span className="text-xs px-2 py-0.5 rounded bg-[#151A2D]/10 font-mono">
                  {activeDemo}
                </span>
              </div>
              {activeDemo === "idle" ? (
                <p className="text-sm text-[#151A2D]/65">
                  Click <strong>Demo 1</strong> or <strong>Demo 2</strong> above to simulate a live payment or coercion attack.
                </p>
              ) : (
                <div className="space-y-2 text-sm">
                  <div className="p-3 rounded-lg bg-[#F7F3E9] border border-[#151A2D]/10">
                    <div className="font-semibold">{scenarios[activeDemo]?.title}</div>
                    <div className="text-xs text-[#151A2D]/75 mt-1">
                      {scenarios[activeDemo]?.description}
                    </div>
                  </div>
                  <div className="text-xs space-y-1 font-mono bg-[#151A2D] text-[#F7F3E9] p-3 rounded-lg">
                    <div>Type: {assessment?.layer1?.transaction_type}</div>
                    <div>Payee: {assessment?.layer1?.payee_upi_id}</div>
                    <div>Amount: ₹{assessment?.layer1?.amount?.toLocaleString("en-IN")}</div>
                    <div>Screen Share: {assessment?.silent_guardian_decoy ? "ON (Silent Mode)" : "OFF"}</div>
                    <div>Latency: {assessment?.latency_ms} ms</div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 2. Victim Phone */}
          <section className="bg-white rounded-xl border-2 border-[#151A2D] p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold">2. Victim Phone</h2>
                {assessment && (
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                      assessment.risk_level === "CRITICAL"
                        ? "bg-[#CF3A36] text-white"
                        : assessment.risk_level === "HIGH"
                        ? "bg-[#E39F1F] text-[#151A2D]"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {assessment.risk_level} · {assessment.fused_score}/100
                  </span>
                )}
              </div>

              {!assessment ? (
                <p className="text-sm text-[#151A2D]/65">{victimStatus}</p>
              ) : assessment.silent_guardian_decoy ? (
                <div className="p-4 rounded-lg bg-[#151A2D] text-[#F7F3E9] space-y-3">
                  <div className="flex items-center gap-2 text-[#E39F1F] font-semibold">
                    <EyeOff className="w-5 h-5" />
                    <span>Security review in progress</span>
                  </div>
                  <p className="text-xs text-[#F7F3E9]/80">
                    Your bank will confirm shortly. (Screen-share detected: risk details hidden from shared screen and sent to Guardian.)
                  </p>
                  <button
                    onClick={() => recordDecision("USER", "CANCEL", "Cancelled during silent review")}
                    className="w-full py-2 rounded-lg bg-[#CF3A36] text-white text-sm font-semibold cursor-pointer"
                  >
                    Cancel Payment
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-[#CF3A36]/10 border border-[#CF3A36]/30 text-sm">
                    <div className="font-bold text-[#CF3A36] flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" />
                      Potential Coercion / Payment Risk
                    </div>
                    <p className="mt-1 text-xs">{assessment.layer1?.explanation}</p>
                  </div>

                  {showWhy && (
                    <ul className="text-xs list-disc pl-4 space-y-1 text-[#151A2D]/80">
                      {assessment.layer1?.risk_factors?.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      onClick={() => setShowWhy((v) => !v)}
                      className="py-1.5 px-2 rounded border border-[#151A2D]/25 hover:bg-[#F7F3E9] cursor-pointer"
                    >
                      {showWhy ? "Hide Why" : "See Why"}
                    </button>
                    <button
                      onClick={() => recordDecision("USER", "VERIFY_RECIPIENT")}
                      className="py-1.5 px-2 rounded border border-[#151A2D]/25 hover:bg-[#F7F3E9] cursor-pointer"
                    >
                      Verify Recipient
                    </button>
                    <button
                      onClick={() => recordDecision("USER", "CONTACT_GUARDIAN")}
                      className="py-1.5 px-2 rounded border border-[#151A2D]/25 hover:bg-[#F7F3E9] cursor-pointer"
                    >
                      Contact Guardian
                    </button>
                    <button
                      onClick={() => recordDecision("USER", "REPORT")}
                      className="py-1.5 px-2 rounded border border-[#151A2D]/25 hover:bg-[#F7F3E9] cursor-pointer"
                    >
                      Report
                    </button>
                  </div>
                  <button
                    onClick={() => recordDecision("USER", "CANCEL")}
                    className="w-full py-2 rounded-lg bg-[#CF3A36] text-white text-sm font-semibold cursor-pointer"
                  >
                    Cancel Payment
                  </button>
                </div>
              )}
            </div>
            <div className="mt-3 pt-2 border-t border-[#151A2D]/10 text-xs text-[#151A2D]/70">
              Status: {victimStatus}
            </div>
          </section>

          {/* 3. Guardian Phone */}
          <section className="bg-white rounded-xl border border-[#151A2D]/15 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold">3. Guardian Phone</h2>
                {assessment?.guardian_alert && (
                  <span className="text-xs flex items-center gap-1 text-[#CF3A36] font-semibold">
                    <Clock className="w-3.5 h-3.5" /> {timeoutStage}
                  </span>
                )}
              </div>

              {!assessment?.guardian_alert ? (
                <p className="text-sm text-[#151A2D]/65">{guardianStatus}</p>
              ) : (
                <div className="space-y-3 text-sm">
                  <div className="p-3 rounded-lg bg-[#E39F1F]/15 border border-[#E39F1F] text-xs space-y-1">
                    <div className="font-bold">
                      {assessment.risk_level} ALERT · ₹{assessment.layer1?.amount?.toLocaleString("en-IN")}
                    </div>
                    <div>Potential coercion detected. Advisory only (no account control).</div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      onClick={() => recordDecision("GUARDIAN", "GUARDIAN_DENY")}
                      className="py-2 rounded-lg bg-[#CF3A36] text-white font-semibold cursor-pointer"
                    >
                      Advise: Deny
                    </button>
                    <button
                      onClick={() => recordDecision("GUARDIAN", "GUARDIAN_APPROVE")}
                      className="py-2 rounded-lg border border-[#151A2D]/30 font-semibold hover:bg-[#F7F3E9] cursor-pointer"
                    >
                      Advise: Approve
                    </button>
                  </div>

                  {assessment.risk_level === "CRITICAL" && (
                    <button
                      onClick={() => recordDecision("BANK", "BANK_RELEASE", "Simulated bank release")}
                      className="w-full py-2 rounded-lg bg-[#151A2D] text-[#F7F3E9] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" /> Simulated Bank Release (CRITICAL Hold)
                    </button>
                  )}

                  <button
                    onClick={() => recordDecision("GUARDIAN", "CALL_USER")}
                    className="w-full py-1.5 rounded-lg border border-[#151A2D]/25 text-xs flex items-center justify-center gap-1.5 hover:bg-[#F7F3E9] cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5" /> Call Family Member
                  </button>
                </div>
              )}
            </div>
            <div className="mt-3 pt-2 border-t border-[#151A2D]/10 text-xs text-[#151A2D]/70">
              {guardianStatus}
            </div>
          </section>
        </div>

        {/* Bottom Row: Risk Timeline + Duty-of-Care Ledger */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Risk Timeline Chart */}
          <section className="bg-white rounded-xl border border-[#151A2D]/15 p-5 shadow-sm">
            <h2 className="text-lg font-bold mb-3">Layer 2 Sequence Risk Timeline (Day 1–4)</h2>
            <div className="space-y-3 text-xs">
              {TIMELINE_DATA.map((row) => (
                <div key={row.day} className="space-y-1">
                  <div className="font-semibold">{row.day}</div>
                  <div className="grid grid-cols-4 gap-2 items-center">
                    <div>
                      <div className="text-[10px] text-[#151A2D]/70">Coerced (All): {row.coercedAll}</div>
                      <div className="h-2 bg-[#CF3A36] rounded" style={{ width: `${row.coercedAll}%` }} />
                    </div>
                    <div>
                      <div className="text-[10px] text-[#151A2D]/70">Tx Only: {row.txOnly}</div>
                      <div className="h-2 bg-[#E39F1F] rounded" style={{ width: `${row.txOnly}%` }} />
                    </div>
                    <div>
                      <div className="text-[10px] text-[#151A2D]/70">Wedding (Unplanned): {row.weddingUnplanned}</div>
                      <div className="h-2 bg-[#151A2D] rounded" style={{ width: `${row.weddingUnplanned}%` }} />
                    </div>
                    <div>
                      <div className="text-[10px] text-[#151A2D]/70">Wedding (Planned): {row.weddingPlanned}</div>
                      <div className="h-2 bg-emerald-600 rounded" style={{ width: `${row.weddingPlanned}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Duty-of-Care Ledger */}
          <section className="bg-white rounded-xl border border-[#151A2D]/15 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-lg font-bold">Duty-of-Care Ledger (SHA-256)</h2>
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 ${
                    ledger.verified
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-[#CF3A36] text-white"
                  }`}
                >
                  {ledger.verified ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {ledger.verified ? "Chain Verified" : "Tampering Detected"}
                </span>
                {ledger.count > 0 && (
                  <button
                    onClick={tamperRowZero}
                    className="text-xs px-2.5 py-1 rounded border border-[#CF3A36] text-[#CF3A36] hover:bg-[#CF3A36]/10 flex items-center gap-1 cursor-pointer"
                  >
                    <FileWarning className="w-3.5 h-3.5" /> Tamper Row #0
                  </button>
                )}
              </div>
            </div>
            <p className="text-xs text-[#151A2D]/70 mb-2">{ledger.message}</p>
            <div className="max-h-48 overflow-y-auto space-y-1.5 text-xs font-mono">
              {ledger.entries.map((e) => (
                <div
                  key={e.index}
                  className="p-2 rounded bg-[#F7F3E9] border border-[#151A2D]/10 flex justify-between gap-2"
                >
                  <span className="font-semibold">
                    #{e.index} {e.event_type}
                  </span>
                  <span className="text-[#151A2D]/60 truncate max-w-[220px]">
                    {e.hash.slice(0, 16)}…
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

