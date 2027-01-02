import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Building2, Landmark, ListChecks, ShieldCheck, Users, Wallet } from "lucide-react";
import "./LakshmanBank.css";

const API = (import.meta.env.VITE_API_URL || "http://localhost:8000") + "/api/lakshman";
const PaymentFinancialInsights = lazy(() => import("./PaymentFinancialInsights.jsx"));
const paymentInsightsEnabled = import.meta.env.VITE_REKHA_V2_FINANCIAL_PROFILE === "true" &&
  import.meta.env.VITE_REKHA_V2_PAYMENT_INSIGHTS === "true";
const hybridAssessmentEnabled = import.meta.env.VITE_REKHA_V2_HYBRID_ASSESSMENT === "true";
const STORAGE_KEY = "lakshman-demo-session";
const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const money = (paise) => INR.format(paise / 100);
const eventNames = {
  FD_LIQUIDATION: "Fixed deposit liquidated",
  NEW_BENEFICIARY: "Beneficiary added",
  LIMIT_INCREASE: "Transfer limit increased",
};
const assessmentCopy = {
  en: { title: "What this assessment used", profile: "Statement profile", recipient: "Recipient history",
    missing: "Unavailable information", limitations: "Limitations", next: "What to do next",
    available: "Current profile used for amount comparison", outdated: "Outdated profile; not used as a current amount baseline",
    limited: "Limited profile; not used as an amount baseline", missingProfile: "No saved profile available",
    signedOut: "Sign in to use a saved profile", disabled: "Profile assessment is disabled",
    observed: "previous payments observed", notObserved: "No exact recipient match found in this profile",
    recipientUnavailable: "Recipient history unavailable", scoreNote: "Rule-based heuristic only; this score is not a calibrated fraud probability.",
    source: "Evidence source", why: "Why it matters", action: "Suggested action", coverage: "Statement coverage", completeness: "Data completeness" },
  hi: { title: "इस जांच में कौन-सी जानकारी इस्तेमाल हुई", profile: "स्टेटमेंट प्रोफ़ाइल", recipient: "प्राप्तकर्ता का इतिहास",
    missing: "उपलब्ध नहीं जानकारी", limitations: "सीमाएं", next: "अब क्या करें",
    available: "रकम की तुलना के लिए वर्तमान प्रोफ़ाइल इस्तेमाल हुई", outdated: "पुरानी प्रोफ़ाइल; वर्तमान रकम की तुलना में इस्तेमाल नहीं हुई",
    limited: "सीमित प्रोफ़ाइल; रकम की तुलना में इस्तेमाल नहीं हुई", missingProfile: "सहेजी हुई प्रोफ़ाइल उपलब्ध नहीं",
    signedOut: "सहेजी प्रोफ़ाइल के लिए साइन इन करें", disabled: "प्रोफ़ाइल जांच बंद है",
    observed: "पिछले भुगतान मिले", notObserved: "इस प्रोफ़ाइल में प्राप्तकर्ता का सटीक मिलान नहीं मिला",
    recipientUnavailable: "प्राप्तकर्ता का इतिहास उपलब्ध नहीं", scoreNote: "यह नियम-आधारित अनुमान है, प्रमाणित धोखाधड़ी संभावना नहीं।",
    source: "जानकारी का स्रोत", why: "यह क्यों मायने रखता है", action: "सुझाया गया कदम", coverage: "स्टेटमेंट अवधि", completeness: "डेटा पूर्णता" },
};

const modelStatusText = {
  en: {
    disabled: "Optional model inference is disabled; this review uses the available rules and evidence.",
    incompatible: "No compatible model was used for this payment type; the review uses available rules and evidence.",
    insufficient_input: "No model result was used because required input information is unavailable.",
    unavailable: "No validated compatible model is available; the review uses available rules and evidence.",
    inference_failure: "Model inference failed, so no model result was used. Review the available evidence.",
    ready_compatible: "A model passed the documented validation gates. This review still contains no model prediction.",
  },
  hi: {
    disabled: "वैकल्पिक मॉडल बंद है; यह जांच उपलब्ध नियमों और संकेतों पर आधारित है।",
    incompatible: "इस भुगतान प्रकार के लिए कोई संगत मॉडल इस्तेमाल नहीं हुआ; जांच उपलब्ध नियमों और संकेतों पर आधारित है।",
    insufficient_input: "ज़रूरी जानकारी उपलब्ध नहीं थी, इसलिए मॉडल परिणाम इस्तेमाल नहीं हुआ।",
    unavailable: "कोई सत्यापित संगत मॉडल उपलब्ध नहीं है; जांच उपलब्ध नियमों और संकेतों पर आधारित है।",
    inference_failure: "मॉडल जांच विफल हुई, इसलिए उसका परिणाम इस्तेमाल नहीं हुआ। उपलब्ध संकेतों की समीक्षा करें।",
    ready_compatible: "मॉडल ने दर्ज सत्यापन जांच पास की है। इस समीक्षा में फिर भी मॉडल का कोई अनुमान शामिल नहीं है।",
  },
};

