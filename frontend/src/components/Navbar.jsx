import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Compass,
  Menu,
  X,
  LogOut,
  LogIn,
  UserPlus,
  User,
  LayoutDashboard,
  ShieldCheck,
  Home,
  Sparkles,
  CalendarPlus,
  BarChart3,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navLinks = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/destinations', label: 'Explore', icon: Compass },
  { to: '/chatbot', label: 'Ask AI', icon: Sparkles },
  { to: '/analytics', label: 'Insights', icon: BarChart3 },
  { to: '/budget', label: 'Budget', icon: Wallet },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const role = String(user?.role || '').toUpperCase();
  const isAdmin = isAuthenticated && (role === 'ADMIN' || role === 'ROLE_ADMIN');

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <>
      <header className="fixed left-0 right-0 top-0 z-50 h-16 w-full border-b border-slate-200 bg-white shadow-sm">
        <nav className="mx-auto flex h-full max-w-[1380px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Brand */}
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap transition-transform active:scale-95"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-extrabold text-navy-900 sm:text-xl">
              Voyage<span className="text-navy-500">AI</span>
            </span>
          </Link>

          {/* Center nav links — crisp spacing for 1024px–1440px+ laptops */}
          <div className="hidden items-center gap-0.5 whitespace-nowrap lg:flex xl:gap-1">
            {navLinks.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={Boolean(end)}
                className={({ isActive }) =>
                  `inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-sm whitespace-nowrap transition-all duration-150 active:scale-95 xl:px-3 ${
                    isActive
                      ? 'bg-navy-900 font-semibold text-white shadow-sm'
                      : 'font-medium text-slate-600 hover:bg-navy-50 hover:text-navy-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>

          {/* Right actions — separated highlighted New Plan CTA + account controls */}
          <div className="hidden shrink-0 items-center gap-2 whitespace-nowrap lg:flex">
            {/* Highlighted standalone New Plan button */}
            <NavLink
              to="/itinerary"
              className={({ isActive }) =>
                `inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-navy-800 px-4 text-sm font-bold text-white shadow-md ring-1 ring-teal-500/30 transition-all duration-150 hover:from-teal-500 hover:to-navy-700 hover:shadow-lg active:scale-95 ${
                  isActive ? 'ring-2 ring-teal-400 ring-offset-1' : ''
                }`
              }
            >
              <CalendarPlus className="h-4 w-4 shrink-0" />
              <span>Plan Trip</span>
            </NavLink>

            <span className="mx-0.5 h-6 w-px bg-slate-200" aria-hidden="true" />

            {isAuthenticated ? (
              <>
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) =>
                    `inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition-all duration-150 active:scale-95 ${
                      isActive
                        ? 'border-navy-900 bg-navy-900 text-white shadow-sm'
                        : 'border-slate-200 bg-white text-navy-900 hover:bg-navy-50'
                    }`
                  }
                >
                  <LayoutDashboard className="h-4 w-4 shrink-0" />
                  <span>Dashboard</span>
                </NavLink>

                {isAdmin && (
                  <NavLink
                    to="/admin"
                    className={({ isActive }) =>
                      `inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-all duration-150 active:scale-95 ${
                        isActive
                          ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-300'
                          : 'bg-amber-500 text-white shadow-sm hover:bg-amber-600'
                      }`
                    }
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Admin</span>
                  </NavLink>
                )}

                <NavLink
                  to="/profile"
                  title={user?.name || 'Profile'}
                  className={({ isActive }) =>
                    `inline-flex h-9 max-w-[140px] items-center gap-1.5 rounded-xl border px-2.5 text-sm font-medium transition-all duration-150 active:scale-95 xl:px-3 ${
                      isActive
                        ? 'border-navy-300 bg-navy-50 text-navy-900'
                        : 'border-slate-200 bg-white text-navy-900 hover:bg-navy-50'
                    }`
                  }
                >
                  <User className="h-4 w-4 shrink-0" />
                  <span className="hidden truncate xl:inline">{user?.name || 'Profile'}</span>
                </NavLink>

                <button
                  onClick={handleLogout}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-all duration-150 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 active:scale-90"
                  title="Logout"
                  aria-label="Logout"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-navy-900 transition-all duration-150 hover:bg-navy-50 active:scale-95"
                >
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span>Sign In</span>
                </Link>
                <Link
                  to="/register"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-navy-800 active:scale-95"
                >
                  <UserPlus className="h-4 w-4 shrink-0" />
                  <span>Get Started</span>
                </Link>
              </>
            )}
          </div>

          {/* Mobile / Tablet: minimal header (Plan Trip lives in bottom bar) */}
          <div className="flex items-center gap-2 lg:hidden">
            {isAuthenticated && isAdmin && (
              <NavLink
                to="/admin"
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-amber-500 px-2.5 text-xs font-semibold text-white active:scale-95"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin</span>
              </NavLink>
            )}
            <button
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-navy-900 transition active:scale-90"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </nav>

        {/* Mobile dropdown drawer: secondary tools only (main 5 tabs live in bottom bar) */}
        <div
          className={`overflow-hidden border-b border-slate-200 bg-white shadow-lg transition-all duration-300 ease-in-out lg:hidden ${
            mobileOpen ? 'max-h-[460px] opacity-100' : 'max-h-0 border-b-0 opacity-0'
          }`}
        >
          <div className="flex flex-col gap-1 px-4 pb-4 pt-2">
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              More Tools
            </p>
            <NavLink
              to="/budget"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition active:scale-95 ${
                  isActive ? 'bg-navy-900 text-white font-semibold' : 'text-slate-700 hover:bg-slate-50'
                }`
              }
            >
              <Wallet className="h-4 w-4 shrink-0" />
              <span>Budget & Expenses</span>
            </NavLink>
            <NavLink
              to="/analytics"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition active:scale-95 ${
                  isActive ? 'bg-navy-900 text-white font-semibold' : 'text-slate-700 hover:bg-slate-50'
                }`
              }
            >
              <BarChart3 className="h-4 w-4 shrink-0" />
              <span>Travel Insights</span>
            </NavLink>
            <NavLink
              to="/maps-weather"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition active:scale-95 ${
                  isActive ? 'bg-navy-900 text-white font-semibold' : 'text-slate-700 hover:bg-slate-50'
                }`
              }
            >
              <Compass className="h-4 w-4 shrink-0" />
              <span>Maps & Weather</span>
            </NavLink>

            {isAuthenticated && (
              <>
                <NavLink
                  to="/preferences"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>My Preferences</span>
                </NavLink>
                <NavLink
                  to="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <User className="h-4 w-4 shrink-0" />
                  <span>Saved Trips & Profile</span>
                </NavLink>
                {isAdmin && (
                  <NavLink
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800"
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Admin</span>
                  </NavLink>
                )}
              </>
            )}

            <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
              {isAuthenticated ? (
                <button onClick={handleLogout} className="btn-secondary w-full">
                  <LogOut className="h-4 w-4" /> Logout
                </button>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary w-full">
                    <LogIn className="h-4 w-4" /> Sign In
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-primary w-full">
                    <UserPlus className="h-4 w-4" /> Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Static spacer equal to fixed header height */}
      <div className="h-16 shrink-0" aria-hidden="true" />
    </>
  );
}
