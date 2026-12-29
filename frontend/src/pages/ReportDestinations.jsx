import { useState } from "react";

export default function ReportDestinations({ token }) {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh(report) {
    setError("");
    setBusy(true);
    const headers = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
    try {
      if (report) {
        const review = await fetch((import.meta.env.VITE_API_URL || "http://localhost:8000") + "/api/reports/" + report.report_id + "/review", {
          method: "POST", headers,
          body: JSON.stringify({ evidence_checked: report.review_status !== "EVIDENCE_CHECKED" }),
        });
        if (!review.ok) throw new Error("Could not update evidence review.");
      }
      const response = await fetch((import.meta.env.VITE_API_URL || "http://localhost:8000") + "/api/report-destinations", { headers });
      if (!response.ok) throw new Error(response.status === 403 ? "A bank reviewer or admin account is required." : "Could not load destination reports.");
      setGroups(await response.json());
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-sm">
    <h2 className="text-base font-bold">Reported UPI destinations</h2>
    <p className="text-slate-600">Reports from the last 30 days. Repeat reports from the same signed-in account count once. Anonymous reports are listed separately.</p>
    <button type="button" disabled={busy} onClick={() => refresh()} className="rounded border px-3 py-2 font-semibold">
      {busy ? "Loading…" : "Load or refresh destination reports"}
    </button>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {groups?.length === 0 && <p>No recent UPI reports.</p>}
    {groups?.map(group => <details key={group.upi_id} className="rounded border p-3">
      <summary className="cursor-pointer break-all font-semibold">
        {group.upi_id} · {group.distinct_accounts} distinct accounts · {group.anonymous_count} anonymous
      </summary>
      <ul className="mt-2 divide-y divide-slate-100">{group.reports.map(report =>
        <li key={report.report_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span>{report.scam_type} · {new Date(report.received_at * 1000).toLocaleString()} · {
            report.review_status === "EVIDENCE_CHECKED" ? "Evidence checked" : "Unreviewed"
          }{report.notes && <small className="block text-slate-600">{report.notes}</small>}</span>
          <button type="button" disabled={busy} onClick={() => refresh(report)} className="rounded border px-2 py-1 font-medium">
            {report.review_status === "EVIDENCE_CHECKED" ? "Reopen evidence review" : "Mark evidence checked"}
          </button>
        </li>
      )}</ul>
    </details>)}
  </section>;
}
