import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  CheckSquare,
  Eye,
  History,
  Sliders,
  EyeOff,
  ShieldAlert,
  Trash2,
  Bell,
  LogOut,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/console.html', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/console.html/consent', label: 'Consent Management', icon: CheckSquare },
  { to: '/console.html/xray', label: 'Privacy X-Ray', icon: Eye },
  { to: '/console.html/timeline', label: 'Privacy Time Machine', icon: History },
  { to: '/console.html/simulator', label: 'Consent Simulator', icon: Sliders },
  { to: '/console.html/shadow', label: 'Shadow Detector', icon: EyeOff },
  { to: '/console.html/canary', label: 'Privacy Canary', icon: ShieldAlert },
  { to: '/console.html/erasure', label: 'Erasure Management', icon: Trash2 },
];

export default function DashboardLayout({ user, onLogout }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F5F1E9] text-[#171916]">
      {/* Topbar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2DFD7]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 h-14 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center">
            <img src="/ownly-logo.png" alt="OWNLY" className="h-6 w-auto mix-blend-multiply" />
          </a>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right pr-2 border-r border-[#E2DFD7]">
              <p className="text-xs font-semibold text-[#171916] leading-tight">
                {user?.fullName || 'Synthetic User'}
              </p>
              <p className="font-mono uppercase text-[10px] text-[#888A80]">
                {user?.role || 'data_subject'}
              </p>
            </div>
            <button
              className="p-2 border border-[#E2DFD7] text-[#888A80] hover:text-[#171916] cursor-pointer"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
            </button>
            <button
              onClick={onLogout}
              className="px-3 py-1.5 border border-[#E2DFD7] text-xs font-semibold text-[#888A80] hover:text-[#171916] hover:border-[#171916] flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Horizontal Navigation Bar */}
        <nav className="border-t border-[#E2DFD7] bg-[#F5F1E9]/60">
          <div className="max-w-7xl mx-auto px-4 md:px-8 flex items-center gap-1 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                      isActive
                        ? 'border-[#193B29] text-[#193B29] bg-white'
                        : 'border-transparent text-[#5C5B57] hover:text-[#171916]'
                    }`
                  }
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-6 md:p-10 max-w-7xl w-full mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
