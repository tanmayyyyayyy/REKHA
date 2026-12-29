import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import SidebarLayout from "../components/SidebarLayout";
import UpiPhone from "../components/UpiPhone";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const STEPS = ["request", "check", "hold", "Guardian", "outcome"];

export default function DemoPage() {
  const [scenarios, setScenarios] = useState(null);
  const [selected, setSelected] = useState("demo1_fake_collect");
  const [step, setStep] = useState(0);
  const [assessment, setAssessment] = useState(null);
  const [bankFeedLoaded, setBankFeedLoaded] = useState(false);
  const [bankFeedError, setBankFeedError] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/scenarios`)
      .then((r) => r.json())
      .then(setScenarios)
      .catch(() => {});
    const tok = localStorage.getItem("rekha_token");
    if (tok) {
      try {
        const payload = JSON.parse(atob(tok.split(".")[1]));
        setIsAdmin(payload?.role === "admin");
      } catch {
        setIsAdmin(false);
      }
      fetch(`${API}/api/bank-feed`, { headers: { Authorization: `Bearer ${tok}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && d.loaded > 0) setBankFeedLoaded(true);
        })
        .catch(() => {});
    }
  }, []);

  const runAssessment = async (key) => {
    if (!scenarios?.[key]) return;
    const sc = scenarios[key];
    const res = await fetch(`${API}/api/assess/fused`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layer1: sc.layer1, layer2: sc.layer2 }),
    }).then((r) => r.json());
    setAssessment(res);
  };

  const handleNext = async () => {
    if (step === 0 && !assessment) {
      await runAssessment(selected);
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const handleBack = () => setStep((s) => Math.max(s - 1, 0));

  const handleSelect = (key) => {
    setSelected(key);
    setStep(0);
    setAssessment(null);
  };

  const sc = scenarios?.[selected];
  const amount = sc?.layer1?.amount || 25000;
  const phoneStatus =
    step === 0 ? "request" : step === 1 ? "checking" : assessment?.risk_level === "LOW" ? "safe" : "held";
  const showGuardian = step >= 3 && assessment?.guardian_alert;

  const stepSentence = [
    "An incoming payment request arrives.",
    "REKHA checks the recipient and recent account activity.",
    "The payment stops at the line before money leaves.",
    "A trusted Guardian is alerted.",
    "The attempt and decision are recorded.",
  ][step];

  return (
    <SidebarLayout
      title="Demo Centre"
      subtitle="Step-by-step interactive fraud & coercion simulation."
    >
      <Link to="/lakshman" className="mb-4 inline-flex rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white">
        Open Lakshman Bank netbanking
      </Link>
      <div className="space-y-6">
        {/* Scenario Selection & Progress */}
        <div className="bg-white rounded-xl border border-[#151A2D]/10 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-2">
            <button
              onClick={() => handleSelect("demo1_fake_collect")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                selected === "demo1_fake_collect"
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-[#F8FAFC] text-[#0F172A]"
              }`}
            >
              Demo 1: Fake Collect
            </button>
            <button
              onClick={() => handleSelect("demo2_digital_arrest")}
              className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                selected === "demo2_digital_arrest"
                  ? "bg-[#1D4ED8] text-white"
                  : "bg-[#F8FAFC] text-[#0F172A]"
              }`}
            >
              Demo 2: Digital Arrest
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!isAdmin}
              onClick={async () => {
                setBankFeedError("");
                const tok = localStorage.getItem("rekha_token");
                if (!tok) {
                  setBankFeedError("Sign in as admin to load demo events.");
                  return;
                }
                const ep = bankFeedLoaded ? "/api/bank-feed/clear" : "/api/bank-feed/load-coercion";
                try {
                  const r = await fetch(`${API}${ep}`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${tok}` },
                  });
                  if (!r.ok) {
                    const err = await r.json().catch(() => ({}));
                    setBankFeedError(err.detail || `Request failed (${r.status})`);
                    return;
                  }
                  setBankFeedLoaded(!bankFeedLoaded);
                } catch {
                  setBankFeedError("Network error while updating bank feed.");
                }
              }}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
                !isAdmin
                  ? "bg-[#F8FAFC] text-[#475569] border-[#0F172A]/15 opacity-60 cursor-not-allowed"
                  : bankFeedLoaded
                  ? "bg-[#FEF3C7] text-[#92400E] border-[#92400E]/30 cursor-pointer"
                  : "bg-white text-[#0F172A] border-[#0F172A]/15 cursor-pointer"
              }`}
            >
              {bankFeedLoaded ? "72h Bank Feed: Loaded (Clear)" : "72h Bank Feed: Load Events"}
            </button>
            {!isAdmin && (
              <span className="text-xs text-[#475569]">
                Sign in as admin to load demo events (
                <a href="/cases" className="text-[#1D4ED8] underline font-medium">
                  Sign in
                </a>
                ).
              </span>
            )}
            {bankFeedError && (
              <span className="text-xs text-[#B91C1C] font-medium">
                {bankFeedError}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-medium">
            {STEPS.map((label, idx) => (
              <span
                key={label}
                className={`px-2.5 py-1 rounded-full ${
                  idx === step
                    ? "bg-[#151A2D] text-white"
                    : idx < step
                    ? "bg-[#1B7A4E]/15 text-[#1B7A4E]"
                    : "bg-[#F7F3E9] text-[#151A2D]/60"
                }`}
              >
                {idx + 1}. {label}
              </span>
            ))}
          </div>
        </div>

        {/* Main 3-Column Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-3 bg-white rounded-xl border border-[#151A2D]/10 p-5 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#151A2D]/55">
              Step {step + 1} of 5 · {STEPS[step]}
            </div>
            <p className="text-base font-medium leading-snug">{stepSentence}</p>
            <div className="flex gap-2 pt-3">
              <button
                onClick={handleBack}
                disabled={step === 0}
                className="px-4 py-2 rounded-lg border border-[#151A2D]/20 text-sm font-medium disabled:opacity-35 cursor-pointer"
              >
                Back
              </button>
              <button
                onClick={handleNext}
                disabled={step === STEPS.length - 1}
                className="px-5 py-2 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-35 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center">
            <UpiPhone
              payeeName={selected === "demo1_fake_collect" ? "Refund Support" : "New Payee"}
              upiId={sc?.layer1?.payee_upi_id || "refund.support@okaxis"}
              amount={amount}
              reasons={
                step >= 1
                  ? [
                      ...(selected === "demo1_fake_collect"
                        ? [`Approving will SEND ₹${Number(amount).toLocaleString("en-IN")}. You will not receive money.`]
                        : []),
                      ...(assessment?.layer1?.risk_factors || []),
                    ]
                  : []
              }
              status={phoneStatus}
              silent={step >= 1 && Boolean(assessment?.silent_guardian_decoy)}
            />
          </div>

          <div className="lg:col-span-3 space-y-4">
            {step >= 1 && assessment && (
              <div className="bg-white rounded-xl border border-[#151A2D]/10 p-5 space-y-2">
                <div className="text-xs text-[#151A2D]/60">Risk Score</div>
                <div className="text-5xl font-bold tabular-nums mt-1">{assessment.fused_score}</div>
                <div className="text-sm font-semibold mt-1 text-[#B91C1C]">
                  {step < 2
                    ? "Checking"
                    : assessment.risk_level === "CRITICAL"
                    ? "Payment held"
                    : assessment.risk_level}
                </div>
                {assessment.silent_guardian_decoy && (
                  <div className="pt-2 border-t border-[#151A2D]/10 text-xs text-[#475569]">
                    <strong>Silent Guardian (screen-share active):</strong> Details hidden from victim&apos;s shared screen so the caller cannot coach them.
                  </div>
                )}
                {assessment.layer2?.triggered_events?.length > 0 && (
                  <div className="pt-2 border-t border-[#151A2D]/10 text-xs">
                    <div className="font-semibold mb-1">Preparation timeline:</div>
                    <div className="text-[#475569]">
                      Broke fixed deposit → added new payee → raised limit → large first transfer
                    </div>
                  </div>
                )}
              </div>
            )}

            {showGuardian && (
              <div className="bg-white rounded-xl border-2 border-[#E39F1F] p-5 space-y-1.5">
                <div className="text-xs font-semibold text-[#B86E00]">Guardian Alert</div>
                <div className="text-lg font-bold tabular-nums">
                  ₹{Number(amount).toLocaleString("en-IN")}
                </div>
                <p className="text-xs text-[#151A2D]/75">
                  Potential coercion. Advisory only.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </SidebarLayout>
  );
}
