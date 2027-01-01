import { useState } from "react";

export default function FraudNetworkGraph({ rings }) {
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);

  const payees = (rings?.shared_payees || []).map((r) => ({ ...r, id: `payee:${r.entity}` }));
  const devices = (rings?.shared_devices || []).map((r) => ({ ...r, id: `device:${r.entity}` }));
  const allNodes = [...payees, ...devices];
  const visible = filter === "all" ? allNodes : allNodes.filter((n) => n.kind === filter);

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Interactive Fraud Network</h3>
          <p className="text-xs text-slate-500">
            Click a node to inspect suspicious connections (shared entity ≠ confirmed fraud).
          </p>
        </div>
        <div className="flex gap-1 text-xs">
          {[
            ["all", "All"],
            ["shared_payee", "Payees"],
            ["shared_device", "Devices"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md border px-2 py-1 font-medium ${
                filter === key
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
          No shared beneficiary or device nodes available for the current graph data.
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {visible.map((node) => {
            const isPayee = node.kind === "shared_payee";
            const isSelected = selected?.id === node.id;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => setSelected(node)}
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                  isSelected
                    ? "border-indigo-600 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-200"
                    : isPayee
                      ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                      : "border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100"
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-current" />
                <span className="font-mono">{node.entity}</span>
                <span className="rounded bg-white/80 px-1.5 py-0.5 font-semibold">{node.account_count}</span>
              </button>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <div className="flex items-center justify-between">
            <strong className="font-mono">{selected.entity}</strong>
            <button type="button" onClick={() => setSelected(null)} className="text-slate-500 hover:text-slate-800">
              Close
            </button>
          </div>
          <p className="mt-1">
            Type: <strong>{selected.kind === "shared_payee" ? "Shared Beneficiary" : "Shared Device"}</strong> ·
            Linked accounts: <strong>{selected.account_count}</strong> · Graph source:{" "}
            <strong className="font-mono">{rings?.backend || "unknown"}</strong>
          </p>
          <p className="mt-1 text-slate-500">
            Status: Suspicious connection only — verify via Guardian investigation before any action.
          </p>
        </div>
      )}
    </div>
  );
}

