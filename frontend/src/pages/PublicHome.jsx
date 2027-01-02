import { useState } from "react";
import { Link } from "react-router-dom";

const FONTS = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;700&display=swap";

const CSS = `
.a{animation-duration:11s;animation-iteration-count:infinite;animation-timing-function:ease-out}
.paused .a{animation-play-state:paused}
.call{animation-name:rk-call}.n1{animation-name:rk-n1}.n2{animation-name:rk-n2}.n3{animation-name:rk-n3}.n4{animation-name:rk-n4}
.s0{animation-name:rk-s0}.s1{animation-name:rk-s1}.s2{animation-name:rk-s2}.s3{animation-name:rk-s3}.s4{animation-name:rk-s4}
.bar{transform-origin:left;animation-name:rk-bar}.sheet{animation-name:rk-sheet}.draw{stroke-dasharray:1;animation-name:rk-draw}
.verdict{animation-name:rk-verdict}.flash{animation-name:rk-flash}
@keyframes rk-call{0%{opacity:0;transform:translateY(-30px)}6%,100%{opacity:1;transform:none}}
@keyframes rk-n1{0%,10%{opacity:.3}14%,100%{opacity:1}}
@keyframes rk-n2{0%,21%{opacity:.3}25%,100%{opacity:1}}
@keyframes rk-n3{0%,32%{opacity:.3}36%,100%{opacity:1}}
@keyframes rk-n4{0%,43%{opacity:.3}47%,100%{opacity:1}}
@keyframes rk-s0{0%,11%{opacity:1}12%,100%{opacity:0}}
@keyframes rk-s1{0%,11%{opacity:0}12%,22%{opacity:1}23%,100%{opacity:0}}
@keyframes rk-s2{0%,22%{opacity:0}23%,33%{opacity:1}34%,100%{opacity:0}}
@keyframes rk-s3{0%,33%{opacity:0}34%,44%{opacity:1}45%,100%{opacity:0}}
@keyframes rk-s4{0%,44%{opacity:0}45%,100%{opacity:1}}
@keyframes rk-bar{0%,10%{transform:scaleX(0)}14%,21%{transform:scaleX(.12)}25%,32%{transform:scaleX(.29)}36%,43%{transform:scaleX(.65)}47%,100%{transform:scaleX(1)}}
@keyframes rk-sheet{0%,50%{opacity:0;transform:translateY(40px)}58%,100%{opacity:1;transform:none}}
@keyframes rk-draw{0%,62%{stroke-dashoffset:1;opacity:0}63%{opacity:1}72%,100%{stroke-dashoffset:0;opacity:1}}
@keyframes rk-verdict{0%,70%{opacity:0;transform:scale(1.15)}76%,100%{opacity:1;transform:none}}
@keyframes rk-flash{0%,68%{opacity:0}73%{opacity:.9}84%,100%{opacity:.45}}
@media (prefers-reduced-motion: reduce){.a{animation:none}}
`;

