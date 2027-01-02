import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import {
  ShieldCheck,
  PlayCircle,
  BrainCircuit,
  FolderSearch,
  PanelLeftClose,
  PanelLeftOpen,
  Activity,
  PhoneCall,
  AlertOctagon,
  Flag,
  ScanSearch,
  X,
  Menu,
  Moon,
  Sun,
  Settings,
} from "lucide-react";
import RekhaLogo from "./RekhaLogo";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

const SIDEBAR_COPY = {
  en: {
    tagline: "Lakshman Rekha for your money",
    overview: "Overview",
    financial: "Financial Insights",
    settings: "Settings and privacy",
    check: "Payment Check",
    scanner: "Scam Scanner",
    recovery: "Recovery Centre",
    demo: "Demo Centre",
    intel: "Intelligence Lab",
    cases: "Investigation Queue",
    checkout: "Merchant Checkout",
    emergency: "Emergency Help (1930)",
    report: "Report Scam",
    footer: "Simulated bank. Synthetic data.",
    apiOk: "API Operational",
    apiOffline: "API Offline",
    apiChecking: "Checking...",
  },
  hi: {
    tagline: "आपके पैसों के लिए लक्ष्मण रेखा",
    overview: "मुख्य पृष्ठ",
    financial: "वित्तीय जानकारी",
    settings: "सेटिंग्स और गोपनीयता",
    check: "पेमेंट जांच",
    scanner: "स्कैम स्कैनर",
    recovery: "सहायता और रिकवरी",
    demo: "डेमो केंद्र",
    intel: "इंटेलिजेंस लैब",
    cases: "जांच कतार",
    checkout: "मर्चेंट चेकआउट",
    emergency: "आपातकालीन मदद (1930)",
    report: "स्कैम रिपोर्ट करें",
    footer: "सिम्युलेटेड बैंक। सिंथेटिक डेटा।",
    apiOk: "API चालू है",
    apiOffline: "API बंद है",
    apiChecking: "जांच हो रही है...",
  },
  bn: {
    tagline: "আপনার টাকার জন্য লক্ষ্মণ রেখা",
    overview: "ওভারভিউ",
    check: "পেমেন্ট চেক",
    demo: "ডেমো সেন্টার",
    intel: "ইন্টেলিজেন্স ল্যাব",
    cases: "তদন্তের তালিকা",
    checkout: "মার্চেন্ট চেকআউট",
    emergency: "জরুরি সাহায্য (1930)",
    report: "স্ক্যাম রিপোর্ট করুন",
    footer: "সিমুলেটেড ব্যাংক। সিন্থেটিক ডেটা।",
    apiOk: "API সচল",
    apiOffline: "API বন্ধ",
    apiChecking: "যাচাই হচ্ছে...",
  },
  ta: {
    tagline: "உங்கள் பணத்திற்கான லட்சுமண ரேகை",
    overview: "மேலோட்டம்",
    check: "கட்டணச் சரிபார்ப்பு",
    demo: "டெமோ மையம்",
    intel: "நுண்ணறிவு ஆய்வகம்",
    cases: "விசாரணை வரிசை",
    checkout: "வணிகர் செக்அவுட்",
    emergency: "அவசர உதவி (1930)",
    report: "மோசடி புகார்",
    footer: "உருவகப்படுத்தப்பட்ட வங்கி. செயற்கை தரவு.",
    apiOk: "API இயங்குகிறது",
    apiOffline: "API நிறுத்தம்",
    apiChecking: "சரிபார்க்கிறது...",
  },
  te: {
    tagline: "మీ డబ్బుకు లక్ష్మణ రేఖ",
    overview: "అవలోకనం",
    check: "చెల్లింపు తనిఖీ",
    demo: "డెమో సెంటర్",
    intel: "ఇంటెలిజెన్స్ ల్యాబ్",
    cases: "విచారణ క్యూ",
    checkout: "మర్చంట్ చెక్‌అవుట్",
    emergency: "అత్యవసర సహాయం (1930)",
    report: "స్కామ్ రిపోర్ట్",
    footer: "సిమ్యులేటెడ్ బ్యాంక్. సింథటిక్ డేటా.",
    apiOk: "API పనిచేస్తోంది",
    apiOffline: "API ఆఫ్‌లైన్",
    apiChecking: "తనిఖీ చేస్తోంది...",
  },
  gu: {
    tagline: "તમારા પૈસા માટે લક્ષ્મણ રેખા",
    overview: "ઝાંખી",
    check: "ચૂકવણી તપાસ",
    demo: "ડેમો સેન્ટર",
    intel: "ઇન્ટેલિજન્સ લેબ",
    cases: "તપાસ કતાર",
    checkout: "મર્ચન્ટ ચેકઆઉટ",
    emergency: "કટોકટી મદદ (1930)",
    report: "સ્કેમ રિપોર્ટ કરો",
    footer: "સિમ્યુલેટેડ બેંક. સિન્થેટિક ડેટા.",
    apiOk: "API ચાલુ છે",
    apiOffline: "API બંધ છે",
    apiChecking: "તપાસ ચાલુ છે...",
  },
  kn: {
    tagline: "ನಿಮ್ಮ ಹಣಕ್ಕೆ ಲಕ್ಷ್ಮಣ ರೇಖೆ",
    overview: "ಅವಲೋಕನ",
    check: "ಪಾವತಿ ಪರಿಶೀಲನೆ",
    demo: "ಡೆಮೊ ಕೇಂದ್ರ",
    intel: "ಇಂಟೆಲಿಜೆನ್ಸ್ ಲ್ಯಾಬ್",
    cases: "ತನಿಖಾ ಸರತಿ",
    checkout: "ವ್ಯಾಪಾರಿ ಚೆಕ್‌ಔಟ್",
    emergency: "ತುರ್ತು ಸಹಾಯ (1930)",
    report: "ವಂಚನೆ ವರದಿ",
    footer: "ಸಿಮ್ಯುಲೇಟೆಡ್ ಬ್ಯಾಂಕ್. ಸಿಂಥೆಟಿಕ್ ಡೇಟಾ.",
    apiOk: "API ಚಾಲನೆಯಲ್ಲಿದೆ",
    apiOffline: "API ಆಫ್‌ಲೈನ್",
    apiChecking: "ಪರಿಶೀಲಿಸುತ್ತಿದೆ...",
  },
  mr: {
    tagline: "तुमच्या पैशांसाठी लक्ष्मण रेषा",
    overview: "आढावा",
    check: "पेमेंट तपासणी",
    demo: "डेमो केंद्र",
    intel: "इंटेलिजन्स लॅब",
    cases: "चौकशी रांग",
    checkout: "मर्चंट चेकआउट",
    emergency: "आपत्कालीन मदत (1930)",
    report: "फसवणूक नोंदवा",
    footer: "सिम्युलेटेड बँक. सिंथेटिक डेटा.",
    apiOk: "API सुरू आहे",
    apiOffline: "API बंद आहे",
    apiChecking: "तपासत आहे...",
  },
};

