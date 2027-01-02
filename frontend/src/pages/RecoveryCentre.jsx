import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { accessVault, saveVault, availableLocally } from "../statement-import/vault.js";
import { addTimelineEvent, editTimelineEvent, formatRupees, makeIncident, ownerIncidents, parseRupeesToPaise, RECOVERY_ACTIONS, reportLines } from "../recovery/recovery.js";
import SidebarLayout from "../components/SidebarLayout.jsx";
import "./RecoveryCentre.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const ENABLED = import.meta.env.VITE_REKHA_V2_ENABLED === "true" && import.meta.env.VITE_REKHA_V2_RECOVERY_CENTRE === "true";
const PORTAL = "https://cybercrime.gov.in/";
const initialForm = () => ({ source: "manual", transactionDate: "", amount: "", channel: "", reference: "", recipient: "", bankName: "", summary: "", noticedAt: "", communicationContext: "" });
const actions = [
  ["contact_bank", "Contact your bank through an independently verified official channel", "अपने बैंक से उसके आधिकारिक और स्वतंत्र रूप से सत्यापित माध्यम से संपर्क करें"],
  ["call_1930", "Report financial cyber fraud through helpline 1930", "वित्तीय साइबर धोखाधड़ी की सूचना 1930 पर दें"],
  ["preserve_references", "Preserve transaction references and relevant records", "लेन-देन संदर्भ और जरूरी रिकॉर्ड सुरक्षित रखें"],
  ["preserve_communications", "Preserve relevant communications and screenshots", "संबंधित बातचीत और स्क्रीनशॉट सुरक्षित रखें"],
  ["prepare_report", "Review and prepare an incident report", "घटना रिपोर्ट की समीक्षा और तैयारी करें"],
  ["record_bank_ack", "Record any bank acknowledgement you received", "बैंक से मिली पावती का विवरण दर्ज करें"],
  ["record_cyber_ack", "Record any cybercrime acknowledgement you received", "साइबर अपराध की मिली पावती का विवरण दर्ज करें"],
  ["secure_accounts", "Follow official instructions to secure affected accounts", "प्रभावित खातों को सुरक्षित करने के आधिकारिक निर्देश मानें"],
];
const statusOptions = ["Draft", "Customer reported to bank", "Customer reported to cybercrime authorities", "Awaiting an update", "Customer-reported resolution", "Closed by customer"];
const headers = token => ({ Authorization: `Bearer ${token}` });
const localDateTimeValue = value => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export default function RecoveryCentre() {
  const [lang, setLang] = useState(() => localStorage.getItem("rekha_language") === "hi" ? "hi" : "en");
  const [token, setToken] = useState(() => localStorage.getItem("rekha_token") || "");
  const [uid, setUid] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [vaultName, setVaultName] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [creatingVault, setCreatingVault] = useState(false);
  const [vault, setVault] = useState(null);
  const [vaultOwner, setVaultOwner] = useState("");
  const [incidents, setIncidents] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState(initialForm);
  const [evidence, setEvidence] = useState([]);
  const [statementRows, setStatementRows] = useState([]);
  const [statementName, setStatementName] = useState("");
  const [statementPass, setStatementPass] = useState("");
  const [timelineForm, setTimelineForm] = useState({ type: "customer_update", happenedAt: "", description: "", source: "Customer recorded", reference: "" });
  const [complaintDraft, setComplaintDraft] = useState({});
  const [evidenceDraft, setEvidenceDraft] = useState({});
  const [incidentDraft, setIncidentDraft] = useState({});
  const [timelineDraft, setTimelineDraft] = useState({});
  const [reportText, setReportText] = useState("");
  const [revealIdentifiers, setRevealIdentifiers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const current = incidents.find(item => item.incident_id === selectedId) || null;
  const title = lang === "hi" ? "आपातकालीन सहायता और घटना केंद्र" : "Emergency recovery centre";
  const visibleReport = useMemo(() => current ? reportLines(current, { revealIdentifiers }).join("\n") : "", [current, revealIdentifiers]);

  useEffect(() => {
    const onLanguage = (event) => setLang(event.detail === "hi" ? "hi" : "en");
    window.addEventListener("rekha:language", onLanguage);
    return () => window.removeEventListener("rekha:language", onLanguage);
  }, []);

  useEffect(() => {
    if (!token) { setUid(""); return; }
    fetch(`${API}/api/auth/verify`, { headers: headers(token) }).then(async response => {
      if (!response.ok) throw new Error("Sign in again to manage your incidents.");
      const data = await response.json(); setUid(data.uid || "");
    }).catch(() => { setToken(""); setUid(""); setVault(null); setVaultOwner(""); setIncidents([]); setSelectedId(""); setReportText(""); localStorage.removeItem("rekha_token"); });
  }, [token]);

  useEffect(() => {
    if (vaultOwner && uid && vaultOwner !== uid) {
      setVault(null); setVaultOwner(""); setIncidents([]); setSelectedId(""); setStatementRows([]); setReportText("");
    }
  }, [uid, vaultOwner]);

  useEffect(() => {
    if (!token || !uid || !ENABLED) return;
    fetch(`${API}/api/scam-evidence`, { headers: headers(token) }).then(async response => {
      if (response.ok) setEvidence(await response.json());
    }).catch(() => {});
  }, [token, uid]);

  useEffect(() => { setReportText(visibleReport); }, [visibleReport]);
  useEffect(() => {
    setComplaintDraft(current?.complaints || {});
    setEvidenceDraft(Object.fromEntries((current?.evidence || []).map(item => [item.scan_id, item.user_correction || ""])));
    if (current) setIncidentDraft({ summary: current.summary || "", communicationContext: current.communication_context || "",
      noticedAt: localDateTimeValue(current.noticed_at), transaction: { ...current.transaction,
        amount: Number.isSafeInteger(current.transaction?.amount_minor) ? (current.transaction.amount_minor / 100).toFixed(2) : "" } });
    setTimelineDraft(Object.fromEntries((current?.timeline || []).map(item => [item.id, {
      description: item.description || "", happenedAt: localDateTimeValue(item.happened_at),
    }])));
  }, [current?.incident_id]);
  useEffect(() => () => setStatementRows([]), []);

  async function login(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Sign-in failed.");
      if (!data.uid || !["payer", "admin"].includes(data.role)) throw new Error("Sign in with a REKHA payer account.");
      localStorage.setItem("rekha_token", data.access_token); setToken(data.access_token); setUid(data.uid); setPassword("");
    } catch (problem) { setError(problem.message); } finally { setBusy(false); }
  }

  async function unlock(event) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const opened = await accessVault(vaultName, passphrase, creatingVault);
      const list = ownerIncidents(opened.data.recoveryIncidents, uid);
      setVault(opened); setVaultOwner(uid); setIncidents(list); setSelectedId(list[0]?.incident_id || ""); setPassphrase("");
    } catch (problem) { setError(problem.message); } finally { setBusy(false); }
  }

  async function persist(next) {
    if (!vault || !uid) throw new Error("Unlock your encrypted recovery vault first.");
    const existing = ownerIncidents(vault.data.recoveryIncidents, uid);
    const others = (vault.data.recoveryIncidents || []).filter(item => item.owner_uid !== uid);
    const ownedIds = new Set(existing.map(item => item.incident_id));
    const updated = [...others, ...next.filter(item => ownedIds.has(item.incident_id) || item.owner_uid === uid)];
    const nextVault = await saveVault(vault, { ...vault.data, recoveryIncidents: updated });
    setVault(nextVault); setIncidents(ownerIncidents(updated, uid));
  }

  async function create(event) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (incidents.length >= 500) throw new Error("This encrypted vault has reached the 500-incident local limit.");
      const input = { ...form, amountMinor: form.amount ? parseRupeesToPaise(form.amount) : null };
      const item = makeIncident({ ownerUid: uid, input });
      await persist([item, ...incidents]); setSelectedId(item.incident_id); setForm(initialForm());
      setNotice("Incident saved in your encrypted browser vault. REKHA has not sent a complaint.");
    } catch (problem) { setError(problem.message); } finally { setBusy(false); }
  }

  async function updateCurrent(change) {
    if (!current) return;
    setBusy(true); setError("");
    try {
      const next = incidents.map(item => item.incident_id === current.incident_id ? { ...item, ...change } : item);
      await persist(next); setNotice("Saved locally in your encrypted vault.");
    } catch (problem) { setError(problem.message); } finally { setBusy(false); }
  }

  async function saveIncidentDraft(event) {
    event.preventDefault();
    try {
      const amountMinor = incidentDraft.transaction.amount === "" ? null : parseRupeesToPaise(incidentDraft.transaction.amount);
      await updateCurrent({ summary: incidentDraft.summary, communication_context: incidentDraft.communicationContext,
        noticed_at: incidentDraft.noticedAt ? new Date(incidentDraft.noticedAt).toISOString() : null,
        transaction: { ...current.transaction, ...incidentDraft.transaction, amount_minor: amountMinor } });
    } catch (problem) { setError(problem.message); }
  }

  async function removeIncident() {
    if (!current || !window.confirm("Delete this incident from the encrypted browser vault?")) return;
    setBusy(true); setError("");
    try { const next = incidents.filter(item => item.incident_id !== current.incident_id); await persist(next); setSelectedId(next[0]?.incident_id || ""); setNotice("Incident deleted from this browser vault."); }
    catch (problem) { setError(problem.message); } finally { setBusy(false); }
  }

  async function deleteEvidence(id) {
    if (!window.confirm("Delete this saved scanner evidence record from REKHA?")) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/api/scam-evidence/${encodeURIComponent(id)}`, { method: "DELETE", headers: headers(token) });
      if (!response.ok) throw new Error("Could not delete saved evidence. Check that you are signed in as its owner.");
      const list = await fetch(`${API}/api/scam-evidence`, { headers: headers(token) });
      if (list.ok) setEvidence(await list.json());
      await updateCurrent({ evidence: current.evidence.filter(item => item.scan_id !== id) });
      setNotice("Saved evidence and its incident association were deleted.");
    } catch (problem) { setError(problem.message); } finally { setBusy(false); }
  }

  async function loadLakshman() {
    const session = sessionStorage.getItem("lakshman-demo-session");
    if (!session) { setError("No active Lakshman Bank demo session. Open the demo and create or use an account first."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/api/lakshman/account`, { headers: { ...headers(token), "X-Lakshman-Session": session } });
      const data = await response.json(); if (!response.ok) throw new Error(data.detail || "Could not read the demo statement.");
      setStatementRows(data.statement || []); setNotice("Lakshman entries are simulated and remain in the browser until you select one.");
    } catch (problem) { setError(problem.message); } finally { setBusy(false); }
  }

  async function loadStatementVault(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const sourceVault = await accessVault(statementName, statementPass, false);
      setStatementRows((sourceVault.data.rows || []).map(row => ({ ...row, source: "statement_import" })));
      setStatementPass(""); setNotice("Statement transactions were read locally. They are not sent to REKHA's backend.");
    } catch (problem) { setError(problem.message); } finally { setBusy(false); }
  }

  function chooseTransaction(row, source) {
    const amountMinor = Number.isSafeInteger(row.amount_minor) ? row.amount_minor : Number.isSafeInteger(row.debit_minor) ? row.debit_minor : Number.isSafeInteger(row.credit_minor) ? row.credit_minor : null;
    const rawDate = row.date || row.occurred_at || "";
    setForm({ ...initialForm(), source, transactionDate: String(rawDate).slice(0, 10), amount: amountMinor === null ? "" : (amountMinor / 100).toFixed(2),
      channel: source === "lakshman_simulated" ? "Simulated bank statement" : row.channel || "", reference: source === "lakshman_simulated" ? "" : row.reference || "",
      recipient: row.recipient || row.detail || row.narration || "", bankName: source === "lakshman_simulated" ? "Lakshman Bank (simulated)" : "Customer statement" });
  }

  async function attachEvidence(id) {
    if (!current || current.evidence.some(item => item.scan_id === id)) return;
    if (current.evidence.length >= 50) { setError("An incident can hold up to 50 evidence references."); return; }
    const record = evidence.find(item => item.scan_id === id); if (!record) return;
    await updateCurrent({ evidence: [...current.evidence, { scan_id: record.scan_id, input_type: record.input_type,
      indicator_codes: record.indicator_codes, source: record.source, created_at: record.created_at,
      verification: record.verification, user_correction: "" }] });
  }

  async function exportPdf() {
    if (!current) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.text("REKHA customer-prepared incident report", 15, 18);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    const fixed = "This is not an official bank or police acknowledgement. Information is customer-reported or extracted and not independently verified.";
    const lines = doc.splitTextToSize(reportText + "\n\n" + fixed, 180);
    let y = 28;
    for (const line of lines) { if (y > 280) { doc.addPage(); y = 18; } doc.text(String(line), 15, y); y += 5; }
    doc.save(`${current.incident_id}.pdf`);
  }

  async function copyReport() {
    try { await navigator.clipboard.writeText(reportText); setNotice("Report text copied for your review."); }
    catch { setError("Clipboard access is unavailable. Select and copy the report preview manually."); }
  }

  return <SidebarLayout title={title} subtitle={lang === "hi" ? "पहले तुरंत सहायता, फिर स्थानीय घटना रिकॉर्ड" : "Emergency help first, local incident records when you are ready"} lang={lang}>
    <main className="recovery-page">
      <header className="recovery-heading"><div><p className="recovery-eyebrow">CUSTOMER RECOVERY WORKSPACE</p><h1>{title}</h1><p>{lang === "hi" ? "REKHA शिकायत जमा नहीं करता और पैसे वापस नहीं कर सकता।" : "REKHA does not submit complaints or recover funds."}</p></div><button type="button" onClick={() => setLang(lang === "en" ? "hi" : "en")}>English / हिन्दी</button></header>
      <section className="recovery-emergency" aria-labelledby="recovery-emergency-title">
        <div><p className="recovery-eyebrow">URGENT HELP · तत्काल मदद</p><h2 id="recovery-emergency-title">{lang === "hi" ? "यदि पैसा भेजा गया है, अभी कार्रवाई करें" : "If money was sent, act now"}</h2>
          <p>{lang === "hi" ? "अपने बैंक को उसके आधिकारिक माध्यम से बताएं, वित्तीय साइबर धोखाधड़ी के लिए 1930 पर कॉल करें और पोर्टल पर रिपोर्ट करें।" : "Contact your bank through a verified official channel, call 1930 for financial cyber fraud, and report through the official portal."}</p></div>
        <div className="recovery-emergency-actions"><a className="recovery-call" href="tel:1930" aria-label="Call cyber financial fraud helpline 1930">Call 1930</a><button type="button" className="recovery-secondary" onClick={async () => { try { await navigator.clipboard.writeText("1930"); setNotice("1930 copied."); } catch { setError("Could not copy the number."); } }}>Copy 1930</button><a className="recovery-portal" href={PORTAL} target="_blank" rel="noopener noreferrer">Official cybercrime portal ↗</a></div>
        <ol><li>Contact your bank through its independently verified official number or app. Ask about protective steps for the affected payment or account.</li><li>Call <a href="tel:1930">1930</a> promptly for a financial cyber fraud report.</li><li>Use the <a href={PORTAL} target="_blank" rel="noopener noreferrer">National Cyber Crime Reporting Portal</a> and retain any acknowledgement you receive.</li><li>Preserve transaction references and relevant communications. Follow official instructions for securing accounts.</li></ol>
        <p className="recovery-note">These are reporting options, not a promise that a payment can be stopped or money recovered. REKHA does not call or submit a complaint for you.</p>
      </section>

      {!ENABLED && <p className="recovery-alert" role="status">Incident management is disabled. Emergency help above remains available. Enable the recovery feature flag to save local incident records.</p>}
      {error && <p className="recovery-error" role="alert">{error}</p>}{notice && <p className="recovery-notice" role="status">{notice}</p>}
      {ENABLED && !token && <section className="recovery-card"><h2>Sign in to manage incidents</h2><p>Emergency phone and portal guidance above is available without signing in.</p><form className="recovery-form" onSubmit={login}><label>REKHA username<input value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" required /></label><label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required /></label><button disabled={busy}>Sign in</button></form></section>}
      {ENABLED && token && !vault && <section className="recovery-card"><h2>Unlock your encrypted local recovery vault</h2><p>Incident details stay in this browser's encrypted IndexedDB vault. Use your existing statement vault name and passphrase, or create a separate recovery vault. The vault passphrase is distinct from REKHA sign-in.</p>
        {!availableLocally() && <p className="recovery-error">Encrypted browser storage requires localhost or a trusted HTTPS origin with Web Crypto support.</p>}
        <form className="recovery-form" onSubmit={unlock}><label>Vault name<input value={vaultName} onChange={event => setVaultName(event.target.value)} minLength={3} maxLength={40} required /></label><label>Vault passphrase<input type="password" value={passphrase} onChange={event => setPassphrase(event.target.value)} minLength={12} maxLength={256} required /></label><label className="recovery-check"><input type="checkbox" checked={creatingVault} onChange={event => setCreatingVault(event.target.checked)} />Create a new encrypted vault</label><button disabled={busy || !availableLocally()}>{creatingVault ? "Create and unlock vault" : "Unlock vault"}</button></form>
      </section>}

      {ENABLED && token && vault && <>
        <section className="recovery-card recovery-vaultbar"><div><h2>My incidents</h2><p>Encrypted locally in vault <strong>{vault.name}</strong>. Sign out of REKHA or lock the vault when finished.</p></div><button type="button" className="recovery-secondary" onClick={() => { setVault(null); setVaultOwner(""); setIncidents([]); setSelectedId(""); setStatementRows([]); setReportText(""); setComplaintDraft({}); setEvidenceDraft({}); }}>Lock vault</button></section>
        <section className="recovery-grid">
          <div className="recovery-card"><h2>Create an incident record</h2><p>Amounts below are customer-reported details, not confirmed losses. No complaint is submitted.</p>
            <div className="recovery-source-actions"><button type="button" className="recovery-secondary" onClick={loadLakshman} disabled={busy}>Load Lakshman demo history</button><a href="/statements">Open statement import and local history</a></div>
            <form className="recovery-form" onSubmit={create}>
              <label>Transaction source<select value={form.source} onChange={event => setForm({ ...form, source: event.target.value })}><option value="manual">Manual customer report</option><option value="lakshman_simulated">Lakshman Bank simulated</option><option value="statement_import">Customer local statement</option></select></label>
              <div className="recovery-row"><label>Transaction date<input type="date" value={form.transactionDate} onChange={event => setForm({ ...form, transactionDate: event.target.value })} /></label><label>Amount (₹)<input inputMode="decimal" value={form.amount} onChange={event => setForm({ ...form, amount: event.target.value })} placeholder="Optional" /></label></div>
              <div className="recovery-row"><label>Channel<input value={form.channel} onChange={event => setForm({ ...form, channel: event.target.value })} maxLength={80} placeholder="UPI, IMPS, card…" /></label><label>Transaction reference / UTR<input value={form.reference} onChange={event => setForm({ ...form, reference: event.target.value })} maxLength={160} /></label></div>
              <label>Recipient, if available<input value={form.recipient} onChange={event => setForm({ ...form, recipient: event.target.value })} maxLength={160} /></label><label>Bank name<input value={form.bankName} onChange={event => setForm({ ...form, bankName: event.target.value })} maxLength={120} /></label>
              <label>When did you notice this? (optional)<input type="datetime-local" value={form.noticedAt} onChange={event => setForm({ ...form, noticedAt: event.target.value })} /></label>
              <label>What happened? (customer description)<textarea value={form.summary} onChange={event => setForm({ ...form, summary: event.target.value })} maxLength={2000} rows={4} required /></label><label>Relevant communication context (optional)<textarea value={form.communicationContext} onChange={event => setForm({ ...form, communicationContext: event.target.value })} maxLength={2000} rows={3} /></label>
              <button disabled={busy}>Save incident locally</button>
            </form>
            {statementRows.length > 0 && <div className="recovery-source-list"><h3>Choose a statement entry</h3>{statementRows.slice(0, 30).map((row, index) => <button type="button" key={row.id || index} onClick={() => chooseTransaction(row, row.source === "statement_import" ? "statement_import" : "lakshman_simulated")}><strong>{row.date || row.occurred_at || "Date not available"}</strong> · {formatRupees(row.amount_minor ?? row.debit_minor ?? row.credit_minor)} · {row.detail || row.narration || row.recipient || "Transaction"}{row.source !== "statement_import" && <span> · SIMULATED</span>}</button>)}</div>}
            {statementRows.length === 0 && <form className="recovery-form recovery-load-statement" onSubmit={loadStatementVault}><h3>Or read a transaction from your encrypted statement vault</h3><label>Statement vault name<input value={statementName} onChange={event => setStatementName(event.target.value)} required /></label><label>Vault passphrase<input type="password" value={statementPass} onChange={event => setStatementPass(event.target.value)} required /></label><button className="recovery-secondary" disabled={busy}>Read local transactions</button></form>}
          </div>
          <div className="recovery-card"><h2>Saved incident records</h2>{incidents.length ? <ul className="recovery-incident-list">{incidents.map(item => <li key={item.incident_id}><button type="button" aria-current={selectedId === item.incident_id} onClick={() => setSelectedId(item.incident_id)}><strong>{item.incident_id}</strong><span>{item.status} · {item.transaction?.simulated ? "Simulated" : "Customer reported"}</span><span>{item.transaction?.amount_minor ? formatRupees(item.transaction.amount_minor) : "Amount not provided"}</span></button></li>)}</ul> : <p>No saved incidents in this account's encrypted vault.</p>}
          </div>
        </section>

        {current && <section className="recovery-detail">
          <div className="recovery-card"><div className="recovery-vaultbar"><div><p className="recovery-eyebrow">{current.incident_id}</p><h2>Incident details and follow-up</h2><p>Source: {current.transaction.source}. {current.transaction.simulated && <strong>Simulated Lakshman Bank event, not a real banking transaction.</strong>}</p></div><button type="button" className="recovery-danger" onClick={removeIncident} disabled={busy}>Delete incident</button></div>
            <label>Customer-recorded status<select value={current.status} onChange={event => updateCurrent({ status: event.target.value })}>{statusOptions.map(value => <option key={value}>{value}</option>)}</select></label>
            <form className="recovery-form" onSubmit={saveIncidentDraft}><h3>Edit incident details</h3><label>Customer-described summary<textarea value={incidentDraft.summary || ""} onChange={event => setIncidentDraft({ ...incidentDraft, summary: event.target.value })} maxLength={2000} required /></label><div className="recovery-row"><label>Transaction date<input type="date" value={String(incidentDraft.transaction?.date || "").slice(0, 10)} onChange={event => setIncidentDraft({ ...incidentDraft, transaction: { ...incidentDraft.transaction, date: event.target.value } })} /></label><label>Customer-reported amount (₹)<input inputMode="decimal" value={incidentDraft.transaction?.amount || ""} onChange={event => setIncidentDraft({ ...incidentDraft, transaction: { ...incidentDraft.transaction, amount: event.target.value } })} /></label></div><div className="recovery-row"><label>Payment channel<input value={incidentDraft.transaction?.channel || ""} onChange={event => setIncidentDraft({ ...incidentDraft, transaction: { ...incidentDraft.transaction, channel: event.target.value } })} maxLength={80} /></label><label>Reference / UTR<input value={incidentDraft.transaction?.reference || ""} onChange={event => setIncidentDraft({ ...incidentDraft, transaction: { ...incidentDraft.transaction, reference: event.target.value } })} maxLength={160} /></label></div><label>Recipient<input value={incidentDraft.transaction?.recipient || ""} onChange={event => setIncidentDraft({ ...incidentDraft, transaction: { ...incidentDraft.transaction, recipient: event.target.value } })} maxLength={160} /></label><label>Bank<input value={incidentDraft.transaction?.bank_name || ""} onChange={event => setIncidentDraft({ ...incidentDraft, transaction: { ...incidentDraft.transaction, bank_name: event.target.value } })} maxLength={120} /></label><label>When you noticed this (optional)<input type="datetime-local" value={incidentDraft.noticedAt || ""} onChange={event => setIncidentDraft({ ...incidentDraft, noticedAt: event.target.value })} /></label><label>Communication context<textarea value={incidentDraft.communicationContext || ""} onChange={event => setIncidentDraft({ ...incidentDraft, communicationContext: event.target.value })} maxLength={2000} /></label><button className="recovery-secondary" type="submit" disabled={busy}>Save incident details locally</button></form>
            <h3>Recovery checklist</h3><div className="recovery-checklist">{actions.map(([key, en, hi]) => <label key={key}><input type="checkbox" checked={Boolean(current.checklist?.[key])} onChange={event => updateCurrent({ checklist: { ...current.checklist, [key]: event.target.checked } })} />{lang === "hi" ? hi : en}</label>)}</div><p className="recovery-note">Completing checklist items does not guarantee payment reversal or recovery.</p>
            <h3>Complaint references recorded by you</h3><p>These fields are customer-recorded only. REKHA does not verify complaint status.</p><div className="recovery-row"><label>Bank complaint number<input value={complaintDraft.bank_reference || ""} onChange={event => setComplaintDraft({ ...complaintDraft, bank_reference: event.target.value })} maxLength={160} /></label><label>Bank acknowledgement date<input type="date" value={complaintDraft.bank_acknowledged_at || ""} onChange={event => setComplaintDraft({ ...complaintDraft, bank_acknowledged_at: event.target.value })} /></label></div><div className="recovery-row"><label>Cybercrime acknowledgement number<input value={complaintDraft.cyber_reference || ""} onChange={event => setComplaintDraft({ ...complaintDraft, cyber_reference: event.target.value })} maxLength={160} /></label><label>Cybercrime reporting date<input type="date" value={complaintDraft.cyber_reported_at || ""} onChange={event => setComplaintDraft({ ...complaintDraft, cyber_reported_at: event.target.value })} /></label></div><div className="recovery-row"><label>Follow-up date<input type="date" value={complaintDraft.follow_up_at || ""} onChange={event => setComplaintDraft({ ...complaintDraft, follow_up_at: event.target.value })} /></label><label>Customer notes<textarea value={complaintDraft.notes || ""} onChange={event => setComplaintDraft({ ...complaintDraft, notes: event.target.value })} maxLength={1000} /></label></div><button type="button" className="recovery-secondary" disabled={busy} onClick={() => updateCurrent({ complaints: complaintDraft })}>Save complaint notes locally</button><a href={PORTAL} target="_blank" rel="noopener noreferrer">Open official portal for independent follow-up ↗</a>
          </div>
          <div className="recovery-card"><h2>Incident timeline</h2><ul className="recovery-timeline">{[...(current.timeline || [])].sort((a, b) => String(a.happened_at || "").localeCompare(String(b.happened_at || ""))).map(event => <li key={event.id}><time>{event.happened_at || "Time not recorded"}</time><strong>{event.type.replaceAll("_", " ")}</strong><small>Source: {event.source || "Not recorded"}{event.reference ? ` · ${event.reference}` : ""}</small>{event.original_description && <small>Original description: {event.original_description} · customer corrected</small>}{event.original_happened_at && <small>Original time: {event.original_happened_at}</small>}<form className="recovery-form" onSubmit={async submit => { submit.preventDefault(); try { const edited = editTimelineEvent(current, event.id, timelineDraft[event.id] || {}); await updateCurrent({ timeline: edited.timeline }); } catch (problem) { setError(problem.message); } }}><label>Event description<textarea value={timelineDraft[event.id]?.description || ""} onChange={change => setTimelineDraft({ ...timelineDraft, [event.id]: { ...timelineDraft[event.id], description: change.target.value } })} maxLength={1000} required /></label><label>Event time (optional)<input type="datetime-local" value={timelineDraft[event.id]?.happenedAt || ""} onChange={change => setTimelineDraft({ ...timelineDraft, [event.id]: { ...timelineDraft[event.id], happenedAt: change.target.value } })} /></label><button className="recovery-secondary" disabled={busy}>Save correction</button></form></li>)}</ul><form className="recovery-form" onSubmit={async event => { event.preventDefault(); try { const edited = addTimelineEvent(current, timelineForm); await updateCurrent({ timeline: edited.timeline }); setTimelineForm({ type: "customer_update", happenedAt: "", description: "", source: "Customer recorded", reference: "" }); } catch (problem) { setError(problem.message); } }}><h3>Add a customer-recorded event</h3><label>Event type<input value={timelineForm.type} onChange={event => setTimelineForm({ ...timelineForm, type: event.target.value })} maxLength={60} /></label><label>Date/time, if known<input type="datetime-local" value={timelineForm.happenedAt} onChange={event => setTimelineForm({ ...timelineForm, happenedAt: event.target.value })} /></label><label>Description<textarea value={timelineForm.description} onChange={event => setTimelineForm({ ...timelineForm, description: event.target.value })} maxLength={1000} required /></label><label>Source<input value={timelineForm.source} onChange={event => setTimelineForm({ ...timelineForm, source: event.target.value })} maxLength={120} /></label><label>Evidence / transaction reference (optional)<input value={timelineForm.reference} onChange={event => setTimelineForm({ ...timelineForm, reference: event.target.value })} maxLength={160} /></label><button className="recovery-secondary">Add timeline event</button></form></div>
          <div className="recovery-card"><h2>Associated scanner evidence</h2><p>Only metadata references are saved here. The original submitted text/file remains outside backend storage. These observations are not independently verified.</p>{evidence.filter(item => !current.evidence.some(saved => saved.scan_id === item.scan_id)).map(item => <div className="recovery-evidence" key={item.scan_id}><span>{item.input_type} · {item.indicator_codes?.join(", ") || "no indicator"}</span><button type="button" className="recovery-secondary" onClick={() => attachEvidence(item.scan_id)}>Associate</button></div>)}{current.evidence.map(item => <div className="recovery-evidence" key={item.scan_id}><span>{item.input_type} · {item.indicator_codes?.join(", ") || "no indicator"}<small> · {item.source} · {item.created_at || "timestamp unavailable"}</small><textarea aria-label="Customer correction for evidence" placeholder="Customer correction (optional)" value={evidenceDraft[item.scan_id] || ""} onChange={event => setEvidenceDraft({ ...evidenceDraft, [item.scan_id]: event.target.value })} /></span><button type="button" className="recovery-secondary" onClick={() => updateCurrent({ evidence: current.evidence.map(saved => saved.scan_id === item.scan_id ? { ...saved, user_correction: evidenceDraft[item.scan_id] || "" } : saved) })}>Save correction</button><button type="button" className="recovery-secondary" onClick={() => updateCurrent({ evidence: current.evidence.filter(saved => saved.scan_id !== item.scan_id) })}>Remove association</button><button type="button" className="recovery-danger" onClick={() => deleteEvidence(item.scan_id)}>Delete evidence</button></div>)}{!current.evidence.length && <p>No saved scanner evidence associated.</p>}<Link to="/scanner">Open Scam Scanner</Link></div>
          <div className="recovery-card"><div className="recovery-vaultbar"><div><h2>Editable incident report preview</h2><p>Identifiers are masked by default. Review before copying, printing, or exporting.</p></div><label className="recovery-check"><input type="checkbox" checked={revealIdentifiers} onChange={event => setRevealIdentifiers(event.target.checked)} />Reveal identifiers for this report</label></div><textarea className="recovery-report" aria-label="Editable incident report" value={reportText} onChange={event => setReportText(event.target.value)} rows={24} /><pre className="recovery-report-print">{reportText}</pre><div className="recovery-source-actions"><button type="button" onClick={copyReport}>Copy report</button><button type="button" className="recovery-secondary" onClick={exportPdf}>Download PDF</button><button type="button" className="recovery-secondary" onClick={() => window.print()}>Print report</button></div></div>
        </section>}
      </>}
    </main>
  </SidebarLayout>;
}
