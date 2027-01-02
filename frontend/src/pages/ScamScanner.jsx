import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileSearch, ImagePlus, Link2, LoaderCircle, MessageSquareText, QrCode, ShieldAlert, Trash2, Upload } from "lucide-react";
import SidebarLayout from "../components/SidebarLayout";
import { compareInvoiceDetails, validateScannerFile } from "../scam-scanner/validate.js";
import "./ScamScanner.css";

// Direct backend URLs include /api here. The local Vite proxy adds /api for
// its own prefix, matching the route paths used by Financial Insights.
const API = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : "/local-rekha-api";
const ENABLED = import.meta.env.VITE_REKHA_V2_ENABLED === "true" && import.meta.env.VITE_REKHA_V2_MULTIMODAL_SCANNER === "true";
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_TEXT = 24_000;

const COPY = {
  en: {
    title: "Scam Scanner", subtitle: "Review a message, document, QR payload or link before you act.",
    disabled: "Scanner is off. Enable REKHA_V2_ENABLED and REKHA_V2_MULTIMODAL_SCANNER in the local backend and Vite environment.",
    modeMessage: "Message / email", modeScreenshot: "Screenshot", modeInvoice: "PDF / invoice", modeQr: "QR image", modeUrl: "URL",
    messageLabel: "Paste the communication or payment instructions", messageHint: "Paste only content you want checked. REKHA will not open links or contact anyone.",
    fileLabel: "Choose an image or PDF", qrLabel: "Choose a QR image", choose: "Choose file", analyze: "Analyze submitted content", analyzing: "Checking locally…",
    extract: "Extract text", extracted: "Extracted text (review and correct before analysis)", urlLabel: "Suspicious URL", urlHint: "REKHA parses URL structure only; it does not visit the site.",
    result: "Review observations", what: "What was observed", why: "Why it matters", evidence: "Supporting excerpt", source: "Source", uncertain: "Uncertainty", action: "Suggested next step",
    entities: "Entities mentioned (unverified)", amount: "Amounts", upi: "UPI IDs", phones: "Phone numbers", emails: "Emails", urls: "URLs", orgs: "Organization names",
    noSignals: "No configured indicator matched. This is not a safety guarantee.", noFile: "No text was extracted. Try a clearer image or enter the text yourself.",
    save: "Save these indicator codes", consent: "I consent to save only the scan type, indicator codes and scan time to my REKHA account. The submitted text, files and excerpts will not be saved.",
    saveButton: "Save evidence", saved: "Saved as unverified scan evidence.", history: "Saved scan evidence", delete: "Delete", use: "Use in payment check", useUnstored: "Use text in payment check",
    signIn: "Sign in to your local REKHA account to save evidence", username: "REKHA username", password: "REKHA password", login: "Sign in", loginNote: "Do not enter bank credentials, PINs or OTPs.",
    loading: "Processing locally in this browser. Uploaded source content is not sent to the REKHA server until you submit extracted text for rule analysis.",
    pdfLimit: "File must be PNG, JPEG, WebP or PDF and no larger than 8 MB. PDF processing is limited to 10 pages.",
    qrWarning: "Decoding shows the encoded payload. It does not verify who owns the destination and does not start a payment.", audio: "Audio transcription is unavailable in this build.", invoiceCompare: "Compare extracted invoice details with the payment you intend to make", proposedAmount: "Proposed payment amount (₹)", proposedPayee: "Proposed recipient UPI ID", mismatch: "The entered payment differs from the document text. Recheck both values; this alone does not prove fraud.", match: "No difference was found in the fields compared. Verify the merchant independently.", compareMissing: "The document did not provide a comparable amount or recipient. Review the original invoice manually.",
  },
  hi: {
    title: "स्कैम स्कैनर", subtitle: "कार्रवाई से पहले संदेश, दस्तावेज़, QR पेलोड या लिंक जांचें।",
    disabled: "स्कैनर बंद है। स्थानीय backend और Vite environment में REKHA_V2_ENABLED और REKHA_V2_MULTIMODAL_SCANNER चालू करें।",
    modeMessage: "संदेश / ईमेल", modeScreenshot: "स्क्रीनशॉट", modeInvoice: "PDF / बिल", modeQr: "QR चित्र", modeUrl: "URL",
    messageLabel: "संदेश या भुगतान निर्देश पेस्ट करें", messageHint: "जांचने के लिए सामग्री पेस्ट करें। REKHA लिंक नहीं खोलेगा और किसी से संपर्क नहीं करेगा।",
    fileLabel: "चित्र या PDF चुनें", qrLabel: "QR चित्र चुनें", choose: "फ़ाइल चुनें", analyze: "सामग्री जांचें", analyzing: "स्थानीय रूप से जांच…",
    extract: "टेक्स्ट निकालें", extracted: "निकला हुआ टेक्स्ट (जांचें और सुधारें)", urlLabel: "संदिग्ध URL", urlHint: "REKHA केवल URL संरचना पढ़ता है; साइट नहीं खोलता।",
    result: "जांच के संकेत", what: "क्या दिखा", why: "यह क्यों मायने रखता है", evidence: "सहायक अंश", source: "स्रोत", uncertain: "अनिश्चितता", action: "अगला सुझाया कदम",
    entities: "उल्लेखित जानकारी (अपुष्ट)", amount: "रकम", upi: "UPI ID", phones: "फ़ोन नंबर", emails: "ईमेल", urls: "URL", orgs: "संस्था के नाम",
    noSignals: "कोई तय संकेत नहीं मिला। इसका अर्थ सुरक्षा की गारंटी नहीं है।", noFile: "टेक्स्ट नहीं निकला। साफ़ चित्र आज़माएं या टेक्स्ट खुद दर्ज करें।",
    save: "ये संकेत सहेजें", consent: "मैं केवल स्कैन प्रकार, संकेत कोड और स्कैन समय अपने REKHA खाते में सहेजने की सहमति देता/देती हूं। संदेश, फ़ाइल और अंश नहीं सहेजे जाएंगे।",
    saveButton: "साक्ष्य सहेजें", saved: "अपुष्ट स्कैन संकेत के रूप में सहेजा।", history: "सहेजे स्कैन संकेत", delete: "हटाएं", use: "पेमेंट जांच में इस्तेमाल करें", useUnstored: "टेक्स्ट पेमेंट जांच में इस्तेमाल करें",
    signIn: "साक्ष्य सहेजने के लिए स्थानीय REKHA खाते में साइन इन करें", username: "REKHA उपयोगकर्ता नाम", password: "REKHA पासवर्ड", login: "साइन इन", loginNote: "बैंक पासवर्ड, PIN या OTP न डालें।",
    loading: "इस ब्राउज़र में स्थानीय प्रोसेसिंग हो रही है। निकला टेक्स्ट नियम-जांच के लिए भेजने पर ही REKHA सर्वर तक जाता है।",
    pdfLimit: "PNG, JPEG, WebP या PDF चुनें; अधिकतम 8 MB। PDF की सीमा 10 पेज है।",
    qrWarning: "डिकोड किया गया पेलोड दिखता है। इससे मालिक की पुष्टि नहीं होती और पेमेंट शुरू नहीं होता।", audio: "इस बिल्ड में ऑडियो ट्रांसक्रिप्शन उपलब्ध नहीं है।", invoiceCompare: "निकले बिल विवरण की प्रस्तावित पेमेंट से तुलना करें", proposedAmount: "प्रस्तावित पेमेंट राशि (₹)", proposedPayee: "प्रस्तावित प्राप्तकर्ता UPI ID", mismatch: "दर्ज पेमेंट दस्तावेज़ के टेक्स्ट से अलग है। दोनों मान जांचें; यह अपने आप धोखाधड़ी साबित नहीं करता।", match: "तुलना किए गए मानों में अंतर नहीं मिला। व्यापारी की स्वतंत्र पुष्टि करें।", compareMissing: "दस्तावेज़ में तुलना योग्य रकम या प्राप्तकर्ता नहीं मिला। मूल बिल खुद जांचें।",
  },
};

