import { useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  CalendarDays,
  Clock,
  Database,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Settings,
  Sliders,
  Sparkles,
  Users,
  Layers,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { checkBackendHealth } from '../services/api';

const NAV_SECTIONS = [
  {
    title: 'API Data (Read-Only)',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/master-data', label: 'Master Data', icon: Database },
      { to: '/faculty', label: 'Faculty', icon: Users },
      { to: '/sections', label: 'Sections', icon: Layers },
      { to: '/subjects', label: 'Subjects & Scheme', icon: BookOpen },
    ],
  },
  {
    title: 'Timetable & Setup',
    items: [
      { to: '/classrooms', label: 'Classrooms & Labs', icon: Building2 },
      { to: '/configuration', label: 'Configuration', icon: Sliders },
      { to: '/time-slots', label: 'Time Slots', icon: Clock },
      { to: '/generate', label: 'Generate Timetable', icon: Sparkles },
      { to: '/timetables', label: 'Timetable Viewer', icon: CalendarDays },
      { to: '/synchronization', label: 'API Synchronization', icon: RefreshCw },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function MainLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const { user, isAuthenticated } = useAuth();

  useEffect(() => {
    let active = true;
    checkBackendHealth()
      .then(() => {
        if (active) setApiStatus('online');
      })
      .catch(() => {
        if (active) setApiStatus('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const navLinks = (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV_SECTIONS.map((section) => (
        <div key={section.title} className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {section.title}
          </p>
          {section.items.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white print:hidden">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold text-sm">
            UT
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-slate-900">
              Timetable System
            </p>
            <p className="text-[11px] text-slate-500">University Administration</p>
          </div>
        </div>
        {navLinks}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <span className="text-sm font-semibold text-slate-900">Timetable System</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {navLinks}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-sm font-semibold text-slate-800 sm:text-base">
              University Timetable Management System
            </h1>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${apiStatus === 'online'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : apiStatus === 'offline'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-slate-200 bg-slate-100 text-slate-600'
                }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${apiStatus === 'online'
                    ? 'bg-emerald-500'
                    : apiStatus === 'offline'
                      ? 'bg-red-500'
                      : 'bg-slate-400'
                  }`}
              />
              API {apiStatus}
            </span>
            <Link
              to="/settings"
              className="hidden sm:inline-block rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700 hover:bg-slate-100"
            >
              {isAuthenticated && user
                ? `${user.username} (${user.role.replace(/_/g, ' ')})`
                : 'Guest · Sign In'}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