export default function PublicHome() {
  const [paused, setPaused] = useState(false);
  const [lang, setLang] = useState("en");
  const [sosOpen, setSosOpen] = useState(false);
  const hi = lang === "hi";
  return (
    <>
      <link rel="stylesheet" href={FONTS} />
      <style>{CSS}</style>
      <div className={paused ? "rk paused" : "rk"} style={{ background: "#F8FAFC", color: "#0F172A", fontFamily: "Inter, sans-serif", overflow: "hidden" }}>

<div style={{ background: "#F8FAFC", color: "#0F172A", borderBottom: "1px solid #E2E8F0" }}>
  <div style={{ maxWidth: "1160px", margin: "0 auto", padding: "0 24px" }}>
    <header style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "16px", padding: "20px 0" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
        <img src="/rekha-logo-ui.png" alt="REKHA" style={{ width: "42px", height: "42px", objectFit: "contain" }} />
        <div>
          <div style={{ font: "700 22px 'Space Grotesk', sans-serif", letterSpacing: "0.04em", lineHeight: 1.1, color: "#0F172A" }}>REKHA</div>
          <div style={{ fontSize: "12px", color: "#475569" }}>{hi ? "आपके पैसों के लिए लक्ष्मण रेखा" : "Lakshman Rekha for your money"}</div>
        </div>
      </div>
      <nav style={{ display: "flex", flexWrap: "wrap", gap: "18px", alignItems: "center", fontSize: "13px", fontWeight: 600 }}>
        <Link to="/home" style={{ color: "#0F172A", textDecoration: "none" }}>{hi ? "मेरा डैशबोर्ड" : "My Dashboard"}</Link>
        {import.meta.env.VITE_REKHA_V2_ENABLED === "true" && import.meta.env.VITE_REKHA_V2_STATEMENT_IMPORT === "true" &&
          <Link to="/statements" style={{ color: "#0F172A", textDecoration: "none" }}>{hi ? "मेरी वित्तीय प्रोफ़ाइल" : "My Financial Profile"}</Link>}
        <Link to="/check" style={{ color: "#0F172A", textDecoration: "none" }}>{hi ? "पेमेंट जांच" : "Payment Check"}</Link>
        <Link to="/demo" style={{ color: "#0F172A", textDecoration: "none" }}>{hi ? "डेमो केंद्र" : "Demo Centre"}</Link>
        <Link to="/checkout" style={{ color: "#0F172A", textDecoration: "none" }}>{hi ? "मर्चेंट चेकआउट" : "Merchant Checkout"}</Link>
        <Link to="/intelligence" style={{ color: "#0F172A", textDecoration: "none" }}>{hi ? "इंटेलिजेंस लैब" : "Intelligence Lab"}</Link>
        <Link to="/cases" style={{ color: "#0F172A", textDecoration: "none" }}>{hi ? "जांच कतार" : "Investigation Queue"}</Link>
        <Link to="/recovery" style={{ color: "#B91C1C", textDecoration: "none" }}>{hi ? "धोखाधड़ी के बाद सहायता" : "Fraud recovery help"}</Link>
      </nav>
      <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={() => setSosOpen(true)} style={{ minHeight: "38px", padding: "0 14px", borderRadius: "999px", border: "none", background: "#B91C1C", color: "#FFFFFF", font: "700 13px Inter, sans-serif", cursor: "pointer" }}>{hi ? "आपातकालीन (1930)" : "Emergency (1930)"}</button>
        <button type="button" onClick={() => setLang((l) => (l === "en" ? "hi" : "en"))} style={{ minHeight: "38px", padding: "0 14px", borderRadius: "999px", border: "1px solid #CBD5E1", background: "#FFFFFF", color: "#0F172A", font: "600 13px Inter, sans-serif", cursor: "pointer" }}>{hi ? "English" : "हिन्दी"}</button>
        <button type="button" onClick={() => setPaused((p) => !p)} style={{ minHeight: "38px", minWidth: "120px", borderRadius: "999px", border: "1px solid #CBD5E1", background: "#FFFFFF", color: "#0F172A", font: "600 13px Inter, sans-serif", cursor: "pointer" }}>{paused ? (hi ? "चलाएं" : "Play") : (hi ? "रोकें" : "Pause motion")}</button>
      </div>
    </header>

    <main style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "48px", padding: "24px 0 32px" }}>
      <section style={{ flex: "1 1 320px", minWidth: "0", display: "flex", flexDirection: "column", gap: "24px" }}>
        <h1 style={{ margin: "0", font: "700 clamp(44px, 6.4vw, 80px)/1.02 'Space Grotesk', sans-serif", letterSpacing: "-0.03em" }}>
          {hi ? (
            <>अंतिम भुगतान से <span style={{ color: "#FF5A5A" }}>पहले</span> एक रेखा।</>
          ) : (
            <>Draw the line <span style={{ color: "#FF5A5A" }}>before</span> the money leaves.</>
          )}
        </h1>
        <p style={{ margin: "0", fontSize: "19px", lineHeight: "1.6", color: "#475569", maxWidth: "29em" }}>
          {hi
            ? "REKHA पिछले 72 घंटों के दबाव के संकेतों को जोड़ती है और हिंदी या अंग्रेज़ी में बताती है कि आपको क्यों रुकना चाहिए।"
            : "REKHA connects coercion signals across 72 hours and explains in English or Hindi why you should stop."}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
          <Link to="/demo" style={{ padding: "15px 28px", borderRadius: "12px", background: "#1D4ED8", color: "#ffffff", fontWeight: "600", textDecoration: "none" }}>{hi ? "डेमो देखें" : "Watch Demo"}</Link>
          <Link to="/lakshman" style={{ padding: "14px 28px", borderRadius: "12px", border: "1px solid #155E4F", background: "#155E4F", color: "#FFFFFF", fontWeight: "600", textDecoration: "none" }}>{hi ? "लक्ष्मण बैंक नेटबैंकिंग खोलें" : "Open Lakshman Bank netbanking"}</Link>
          <Link to="/check" style={{ padding: "14px 28px", borderRadius: "12px", border: "1px solid #CBD5E1", background: "#FFFFFF", color: "#0F172A", fontWeight: "600", textDecoration: "none" }}>{hi ? "पेमेंट जांचें" : "Check a Payment"}</Link>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "10px" }}>
          <Link to="/check" style={{ padding: "10px 12px", borderRadius: "10px", background: "#FFFFFF", border: "1px solid #E2E8F0", color: "#0F172A", textDecoration: "none", fontSize: "12px" }}>
            <div style={{ fontWeight: 700, color: "#1D4ED8" }}>{hi ? "1. पेमेंट जांचें" : "1. Check Payment"}</div>
            <div style={{ color: "#475569", marginTop: "2px" }}>{hi ? "UPI / QR / कलेक्ट" : "UPI, QR or Collect"}</div>
          </Link>
          <Link to="/demo" style={{ padding: "10px 12px", borderRadius: "10px", background: "#FFFFFF", border: "1px solid #E2E8F0", color: "#0F172A", textDecoration: "none", fontSize: "12px" }}>
            <div style={{ fontWeight: 700, color: "#1D4ED8" }}>{hi ? "2. डेमो देखें" : "2. Watch Demo"}</div>
            <div style={{ color: "#475569", marginTop: "2px" }}>{hi ? "डिजिटल अरेस्ट रोकें" : "See scam stopped"}</div>
          </Link>
          <Link to="/checkout" style={{ padding: "10px 12px", borderRadius: "10px", background: "#FFFFFF", border: "1px solid #E2E8F0", color: "#0F172A", textDecoration: "none", fontSize: "12px" }}>
            <div style={{ fontWeight: 700, color: "#1D4ED8" }}>{hi ? "3. मर्चेंट चेकआउट" : "3. Merchant API"}</div>
            <div style={{ color: "#475569", marginTop: "2px" }}>{hi ? "Allow / Warn / Hold" : "Allow / Warn / Hold"}</div>
          </Link>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "20px", borderRadius: "16px", border: "1px solid #E2E8F0", background: "#FFFFFF" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
            <span style={{ fontSize: "13px", color: "#94A3B8" }}>Risk score (simulated example)</span>
            <span style={{ display: "grid", font: "700 36px 'Space Grotesk', sans-serif", textAlign: "right" }}>
              <span className="a s0" style={{ gridArea: "1 / 1", opacity: "0" }}>0</span>
              <span className="a s1" style={{ gridArea: "1 / 1", opacity: "0" }}>10</span>
              <span className="a s2" style={{ gridArea: "1 / 1", opacity: "0" }}>25</span>
              <span className="a s3" style={{ gridArea: "1 / 1", opacity: "0" }}>55</span>
              <span className="a s4" style={{ gridArea: "1 / 1", color: "#FF5A5A" }}>85</span>
            </span>
          </div>
          <div style={{ height: "10px", borderRadius: "5px", background: "#1E293B", overflow: "hidden" }}><div className="a bar" style={{ width: "85%", height: "10px", background: "#FF5A5A" }}></div></div>
        </div>
      </section>

      <section aria-label="Simulated example: a scam caller pushes a payment and REKHA says do not pay yet" style={{ flex: "1 1 320px", minWidth: "0", display: "flex", justifyContent: "center" }}>
        <div style={{ position: "relative", width: "100%", maxWidth: "340px" }}>
          <div className="a flash" style={{ position: "absolute", inset: "-30px", borderRadius: "80px", background: "#FF3B3B", filter: "blur(70px)", opacity: "0.45" }}></div>
          <div style={{ position: "relative", boxSizing: "border-box", height: "610px", borderRadius: "44px", border: "8px solid #1E293B", background: "#F8FAFC", color: "#0F172A", padding: "22px 18px", display: "flex", flexDirection: "column", gap: "14px" }}>
            <div className="a call" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 14px", borderRadius: "16px", background: "#0F172A", color: "#F8FAFC" }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FF8A8A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"></path></svg>
              <div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontWeight: "600", fontSize: "14px" }}>"CBI officer" · on call</span><span style={{ fontSize: "12px", color: "#CBD5E1" }}>"Kisi ko mat batana"</span></div>
            </div>
            <div className="a sheet" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", padding: "26px 12px", borderRadius: "20px", background: "#ffffff", border: "1px solid #E2E8F0" }}>
              <span style={{ fontSize: "13px", color: "#475569" }}>Paying to cbi.verify@okaxis</span>
              <span style={{ font: "700 46px 'Space Grotesk', sans-serif" }}>₹85,000</span>
              <span style={{ fontSize: "12px", color: "#475569" }}>New payee</span>
            </div>
            <div style={{ height: "40px" }}></div>
            <div className="a verdict" style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "20px", borderRadius: "20px", background: "#B91C1C", color: "#ffffff" }}>
              <span style={{ font: "700 34px 'Space Grotesk', sans-serif" }}>Don't pay yet</span>
              <span style={{ fontSize: "14px", lineHeight: "1.5" }}>FD tooti, naya payee, limit badhi, safety rule band.</span>
              <span style={{ fontSize: "14px", fontWeight: "600" }}>Phone kaatiye. 1930 par call kijiye.</span>
            </div>
          </div>
          <svg viewBox="0 0 420 60" aria-hidden="true" style={{ position: "absolute", left: "-40px", top: "268px", width: "calc(100% + 80px)", height: "60px", overflow: "visible", filter: "drop-shadow(0 0 10px #FF3B3B)" }}><path className="a draw" pathLength="1" d="M4 34 C 60 18, 100 46, 160 30 S 260 20, 310 34 S 380 40, 416 24" fill="none" stroke="#FF3B3B" strokeWidth="7" strokeLinecap="round"></path></svg>
        </div>
      </section>
    </main>

    <ol style={{ listStyle: "none", margin: "0", padding: "0 0 48px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))", gap: "16px" }}>
      <li className="a n1" style={{ borderTop: "3px solid #B91C1C", paddingTop: "14px", display: "flex", flexDirection: "column", gap: "4px" }}><span style={{ fontSize: "13px", color: "#475569" }}>{hi ? "48 घंटे पहले" : "48h ago"}</span><span style={{ fontWeight: "600", fontSize: "18px" }}>{hi ? "FD तोड़ी गई" : "FD broken"}</span></li>
      <li className="a n2" style={{ borderTop: "3px solid #B91C1C", paddingTop: "14px", display: "flex", flexDirection: "column", gap: "4px" }}><span style={{ fontSize: "13px", color: "#475569" }}>{hi ? "24 घंटे पहले" : "24h ago"}</span><span style={{ fontWeight: "600", fontSize: "18px" }}>{hi ? "नया प्राप्तकर्ता जुड़ा" : "New payee added"}</span></li>
      <li className="a n3" style={{ borderTop: "3px solid #B91C1C", paddingTop: "14px", display: "flex", flexDirection: "column", gap: "4px" }}><span style={{ fontSize: "13px", color: "#475569" }}>{hi ? "12 घंटे पहले" : "12h ago"}</span><span style={{ fontWeight: "600", fontSize: "18px" }}>{hi ? "सीमा बढ़ाई गई" : "Limit raised"}</span></li>
      <li className="a n4" style={{ borderTop: "3px solid #B91C1C", paddingTop: "14px", display: "flex", flexDirection: "column", gap: "4px" }}><span style={{ fontSize: "13px", color: "#475569" }}>{hi ? "2 घंटे पहले" : "2h ago"}</span><span style={{ fontWeight: "600", fontSize: "18px" }}>{hi ? "सुरक्षा नियम बंद" : "Safety rule off"}</span></li>
    </ol>
  </div>
