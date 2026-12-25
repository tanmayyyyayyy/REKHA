import { NavLink } from "react-router-dom";

const NAV_ITEMS = [
  { to: "/", label: "Home" },
  { to: "/demo", label: "Judge demo" },
  { to: "/app", label: "Account" },
  { to: "/send", label: "Send money" },
  { to: "/activity", label: "Activity" },
  { to: "/guardian", label: "Guardian" },
  { to: "/bank", label: "Bank review" },
  { to: "/ledger", label: "Ledger" },
  { to: "/api-docs", label: "API" },
];

export default function AppShell({ children }) {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#151A2D] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-56 md:flex-col border-r border-[#151A2D]/10 bg-[#F3F5F8] p-5 justify-between">
        <div>
          <div className="text-xl font-bold tracking-tight mb-6">
            REKHA
          </div>
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  `block px-3 py-2 rounded-md text-sm font-medium ${
                    isActive
                      ? "bg-[#151A2D] text-white"
                      : "text-[#151A2D]/80 hover:bg-[#151A2D]/5"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="text-xs text-[#151A2D]/60 pt-4 border-t border-[#151A2D]/10">
          Simulated bank. Synthetic data.
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        <div className="flex-1">{children}</div>
        <footer className="hidden md:block px-8 py-3 text-xs text-[#151A2D]/55 border-t border-[#151A2D]/10">
          Simulated bank. Synthetic data.
        </footer>
      </main>

      {/* Mobile Bottom Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-[#F3F5F8] border-t border-[#151A2D]/15 flex justify-around py-2 px-1 text-xs">
        {NAV_ITEMS.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === "/"}
            className={({ isActive }) =>
              `px-2 py-1 rounded ${isActive ? "font-bold text-[#C8322D]" : "text-[#151A2D]/75"}`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