function errorText(response, body) {
  return body?.detail || (response.status === 401 ? "Sign in again with your local REKHA account." : `Scanner request failed (${response.status}).`);
}

async function api(path, { method = "GET", body, token } = {}) {
  const response = await fetch(API + path, { method, cache: "no-store", headers: {
    ...(body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(errorText(response, data));
  return data;
}

async function ocr(input, progress) {
  const { default: Tesseract } = await import("tesseract.js");
  const worker = await Tesseract.createWorker("eng+hin", 1, {
    logger: message => { if (message.status === "recognizing text") progress(`${Math.round((message.progress || 0) * 100)}%`); },
  });
  let timeout;
  try {
    const { data } = await Promise.race([
      worker.recognize(input),
      new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error("OCR exceeded the 90-second limit.")), 90_000); }),
    ]);
    return { text: String(data?.text || "").trim(), confidence: Number.isFinite(data?.confidence) ? data.confidence : null };
  } finally { clearTimeout(timeout); await worker.terminate(); }
}

async function pdfText(file, progress) {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: false });
  const doc = await task.promise;
  if (doc.numPages > 10) { await doc.destroy(); throw new Error("PDF exceeds the 10-page local processing limit."); }
  const parts = [];
  const missingPages = [];
  let reliability = "pdf_text";
  let confidence = null;
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      progress(`Reading PDF page ${i} of ${doc.numPages}`);
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let text = content.items.map(item => item.str || "").join(" ").trim();
      if (!text && i <= 5) {
        const viewport = page.getViewport({ scale: 1 });
        const scale = Math.min(1.6, 1800 / Math.max(viewport.width, viewport.height));
        const canvas = document.createElement("canvas");
        const scaled = page.getViewport({ scale: Math.max(0.5, scale) });
        canvas.width = Math.ceil(scaled.width); canvas.height = Math.ceil(scaled.height);
        await page.render({ canvasContext: canvas.getContext("2d", { willReadFrequently: true }), viewport: scaled }).promise;
        const result = await ocr(canvas, value => progress(`OCR page ${i}: ${value}%`));
        text = result.text;
        confidence = result.confidence;
        reliability = "browser_ocr";
      }
      if (!text) missingPages.push(i);
      if (text) parts.push(text);
      if (parts.join("\n").length > MAX_TEXT) throw new Error("Extracted text exceeds the 24,000-character limit.");
    }
  } finally { await doc.destroy(); }
  return { text: parts.join("\n\n").trim(), extraction: missingPages.length ? "pdf_text_partial" : reliability, confidence, missingPages };
}