const hindiObservation = {
  HISTORICAL_P95_AMOUNT: ["प्रस्तावित रकम आपकी स्टेटमेंट के 95वें पर्सेंटाइल संदर्भ से अधिक है।", "यह असामान्य रकम का पैटर्न है, प्राप्तकर्ता के धोखेबाज़ होने का प्रमाण नहीं।", "भरोसेमंद माध्यम से रकम और प्राप्तकर्ता की पुष्टि करें।"],
  HIGH_RISK_BENEFICIARY: ["UPI ID REKHA की सिंथेटिक डेमो सूची से मेल खाती है।", "यह डेमो सूची में संकेत है, लाइव बैंक या नेटवर्क पुष्टि नहीं।", "भुगतान से पहले बैंक या इच्छित प्राप्तकर्ता से भरोसेमंद माध्यम द्वारा पुष्टि करें।"],
  UNUSUAL_AMOUNT: ["प्रस्तावित रकम दिए गए मध्यिका संदर्भ से तीन गुना अधिक है।", "रकम का अंतर व्यक्तिगत पैटर्न का संकेत है, स्कैम का प्रमाण नहीं।", "रकम और भुगतान के कारण की स्वतंत्र रूप से जांच करें।"],
  NEW_BENEFICIARY: ["यह लाभार्थी Lakshman डेमो खाते में जोड़ा गया था।", "नया गंतव्य सावधानी से जांचना चाहिए; यह अकेले धोखाधड़ी साबित नहीं करता।", "भरोसेमंद माध्यम से UPI ID की पुष्टि करें।"],
  FD_LIQUIDATION: ["डेमो में फिक्स्ड डिपॉजिट बंद करने की घटना दर्ज है।", "भुगतान से पहले हाल के खाता बदलाव जांचना उपयोगी है।", "बैंक ऐप सीधे खोलकर बदलावों की पुष्टि करें।"],
  NEW_BENEFICIARY_EVENT: ["डेमो में नया लाभार्थी जोड़ने की घटना दर्ज है।", "हाल का खाता बदलाव भुगतान समीक्षा में मायने रख सकता है।", "भरोसेमंद माध्यम से लाभार्थी की पुष्टि करें।"],
  LIMIT_INCREASE: ["डेमो में भुगतान सीमा बढ़ाने की घटना दर्ज है।", "हाल का खाता बदलाव भुगतान समीक्षा में मायने रख सकता है।", "बैंक ऐप सीधे खोलकर बदलावों की पुष्टि करें।"],
};

function observationText(observation, language) {
  const translated = language === "hi" && hindiObservation[observation.code];
  return translated ? { what: translated[0], why: translated[1], action: translated[2] } : observation;
}

