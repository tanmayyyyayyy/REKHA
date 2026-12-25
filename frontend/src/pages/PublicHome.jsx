import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ShieldAlert, Languages, Building2, Info, Pause, Play } from "lucide-react";

const EVENTS = [
  "FD broken",
  "New payee added",
  "Limit raised",
  "Safety rule turned off",
];

export default function PublicHome() {
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion || paused) return;
    const id = setInterval(() => {
      setTick((t) => (t + 1) % 80);
    }, 100);
    return () => clearInterval(id);
  }, [reducedMotion, paused]);

  // 8s cycle = 80 ticks of 100ms
  const activeTick = reducedMotion ? 79 : tick;
  const visibleEvents =
    activeTick >= 40 ? 4 : Math.min(4, Math.floor(activeTick / 10) + 1);
  const rupeeProgress =
    activeTick < 40 ? 0 : Math.min(1, (activeTick - 40) / 18);
  const lineDrawn = activeTick >= 55;
  const stopped = activeTick >= 60;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] overflow-x-hidden">
      {/* Top Bar */}
      <header className="max-w-5xl mx-auto px-4 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#1D4ED8] text-white font-bold flex items-center justify-center text-sm">
            R
          </div>
          <div>
            <div className="font-bold text-base leading-tight">REKHA</div>
            <div className="text-xs text-[#475569]">Lakshman Rekha for your money</div>
          </div>
        </div>
        <Link
          to="/"
          className="text-xs font-semibold text-[#1D4ED8] hover:underline"
        >
          Payment Check
        </Link>
      </header>

      <main className="max-w-5xl mx-auto px-4 pb-16 space-y-12">
        {/* Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center pt-4">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-block px-3 py-1 rounded-full bg-[#1D4ED8]/10 text-[#1D4ED8] text-xs font-semibold">
              Lakshman Rekha for your money
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
              Scam ko aakhri payment se pehle pakdo.
            </h1>
            <p className="text-base text-[#475569] leading-relaxed">
              REKHA looks at coercion signals across 72 hours and explains in Hindi or English why you should stop.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/demo"
                className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1e40af] text-white text-sm font-semibold"
              >
                Demo dekho
              </Link>
              <Link
                to="/"
                className="px-5 py-2.5 rounded-xl bg-white border border-[#0F172A]/20 hover:bg-[#F1F5F9] text-[#0F172A] text-sm font-semibold"
              >
                Payment check karo
              </Link>
            </div>
          </div>

          {/* Animated SVG */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-[#0F172A]/10 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#475569]">72-Hour Coercion Timeline</span>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#0F172A]/15 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
              >
                {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                {paused ? "Resume" : "Pause"}
              </button>
            </div>

            <svg
              viewBox="0 0 480 240"
              className="w-full h-auto"
              role="img"
              aria-label="Simulated 72-hour coercion timeline stopping a payment at the red line"
            >
              {/* Timeline base */}
              <line x1="36" y1="54" x2="444" y2="54" stroke="#CBD5E1" strokeWidth="2" />

              {/* 4 Events */}
              {EVENTS.map((label, idx) => {
                const x = 56 + idx * 116;
                const shown = idx < visibleEvents;
                return (
                  <g
                    key={label}
                    style={{
                      opacity: shown ? 1 : 0.15,
                      transition: "opacity 250ms ease",
                    }}
                  >
                    <circle cx={x} cy={54} r={7} fill={shown ? "#1D4ED8" : "#94A3B8"} />
                    <text
                      x={x}
                      y={34}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill="#0F172A"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Payment path */}
              <line x1="48" y1="150" x2="360" y2="150" stroke="#E2E8F0" strokeWidth="4" strokeLinecap="round" />

              {/* Moving Rupee Payment */}
              <g
                transform={`translate(${48 + rupeeProgress * 200}, 150)`}
                style={{ transition: "transform 80ms linear" }}
              >
                <circle cx="0" cy="0" r="18" fill={stopped ? "#B91C1C" : "#1D4ED8"} />
                <text
                  x="0"
                  y="5"
                  textAnchor="middle"
                  fontSize="15"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  ₹
                </text>
              </g>

              {/* Red Lakshman Rekha Line */}
              <line
                x1="286"
                y1="106"
                x2="286"
                y2={lineDrawn ? "194" : "106"}
                stroke="#B91C1C"
                strokeWidth="4"
                strokeLinecap="round"
                style={{ transition: "y2 250ms ease" }}
              />

              {/* Don't pay yet badge */}
              <g style={{ opacity: stopped ? 1 : 0, transition: "opacity 250ms ease" }}>
                <rect x="304" y="130" width="144" height="40" rx="8" fill="#B91C1C" />
                <text
                  x="376"
                  y="155"
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  Don&apos;t pay yet
                </text>
              </g>
            </svg>

            <div className="text-xs text-[#475569] text-center">Simulated example</div>
          </div>
        </section>

        {/* 4 Sections Below Hero */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 1. Fake collect */}
          <div className="bg-white rounded-xl border border-[#0F172A]/10 p-6 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#B91C1C]">
              <ShieldAlert className="w-4 h-4" />
              <span>1. Fake collect protection</span>
            </div>
            <p className="text-sm text-[#0F172A] font-semibold">
              Approving will SEND money. You will not receive it.
            </p>
            <p className="text-xs text-[#475569]">
              Collect requests from new payees are flagged clearly before you enter your PIN.
            </p>
          </div>

          {/* 2. English and Hindi */}
          <div className="bg-white rounded-xl border border-[#0F172A]/10 p-6 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1D4ED8]">
              <Languages className="w-4 h-4" />
              <span>2. Same warning in English and Hindi</span>
            </div>
            <p className="text-xs text-[#0F172A]">
              <strong>EN:</strong> Don&apos;t pay yet — Approving will SEND ₹5,000. You will not receive money.
            </p>
            <p className="text-xs text-[#0F172A]">
              <strong>HI:</strong> अभी भुगतान न करें — मंज़ूरी देने पर ₹5,000 आपके खाते से जाएंगे। आपको पैसे नहीं मिलेंगे।
            </p>
          </div>

          {/* 3. For banks and merchants */}
          <div className="bg-white rounded-xl border border-[#0F172A]/10 p-6 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#1D4ED8]">
              <Building2 className="w-4 h-4" />
              <span>3. For banks and merchants</span>
            </div>
            <p className="text-xs text-[#475569]">
              Integrate <code className="px-1 py-0.5 rounded bg-[#F1F5F9]">POST /v1/assess</code> to receive ALLOW, WARN, or HOLD decisions with plain-language reasons.
            </p>
            <Link
              to="/checkout"
              className="inline-block text-xs font-semibold text-[#1D4ED8] hover:underline pt-1"
            >
              Try Merchant Checkout (/checkout) →
            </Link>
          </div>

          {/* 4. Limitations */}
          <div className="bg-white rounded-xl border border-[#0F172A]/10 p-6 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <Info className="w-4 h-4 text-[#475569]" />
              <span>4. Limitations</span>
            </div>
            <ul className="text-xs text-[#475569] list-disc pl-4 space-y-1">
              <li>Sandbox prototype built for demonstration.</li>
              <li>Uses synthetic data and a simulated bank feed.</li>
              <li>Advises the user; cannot block real payments.</li>
            </ul>
          </div>
        </section>
      </main>
    </div>
  );
}