async function imageText(file, progress) {
  if (file.size > MAX_FILE_BYTES) throw new Error("File is larger than 8 MB.");
  if (!new Set(["image/png", "image/jpeg", "image/webp"]).has(file.type)) throw new Error("Choose a PNG, JPEG or WebP image.");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 24_000_000) throw new Error("Image dimensions exceed the safe local processing limit.");
    const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Browser image processing is unavailable.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    progress("Reading image text…");
    return { ...(await ocr(canvas, progress)), extraction: "browser_ocr" };
  } finally { bitmap.close(); }
}

async function qrFile(file) {
  if (file.size > MAX_FILE_BYTES || !new Set(["image/png", "image/jpeg", "image/webp"]).has(file.type)) throw new Error("Choose a PNG, JPEG or WebP QR image no larger than 8 MB.");
  const bitmap = await createImageBitmap(file);
  try { if (bitmap.width * bitmap.height > 24_000_000) throw new Error("QR image dimensions exceed the safe local processing limit."); }
  finally { bitmap.close(); }
  const { Html5Qrcode } = await import("html5-qrcode");
  const scanner = new Html5Qrcode("rekha-qr-file-reader", false);
  try { return await scanner.scanFile(file, true); }
  finally { scanner.clear(); }
}

function EntityList({ title, values }) {
  if (!values?.length) return null;
  return <div className="ss-entity"><b>{title}</b><span>{values.join(" · ")}</span></div>;
}

