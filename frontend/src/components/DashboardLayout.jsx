import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  SlidersHorizontal,
  Compass,
  Sparkles,
  CalendarDays,
  Wallet,
  MapPin,
  MessageSquare,
  Camera,
  BarChart3,
  ShieldCheck,
  User,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  LogIn,
  Home,
  Menu,
  X,
} from 'lucide-react';
import MobileBottomNav from './MobileBottomNav';
import { useAuth } from '../context/AuthContext';

const navSections = [
  {
    heading: 'Plan Your Trip',
    links: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/destinations', label: 'Explore Places', icon: Compass },
      { to: '/preferences', label: 'My Preferences', icon: SlidersHorizontal },
      { to: '/itinerary', label: 'Trip Planner', icon: CalendarDays },
      { to: '/budget', label: 'Budget & Expenses', icon: Wallet },
      { to: '/maps-weather', label: 'Maps & Weather', icon: MapPin },
    ],
  },
  {
    heading: 'Smart Tools',
    links: [
      { to: '/recommendations', label: 'Smart Picks', icon: Sparkles },
      { to: '/analytics', label: 'Travel Insights', icon: BarChart3 },
      { to: '/chatbot', label: 'Ask AI', icon: MessageSquare },
      { to: '/image-recognition', label: 'Photo Finder', icon: Camera },
    ],
  },
  {
    heading: 'Account',
    links: [
      { to: '/profile', label: 'Saved Trips & Profile', icon: User },
      { to: '/admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
    ],
  },
];

