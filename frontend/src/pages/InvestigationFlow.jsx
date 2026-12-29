import ReportDestinations from "./ReportDestinations";
import { useEffect, useState } from "react";
import { Search, ShieldCheck, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import SidebarLayout from "../components/SidebarLayout";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

function RiskGauge({ score = 0, level = "LOW" }) {
  const r = 34;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(score, 100) / 100) * circ;
  const stroke = score >= 80 ? "#CF3A36" : score >= 60 ? "#E39F1F" : "#1B7A4E";
  return (
    <div className="flex items-center gap-3">
      <svg width="84" height="84" viewBox="0 0 84 84" className="-rotate-90">
        <circle cx="42" cy="42" r={r} fill="none" stroke="#151A2D" strokeOpacity="0.1" strokeWidth="8" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="8"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <div>
        <div className="text-2xl font-bold tabular-nums">{score}/100</div>
        <div className="text-xs font-semibold" style={{ color: stroke }}>{level}</div>
      </div>
    </div>
  );
}

export default function InvestigationFlow() {
  const [cases, setCases] = useState([]);
  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("risk_score");
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [expandedHash, setExpandedHash] = useState(null);
  const [ledger, setLedger] = useState({ verified: true, entries: [] });
  const [metrics, setMetrics] = useState({ total_flagged: 0, pending: 0, held_amount: 0, escalated: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState(() => localStorage.getItem("rekha_token") || "");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState("");

  const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthMsg("");
    const r = await fetch(`${API}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (!r.ok) {
      setAuthMsg("Invalid credentials");
      return;
    }
    const d = await r.json();
    localStorage.setItem("rekha_token", d.access_token);
    setToken(d.access_token);
  };

  const handleLogout = () => {
    localStorage.removeItem("rekha_token");
    setToken("");
    setCases([]);
    setLedger({ verified: true, entries: [] });
  };

  const loadAll = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const [cRes, lRes, mRes] = await Promise.all([
        fetch(`${API}/api/cases?status=${filter}&sort_by=${sortBy}`, { headers: authHeaders }),
        fetch(`${API}/api/ledger`, { headers: authHeaders }),
        fetch(`${API}/api/dashboard/metrics`, { headers: authHeaders }),
      ]);
      if (cRes.status === 401 || lRes.status === 401) {
        setAuthMsg("Please sign in");
        setToken("");
        localStorage.removeItem("rekha_token");
        return;
      }
      setCases(Array.isArray(await cRes.clone().json()) ? await cRes.json() : []);
      setLedger((await lRes.json()) || { verified: true, entries: [] });
      const mData = await mRes.json();
      if (mData && typeof mData.total_flagged === "number") setMetrics(mData);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, [filter, sortBy, token]);

  const triggerFlaggedTx = async () => {
    const c = await fetch(`${API}/api/cases`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify({
        customer_id: "cust_001",
        payee_upi_id: "refund.support@okaxis",
        amount: 25000,
        transaction_type: "COLLECT_REQUEST",
        note: "Refund pending. Approve to receive.",
      }),
    }).then((r) => r.json());
    setSelected(c);
    loadAll();
  };

  const act = async (action) => {
    if (!selected) return;
    setError("");
    const r = await fetch(`${API}/api/cases/${selected.case_id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify({ action, reason, actor: "GUARDIAN" }),
    });
    if (!r.ok) {
      const err = await r.json();
      setError(err.detail || "Action failed");
      return;
    }
    const updated = await r.json();
    setSelected(updated);
    setReason("");
    loadAll();
  };

  const visibleCases = cases.filter(
    (c) =>
      !search.trim() ||
      c.case_id.toLowerCase().includes(search.toLowerCase()) ||
      c.payee_upi_id.toLowerCase().includes(search.toLowerCase()) ||
      c.customer_id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <SidebarLayout
      title="Investigation Command Centre"
      subtitle="Monitor, investigate and manage suspicious financial transactions."
    >
      <div className="space-y-6">
        {!token ? (
          <form onSubmit={handleLogin} className="bg-white rounded-xl border border-[#0F172A]/10 p-5 max-w-md space-y-3">
            <h2 className="text-base font-bold">Please sign in</h2>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              className="w-full px-3 py-2 rounded-lg border border-[#0F172A]/20 text-sm"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-3 py-2 rounded-lg border border-[#0F172A]/20 text-sm"
            />
            {authMsg && <p className="text-xs text-[#B91C1C] font-medium">{authMsg}</p>}
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer">
              Sign in
            </button>
          </form>
        ) : (
        <>
        <div className="flex justify-end gap-2">
          <button
            onClick={handleLogout}
            className="px-3 py-2 rounded-lg border border-[#0F172A]/20 text-sm font-medium cursor-pointer"
          >
            Sign out
          </button>
          <button
            onClick={() => {
              const header = ["case_id", "payee_upi_id", "amount", "risk_score", "risk_level", "status", "explanation"];
              const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
              const rows = [header.join(","), ...cases.map((c) => header.map((k) => esc(c[k])).join(","))];
              const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = "rekha_cases_report.csv";
              a.click();
            }}
            className="px-4 py-2 rounded-lg border border-[#0F172A]/20 bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-semibold cursor-pointer"
          >
            Export Excel (CSV)
          </button>
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-lg border border-[#0F172A]/20 bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-semibold cursor-pointer"
          >
            Print Report
          </button>
          <button
            onClick={triggerFlaggedTx}
            className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1e40af] text-white text-sm font-semibold cursor-pointer"
          >
            + Simulate Flagged Transaction
          </button>
        </div>

        <ReportDestinations key={token} token={token} />

        {/* 5 Live KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "Total Flagged", value: metrics.total_flagged },
            { label: "Pending", value: metrics.pending },
            { label: "Amount on Hold", value: `₹${Number(metrics.held_amount || 0).toLocaleString("en-IN")}` },
            { label: "Escalated", value: metrics.escalated },
            { label: "Resolved", value: metrics.resolved },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-xl border border-[#151A2D]/10 p-4">
              <div className="text-xs text-[#151A2D]/60">{k.label}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{k.value}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Investigation Queue Table */}
          <section className="lg:col-span-7 bg-white p-5 rounded-xl border border-[#151A2D]/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">Bank Investigation Queue</h2>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#151A2D]/50" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search case or UPI..."
                    className="pl-8 pr-2.5 py-1 text-xs rounded-lg border border-[#151A2D]/20"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="text-xs border border-[#151A2D]/20 rounded-lg px-2 py-1"
                >
                  <option value="risk_score">Sort: Risk Score</option>
                  <option value="amount">Sort: Amount</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              {["ALL", "PENDING", "UNDER_INVESTIGATION", "ESCALATED", "RESOLVED"].map((st) => (
                <button
                  key={st}
                  onClick={() => setFilter(st)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    filter === st ? "bg-[#151A2D] text-white" : "bg-[#F7F3E9]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {loading ? (
              <p className="text-sm text-[#475569] py-6 text-center">Loading...</p>
            ) : visibleCases.length === 0 ? (
              <p className="text-sm text-[#475569] py-6 text-center">No matching cases.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#151A2D]/10 text-[#151A2D]/60">
                    <tr>
                      <th className="py-2">Case</th>
                      <th className="py-2">Payee</th>
                      <th className="py-2">Amount</th>
                      <th className="py-2">Risk</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#151A2D]/10 tabular-nums">
                    {visibleCases.map((c) => (
                      <tr
                        key={c.case_id}
                        onClick={() => setSelected(c)}
                        className={`cursor-pointer hover:bg-[#F7F3E9] ${
                          selected?.case_id === c.case_id ? "bg-[#F7F3E9]" : ""
                        }`}
                      >
                        <td className="py-2.5 font-semibold">{c.case_id}</td>
                        <td className="py-2.5">{c.payee_upi_id}</td>
                        <td className="py-2.5 font-semibold">₹{Number(c.amount).toLocaleString("en-IN")}</td>
                        <td className="py-2.5">
                          <span className="px-2 py-0.5 rounded font-bold bg-[#CF3A36]/10 text-[#CF3A36]">
                            {c.risk_score} · {c.risk_level}
                          </span>
                        </td>
                        <td className="py-2.5 font-medium">{c.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Guardian Case Detail with Circular Gauge */}
          <section className="lg:col-span-5 bg-white p-5 rounded-xl border border-[#151A2D]/10 space-y-4">
            <h2 className="text-base font-bold">Guardian Case Detail</h2>
            {!selected ? (
              <p className="text-sm text-[#151A2D]/60 py-8 text-center">Select a case from the table to review.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <RiskGauge score={selected.risk_score} level={selected.risk_level} />
                  <div className="text-right text-xs">
                    <div className="font-semibold">{selected.case_id}</div>
                    <div className="text-[#151A2D]/65">{selected.status}</div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#F7F3E9] text-xs space-y-1">
                  <div><strong>Payee:</strong> {selected.payee_upi_id}</div>
                  <div><strong>Amount:</strong> ₹{Number(selected.amount).toLocaleString("en-IN")}</div>
                  <div><strong>Customer:</strong> {selected.customer_id}</div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#151A2D]/65 mb-1.5">Triggered Signals</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(selected.triggered_rules || []).map((r, i) => (
                      <span key={i} className="text-[11px] px-2 py-0.5 rounded bg-[#CF3A36]/10 text-[#CF3A36] font-medium">
                        {r}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-[#151A2D]/80">{selected.explanation}</p>

                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Reason (required for Approve or Reject)"
                  className="w-full px-3 py-2 rounded-lg border border-[#151A2D]/20 text-xs"
                />
                {error && <p className="text-xs text-[#CF3A36] font-medium">{error}</p>}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button onClick={() => act("HOLD")} className="py-2 rounded-lg border border-[#151A2D]/25 font-semibold cursor-pointer">Hold</button>
                  <button onClick={() => act("ESCALATE")} className="py-2 rounded-lg bg-[#E39F1F] text-[#151A2D] font-semibold cursor-pointer">Escalate</button>
                  <button onClick={() => act("APPROVE")} className="py-2 rounded-lg bg-[#151A2D] text-white font-semibold cursor-pointer">Approve</button>
                  <button onClick={() => act("REJECT")} className="py-2 rounded-lg bg-[#CF3A36] text-white font-semibold cursor-pointer">Reject</button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Audit Ledger Timeline */}
        <section className="bg-white p-5 rounded-xl border border-[#151A2D]/10 space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-bold">Tamper-Evident Audit Ledger (SHA-256)</h2>
            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${ledger.verified ? "text-[#1B7A4E]" : "text-[#CF3A36]"}`}>
              {ledger.verified ? <ShieldCheck className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
              {ledger.verified ? `Chain Verified (${(ledger.entries || []).length} entries)` : "Tampering Detected"}
            </span>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-[#151A2D]/10 text-xs">
            {(ledger.entries || []).slice().reverse().map((e) => {
              const open = expandedHash === e.index;
              return (
                <div key={e.index} className="py-2.5 space-y-1">
                  <div className="flex justify-between items-center gap-4">
                    <div>
                      <span className="font-semibold">#{e.index} {e.event_type}</span>
                      <span className="text-[#151A2D]/60 ml-2">{e.timestamp}</span>
                    </div>
                    <button
                      onClick={() => setExpandedHash(open ? null : e.index)}
                      className="inline-flex items-center gap-1 font-mono text-[#151A2D]/70 hover:text-[#151A2D] cursor-pointer"
                    >
                      {e.hash.slice(0, 12)}…
                      {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {open && (
                    <div className="p-2 rounded bg-[#F7F3E9] font-mono text-[11px] break-all space-y-0.5">
                      <div><strong>Hash:</strong> {e.hash}</div>
                      <div><strong>Prev:</strong> {e.prev_hash}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-[#151A2D]/10 p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Reported Scam Numbers &amp; UPI IDs</h2>
              <p className="text-xs text-[#475569]">Submitted via the Report Scam modal (logged to the SHA-256 ledger).</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const r = await fetch(`${API}/api/reports`, { headers: { Authorization: `Bearer ${token}` } });
                  if (r.ok) setReports(await r.json());
                }}
                className="px-3 py-1.5 rounded-lg border border-[#0F172A]/20 bg-white hover:bg-[#F8FAFC] text-xs font-semibold cursor-pointer"
              >
                Load Reports
              </button>
              <button
                type="button"
                onClick={() => {
                  const header = ["report_id", "phone_number", "upi_id", "scam_type", "notes"];
                  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
                  const rows = [header.join(","), ...reports.map((rep) => header.map((k) => esc(rep[k])).join(","))];
                  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = "rekha_scam_reports.csv";
                  a.click();
                }}
                className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1e40af] text-white text-xs font-semibold cursor-pointer"
              >
                Export Reports CSV
              </button>
            </div>
          </div>
          {reports.length === 0 ? (
            <p className="text-xs text-[#475569]">Click &quot;Load Reports&quot; to view user-submitted scam reports.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-[#475569] border-b border-[#151A2D]/10">
                  <tr>
                    <th className="py-2 pr-3">Report ID</th>
                    <th className="py-2 pr-3">Phone</th>
                    <th className="py-2 pr-3">UPI ID</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#151A2D]/10 text-xs">
                  {reports.map((rep) => (
                    <tr key={rep.report_id}>
                      <td className="py-2 pr-3 font-mono">{rep.report_id}</td>
                      <td className="py-2 pr-3">{rep.phone_number || "-"}</td>
                      <td className="py-2 pr-3 font-medium">{rep.upi_id || "-"}</td>
                      <td className="py-2 pr-3">{rep.scam_type}</td>
                      <td className="py-2 text-[#475569]">{rep.notes || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </>
        )}
      </div>
    </SidebarLayout>
  );
}