</div>

<div style={{ maxWidth: "1160px", margin: "0 auto", padding: "0 24px" }}>
  <section id="kaise" style={{ padding: "80px 0", display: "flex", flexDirection: "column", gap: "32px" }}>
    <h2 style={{ margin: "0", font: "700 clamp(30px, 3.6vw, 44px)/1.15 'Space Grotesk', sans-serif" }}>
      {hi ? "तीन जगह रेखा खिंचती है" : "Three places REKHA draws the line"}
    </h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: "20px" }}>
      <article style={{ padding: "28px", borderRadius: "20px", background: "#ffffff", border: "1px solid #E2E8F0", display: "flex", flexDirection: "column", gap: "14px" }}>
        <h3 style={{ margin: "0", font: "700 22px 'Space Grotesk', sans-serif" }}>{hi ? "नकली कलेक्ट रिक्वेस्ट" : "Fake collect request"}</h3>
        <p style={{ margin: "0", lineHeight: "1.6", color: "#334155" }}>{hi ? "\"रिफंड\" के नाम पर आई रिक्वेस्ट असल में पैसे मांगती है।" : "A request disguised as a \"refund\" actually asks to take your money."}</p>
        <p style={{ margin: "0", padding: "14px", borderRadius: "12px", background: "#B91C1C", color: "#ffffff", fontWeight: "600" }}>{hi ? "मंज़ूरी देने पर ₹5,000 जाएंगे। मिलेंगे नहीं।" : "Approving will SEND ₹5,000. You will not receive it."}</p>
        <Link to="/check" style={{ fontWeight: "600", color: "#1D4ED8", textDecoration: "none", fontSize: "14px" }}>{hi ? "कलेक्ट रिक्वेस्ट जांचें →" : "Check a collect request →"}</Link>
      </article>
      <article style={{ padding: "28px", borderRadius: "20px", background: "#ffffff", border: "1px solid #E2E8F0", display: "flex", flexDirection: "column", gap: "14px" }}>
        <h3 style={{ margin: "0", font: "700 22px 'Space Grotesk', sans-serif" }}>{hi ? "संदिग्ध संदेश" : "Suspicious message"}</h3>
        <p style={{ margin: "0", lineHeight: "1.6", color: "#334155" }}>{hi ? "SMS या WhatsApp पेस्ट करें। यह जांच धमकी भरी लाइनों को पकड़ती है।" : "Paste an SMS or WhatsApp message. Phrase-based checks flag coercive lines."}</p>
        <p style={{ margin: "0", padding: "14px", borderRadius: "12px", background: "#F1F5F9" }}>"OTP batao nahi toh account block ho jayega"</p>
        <Link to="/check" style={{ fontWeight: "600", color: "#1D4ED8", textDecoration: "none", fontSize: "14px" }}>{hi ? "संदेश जांचें →" : "Check a message →"}</Link>
      </article>
      <article style={{ padding: "28px", borderRadius: "20px", background: "#ffffff", border: "1px solid #E2E8F0", display: "flex", flexDirection: "column", gap: "14px" }}>
        <h3 style={{ margin: "0", font: "700 22px 'Space Grotesk', sans-serif" }}>{hi ? "बैंक और मर्चेंट" : "Banks & merchants"}</h3>
        <p style={{ margin: "0", lineHeight: "1.6", color: "#334155" }}>{hi ? "चेकआउट से एक API कॉल। जवाब: allow, warn या hold, कारणों के साथ।" : "One API call at checkout. Returns allow, warn, or hold with plain-language reasons."}</p>
        <p style={{ margin: "0", padding: "14px", borderRadius: "12px", background: "#0F172A", color: "#E2E8F0", fontFamily: "monospace" }}>POST /v1/assess → HOLD</p>
        <Link to="/checkout" style={{ color: "#1D4ED8", fontWeight: 600 }}>{hi ? "मर्चेंट चेकआउट देखें →" : "Try Merchant Checkout →"}</Link>
      </article>
    </div>
  </section>

  <section id="warning" style={{ padding: "0 0 80px", display: "flex", flexDirection: "column", gap: "32px" }}>
    <h2 style={{ margin: "0", font: "700 clamp(30px, 3.6vw, 44px)/1.15 'Space Grotesk', sans-serif" }}>
      {hi ? "चेतावनी जो समझ आए" : "Warnings anyone can understand"}
    </h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: "20px" }}>
      <div lang="en" style={{ padding: "28px", borderRadius: "20px", border: "2px solid #B91C1C", background: "#FEF2F2", display: "flex", flexDirection: "column", gap: "10px" }}><span style={{ font: "700 28px 'Space Grotesk', sans-serif", color: "#B91C1C" }}>Don&apos;t pay yet</span><span style={{ lineHeight: "1.6" }}>Someone on a call is telling you to pay. Hang up and call 1930.</span></div>
      <div lang="hi" style={{ padding: "28px", borderRadius: "20px", border: "2px solid #B91C1C", background: "#FEF2F2", display: "flex", flexDirection: "column", gap: "10px" }}><span style={{ fontSize: "28px", fontWeight: "600", color: "#B91C1C" }}>अभी भुगतान न करें</span><span style={{ lineHeight: "1.7" }}>कोई कॉल पर आपसे पैसे भेजने को कह रहा है। फ़ोन काटें और 1930 पर कॉल करें।</span></div>
    </div>
  </section>

  <section id="modules" style={{ padding: "0 0 64px", display: "flex", flexDirection: "column", gap: "20px" }}>
    <h2 style={{ margin: "0", font: "700 clamp(24px, 3vw, 34px)/1.15 'Space Grotesk', sans-serif" }}>
      {hi ? "पूरा REKHA प्लेटफॉर्म देखें" : "Explore the full REKHA platform"}
    </h2>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))", gap: "14px" }}>
      {[
        { to: "/check", title: hi ? "पेमेंट जांच" : "Payment Check", desc: hi ? "UPI, QR और कलेक्ट जांचें" : "Check UPI, QR & Collect" },
        { to: "/demo", title: hi ? "डेमो केंद्र" : "Demo Centre", desc: hi ? "डिजिटल अरेस्ट सिमुलेशन" : "Interactive scam demos" },
        { to: "/checkout", title: hi ? "मर्चेंट चेकआउट" : "Merchant Checkout", desc: hi ? "लाइव /v1/assess API" : "Live /v1/assess API" },
        { to: "/cases", title: hi ? "जांच कतार" : "Investigation Queue", desc: hi ? "केस और SHA-256 लेजर" : "Cases & SHA-256 ledger" },
        { to: "/intelligence", title: hi ? "इंटेलिजेंस लैब" : "Intelligence Lab", desc: hi ? "72h ग्राफ़ और विश्लेषण" : "72h timeline & graph" },
      ].map((m) => (
        <Link key={m.to} to={m.to} style={{ padding: "18px", borderRadius: "14px", background: "#FFFFFF", border: "1px solid #CBD5E1", textDecoration: "none", color: "#0F172A", display: "flex", flexDirection: "column", gap: "6px" }}>
          <span style={{ font: "700 15px 'Space Grotesk', sans-serif", color: "#1D4ED8" }}>{m.title} →</span>
          <span style={{ fontSize: "13px", color: "#475569" }}>{m.desc}</span>
        </Link>
      ))}
    </div>
  </section>

  <footer style={{ padding: "28px 0 40px", borderTop: "1px solid #CBD5E1", fontSize: "14px", lineHeight: "1.7", color: "#475569" }}>
    {hi ? "सैंडबॉक्स प्रोटोटाइप · सिंथेटिक डेटा · सिम्युलेटेड बैंक फ़ीड · वास्तविक भुगतान ब्लॉक नहीं करता।" : "Sandbox prototype · synthetic data · simulated bank feed · advises only, cannot block real payments."}
  </footer>
