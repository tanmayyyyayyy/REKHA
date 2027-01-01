import { useEffect, useState } from "react";
import SidebarLayout from "../components/SidebarLayout";
import MlIntelligencePanel from "../components/MlIntelligencePanel";

const API = import.meta.env.VITE_API_URL || "";

const PRESETS = {
  normal: {
    label: "1. Normal behaviour",
    planned: false,
    events: [{ event_type: "NEW_BENEFICIARY", hours_ago: 24 }],
  },
  wedding: {
    label: "2. Planned wedding",
    planned: true,
    events: [
      { event_type: "FD_LIQUIDATION", hours_ago: 48 },
      { event_type: "NEW_BENEFICIARY", hours_ago: 24 },
      { event_type: "LIMIT_INCREASE", hours_ago: 12 },
      { event_type: "LARGE_FIRST_TRANSFER", hours_ago: 1 },
    ],
  },
  medical: {
    label: "3. Medical emergency",
    planned: false,
    events: [{ event_type: "FD_LIQUIDATION", hours_ago: 12 }],
  },
  digital_arrest: {
    label: "4. Digital arrest scam",
    planned: false,
    events: [
      { event_type: "FD_LIQUIDATION", hours_ago: 48 },
      { event_type: "NEW_BENEFICIARY", hours_ago: 24 },
      { event_type: "LIMIT_INCREASE", hours_ago: 12 },
      { event_type: "SAFETY_RULE_DISABLED", hours_ago: 2 },
    ],
  },
  slow_prep: {
    label: "5. Slow-prep coercion",
    planned: false,
    events: [
      { event_type: "FD_LIQUIDATION", hours_ago: 60 },
      { event_type: "NEW_BENEFICIARY", hours_ago: 40 },
      { event_type: "LIMIT_INCREASE", hours_ago: 15 },
    ],
  },
};

