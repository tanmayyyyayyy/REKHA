import { useEffect, useState } from "react";

const URL = (import.meta.env.VITE_API_URL || "http://localhost:8000") + "/v1/demo/checkouts";

async function checkoutRequest(path, body, signal) {
  const response = await fetch(URL + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-API-Key": "pk_sandbox_bank_alpha", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || "Demo checkout request failed.");
  return data;
}

export default function LiveCheckout() {
  const [snapshot, setSnapshot] = useState(null);
  const [pendingRevision, setPendingRevision] = useState(null);
  const [busy, setBusy] = useState(false);
  const [verifiedRevision, setVerifiedRevision] = useState(null);
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const checkoutId = snapshot?.checkout_id;
  const confirmed = snapshot?.confirmed;

  useEffect(() => {
    if (!checkoutId || confirmed) return;
    const controller = new AbortController();
    let timer;
    async function refresh() {
      try {
        const next = await checkoutRequest("/" + checkoutId, undefined, controller.signal);
        if (controller.signal.aborted) return;
        setConnectionError("");
        setSnapshot(current => current?.checkout_id === checkoutId &&
          !current.confirmed && next.revision >= current.revision ? next : current);
      } catch (problem) {
        if (!controller.signal.aborted) setConnectionError(problem.message);
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 750);
      }
    }
    timer = setTimeout(refresh, 750);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [checkoutId, confirmed]);

  async function run(operation) {
    setBusy(true);
    setError("");
    try { await operation(); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  function start(coercion) {
    return run(async () => {
      const events = [{ event_type: "NEW_BENEFICIARY", hours_ago: 24 }];
      if (coercion) events.unshift({ event_type: "FD_LIQUIDATION", hours_ago: 36 });
      const next = await checkoutRequest("", {
        layer1: { transaction_type: "PAY", payee_upi_id: "new.merchant@test", amount: 50000,
          is_new_beneficiary: true, new_payee_tx_count_1h: 0 },
        layer2: { events },
      });
      setConnectionError("");
      setPendingRevision(null);
      setVerifiedRevision(null);
      setSnapshot(next);
    });
  }

  const assessment = snapshot?.result;
  const decision = assessment?.hold_id || ["HIGH", "CRITICAL"].includes(assessment?.risk_level)
    ? "HOLD" : assessment?.risk_level === "MEDIUM" ? "WARN" : "ALLOW";
  const updating = pendingRevision != null && snapshot?.revision < pendingRevision;
  const verified = snapshot && verifiedRevision === snapshot.revision;
  const events = assessment?.layer2?.triggered_events || [];
  const labels = {
    FD_LIQUIDATION: "Fixed deposit liquidated",
    NEW_BENEFICIARY: "New beneficiary added",
    LIMIT_INCREASE: "Transfer limit increased",
  };

  return (
    <section className="mb-6 space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-bold">Live risk update</h2>
      <p>Both scenarios use the same simulated ₹50,000 payment. Add a simulated limit increase and watch the open checkout reassess.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => start(true)} className="rounded border px-3 py-2 font-semibold">Start coercion scenario</button>
        <button type="button" disabled={busy} onClick={() => start(false)} className="rounded border px-3 py-2 font-semibold">Start legitimate look-alike</button>
      </div>
      {(error || connectionError) && <p role="alert" className="text-red-800">{error || connectionError}</p>}
      {snapshot && <>
        <p role="status" className="font-semibold">{decision} · {assessment.fused_score}/100 · {
          confirmed ? "Confirmed in simulation" : updating ? "Waiting for updated assessment" :
          snapshot.revision > 0 ? "Updated after bank event" : "Watching for bank events"
        }</p>
        <ul className="list-disc pl-5">{events.map(event => <li key={event}>Simulated bank event · {labels[event]}</li>)}</ul>
        {!confirmed && snapshot.revision === 0 && (
          <button type="button" disabled={busy || updating || !!connectionError}
            onClick={() => run(async () => {
              const update = await checkoutRequest("/" + checkoutId + "/limit-increase", {});
              setPendingRevision(update.revision);
            })} className="rounded border px-3 py-2 font-semibold disabled:opacity-60">Simulate bank limit increase</button>
        )}
        {!confirmed && decision === "HOLD" && <p>Leave this checkout on hold. Verify recent account changes directly with your bank and wait for simulated review.</p>}
        {!confirmed && decision === "WARN" && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={verified} onChange={event => setVerifiedRevision(event.target.checked ? snapshot.revision : null)} />
            I independently checked the merchant and amount against the original order.
          </label>
        )}
        {!confirmed && decision !== "HOLD" && (
          <button type="button" disabled={busy || updating || !!connectionError || (decision === "WARN" && !verified)}
            onClick={() => run(async () => setSnapshot(await checkoutRequest("/" + checkoutId + "/confirm", {
              revision: snapshot.revision, independently_verified: verified,
            })))} className="rounded bg-blue-700 px-3 py-2 text-white disabled:opacity-60">
            Confirm simulated checkout
          </button>
        )}
      </>}
    </section>
  );
}