function profileStatusText(context, copy) {
  if (context?.status === "available") return copy.available;
  if (context?.status === "outdated") return copy.outdated;
  if (context?.status === "limited") return copy.limited;
  if (context?.status === "signed_out") return copy.signedOut;
  if (context?.status === "disabled") return copy.disabled;
  return copy.missingProfile;
}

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
  const [authExpired, setAuthExpired] = useState(false);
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
  const [language, setLanguage] = useState(() => localStorage.getItem("rekha_language") === "hi" ? "hi" : "en");
  const copy = assessmentCopy[language];

  useEffect(() => {
    const onLanguage = (event) => setLanguage(event.detail === "hi" ? "hi" : "en");
    window.addEventListener("rekha:language", onLanguage);
    return () => window.removeEventListener("rekha:language", onLanguage);
  }, []);

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    const storedToken = localStorage.getItem("rekha_token");
    bankRequest("/account", session, undefined, controller.signal,
      storedToken ? `Bearer ${storedToken}` : undefined).then(setAccount).catch((problem) => {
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
    setAuthExpired(false);
    setMessage("");
    try { await action(); }
    catch (problem) {
      if (problem.status === 401) {
        localStorage.removeItem("rekha_token");
        setAuthExpired(true);
      }
      setError(problem.message);
    }
    finally { setBusy(false); }
  }

  function clearReview() {
    setReview(null);
    setVerified(false);
  }

  function startAccount() {
    return run(async () => {
      const storedToken = localStorage.getItem("rekha_token");
      const { session: key, ...initial } = await bankRequest("/sessions", "", {}, undefined,
        storedToken ? `Bearer ${storedToken}` : undefined);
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
    const storedToken = localStorage.getItem("rekha_token");
    setAccount(await bankRequest(path, session, body, undefined,
      storedToken ? `Bearer ${storedToken}` : undefined));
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
        <div className="lk-header-actions"><Link className="lk-rekha-mark" to="/" aria-label="REKHA home"><img src="/rekha-logo-ui.png" alt="REKHA" /></Link><span className="lk-tag">Simulation</span>
          <button type="button" className="lk-secondary" aria-pressed={language === "hi"}
            onClick={() => setLanguage(value => value === "en" ? "hi" : "en")}>{language === "en" ? "हिन्दी" : "English"}</button>
          <Link to="/demo">REKHA Demo Centre</Link></div>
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
            {error && <p className="lk-error" role="alert">{error}{authExpired && <> <Link to="/statements">Sign in again to REKHA</Link>.</>}</p>}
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
                  <strong className={"lk-risk-" + reviewDecision.toLowerCase()}>{reviewDecision} · Heuristic score {review.result.fused_score}/100</strong>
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
                  {review.result.assessment_context && <section className="lk-assessment-context" aria-label={copy.title}>
                    <h3>{copy.title}</h3>
                    <p><strong>{copy.profile}:</strong> {profileStatusText(review.result.assessment_context, copy)}
                      {review.result.assessment_context.outgoing_payment_count != null && ` · ${review.result.assessment_context.outgoing_payment_count} outgoing payments`}
                      {review.result.assessment_context.generated_at && ` · ${new Date(review.result.assessment_context.generated_at).toLocaleDateString()}`}</p>
                    {review.result.assessment_context.coverage?.start_date && <p><strong>{copy.coverage}:</strong> {review.result.assessment_context.coverage.start_date} – {review.result.assessment_context.coverage.end_date}
                      {review.result.assessment_context.coverage.optional_field_completeness_percent != null && ` · ${copy.completeness}: ${review.result.assessment_context.coverage.optional_field_completeness_percent}%`}</p>}
                    {review.result.assessment_context.recipient_history?.status === "observed" ? <p><strong>{copy.recipient}:</strong> {review.result.assessment_context.recipient_history.payment_count} {copy.observed}. This is historical name matching, not proof of identity.</p>
                      : <p><strong>{copy.recipient}:</strong> {review.result.assessment_context.recipient_history?.status === "not_observed" ? copy.notObserved : copy.recipientUnavailable}. Absence is not a fraud finding.</p>}
                    {review.result.assessment_context.observations?.map(observation => {
                      const words = observationText(observation, language);
                      const source = observation.source === "saved_statement_profile" ? copy.profile
                        : observation.source === "synthetic_demo_watchlist" ? (language === "hi" ? "डेमो निगरानी सूची" : "Synthetic demo watchlist")
                          : observation.source === "generic_assessment_input" ? (language === "hi" ? "जांच इनपुट" : "Assessment input")
                            : (language === "hi" ? "सिम्युलेटेड बैंक घटना" : "Simulated bank event");
                      return <div className={observation.code === "HISTORICAL_P95_AMOUNT" ? "lk-context-alert" : "lk-context-observation"} key={observation.code}>
                        <strong>{words.what}</strong><span><b>{copy.why}:</b> {words.why}</span>
                        <span><b>{copy.source}:</b> {source}</span>
                        <span><b>{copy.action}:</b> {words.action}</span>
                      </div>;
                    })}
                    <p><strong>{copy.missing}:</strong> {review.result.assessment_context.missing_inputs?.join(" ")}</p>
                    <p><strong>{copy.limitations}:</strong> {review.result.assessment_context.limitations?.join(" ")}</p>
                    <p><strong>{copy.next}:</strong> {review.result.assessment_context.next_action}</p>
                    <small>{copy.scoreNote}</small>
                    {hybridAssessmentEnabled && review.result.assessment_context.hybrid_assessment?.model &&
                      <p className="lk-model-note" role="note">
                        {modelStatusText[language][review.result.assessment_context.hybrid_assessment.model.state] ||
                          modelStatusText[language].unavailable}
                      </p>}
                  </section>}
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
              <p><Link to="/recovery">Report a concern about a simulated transfer or open emergency reporting guidance</Link></p>
            </section>}
            <footer>Fictional bank. Balances, account changes and transfers are simulated.</footer>
          </main>
        </div>
      )}
    </div>
  );
}