const NAV = [
  { to: "/", key: "overview", icon: ShieldCheck },
  { to: "/check", key: "check", icon: ShieldCheck },
  { to: "/statements", key: "financial", icon: Activity },
  { to: "/scanner", key: "scanner", icon: ScanSearch },
  { to: "/recovery", key: "recovery", icon: AlertOctagon },
  { to: "/settings", key: "settings", icon: Settings },
  { to: "/demo", key: "demo", icon: PlayCircle },
  { to: "/intelligence", key: "intel", icon: BrainCircuit },
  { to: "/cases", key: "cases", icon: FolderSearch },
  { to: "/checkout", key: "checkout", icon: ShieldCheck },
];

export default function SidebarLayout({ title, subtitle, lang: initialLang = "en", children }) {
  const [lang, setLang] = useState(() => localStorage.getItem("rekha_language") || initialLang);
  const [theme, setTheme] = useState(() => localStorage.getItem("rekha_theme") || "light");
  const s = SIDEBAR_COPY[lang] || SIDEBAR_COPY.en;
  const [collapsed, setCollapsed] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPhone, setReportPhone] = useState("");
  const [reportUpi, setReportUpi] = useState("");
  const [reportType, setReportType] = useState("Digital Arrest / Impersonation Call");
  const [reportNotes, setReportNotes] = useState("");
  const [reportStatus, setReportStatus] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [healthy, setHealthy] = useState(null);

  useEffect(() => {
    const onLanguage = (event) => setLang(event.detail === "hi" ? "hi" : "en");
    window.addEventListener("rekha:language", onLanguage);
    return () => window.removeEventListener("rekha:language", onLanguage);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("rekha_theme", theme);
  }, [theme]);

  useEffect(() => {
    fetch(`${API}/api/health`)
      .then((r) => setHealthy(r.ok))
      .catch(() => setHealthy(false));
  }, []);

  return (
    <div data-theme={theme} className="rekha-app-shell min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col md:flex-row">
      {/* Mobile Header */}
      <div className="md:hidden bg-white border-b border-[#151A2D]/10 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/rekha-logo-ui.png" alt="REKHA" className="w-8 h-8 object-contain" />
          <span className="font-bold text-base text-[#0F172A]">REKHA</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = lang === "hi" ? "en" : "hi";
              setLang(next);
              localStorage.setItem("rekha_language", next);
              window.dispatchEvent(new CustomEvent("rekha:language", { detail: next }));
            }}
            className="cd-tool"
            aria-label={lang === "hi" ? "Switch to English" : "हिन्दी में बदलें"}
          >{lang === "hi" ? "EN" : "हि"}</button>
          <button
            type="button"
            onClick={() => setTheme((value) => value === "dark" ? "light" : "dark")}
            className="cd-tool"
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >{theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}</button>
          <button
            type="button"
            onClick={() => setSosOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
          >
            1930
          </button>
          <button
            type="button"
            onClick={() => setMobileMenu((m) => !m)}
            className="p-2 rounded-lg border border-[#CBD5E1] text-[#0F172A] cursor-pointer"
            aria-label="Toggle Menu"
          >
            {mobileMenu ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>
      {mobileMenu && (
        <nav className="md:hidden bg-white border-b border-[#151A2D]/10 px-4 py-2 space-y-1">
          {NAV.map(({ to, key, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/" || to === "/check"}
              onClick={() => setMobileMenu(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium ${
                  isActive ? "bg-[#1D4ED8] text-white" : "text-[#0F172A]/80"
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{s[key] || SIDEBAR_COPY.en[key]}</span>
            </NavLink>
          ))}
        </nav>
      )}
      {/* Enterprise Sidebar */}
      <aside
        className={`hidden md:flex flex-col justify-between bg-white border-r border-[#151A2D]/10 transition-all duration-200 ${
          collapsed ? "w-20" : "w-64"
        }`}
      >
        <div className="p-4 space-y-6">
          <div className="flex items-center justify-between">
            {!collapsed && (
              <div className="flex items-center gap-2.5">
                <img src="/rekha-logo-ui.png" alt="REKHA" className="w-9 h-9 object-contain shrink-0" />
                <div>
                  <div className="font-bold text-base tracking-wide text-[#0F172A] leading-tight">
                    REKHA
                  </div>
                  <div className="text-[11px] text-[#475569] leading-tight">
                    {s.tagline}
                  </div>
                </div>
              </div>
            )}
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="p-1.5 rounded-lg hover:bg-[#F7F3E9] text-[#151A2D]/70 cursor-pointer"
              title="Toggle sidebar"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <nav className="space-y-1">
            {NAV.map(({ to, key, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/" || to === "/check"}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#1D4ED8] text-white"
                      : "text-[#0F172A]/80 hover:bg-[#F8FAFC]"
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span>{s[key] || SIDEBAR_COPY.en[key]}</span>}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setSosOpen(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer"
          >
            <AlertOctagon className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{s.emergency}</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              setReportStatus("");
              setReportOpen(true);
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#B91C1C]/30 bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-xs font-semibold cursor-pointer"
          >
            <Flag className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{s.report}</span>}
          </button>

          {reportOpen && (
            <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setReportStatus("");
                  const reportToken = localStorage.getItem("rekha_token");
                  const reportAuth = reportToken ? { Authorization: "Bearer " + reportToken } : {};
                  try {
                    const r = await fetch(`${API}/api/reports`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json", ...reportAuth },
                      body: JSON.stringify({
                        phone_number: reportPhone,
                        upi_id: reportUpi,
                        scam_type: reportType,
                        notes: reportNotes,
                      }),
                    });
                    const d = await r.json().catch(() => ({}));
                    if (!r.ok) {
                      setReportStatus(d.detail || "Could not submit report.");
                      return;
                    }
                    setReportStatus(
                      lang === "hi"
                        ? `रिपोर्ट दर्ज हो गई (${d.report_id})। आधिकारिक शिकायत के लिए 1930 / Chakshu पर भी रिपोर्ट करें।`
                        : `Report saved (${d.report_id}). Please also report officially on 1930 / Chakshu (sancharsaathi.gov.in).`
                    );
                    setReportPhone("");
                    setReportUpi("");
                    setReportNotes("");
                  } catch {
                    setReportStatus("Network error while submitting report.");
                  }
                }}
                className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3.5 shadow-xl border border-[#B91C1C]/30"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[#B91C1C] font-bold text-lg">
                    <Flag className="w-5 h-5" />
                    <span>{lang === "hi" ? "स्कैम नंबर / UPI ID रिपोर्ट करें" : "Report Scam Number / UPI ID"}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#475569] cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-[#475569]">
                  {lang === "hi"
                    ? "फ़ोन नंबर, UPI ID, या दोनों डालें।"
                    : "Enter a phone number, a UPI ID, or both."}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      {lang === "hi" ? "स्कैमर का फ़ोन नंबर" : "Scammer Phone Number"}
                    </label>
                    <input
                      value={reportPhone}
                      onChange={(e) => setReportPhone(e.target.value)}
                      placeholder="+91 98XXXXXX10"
                      className="w-full px-3 py-2 rounded-lg border border-[#151A2D]/20 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      {lang === "hi" ? "स्कैमर की UPI ID" : "Scammer UPI ID"}
                    </label>
                    <input
                      value={reportUpi}
                      onChange={(e) => setReportUpi(e.target.value)}
                      placeholder="scammer@upi"
                      className="w-full px-3 py-2 rounded-lg border border-[#151A2D]/20 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    {lang === "hi" ? "स्कैम का प्रकार" : "Scam Type"}
                  </label>
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#151A2D]/20 text-sm bg-white"
                  >
                    <option>Digital Arrest / Impersonation Call</option>
                    <option>Fake Collect Request</option>
                    <option>KYC / OTP Scam</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    {lang === "hi" ? "विवरण (वैकल्पिक)" : "Details (optional)"}
                  </label>
                  <textarea
                    rows={2}
                    value={reportNotes}
                    onChange={(e) => setReportNotes(e.target.value)}
                    placeholder={lang === "hi" ? "कॉल या संदेश के बारे में लिखें..." : "What did the caller or message ask?"}
                    className="w-full px-3 py-2 rounded-lg border border-[#151A2D]/20 text-sm"
                  />
                </div>
                {reportStatus && (
                  <p className="text-xs font-medium text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg p-2.5">
                    {reportStatus}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold cursor-pointer"
                >
                  {lang === "hi" ? "रिपोर्ट सबमिट करें" : "Submit Scam Report"}
                </button>
              </form>
            </div>
          )}

          {sosOpen && (
            <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl border border-[#B91C1C]/30">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[#B91C1C] font-bold text-lg">
                    <AlertOctagon className="w-5 h-5" />
                    <span>{lang === "hi" ? "आपातकालीन साइबर फ्रॉड मदद" : "Emergency Cyber Fraud Help"}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSosOpen(false)}
                    className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#475569] cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-sm text-[#0F172A] font-medium">
                  {lang === "hi"
                    ? "वित्तीय साइबर धोखाधड़ी की सूचना 1930 पर दें और अपने बैंक से सत्यापित आधिकारिक माध्यम से संपर्क करें। पैसे रुकने या वापस मिलने की गारंटी नहीं है।"
                    : "Report financial cyber fraud at 1930 and contact your bank through a verified official channel. A payment stop or recovery is not guaranteed."}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href="tel:1930"
                    className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold"
                  >
                    <PhoneCall className="w-4 h-4" />
                    {lang === "hi" ? "1930 पर कॉल करें" : "Call 1930 Now"}
                  </a>
                  <a
                    href="https://cybercrime.gov.in"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center py-2.5 px-4 rounded-xl bg-[#1D4ED8] hover:bg-[#1e40af] text-white text-sm font-semibold"
                  >
                    cybercrime.gov.in
                  </a>
                </div>
                <ol className="list-decimal pl-5 space-y-1.5 text-xs text-[#0F172A]/85">
                  <li>
                    {lang === "hi"
                      ? "यदि आप किसी 'डिजिटल अरेस्ट' या धमकी भरी कॉल पर हैं, तो तुरंत फ़ोन काट दें। असली पुलिस/CBI कभी वीडियो कॉल पर पैसे नहीं मांगती।"
                      : "If you are on a threat or 'Digital Arrest' call right now, hang up immediately. Real Police/CBI never demand money on calls."}
                  </li>
                  <li>
                    {lang === "hi"
                      ? "बैंक से प्रभावित खाते या भुगतान के लिए सुरक्षा कदम पूछें।"
                      : "Ask the bank about protective steps for the affected account or payment."}
                  </li>
                  <li>
                    {lang === "hi"
                      ? "संबंधित संदर्भ और बातचीत सुरक्षित रखें।"
                      : "Preserve relevant references and communications."}
                  </li>
                  <li>
                    {lang === "hi"
                      ? "सावधान: पैसे वापस दिलाने के नाम पर किसी को भी अलग से शुल्क न दें।"
                      : "Beware of recovery scams: never pay anyone claiming they can recover your money for a fee."}
                  </li>
                </ol>
                <NavLink to="/recovery" onClick={() => setSosOpen(false)} className="text-sm font-semibold text-[#991B1B] underline">
                  {lang === "hi" ? "रिकवरी केंद्र खोलें" : "Open the Recovery Centre"}
                </NavLink>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#0F172A]/10 text-xs text-[#475569]">
          {!collapsed && s.footer}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Top Bar */}
        <header className="bg-white/80 backdrop-blur border-b border-[#151A2D]/10 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight">{title}</h1>
            {subtitle && <p className="text-xs md:text-sm text-[#475569]">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
          <button type="button" className="cd-tool" onClick={() => { const next = lang === "hi" ? "en" : "hi"; setLang(next); localStorage.setItem("rekha_language", next); window.dispatchEvent(new CustomEvent("rekha:language", { detail: next })); }} aria-label={lang === "hi" ? "Switch to English" : "हिन्दी में बदलें"}>{lang === "hi" ? "EN" : "हि"}</button>
          <button type="button" className="cd-tool" onClick={() => setTheme((value) => value === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>{theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}</button>
          <div className="flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full bg-[#F8FAFC] border border-[#0F172A]/10">
            <Activity className={`w-3.5 h-3.5 ${healthy ? "text-[#15803D]" : "text-[#B91C1C]"}`} />
            <span>{healthy === null ? s.apiChecking : healthy ? s.apiOk : s.apiOffline}</span>
          </div>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#151A2D]/15 flex justify-around py-2 px-1 z-40">
        {NAV.slice(0, 5).map(({ to, key, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium ${
                isActive ? "text-[#CF3A36]" : "text-[#151A2D]/70"
              }`
            }
          >
            <Icon className="w-4 h-4" />
            <span>{(s[key] || SIDEBAR_COPY.en[key]).split(" ")[0]}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

