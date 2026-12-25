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
} from "lucide-react";
import RekhaLogo from "./RekhaLogo";

const API = "http://localhost:8000";

const NAV = [
  { to: "/home", label: "Overview", hi: "मुख्य पृष्ठ", icon: ShieldCheck },
  { to: "/", label: "Payment Check", hi: "पेमेंट जांच", icon: ShieldCheck },
  { to: "/demo", label: "Demo Centre", hi: "डेमो केंद्र", icon: PlayCircle },
  { to: "/intelligence", label: "Intelligence Lab", hi: "इंटेलिजेंस लैब", icon: BrainCircuit },
  { to: "/cases", label: "Investigation Queue", hi: "जांच कतार", icon: FolderSearch },
  { to: "/checkout", label: "Merchant Checkout", hi: "मर्चेंट चेकआउट", icon: ShieldCheck },
];

export default function SidebarLayout({ title, subtitle, lang = "en", children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [healthy, setHealthy] = useState(null);

  useEffect(() => {
    fetch(`${API}/api/health`)
      .then((r) => setHealthy(r.ok))
      .catch(() => setHealthy(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col md:flex-row">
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
                end={to === "/"}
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

