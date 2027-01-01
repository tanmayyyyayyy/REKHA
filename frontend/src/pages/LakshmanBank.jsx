import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Building2, Landmark, ListChecks, ShieldCheck, Users, Wallet } from "lucide-react";
import "./LakshmanBank.css";

const API = (import.meta.env.VITE_API_URL || "http://localhost:8000") + "/api/lakshman";
const PaymentFinancialInsights = lazy(() => import("./PaymentFinancialInsights.jsx"));
const paymentInsightsEnabled = import.meta.env.VITE_REKHA_V2_FINANCIAL_PROFILE === "true" &&
  import.meta.env.VITE_REKHA_V2_PAYMENT_INSIGHTS === "true";
const STORAGE_KEY = "lakshman-demo-session";
const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const money = (paise) => INR.format(paise / 100);
const eventNames = {
  FD_LIQUIDATION: "Fixed deposit liquidated",
  NEW_BENEFICIARY: "Beneficiary added",
  LIMIT_INCREASE: "Transfer limit increased",
};

function parseAmount(value) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim())) throw new Error("Enter a positive amount in rupees.");
  const [whole, fraction = ""] = value.trim().split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (paise <= 0 || paise > 100000000) throw new Error("Enter an amount between ₹0.01 and ₹10 lakh.");
  return paise;
}

async function bankRequest(path, token, body, signal, authorization) {
  const response = await fetch(API + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", "X-Lakshman-Session": token,
      ...(authorization ? { Authorization: authorization } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal,
  });
  const data = await response.json();
  if (!response.ok) {
    const problem = new Error(typeof data.detail === "string" ? data.detail : "Check the entered details.");
    problem.status = response.status;
    throw problem;
  }
  return data;
}

const sections = [
  ["overview", "Overview", Landmark],
  ["beneficiaries", "Beneficiaries", Users],
  ["limits", "Transfer limit", ShieldCheck],
  ["deposit", "Fixed deposit", Wallet],
  ["transfer", "Make a transfer", ArrowUpRight],
  ["statement", "Statement", ListChecks],
];