export default function DashboardLayout({ title, subtitle, children, actions }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const role = String(user?.role || '').toUpperCase();
  const isAdmin = isAuthenticated && (role === 'ADMIN' || role === 'ROLE_ADMIN');

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden h-screen shrink-0 overflow-hidden border-slate-200/80 bg-white transition-all duration-300 ease-in-out lg:block ${
          sidebarOpen ? 'w-64 border-r opacity-100' : 'w-0 border-r-0 opacity-0'
        }`}
      >
        <div
          className={`flex h-full w-64 flex-col transition-transform duration-300 ease-in-out ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Brand inside sidebar */}
          <div className="flex h-16 shrink-0 items-center border-b border-slate-100 px-5">
            <Link
              to="/"
              className="flex items-center gap-2 font-display text-lg font-extrabold text-navy-900 transition active:scale-95"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
                <Compass className="h-5 w-5" />
              </span>
              <span>
                Voyage<span className="text-navy-500">AI</span>
              </span>
            </Link>
          </div>

          <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
            {navSections.map((section) => {
              const visibleLinks = section.links.filter((link) => !link.adminOnly || isAdmin);
              if (visibleLinks.length === 0) return null;
              return (
                <div key={section.heading}>
                  <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {section.heading}
                  </p>
                  <div className="space-y-0.5">
                    {visibleLinks.map(({ to, label, icon: Icon, end }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={Boolean(end)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 active:scale-[0.97] ${
                            isActive
                              ? 'bg-navy-900 text-white shadow-sm'
                              : 'text-slate-600 hover:bg-navy-50 hover:text-navy-900 hover:translate-x-0.5'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{label}</span>
                      </NavLink>
                    ))}
                  </div>
                </div>
              );
            })}
          </nav>

          {/* User profile & logout footer */}
          <div className="border-t border-slate-100 p-3">
            {isAuthenticated ? (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
                <Link to="/profile" className="min-w-0 flex-1 transition active:scale-95">
                  <p className="truncate text-xs font-bold text-navy-900">{user?.name || 'Traveler'}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-navy-600">
                    {isAdmin ? 'Administrator' : 'Traveler'}
                  </p>
                </Link>
                <button
                  onClick={handleLogout}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90"
                  title="Logout"
                  aria-label="Logout"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-navy-800 active:scale-95"
              >
                <LogIn className="h-3.5 w-3.5" /> Sign In
              </Link>
            )}
          </div>
        </div>
      </aside>

      {/* Main area — single clean static header only */}
      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
        <header className="h-16 w-full shrink-0 border-b border-slate-200/80 bg-white">
          <div className="flex h-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <button
                onClick={() => setSidebarOpen((prev) => !prev)}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-navy-900 transition-all duration-150 hover:bg-navy-50 active:scale-90 lg:inline-flex"
                title={sidebarOpen ? 'Hide Menu' : 'Show Menu'}
                aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>

              {/* Mobile slide-over menu trigger */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-navy-900 transition hover:bg-navy-50 active:scale-90 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              {/* Mobile brand */}
              <Link to="/" className="hidden shrink-0 items-center gap-1.5 sm:flex lg:hidden">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-navy-900 text-white">
                  <Compass className="h-4 w-4" />
                </span>
              </Link>

              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-navy-900 sm:text-lg">{title}</h1>
                {subtitle && (
                  <p className="hidden truncate text-xs text-slate-500 sm:block">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <div className="hidden items-center gap-2 sm:flex">{actions}</div>
              <Link
                to="/"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-navy-900 transition-all duration-150 hover:bg-navy-50 active:scale-95"
                title="Home"
              >
                <Home className="h-4 w-4" />
                <span className="hidden sm:inline">Home</span>
              </Link>
            </div>
          </div>
        </header>

        <main className="w-full flex-1 overflow-y-auto overflow-x-hidden px-3 pb-24 pt-3 sm:px-6 lg:px-8 lg:py-6">
          <div className="mx-auto w-full max-w-7xl animate-fade-in-up">
            {actions && (
              <div className="mb-3 flex flex-wrap items-center gap-2 sm:hidden">
                {actions}
              </div>
            )}
            {children}
            <footer className="mt-10 border-t border-slate-200/80 pt-4 text-center text-xs text-slate-400">
              © {new Date().getFullYear()} <span className="font-semibold text-slate-600">Narendra Gopavarapu</span> — VoyageAI. All rights reserved.
            </footer>
          </div>
        </main>
      </div>

      {/* Mobile slide-over navigation drawer with ALL features */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] flex lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/40 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-4">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 font-display text-lg font-extrabold text-navy-900"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
                  <Compass className="h-5 w-5" />
                </span>
                <span>
                  Voyage<span className="text-navy-500">AI</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-90"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
              {navSections.map((section) => {
                const visibleLinks = section.links.filter((link) => !link.adminOnly || isAdmin);
                if (visibleLinks.length === 0) return null;
                return (
                  <div key={section.heading}>
                    <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {section.heading}
                    </p>
                    <div className="space-y-0.5">
                      {visibleLinks.map(({ to, label, icon: Icon, end }) => (
                        <NavLink
                          key={to}
                          to={to}
                          end={Boolean(end)}
                          onClick={() => setMobileMenuOpen(false)}
                          className={({ isActive }) =>
                            `flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition active:scale-[0.98] ${
                              isActive
                                ? 'bg-navy-900 text-white shadow-sm'
                                : 'text-slate-700 hover:bg-navy-50 hover:text-navy-900'
                            }`
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{label}</span>
                        </NavLink>
                      ))}
                    </div>
                  </div>
                );
              })}
            </nav>

            <div className="border-t border-slate-100 p-3 pb-safe">
              {isAuthenticated ? (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
                  <Link
                    to="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-w-0 flex-1"
                  >
                    <p className="truncate text-xs font-bold text-navy-900">{user?.name || 'Traveler'}</p>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-navy-600">
                      {isAdmin ? 'Administrator' : 'Traveler'}
                    </p>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleLogout();
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 border border-rose-100 active:scale-95"
                    aria-label="Logout"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Logout
                  </button>
                </div>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-navy-900 px-3 py-2 text-xs font-semibold text-white active:scale-95"
                >
                  <LogIn className="h-3.5 w-3.5" /> Sign In
                </Link>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Mobile bottom nav */}
      <MobileBottomNav />
    </div>
  );
}