export default function IntelligenceLab() {
  const [selected, setSelected] = useState("digital_arrest");
  const [customEvents, setCustomEvents] = useState(PRESETS.digital_arrest.events);
  const [planned, setPlanned] = useState(false);
  const [evolution, setEvolution] = useState([]);
  const [cf, setCf] = useState({ base_score: 0, counterfactuals: [] });
  const [ablation, setAblation] = useState([]);
  const [graph, setGraph] = useState({ nodes: 0, edges: 0, suspicious_hubs: [] });

  const evaluate = async (events, isPlanned) => {
    const body = JSON.stringify({ events, is_declared_planned: isPlanned });
    const [evoRes, cfRes] = await Promise.all([
      fetch(`${API}/api/risk-evolution`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      }).then((r) => r.json()),
      fetch(`${API}/api/counterfactual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      }).then((r) => r.json()),
    ]);
    setEvolution(Array.isArray(evoRes) ? evoRes : []);
    setCf(cfRes || { base_score: 0, counterfactuals: [] });
  };

  const loadScenario = async (key) => {
    setSelected(key);
    const p = PRESETS[key];
    setCustomEvents(p.events);
    setPlanned(p.planned);
    await evaluate(p.events, p.planned);
  };

  const toggleEvent = async (eventType) => {
    const exists = customEvents.some((e) => e.event_type === eventType);
    const next = exists
      ? customEvents.filter((e) => e.event_type !== eventType)
      : [...customEvents, { event_type: eventType, hours_ago: 6 }];
    setCustomEvents(next);
    await evaluate(next, planned);
  };

  useEffect(() => {
    loadScenario("digital_arrest");
    fetch(`${API}/api/ablation`)
      .then((r) => r.json())
      .then((d) => setAblation(d.ablation || []))
      .catch(() => {});
    fetch(`${API}/api/scam-graph`)
      .then((r) => r.json())
      .then(setGraph)
      .catch(() => {});
  }, []);

  const latest = evolution[evolution.length - 1];

  return (
    <SidebarLayout
      title="Risk Intelligence Centre"
      subtitle="Understand how REKHA evaluates transaction risk across evolving financial scenarios."
    >
      <div className="space-y-6">

        {/* Scenario Simulator + Live What-If Toggles */}
        <div className="bg-white p-4 rounded-xl border border-[#151A2D]/10 space-y-3">
          <div className="flex flex-wrap gap-2">
            {Object.entries(PRESETS).map(([key, p]) => (
              <button
                key={key}
                onClick={() => loadScenario(key)}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium cursor-pointer transition-colors ${
                  selected === key ? "bg-[#151A2D] text-[#F7F3E9]" : "bg-[#F7F3E9] text-[#151A2D] hover:bg-[#151A2D]/10"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#151A2D]/10 text-xs">
            <span className="font-semibold text-[#151A2D]/70 mr-1">What-If Simulator:</span>
            {["FD_LIQUIDATION", "NEW_BENEFICIARY", "LIMIT_INCREASE", "SAFETY_RULE_DISABLED", "LARGE_FIRST_TRANSFER"].map((ev) => {
              const active = customEvents.some((e) => e.event_type === ev);
              return (
                <button
                  key={ev}
                  onClick={() => toggleEvent(ev)}
                  className={`px-2.5 py-1 rounded-md font-medium border cursor-pointer transition-colors ${
                    active ? "bg-[#CF3A36] text-white border-[#CF3A36]" : "bg-white text-[#151A2D]/75 border-[#151A2D]/20"
                  }`}
                >
                  {active ? "✓ " : "+ "}{ev.replace(/_/g, " ")}
                </button>
              );
            })}
          </div>
        </div>

        {/* Top Summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-xl border border-[#151A2D]/15">
            <div className="text-xs text-[#151A2D]/60">Current risk score</div>
            <div className="text-4xl font-bold tabular-nums mt-1">{cf.base_score}/100</div>
          </div>
          <div className="bg-white p-5 rounded-xl border border-[#151A2D]/15">
            <div className="text-xs text-[#151A2D]/60">Recommended action</div>
            <div className="text-lg font-semibold mt-2 text-[#CF3A36]">
              {({
                SIMULATED_BANK_HOLD_GUARDIAN_ALERT: "Bank hold and alert guardian",
                STRONG_WARNING_GUARDIAN_NOTICE_BANK_REVIEW: "Strong warning and bank review",
                INDEPENDENT_VERIFICATION: "Independent verification",
                WARNING_EXTRA_VERIFICATION: "Warning and extra check",
                ALLOW: "Allow",
              }[latest?.recommended_action] || latest?.recommended_action || "Allow")}
            </div>
          </div>
          <div className="bg-white p-5 rounded-xl border border-[#151A2D]/15">
            <div className="text-xs text-[#151A2D]/60">Contextual conditions</div>
            <div className="text-xs mt-2 space-y-1">
              {latest?.triggered_conditions?.length
                ? latest.triggered_conditions.map((c, i) => <div key={i}>{c}</div>)
                : "None"}
            </div>
          </div>
        </div>

        {/* Risk Evolution SVG Chart + Counterfactuals */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-white p-6 rounded-xl border border-[#151A2D]/10 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Risk Evolution Over Time</h2>
              <span className="text-xs text-[#151A2D]/60">72h Temporal Window</span>
            </div>
            {evolution.length > 0 ? (
              <div className="space-y-4">
                <svg viewBox="0 0 400 140" className="w-full h-36 overflow-visible">
                  <line x1="20" y1="20" x2="380" y2="20" stroke="#151A2D" strokeOpacity="0.08" strokeDasharray="4 4" />
                  <line x1="20" y1="70" x2="380" y2="70" stroke="#151A2D" strokeOpacity="0.08" strokeDasharray="4 4" />
                  <line x1="20" y1="120" x2="380" y2="120" stroke="#151A2D" strokeOpacity="0.15" />
                  <polyline
                    fill="none"
                    stroke="#CF3A36"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={evolution
                      .map((s, i) => {
                        const x = 30 + (i * 340) / Math.max(evolution.length - 1, 1);
                        const y = 120 - (s.updated_score / 100) * 100;
                        return `${x},${y}`;
                      })
                      .join(" ")}
                  />
                  {evolution.map((s, i) => {
                    const x = 30 + (i * 340) / Math.max(evolution.length - 1, 1);
                    const y = 120 - (s.updated_score / 100) * 100;
                    return (
                      <g key={i}>
                        <circle cx={x} cy={y} r="5" fill="#CF3A36" stroke="#FFFFFF" strokeWidth="2" />
                        <text x={x} y={y - 10} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#151A2D">
                          {s.updated_score}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div className="divide-y divide-[#151A2D]/10 text-xs">
                  {evolution.map((s, i) => (
                    <div key={i} className="py-2 flex justify-between tabular-nums">
                      <span className="font-medium">{s.event_type} ({s.hours_ago}h ago)</span>
                      <span className="font-bold text-[#CF3A36]">{s.previous_score} → {s.updated_score}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#151A2D]/60">Loading evolution...</p>
            )}
          </section>

          <section className="bg-white p-6 rounded-xl border border-[#151A2D]/10 space-y-3">
            <h2 className="text-base font-bold">Counterfactual Explanations</h2>
            {cf.counterfactuals?.length ? (
              <ul className="space-y-2.5 text-sm">
                {cf.counterfactuals.map((line, i) => (
                  <li key={i} className="p-3 rounded-lg bg-[#F7F3E9] border border-[#151A2D]/10">
                    {line}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#151A2D]/65">No risk-reducing counterfactuals for this scenario.</p>
            )}
          </section>
        </div>

        {/* Ablation Table + Scam Graph */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-8 bg-white p-5 rounded-xl border border-[#151A2D]/10">
            <h2 className="text-base font-bold mb-1">Ablation study (1,000 timelines × 3 seeds)</h2>
            <p className="text-xs text-[#475569] mb-3">Synthetic data, not real-world accuracy.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#151A2D]/15">
                  <tr>
                    <th className="py-2">Configuration</th>
                    <th className="py-2">Precision</th>
                    <th className="py-2">Recall</th>
                    <th className="py-2">F1</th>
                    <th className="py-2">FPR</th>
                    <th className="py-2">Lead Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#151A2D]/10 tabular-nums">
                  {ablation.map((row) => (
                    <tr key={row.config}>
                      <td className="py-2 font-medium">{row.config}</td>
                      <td className="py-2">{row.precision}</td>
                      <td className="py-2">{row.recall}</td>
                      <td className="py-2">{row.f1}</td>
                      <td className="py-2">{row.fpr}</td>
                      <td className="py-2">{row.avg_lead_time_h} h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="lg:col-span-4 bg-white p-5 rounded-xl border border-[#151A2D]/10 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Scam Relationship Graph</h2>
              <span className="text-xs text-[#151A2D]/60 tabular-nums">{graph.nodes} nodes · {graph.edges} edges</span>
            </div>
            <div className="divide-y divide-[#151A2D]/10 text-sm">
              {(graph.suspicious_hubs || []).map((h) => (
                <div key={h.entity} className="py-2.5 flex justify-between items-center">
                  <span className="font-medium truncate">{h.entity}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#CF3A36]/10 text-[#CF3A36] tabular-nums">
                    {h.connections} linked users
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
        <MlIntelligencePanel />
      </div>
    </SidebarLayout>
  );
}