export default function LakshmanBank() {
  const [session, setSession] = useState(() => sessionStorage.getItem(STORAGE_KEY) || "");
  const [account, setAccount] = useState(null);
  const [section, setSection] = useState("overview");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [upi, setUpi] = useState("");
  const [limit, setLimit] = useState("");
  const [beneficiary, setBeneficiary] = useState("existing");
  const [amount, setAmount] = useState("500");
  const [review, setReview] = useState(null);
  const [verified, setVerified] = useState(false);
  const [liquidateConfirm, setLiquidateConfirm] = useState(false);

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    bankRequest("/account", session, undefined, controller.signal).then(setAccount).catch((problem) => {
      if (controller.signal.aborted) return;
      if (problem.status === 404) {
        sessionStorage.removeItem(STORAGE_KEY);
        setSession("");
        setAccount(null);
      }
      setError(problem.message);
    });
    return () => controller.abort();
  }, [session]);

  async function run(action) {
    setBusy(true);
    setError("");
    setMessage("");
    try { await action(); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  function clearReview() {
    setReview(null);
    setVerified(false);
  }

  function startAccount() {
    return run(async () => {
      const { session: key, ...initial } = await bankRequest("/sessions", "", {});
      sessionStorage.setItem(STORAGE_KEY, key);
      setSession(key);
      setAccount(initial);
      setBeneficiary("existing");
      setLimit("");
      setAmount("500");
      clearReview();
      setLiquidateConfirm(false);
      setSection("overview");
    });
  }

  async function mutateAccount(path, body, confirmation) {
    setAccount(await bankRequest(path, session, body));
    clearReview();
    setMessage(confirmation);
  }

  const reviewDecision = review?.decision;
  const payees = Object.entries(account?.beneficiaries || {});
  const activePayee = account?.beneficiaries[review?.beneficiary_id || beneficiary];
  const selectedPayee = account?.beneficiaries[beneficiary];
  let enteredAmountMinor = null;
  try { enteredAmountMinor = parseAmount(amount); } catch { /* The insights panel explains invalid input without blocking review. */ }
  const navTo = (page) => {
    setSection(page);
    setError("");
    setMessage("");
    setLiquidateConfirm(false);
  };

  return (
    <div className="lk-bank">
      <header className="lk-header">
        <div className="lk-brand"><Building2 size={25} /><span>Lakshman Bank<small>Personal netbanking</small></span></div>
        <div className="lk-header-actions"><span className="lk-tag">Simulation</span><Link to="/demo">REKHA Demo Centre</Link></div>
      </header>
      {!account ? (
        <main className="lk-content">
          <section className="lk-hero">
            <h1>Lakshman Bank netbanking</h1>
            <p>Open a fictional savings account and see how REKHA assesses a transfer against recent account activity.</p>
            <button disabled={busy} onClick={startAccount}>{busy ? "Opening account…" : "Open demo account"}</button>
            {error && <p role="alert">{error}</p>}
          </section>
        </main>
      ) : (
        <div className="lk-layout">
          <nav className="lk-nav" aria-label="Netbanking">
            {sections.map(([page, label, Icon]) => (
              <button type="button" key={page} disabled={busy} aria-current={section === page ? "page" : undefined}
                onClick={() => navTo(page)}><Icon size={19} />{label}</button>
            ))}
          </nav>
          <main className="lk-content">
            <div className="lk-heading"><h1>{sections.find(([page]) => page === section)[1]}</h1>
              <button className="lk-secondary" disabled={busy} onClick={startAccount}>Start fresh demo</button></div>
            {error && <p className="lk-error" role="alert">{error}</p>}
            {message && <p className="lk-message" role="status">{message}</p>}
            {section === "overview" && <>
              <section className="lk-hero">
                <span>Savings account · 4201</span><h2>{money(account.balance_minor)}</h2><p>Available demo balance</p>
                <button onClick={() => navTo("transfer")}>Make a transfer <ArrowUpRight size={17} /></button>
              </section>
              <div className="lk-columns">
                <section className="lk-card"><h2>Fixed deposit</h2><strong>{money(account.fd_minor)}</strong>
                  <button className="lk-secondary" onClick={() => navTo("deposit")}>View deposit</button></section>
                <section className="lk-card"><h2>Per-transfer limit</h2><strong>{money(account.limit_minor)}</strong>
                  <button className="lk-secondary" onClick={() => navTo("limits")}>Manage limit</button></section>
              </div>
              <section className="lk-card"><h2>Account events assessed by REKHA</h2>
                {account.events.length ? <ul className="lk-list">{[...account.events].reverse().map((event, index) =>
                  <li key={event.occurred_at + index}><strong>{eventNames[event.event_type]}</strong>
                    <small>{event.detail} · {new Date(event.occurred_at).toLocaleString()}</small></li>)}</ul>
                  : <p>New beneficiary, fixed deposit, and limit events will appear here.</p>}
              </section>
            </>}
            {section === "beneficiaries" && <div className="lk-columns">
              <section className="lk-card"><h2>All beneficiaries</h2><ul className="lk-list">{payees.map(([id, item]) =>
                <li key={id}><strong>{item.name}</strong><small>{item.upi_id}</small></li>)}</ul></section>
              <form className="lk-card" onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  await mutateAccount("/beneficiaries", {name, upi_id: upi.trim()}, "Beneficiary added.");
                  setName(""); setUpi("");
                });
              }}><h2>Add beneficiary</h2>
                <label>Beneficiary name<input required maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Example Merchant" /></label>
                <label>Demo UPI ID<input required maxLength={100} value={upi} onChange={event => setUpi(event.target.value)} placeholder="merchant@demo" /></label>
                <button disabled={busy}>Add beneficiary</button>
              </form>
            </div>}
            {section === "limits" && <form className="lk-card" onSubmit={(event) => {
              event.preventDefault();
              void run(() => mutateAccount("/limits", {amount_minor: parseAmount(limit)}, "Transfer limit updated."));
            }}>
              <h2>Per-transfer limit</h2><p>Current limit <strong>{money(account.limit_minor)}</strong></p>
              <label>New limit (₹)<input required inputMode="decimal" value={limit} onChange={event => setLimit(event.target.value)} placeholder="300000" /></label>
              <button disabled={busy}>Update transfer limit</button>
            </form>}
            {section === "deposit" && <section className="lk-card">
              <h2>Fixed deposit · 9017</h2><strong>{money(account.fd_minor)}</strong>
              <p>{account.fd_minor ? "Liquidate this demo deposit to credit your savings account." : "This deposit is closed. See the credit in your statement."}</p>
              {account.fd_minor > 0 && (liquidateConfirm ? <div className="lk-actions">
                <button disabled={busy} onClick={() => run(async () => {
                  await mutateAccount("/deposits/liquidate", {}, "Fixed deposit credited to savings.");
                  setLiquidateConfirm(false);
                })}>Confirm simulated liquidation</button>
                <button className="lk-secondary" onClick={() => setLiquidateConfirm(false)}>Cancel</button>
              </div> : <button onClick={() => setLiquidateConfirm(true)}>Liquidate fixed deposit</button>)}
            </section>}
            {section === "transfer" && <div className="lk-columns">
              <form className="lk-card" onSubmit={(event) => {
                event.preventDefault();
                clearReview();
                void run(async () => setReview(await bankRequest("/transfers", session,
                  {beneficiary_id: beneficiary, amount_minor: parseAmount(amount)}, undefined,
                  localStorage.getItem("rekha_token") ? `Bearer ${localStorage.getItem("rekha_token")}` : undefined)));
              }}><h2>Transfer from savings</h2>
                <p>Available {money(account.balance_minor)} · Limit {money(account.limit_minor)}</p>
                <label>Beneficiary<select value={beneficiary} onChange={event => {setBeneficiary(event.target.value); clearReview();}}>
                  {payees.map(([id, item]) => <option key={id} value={id}>{item.name} · {item.upi_id}</option>)}
                </select></label>
                <label>Amount (₹)<input required inputMode="decimal" value={amount} onChange={event => {setAmount(event.target.value); clearReview();}} /></label>
                {paymentInsightsEnabled && <Suspense fallback={<p role="status">Opening financial insights…</p>}>
                  <PaymentFinancialInsights amountMinor={enteredAmountMinor} recipientName={selectedPayee?.name || ""} />
                </Suspense>}
                <button disabled={busy}>Review transfer with REKHA</button>
              </form>
              <section className="lk-card lk-risk" aria-live="polite">
                <h2><ShieldCheck size={21} /> REKHA payment defence</h2>
                {!review ? <p>Review the transfer to check the payment and recent account events.</p> : <>
                  <strong className={"lk-risk-" + reviewDecision.toLowerCase()}>{reviewDecision} · Base score {review.result.fused_score}/100</strong>
                  <p>{money(review.amount_minor)} to {activePayee?.name}</p>
                  {review.escalation && <p className="lk-message"><strong>Rapid transfer escalation.</strong>{" "}
                    You recently sent {money(review.escalation.previous_amount_minor)} to this new beneficiary.
                    Verify the larger request independently. Source: simulated bank statement.</p>}
                  {review.result.layer2.triggered_events.length > 0 && <ul className="lk-list">
                    {review.result.layer2.triggered_events.map(event => <li key={event}>{eventNames[event] || event}<small>Simulated bank event</small></li>)}
                  </ul>}
                  {review.result.layer1.risk_factors.length > 0 && <ul className="lk-list">
                    {review.result.layer1.risk_factors.map(factor => <li key={factor}>{factor}<small>Payment check</small></li>)}
                  </ul>}
                  <p>{reviewDecision === "HOLD" ? "Transfer held for simulated review. Verify recent account changes through your bank before proceeding."
                    : reviewDecision === "WARN" ? "Verify the recipient and amount independently before continuing."
                    : "Check the recipient and amount before confirming the simulation."}</p>
                  {reviewDecision === "WARN" && <label className="lk-check"><input type="checkbox" checked={verified} onChange={event => setVerified(event.target.checked)} /> I verified the recipient and amount independently.</label>}
                  {reviewDecision !== "HOLD" && <button disabled={busy || (reviewDecision === "WARN" && !verified)} onClick={() => run(async () => {
                    await mutateAccount("/transfers/" + review.review_id + "/confirm",
                      {independently_verified: verified}, "Simulated transfer recorded in your statement.");
                    setSection("statement");
                  })}>Confirm simulated transfer</button>}
                  <button className="lk-secondary" disabled={busy} onClick={() => {
                    clearReview();
                    setMessage("Transfer review canceled. No simulated transfer was recorded.");
                  }}>Cancel transfer</button>
                </>}
              </section>
            </div>}
            {section === "statement" && <section className="lk-card">
              <h2>Savings statement</h2>
              <div className="lk-table-wrap"><table>
                <thead><tr><th scope="col">Date and time</th><th scope="col">Details</th><th scope="col">Amount</th><th scope="col">Balance</th></tr></thead>
                <tbody>{[...account.statement].reverse().map(entry => <tr key={entry.id}>
                  <td>{new Date(entry.occurred_at).toLocaleString()}</td><td>{entry.detail}</td>
                  <td className={entry.direction === "CREDIT" ? "lk-credit" : ""}>{entry.direction === "CREDIT" ? "+" : "−"}{money(entry.amount_minor)}</td>
                  <td>{money(entry.balance_minor)}</td>
                </tr>)}</tbody>
              </table></div>
            </section>}
            <footer>Fictional bank. Balances, account changes and transfers are simulated.</footer>
          </main>
        </div>
      )}
    </div>
  );
}