export default function ScamScanner() {
  const [lang, setLang] = useState(() => localStorage.getItem("rekha_language") === "hi" ? "hi" : "en");
  useEffect(() => {
    const onLanguage = (event) => setLang(event.detail === "hi" ? "hi" : "en");
    window.addEventListener("rekha:language", onLanguage);
    return () => window.removeEventListener("rekha:language", onLanguage);
  }, []);
  const c = COPY[lang];
  const [mode, setMode] = useState("message");
  const [input, setInput] = useState("");
  const [extraction, setExtraction] = useState("user_provided_text");
  const [confidence, setConfidence] = useState(null);
  const [qualityNote, setQualityNote] = useState("");
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState(null);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState(() => localStorage.getItem("rekha_token") || "");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [saved, setSaved] = useState(null);
  const [history, setHistory] = useState([]);
  const [notice, setNotice] = useState("");
  const [proposedAmount, setProposedAmount] = useState("");
  const [proposedPayee, setProposedPayee] = useState("");
  const charsLeft = useMemo(() => MAX_TEXT - input.length, [input]);

  async function refreshEvidence(currentToken = token) {
    if (!currentToken || !ENABLED) { setHistory([]); return; }
    try { setHistory(await api("/scam-evidence", { token: currentToken })); }
    catch (problem) {
      if (/401/.test(problem.message)) { localStorage.removeItem("rekha_token"); setToken(""); }
      else setError(problem.message);
    }
  }
  useEffect(() => { refreshEvidence(); }, [token]);

  function changeMode(next) { setMode(next); setInput(""); setResult(null); setError(""); setFileName(""); setConfidence(null); setQualityNote(""); setConsent(false); setSaved(null); setProposedAmount(""); setProposedPayee(""); }

  async function chooseFile(file) {
    if (!file) return;
    setBusy(true); setProgress("Preparing file…"); setError(""); setResult(null); setConfidence(null); setQualityNote(""); setSaved(null);
    try {
      const validation = validateScannerFile(file, mode);
      if (!validation.ok) throw new Error(validation.error);
      setFileName(file.name);
      if (mode === "qr") {
        const payload = await qrFile(file);
        setInput(payload); setExtraction("qr_payload"); setProgress("");
      } else if (validation.kind === "pdf") {
        const signature = new Uint8Array(await file.slice(0, 5).arrayBuffer());
        if (new TextDecoder().decode(signature) !== "%PDF-") throw new Error("File does not contain a valid PDF signature.");
        const extracted = await pdfText(file, setProgress);
        setInput(extracted.text); setExtraction(extracted.extraction); setConfidence(extracted.confidence);
        setQualityNote(extracted.missingPages.length ? `Text could not be extracted from PDF page(s): ${extracted.missingPages.join(", ")}. Review the original document; these pages are not included.` : "");
        if (!extracted.text) setError(c.noFile);
      } else {
        const extracted = await imageText(file, setProgress);
        setInput(extracted.text); setExtraction(extracted.extraction); setConfidence(extracted.confidence); setQualityNote("");
        if (!extracted.text) setError(c.noFile);
      }
    } catch (problem) { setError(problem.message || "Could not process this file."); }
    finally { setBusy(false); setProgress(""); }
  }

  async function analyze(event) {
    event?.preventDefault();
    const content = input.trim();
    if (!content) { setError("Enter or extract some text first."); return; }
    if (content.length > MAX_TEXT) { setError("Content exceeds 24,000 characters."); return; }
    setBusy(true); setError(""); setNotice(""); setSaved(null);
    try {
      const data = await api("/scam-scan", { method: "POST", body: { input_type: mode, content,
        extraction: mode === "url" ? "url_input" : extraction } });
      setResult(data); setInput(data.extracted_content); setConsent(false);
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  async function login(event) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const data = await api("/auth/login", { method: "POST", body: { username, password } });
      if (!data.access_token || !["payer", "admin"].includes(data.role)) throw new Error("Sign in with a local payer account.");
      localStorage.setItem("rekha_token", data.access_token); setToken(data.access_token); setPassword("");
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  async function saveEvidence() {
    if (!result || !result.observations.length || !consent || !token) return;
    setBusy(true); setError("");
    try {
      const savedRecord = await api("/scam-evidence", { method: "POST", token, body: {
        scan_id: crypto.randomUUID(), input_type: mode,
        indicator_codes: result.observations.map(item => item.code), consent: true,
      } });
      setSaved(savedRecord); setNotice(c.saved); await refreshEvidence();
    } catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  async function removeEvidence(id) {
    setBusy(true); setError("");
    try { await api(`/scam-evidence/${encodeURIComponent(id)}`, { method: "DELETE", token }); await refreshEvidence(); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }

  const modes = [
    ["message", MessageSquareText, c.modeMessage], ["screenshot", ImagePlus, c.modeScreenshot],
    ["invoice", FileSearch, c.modeInvoice], ["qr", QrCode, c.modeQr], ["url", Link2, c.modeUrl],
  ];
  const invoiceComparison = compareInvoiceDetails(result?.entities?.amount_mentions, result?.entities?.upi_identifiers, proposedAmount, proposedPayee);

  if (!ENABLED) return <SidebarLayout title={c.title} subtitle={c.subtitle} lang={lang}>
    <section className="ss-page"><div className="ss-header"><h1>{c.title}</h1><button type="button" onClick={() => setLang(lang === "en" ? "hi" : "en")}>English / हिन्दी</button></div><p className="ss-disabled" role="status">{c.disabled}</p></section>
  </SidebarLayout>;

  return <SidebarLayout title={c.title} subtitle={c.subtitle} lang={lang}>
    <main className="ss-page">
      <header className="ss-header"><div><p className="ss-kicker">LOCAL CONTENT REVIEW</p><h1>{c.title}</h1><p>{c.subtitle}</p></div><button type="button" onClick={() => setLang(lang === "en" ? "hi" : "en")}>English / हिन्दी</button></header>
      <div className="ss-privacy" role="note"><ShieldAlert aria-hidden="true" /><span>{c.loading} {c.audio}</span></div>
      <p><Link to="/recovery">Concerned about a payment or communication? Open the recovery centre for 1930 and official reporting guidance.</Link></p>
      <nav className="ss-tabs" aria-label="Scanner input type">{modes.map(([key, Icon, label]) => <button type="button" key={key} aria-pressed={mode === key} onClick={() => changeMode(key)}><Icon aria-hidden="true" />{label}</button>)}</nav>
      <section className="ss-panel">
        <form onSubmit={analyze}>
          {mode === "url" ? <label className="ss-field"><span>{c.urlLabel}</span><input type="text" inputMode="url" value={input} onChange={event => { setInput(event.target.value); setResult(null); }} placeholder="https://example.com/payment" maxLength={2048} /><small>{c.urlHint}</small></label> :
            mode === "message" ? <label className="ss-field"><span>{c.messageLabel}</span><textarea rows={8} value={input} onChange={event => { setInput(event.target.value); setResult(null); }} maxLength={MAX_TEXT} placeholder={c.messageHint} /><small>{charsLeft.toLocaleString()} characters remaining</small></label> :
            <div className="ss-field"><span>{mode === "qr" ? c.qrLabel : c.fileLabel}</span><label className="ss-upload" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); chooseFile(event.dataTransfer.files?.[0]); }}><Upload aria-hidden="true" />{c.choose}<input type="file" accept={mode === "qr" ? "image/png,image/jpeg,image/webp" : "image/png,image/jpeg,image/webp,application/pdf,.pdf"} onChange={event => { chooseFile(event.target.files?.[0]); event.target.value = ""; }} disabled={busy} /></label><small>{c.pdfLimit} · Drag a file here</small>{fileName && <small>{fileName}</small>}{mode === "qr" && <p className="ss-amber">{c.qrWarning}</p>}{input && <label className="ss-field"><span>{c.extracted}</span><textarea rows={8} value={input} maxLength={MAX_TEXT} onChange={event => { setInput(event.target.value); setResult(null); }} /></label>}</div>}
          {qualityNote && <p className="ss-error" role="note">{qualityNote}</p>}{confidence !== null && <p className="ss-muted">Browser OCR confidence estimate: {confidence.toFixed(0)}% (not a guarantee text is correct).</p>}
          {progress && <p className="ss-progress" role="status"><LoaderCircle className="ss-spin" />{progress}</p>}
          <div id="rekha-qr-file-reader" className="ss-hidden-reader" aria-hidden="true" />
          <button className="ss-primary" type="submit" disabled={busy || !input.trim()}>{busy ? c.analyzing : c.analyze}</button>
        </form>
        {error && <p className="ss-error" role="alert">{error}</p>}{notice && <p className="ss-success" role="status">{notice}</p>}
      </section>

      {result && <section className="ss-panel" aria-live="polite"><div className="ss-section-head"><h2>{c.result}</h2><span>{new Date(result.processed_at).toLocaleString()}</span></div>
        {result.observations.length ? result.observations.map((item, index) => <article className={item.code === "CREDENTIAL_REQUEST" || item.code === "COERCION_OR_THREAT" ? "ss-observation ss-red" : "ss-observation ss-amber"} key={`${item.code}-${index}`}>
          <h3>{item.code.replaceAll("_", " ")}</h3><p><b>{c.what}:</b> {item.what}</p><p><b>{c.evidence}:</b> <q>{item.excerpt}</q></p><p><b>{c.source}:</b> {item.source}</p><p><b>{c.uncertain}:</b> {item.uncertainty}</p><p><b>{c.action}:</b> {item.action}</p>
        </article>) : <p className="ss-muted">{c.noSignals}</p>}
        {result.url_analysis?.length > 0 && <div className="ss-subpanel"><h3>URL structure (no network request)</h3>{result.url_analysis.map((item, i) => <pre key={i}>{JSON.stringify(item, null, 2)}</pre>)}</div>}
        {mode === "qr" && result.qr_payload && <div className="ss-subpanel"><h3>Decoded QR payload (unverified)</h3><pre>{JSON.stringify(result.qr_payload, null, 2)}</pre></div>}
        <div className="ss-entities"><h3>{c.entities}</h3><EntityList title={c.amount} values={result.entities.amount_mentions} /><EntityList title={c.upi} values={result.entities.upi_identifiers} /><EntityList title={c.phones} values={result.entities.phone_numbers} /><EntityList title={c.emails} values={result.entities.email_addresses} /><EntityList title={c.urls} values={result.entities.urls} /><EntityList title={c.orgs} values={result.entities.organization_mentions} /><EntityList title="Invoice numbers" values={result.entities.invoice_numbers} /><EntityList title="Payment references" values={result.entities.payment_references} /><EntityList title="Date mentions" values={result.entities.date_mentions} /></div>
        {mode === "invoice" && <div className="ss-subpanel"><h3>{c.invoiceCompare}</h3><div className="ss-compare"><label>{c.proposedAmount}<input inputMode="decimal" value={proposedAmount} onChange={event => setProposedAmount(event.target.value)} /></label><label>{c.proposedPayee}<input value={proposedPayee} onChange={event => setProposedPayee(event.target.value)} /></label></div>{(proposedAmount || proposedPayee) && <p className={invoiceComparison.mismatch ? "ss-red" : "ss-amber"}>{!invoiceComparison.comparable ? c.compareMissing : invoiceComparison.mismatch ? c.mismatch : c.match}</p>}</div>}
        <div className="ss-actions"><Link className="ss-primary" to="/check" state={{ scannerContent: input.slice(0, 2000), scanEvidenceIds: saved ? [saved.scan_id] : [], scannerAmount: proposedAmount, scannerPayee: proposedPayee, scannerInvoicePayee: result.entities.upi_identifiers[0] || "" }}>{saved ? c.use : c.useUnstored}</Link>{result.observations.length > 0 && !saved && <label className="ss-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />{c.consent}</label>}{result.observations.length > 0 && !token && <p>{c.signIn}</p>}{result.observations.length > 0 && !token && <form className="ss-login" onSubmit={login}><label>{c.username}<input value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" /></label><label>{c.password}<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" /></label><small>{c.loginNote}</small><button className="ss-secondary" disabled={busy}>{c.login}</button></form>}{result.observations.length > 0 && token && !saved && <button className="ss-secondary" type="button" disabled={!consent || busy} onClick={saveEvidence}>{c.saveButton}</button>}</div>
      </section>}

      {!!history.length && <section className="ss-panel"><h2>{c.history}</h2><ul className="ss-history">{history.map(item => <li key={item.scan_id}><div><b>{item.input_type}</b><span>{item.indicator_codes.join(" · ")} · {new Date(item.created_at).toLocaleString()} · unverified</span></div><button type="button" disabled={busy} onClick={() => removeEvidence(item.scan_id)}><Trash2 aria-hidden="true" />{c.delete}</button></li>)}</ul></section>}
    </main>
  </SidebarLayout>;
}
