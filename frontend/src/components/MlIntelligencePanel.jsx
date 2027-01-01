import { useEffect, useState } from "react";
import FraudNetworkGraph from "./FraudNetworkGraph";

const API = import.meta.env.VITE_API_URL || "";

const BADGE = {
  CRITICAL: "bg-red-100 text-red-800 border-red-200",
  HIGH: "bg-amber-100 text-amber-800 border-amber-200",
  MEDIUM: "bg-yellow-100 text-yellow-800 border-yellow-200",
  LOW: "bg-emerald-100 text-emerald-800 border-emerald-200",
  UNKNOWN: "bg-slate-100 text-slate-700 border-slate-200",
};

export default function MlIntelligencePanel() {
  const [status, setStatus] = useState(null);
  const [metricsData, setMetricsData] = useState(null);
  const [loadError, setLoadError] = useState("");

  const [txForm, setTxForm] = useState({
    transaction_id: "TXN_DEMO_101",
    type: "TRANSFER",
    amount: 150000,
    oldbalanceOrg: 150000,
    newbalanceOrig: 0,
    oldbalanceDest: 0,
    newbalanceDest: 0,
    step: 400,
  });
  const [pred, setPred] = useState(null);
  const [predLoading, setPredLoading] = useState(false);
  const [predError, setPredError] = useState("");

  const [unified, setUnified] = useState(null);
  const [unifiedLoading, setUnifiedLoading] = useState(false);
  const [unifiedError, setUnifiedError] = useState("");

  const [payeeUpi, setPayeeUpi] = useState("unknown@upi");
  const [investigation, setInvestigation] = useState(null);
  const [invLoading, setInvLoading] = useState(false);
  const [invError, setInvError] = useState("");

  const [monitoring, setMonitoring] = useState(null);
  const [monError, setMonError] = useState("");

  const [minAccounts, setMinAccounts] = useState(2);
  const [rings, setRings] = useState(null);
  const [ringsError, setRingsError] = useState("");

  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyRisk, setHistoryRisk] = useState("");
  const [selectedInv, setSelectedInv] = useState(null);

  const fetchRings = (minAcct = minAccounts) => {
    fetch(`${API}/api/v1/graph/rings?min_accounts=${minAcct}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Rings ${r.status}`))))
      .then((d) => {
        setRings(d);
        setRingsError("");
      })
      .catch((err) => setRingsError(err.message || "Fraud rings unavailable."));
  };

  const fetchHistory = (q = historyQuery, risk = historyRisk) => {
    const params = new URLSearchParams({ limit: "20" });
    if (q.trim()) params.set("q", q.trim());
    if (risk) params.set("risk_level", risk);
    fetch(`${API}/api/v1/intelligence/history?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`History ${r.status}`))))
      .then((d) => {
        setHistory(Array.isArray(d?.items) ? d.items : []);
        setHistoryError("");
      })
      .catch((err) => setHistoryError(err.message || "Investigation history unavailable."));
  };

  const fetchMonitoring = () => {
    fetch(`${API}/api/v1/ml/monitoring`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Monitoring ${r.status}`))))
      .then((d) => {
        setMonitoring(d);
        setMonError("");
      })
      .catch((err) => setMonError(err.message || "Monitoring unavailable."));
  };

  useEffect(() => {
    Promise.all([
      fetch(`${API}/api/v1/ml/model/status`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Status ${r.status}`)))),
      fetch(`${API}/api/v1/ml/model/metrics`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Metrics ${r.status}`)))),
    ])
      .then(([s, m]) => {
        setStatus(s);
        setMetricsData(m);
      })
      .catch((err) => setLoadError(err.message || "Unable to reach ML API."));

    fetchMonitoring();
    fetchRings(2);
    fetchHistory();
    const timer = setInterval(fetchMonitoring, 15000);
    return () => clearInterval(timer);
  }, []);

  const runInvestigate = async () => {
    setInvLoading(true);
    setInvError("");
    try {
      const res = await fetch(`${API}/api/v1/intelligence/investigate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...txForm, payee_upi_id: payeeUpi }),
      });
      if (!res.ok) throw new Error(`Investigate failed (${res.status})`);
      const data = await res.json();
      setInvestigation(data);
      setPred(data.ml_prediction || null);
      setUnified(data.unified_assessment || null);
      fetchMonitoring();
      fetchRings(minAccounts);
      fetchHistory();
    } catch (err) {
      setInvError(err.message || "Investigation request failed.");
      setInvestigation(null);
    } finally {
      setInvLoading(false);
    }
  };

  const runPredict = async () => {
    setPredLoading(true);
    setPredError("");
    try {
      const res = await fetch(`${API}/api/v1/ml/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(txForm),
      });
      if (!res.ok) throw new Error(`Predict failed (${res.status})`);
      setPred(await res.json());
    } catch (err) {
      setPredError(err.message || "Prediction request failed.");
      setPred(null);
    } finally {
      setPredLoading(false);
    }
  };

  const runUnified = async () => {
    setUnifiedLoading(true);
    setUnifiedError("");
    try {
      const res = await fetch(`${API}/api/v1/intelligence/assess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transaction_id: txForm.transaction_id,
          ml_fraud_probability: pred?.fraud_probability ?? null,
          graph_risk: "UNKNOWN",
        }),
      });
      if (!res.ok) throw new Error(`Unified assess failed (${res.status})`);
      setUnified(await res.json());
    } catch (err) {
      setUnifiedError(err.message || "Unified intelligence request failed.");
      setUnified(null);
    } finally {
      setUnifiedLoading(false);
    }
  };

  const metrics = metricsData?.metrics;
  const shapEntries = Object.entries(metricsData?.shap_mean_abs_importance || {}).slice(0, 6);

  return (
    <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">ML Intelligence (XGBoost + SHAP)</h2>
          <p className="text-sm text-slate-600">
            {status?.benchmark_note || "Synthetic PaySim benchmark — not real-world UPI fraud accuracy."}
          </p>
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            status?.model_loaded ? BADGE.LOW : BADGE.UNKNOWN
          }`}
        >
          {status ? (status.model_loaded ? "Model Loaded (fraud_xgb.json)" : "Model Unavailable") : "Loading…"}
        </span>
      </div>

      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
      )}

      {metrics && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Precision", metrics.precision],
            ["Recall", metrics.recall],
            ["PR-AUC", metrics.pr_auc],
            ["ROC-AUC", metrics.roc_auc],
          ].map(([label, val]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{val}</p>
            </div>
          ))}
        </div>
      )}

      {shapEntries.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Global SHAP Feature Importance (mean |SHAP|)</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {shapEntries.map(([feat, val]) => (
              <div key={feat} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                <span className="font-mono text-slate-700">{feat}</span>
                <span className="font-semibold text-slate-900">{val}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-4">
          <h3 className="text-base font-semibold text-slate-900">Transaction Risk Analysis</h3>
          <p className="mt-1 text-xs text-slate-500">Live POST /api/v1/ml/predict with per-transaction SHAP explanations.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <label className="block">
              <span className="text-xs text-slate-500">Type</span>
              <select
                value={txForm.type}
                onChange={(e) => setTxForm({ ...txForm, type: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              >
                {["TRANSFER", "CASH_OUT", "PAYMENT", "DEBIT", "CASH_IN"].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-slate-500">Amount</span>
              <input
                type="number"
                value={txForm.amount}
                onChange={(e) => setTxForm({ ...txForm, amount: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-500">Origin Old Balance</span>
              <input
                type="number"
                value={txForm.oldbalanceOrg}
                onChange={(e) => setTxForm({ ...txForm, oldbalanceOrg: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </label>
            <label className="block">
              <span className="text-xs text-slate-500">Origin New Balance</span>
              <input
                type="number"
                value={txForm.newbalanceOrig}
                onChange={(e) => setTxForm({ ...txForm, newbalanceOrig: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={runPredict}
            disabled={predLoading}
            className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {predLoading ? "Scoring…" : "Run XGBoost Prediction"}
          </button>

          {predError && <p className="mt-2 text-sm text-red-600">{predError}</p>}
          {pred && (
            <div className="mt-4 space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span>
                  Fraud Probability:{" "}
                  <strong>{pred.fraud_probability !== null ? `${(pred.fraud_probability * 100).toFixed(1)}%` : "Unavailable"}</strong>
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${BADGE[pred.risk_level] || BADGE.UNKNOWN}`}>
                  {pred.risk_level}
                </span>
              </div>
              {Array.isArray(pred.explanations) && pred.explanations.length > 0 && (
                <ul className="space-y-1 pt-1 text-xs text-slate-700">
                  {pred.explanations.map((item) => (
                    <li key={item.feature} className="flex justify-between">
                      <span className="font-mono">{item.feature}</span>
                      <span>
                        {item.impact} ({item.shap_value > 0 ? "+" : ""}
                        {item.shap_value})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <h3 className="text-base font-semibold text-slate-900">Unified Intelligence Engine</h3>
          <p className="mt-1 text-xs text-slate-500">
            Consolidates available ML, Call, Graph, and SIM-swap signals (POST /api/v1/intelligence/assess).
          </p>
          <button
            type="button"
            onClick={runUnified}
            disabled={unifiedLoading}
            className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {unifiedLoading ? "Assessing…" : "Run Unified Assessment"}
          </button>

          {unifiedError && <p className="mt-2 text-sm text-red-600">{unifiedError}</p>}
          {unified && (
            <div className="mt-4 space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span>
                  Consolidated Risk: <strong>{unified.final_risk}</strong> ({unified.risk_score}/100)
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${BADGE[unified.final_risk] || BADGE.UNKNOWN}`}>
                  {unified.recommended_action}
                </span>
              </div>
              <p className="text-xs text-slate-700">
                Human Approval Required: <strong>{unified.human_approval_required ? "Yes (Guardian)" : "No"}</strong>
              </p>
              <p className="text-xs text-slate-500">
                Unavailable signals (Call deepfake, Telecom SIM-swap, live Neo4j graph) are treated as unavailable—not negative findings.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-4">
          <h3 className="text-base font-semibold text-slate-900">End-to-End Investigation Workflow</h3>
          <p className="mt-1 text-xs text-slate-500">
            XGBoost → SHAP → Graph → Unified Engine (POST /api/v1/intelligence/investigate).
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              type="text"
              value={payeeUpi}
              onChange={(e) => setPayeeUpi(e.target.value)}
              placeholder="Payee UPI ID"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={runInvestigate}
              disabled={invLoading}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              {invLoading ? "Investigating…" : "Run Investigation"}
            </button>
          </div>
          {invError && <p className="mt-2 text-sm text-red-600">{invError}</p>}
          {investigation && (
            <div className="mt-4 space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
              <div className="flex items-center justify-between">
                <span>
                  Graph: <strong className="font-mono">{investigation.graph?.backend}</strong> · Risk:{" "}
                  <strong>{investigation.graph?.graph_risk}</strong>
                </span>
                <span className="text-xs text-slate-600">
                  Distinct reporters: <strong>{investigation.graph?.distinct_reporters ?? 0}</strong>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>
                  Final Risk: <strong>{investigation.unified_assessment?.final_risk}</strong> (
                  {investigation.unified_assessment?.risk_score}/100)
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                    BADGE[investigation.unified_assessment?.final_risk] || BADGE.UNKNOWN
                  }`}
                >
                  {investigation.unified_assessment?.recommended_action}
                </span>
              </div>
              <p className="text-xs text-slate-700">
                Human Approval Required:{" "}
                <strong>{investigation.unified_assessment?.human_approval_required ? "Yes (Guardian)" : "No"}</strong>
              </p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Model Monitoring</h3>
            <button
              type="button"
              onClick={fetchMonitoring}
              className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Refresh
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">Live runtime telemetry (GET /api/v1/ml/monitoring, polls every 15s).</p>
          {monError && <p className="mt-2 text-sm text-red-600">{monError}</p>}
          {!monitoring && !monError && <p className="mt-3 text-sm text-slate-500">Loading monitoring data…</p>}
          {monitoring && (
            <div className="mt-3 space-y-2 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-slate-50 p-2">
                  <span className="block text-xs text-slate-500">Model Version</span>
                  <strong className="font-mono text-xs">{monitoring.model_version}</strong>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <span className="block text-xs text-slate-500">Graph Backend</span>
                  <strong className="font-mono text-xs">{monitoring.graph_backend}</strong>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <span className="block text-xs text-slate-500">Predictions</span>
                  <strong>{monitoring.prediction_count}</strong>
                </div>
                <div className="rounded-lg bg-slate-50 p-2">
                  <span className="block text-xs text-slate-500">Avg Latency</span>
                  <strong>{monitoring.avg_latency_ms} ms</strong>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1 text-xs">
                {Object.entries(monitoring.risk_distribution || {}).map(([lvl, cnt]) => (
                  <span key={lvl} className={`rounded-full border px-2 py-0.5 font-semibold ${BADGE[lvl] || BADGE.UNKNOWN}`}>
                    {lvl}: {cnt}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Fraud Rings</h3>
              <p className="text-xs text-slate-500">
                Shared payees/devices are investigative signals, not proof of fraud (GET /api/v1/graph/rings).
              </p>
            </div>
            <label className="flex items-center gap-1.5 text-xs text-slate-600">
              Min accounts:
              <input
                type="number"
                min={2}
                max={20}
                value={minAccounts}
                onChange={(e) => {
                  const val = Math.max(2, Number(e.target.value) || 2);
                  setMinAccounts(val);
                  fetchRings(val);
                }}
                className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-xs"
              />
            </label>
          </div>
          {ringsError && <p className="mt-2 text-sm text-red-600">{ringsError}</p>}
          {!rings && !ringsError && <p className="mt-3 text-sm text-slate-500">Loading fraud rings…</p>}
          {rings && (
            <div className="mt-3 space-y-2 text-xs">
              <p className="text-slate-600">
                Backend: <strong className="font-mono">{rings.backend}</strong>
                {rings.backend !== "neo4j" ? " (in-memory fallback — not persistent Neo4j)" : ""}
              </p>
              {!rings.shared_payees?.length && !rings.shared_devices?.length ? (
                <p className="text-slate-500">No shared payee or device clusters detected yet.</p>
              ) : (
                <ul className="space-y-1">
                  {[...(rings.shared_payees || []), ...(rings.shared_devices || [])].map((item) => (
                    <li
                      key={`${item.kind}-${item.entity}`}
                      className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                    >
                      <span className="font-mono">{item.entity}</span>
                      <span className="text-slate-600">
                        {item.kind} · {item.account_count} accounts
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Investigation Explorer</h3>
            <button
              type="button"
              onClick={() => fetchHistory()}
              className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Refresh
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Search persistent investigations (GET /api/v1/intelligence/history).
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              type="text"
              value={historyQuery}
              onChange={(e) => {
                setHistoryQuery(e.target.value);
                fetchHistory(e.target.value, historyRisk);
              }}
              placeholder="Search ID, TXN, or UPI…"
              className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <select
              value={historyRisk}
              onChange={(e) => {
                setHistoryRisk(e.target.value);
                fetchHistory(historyQuery, e.target.value);
              }}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            >
              <option value="">All risks</option>
              {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
          {historyError && <p className="mt-2 text-sm text-red-600">{historyError}</p>}
          {!historyError && history.length === 0 && (
            <p className="mt-3 text-sm text-slate-500">No matching investigations found.</p>
          )}
          {history.length > 0 && (
            <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto text-xs">
              {history.map((item, idx) => {
                const u = item.unified_assessment || {};
                const invId = item.investigation_id;
                return (
                  <li key={`${invId || u.transaction_id || idx}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => setSelectedInv(item)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left hover:border-slate-400"
                    >
                      <span className="font-mono font-semibold">{u.transaction_id || "TXN"}</span>
                      <span className={`rounded-full border px-2 py-0.5 font-semibold ${BADGE[u.final_risk] || BADGE.UNKNOWN}`}>
                        {u.final_risk} ({u.risk_score}/100)
                      </span>
                      <span className="text-slate-600">{u.recommended_action}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {selectedInv && (
            <div className="mt-3 space-y-1.5 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 text-xs">
              <div className="flex items-center justify-between">
                <strong className="font-mono">{selectedInv.investigation_id || selectedInv.transaction_id}</strong>
                <button
                  type="button"
                  onClick={() => setSelectedInv(null)}
                  className="text-slate-500 hover:text-slate-800"
                >
                  Close
                </button>
              </div>
              <p className="text-slate-700">
                Payee: <span className="font-mono">{selectedInv.payee_upi_id || "—"}</span> · Graph:{" "}
                <span className="font-mono">{selectedInv.graph_findings?.backend || "unavailable"}</span>
              </p>
              <p className="text-slate-700">
                Human Approval:{" "}
                <strong>{selectedInv.human_approval_required ? "Required (Guardian)" : "No"}</strong>
              </p>
            </div>
          )}
        </div>
      </div>
      <FraudNetworkGraph rings={rings} />
    </section>
  );
}

