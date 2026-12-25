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
  X,
  Menu,
} from "lucide-react";
import RekhaLogo from "./RekhaLogo";

const API = "http://localhost:8000";

const NAV = [
  { to: "/", label: "Overview", hi: "मुख्य पृष्ठ", icon: ShieldCheck },
  { to: "/check", label: "Payment Check", hi: "पेमेंट जांच", icon: ShieldCheck },
  { to: "/demo", label: "Demo Centre", hi: "डेमो केंद्र", icon: PlayCircle },
  { to: "/intelligence", label: "Intelligence Lab", hi: "इंटेलिजेंस लैब", icon: BrainCircuit },
  { to: "/cases", label: "Investigation Queue", hi: "जांच कतार", icon: FolderSearch },
  { to: "/checkout", label: "Merchant Checkout", hi: "मर्चेंट चेकआउट", icon: ShieldCheck },
];

export default function SidebarLayout({ title, subtitle, lang = "en", children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [healthy, setHealthy] = useState(null);

  useEffect(() => {
    fetch(`${API}/api/health`)
      .then((r) => setHealthy(r.ok))
      .catch(() => setHealthy(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col md:flex-row">
      {/* Mobile Header */}
      <div className="md:hidden bg-white border-b border-[#151A2D]/10 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/rekha-logo-ui.png" alt="REKHA" className="w-8 h-8 object-contain" />
          <span className="font-bold text-base text-[#0F172A]">REKHA</span>
        </div>
        <div className="flex items-center gap-2">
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
          {NAV.map(({ to, label, hi, icon: Icon }) => (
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
              <span>{lang === "hi" ? hi : label}</span>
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
                    {lang === "hi" ? "आपके पैसों के लिए लक्ष्मण रेखा" : "Lakshman Rekha for your money"}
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
            {NAV.map(({ to, label, hi, icon: Icon }) => (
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
                {!collapsed && <span>{lang === "hi" ? hi : label}</span>}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setSosOpen(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer"
          >
            <AlertOctagon className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{lang === "hi" ? "आपातकालीन मदद (1930)" : "Emergency Help (1930)"}</span>}
          </button>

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
                    ? "घबराएं नहीं। गोल्डन आवर (पहले कुछ घंटों) में तुरंत कार्रवाई करने से पैसे फ्रीज़ होने की संभावना बढ़ जाती है।"
                    : "Stay calm. Acting within the Golden Hour (first few hours) gives the best chance to freeze stolen funds."}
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
                      ? "अपने बैंक की आधिकारिक हेल्पलाइन पर कॉल करके UPI/नेटबैंकिंग अस्थायी रूप से ब्लॉक कराएं।"
                      : "Call your bank's official helpline to temporarily freeze UPI/netbanking and dispute the transaction."}
                  </li>
                  <li>
                    {lang === "hi"
                      ? "संदिग्ध कॉल/SMS/WhatsApp की रिपोर्ट Chakshu (sancharsaathi.gov.in) पर करें।"
                      : "Report scam calls, SMS, or WhatsApp numbers on Chakshu (sancharsaathi.gov.in)."}
                  </li>
                  <li>
                    {lang === "hi"
                      ? "सावधान: पैसे वापस दिलाने के नाम पर किसी को भी अलग से शुल्क न दें।"
                      : "Beware of recovery scams: never pay anyone claiming they can recover your money for a fee."}
                  </li>
                </ol>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#0F172A]/10 text-xs text-[#475569]">
          {!collapsed && (lang === "hi" ? "सिम्युलेटेड बैंक। सिंथेटिक डेटा।" : "Simulated bank. Synthetic data.")}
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
          {title !== "Check before you pay" && title !== "भुगतान से पहले जांचें" && (
            <div className="flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full bg-[#F8FAFC] border border-[#0F172A]/10">
              <Activity className={`w-3.5 h-3.5 ${healthy ? "text-[#15803D]" : "text-[#B91C1C]"}`} />
              <span>{healthy === null ? "Checking..." : healthy ? "API Operational" : "API Offline"}</span>
            </div>
          )}
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#151A2D]/15 flex justify-around py-2 px-1 z-40">
        {NAV.map(({ to, label, icon: Icon }) => (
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
            <span>{label.split(" ")[0]}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