</div>
{sosOpen && (
  <div style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }} role="dialog" aria-modal="true">
    <div style={{ background: "#FFFFFF", borderRadius: "16px", maxWidth: "480px", width: "100%", padding: "24px", border: "1px solid rgba(185,28,28,0.3)", display: "flex", flexDirection: "column", gap: "14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ color: "#B91C1C", fontSize: "18px" }}>{hi ? "आपातकालीन साइबर फ्रॉड मदद" : "Emergency Cyber Fraud Help"}</strong>
        <button type="button" onClick={() => setSosOpen(false)} style={{ border: "none", background: "#F1F5F9", borderRadius: "8px", padding: "6px 10px", cursor: "pointer", fontWeight: 600 }}>✕</button>
      </div>
      <p style={{ margin: 0, fontSize: "14px", color: "#0F172A" }}>
        {hi ? "वित्तीय साइबर धोखाधड़ी की तुरंत सूचना 1930 पर दें और अपने बैंक से आधिकारिक माध्यम द्वारा संपर्क करें। पैसा रुकने या वापस मिलने की गारंटी नहीं है।" : "Report financial cyber fraud promptly at 1930 and contact your bank through an official channel. A payment stop or recovery is not guaranteed."}
      </p>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
        <a href="tel:1930" style={{ flex: 1, textAlign: "center", padding: "10px 14px", borderRadius: "10px", background: "#B91C1C", color: "#FFFFFF", fontWeight: 700, textDecoration: "none", fontSize: "14px" }}>{hi ? "1930 पर कॉल करें" : "Call 1930 Now"}</a>
        <a href="https://cybercrime.gov.in" target="_blank" rel="noreferrer" style={{ flex: 1, textAlign: "center", padding: "10px 14px", borderRadius: "10px", background: "#1D4ED8", color: "#FFFFFF", fontWeight: 600, textDecoration: "none", fontSize: "14px" }}>cybercrime.gov.in</a>
        <Link to="/recovery" style={{ flex: 1, textAlign: "center", padding: "10px 14px", borderRadius: "10px", background: "#FFFFFF", color: "#991B1B", border: "1px solid #FCA5A5", fontWeight: 600, textDecoration: "none", fontSize: "14px" }}>{hi ? "घटना रिकॉर्ड और सहायता" : "Recovery centre and incident record"}</Link>
      </div>
      <ol style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", color: "#334155", lineHeight: 1.6 }}>
        <li>{hi ? "धमकी भरी कॉल पर हैं तो तुरंत फ़ोन काट दें। असली पुलिस/CBI पैसे नहीं मांगती।" : "If you are on a threat or Digital Arrest call, hang up immediately."}</li>
        <li>{hi ? "अपने बैंक की हेल्पलाइन पर कॉल करके UPI/नेटबैंकिंग ब्लॉक कराएं।" : "Call your bank helpline to temporarily freeze UPI/netbanking."}</li>
        <li>{hi ? "संदिग्ध कॉल/SMS की रिपोर्ट Chakshu (sancharsaathi.gov.in) पर करें।" : "Report scam numbers/SMS on Chakshu (sancharsaathi.gov.in)."}</li>
      </ol>
    </div>
  </div>
)}
</div>
    </>
  );
}
