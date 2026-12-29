import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Compass,
  Menu,
  X,
  LogOut,
  LogIn,
  UserPlus,
  Sparkles,
  Plus,
  ChevronDown,
  Bookmark,
  Camera,
  BarChart3,
  Settings,
  ShieldCheck,
  LayoutDashboard,
  Wallet,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';

const CENTER_LINKS = [
  { to: '/', label: 'Home', aliases: [] },
  { to: '/destinations', label: 'Explore', aliases: ['/explore'] },
  { to: '/itinerary', label: 'Trip Planner', aliases: ['/planner'] },
  { to: '/budget', label: 'Budget', aliases: [] },
  { to: '/maps-weather', label: 'Maps & Weather', aliases: [] },
  { to: '/recommendations', label: 'Smart Picks', aliases: [] },
];

// Prefetch lazy route chunks on hover/focus/touch so navigation feels instantaneous
const prefetchedRoutes = new Set();
const ROUTE_LOADERS = {
  '/': () => import('../pages/HomePage'),
  '/destinations': () => import('../pages/DestinationExplorerPage'),
  '/itinerary': () => import('../pages/ItineraryPlannerPage'),
  '/budget': () => import('../pages/BudgetPlannerPage'),
  '/maps-weather': () => import('../pages/MapsWeatherPage'),
  '/recommendations': () => import('../pages/RecommendationsPage'),
  '/chatbot': () => import('../pages/ChatbotPage'),
  '/dashboard': () => import('../pages/DashboardPage'),
};
function prefetchRoute(path) {
  if (prefetchedRoutes.has(path)) return;
  const loader = ROUTE_LOADERS[path];
  if (!loader) return;
  prefetchedRoutes.add(path);
  loader().catch(() => prefetchedRoutes.delete(path));
}

export default function Navbar({ onOpenAskAi, onOpenPlanner }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const { isAuthenticated, user, logout } = useAuth();
  const { currency, setCurrency, currencies } = useCurrency();
  const navigate = useNavigate();
  const location = useLocation();

  const role = String(user?.role || '').toUpperCase();
  const isAdmin = isAuthenticated && (role === 'ADMIN' || role === 'ROLE_ADMIN');
  const firstName = (user?.name || 'Account').trim().split(/\s+/)[0];
  const initial = (user?.name || 'V').trim().charAt(0).toUpperCase();

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    setMenuOpen(false);
    navigate('/');
  };

  const handleAskAi = () => {
    setMobileOpen(false);
    if (onOpenAskAi) {
      onOpenAskAi();
    } else {
      navigate('/chatbot');
    }
  };

  const handleNewTrip = () => {
    setMobileOpen(false);
    if (onOpenPlanner) {
      onOpenPlanner();
    } else {
      navigate('/itinerary');
    }
  };

  const isLinkActive = (link) =>
    location.pathname === link.to || (link.aliases || []).includes(location.pathname);

  const pillClass = (active) =>
    `inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[12.5px] font-medium transition-all duration-150 xl:px-3 ${
      active
        ? 'bg-[#0F172A] font-semibold text-white shadow-sm'
        : 'text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#0F172A]'
    }`;

  return (
    <header
      className="sticky top-0 z-50 h-[62px] w-full shrink-0 border-b border-[#E8E4DC] backdrop-blur-md"
      style={{ backgroundColor: 'rgba(250, 249, 246, 0.9)' }}
    >
      <nav className="mx-auto flex h-full max-w-[1360px] items-center justify-between gap-2 px-4 sm:px-5 lg:px-6">
        {/* Left: VoyageAI compass logo mark */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap transition-opacity hover:opacity-85"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
            <Compass className="h-[16px] w-[16px]" strokeWidth={2.2} />
          </span>
          <span className="font-display text-[17px] font-bold tracking-tight text-[#0F172A] xl:text-[18px]">
            Voyage
            <span className="font-editorial ml-0.5 text-[21px] font-normal italic tracking-normal text-[#0D5C54]">
              AI
            </span>
          </span>
        </Link>

        {/* Center: Compact white pill nav container */}
        <div className="hidden items-center gap-0.5 rounded-full border border-[#E8E4DC] bg-white p-0.5 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)] lg:flex">
          {CENTER_LINKS.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onMouseEnter={() => prefetchRoute(link.to)}
              onFocus={() => prefetchRoute(link.to)}
              onTouchStart={() => prefetchRoute(link.to)}
              className={pillClass(isLinkActive(link))}
            >
              {link.label}
            </Link>
          ))}
        </div>

        {/* Right: Ask AI soft-teal pill + New Trip + ONE profile dropdown */}
        <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap lg:flex">
          <button
            type="button"
            onClick={handleAskAi}
            onMouseEnter={() => prefetchRoute('/chatbot')}
            onFocus={() => prefetchRoute('/chatbot')}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#EAF4F2] px-3 text-[12.5px] font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3] active:scale-[0.98]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            onClick={handleNewTrip}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-[#0D5C54] px-3 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-[#09423C] active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>New Trip</span>
          </button>

          {isAuthenticated && (
            <Link
              to="/dashboard"
              title="Dashboard"
              aria-label="Open Dashboard"
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-[12.5px] font-semibold transition active:scale-[0.98] xl:px-3 ${
                location.pathname === '/dashboard'
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-[#E8E4DC] bg-white text-[#0F172A] hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54]'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">Dashboard</span>
            </Link>
          )}

          {isAuthenticated ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white pl-1 pr-2.5 text-[12.5px] font-semibold text-[#0F172A] transition hover:border-[#D3CDC2] active:scale-[0.98]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-[11px] font-bold leading-none text-white">
                  {initial}
                </span>
                <span className="max-w-[84px] truncate">{firstName}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-[#57534E] transition-transform ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-12 z-50 w-60 rounded-2xl border border-[#E8E4DC] bg-white p-1.5 shadow-editorial"
                >
                  <div className="border-b border-[#E8E4DC]/70 px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">
                      {user?.name || 'Traveler'}
                    </p>
                    <p className="truncate text-xs text-[#57534E]">
                      {user?.email || (isAdmin ? 'Admin' : 'Member')}
                    </p>
                  </div>

                  <div className="py-1">
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6]"
                    >
                      <Bookmark className="h-4 w-4 text-[#0D5C54]" />
                      My Trips &amp; Saved
                    </Link>

                    <Link
                      to="/image-recognition"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6]"
                    >
                      <Camera className="h-4 w-4 text-[#57534E]" />
                      Photo Finder
                    </Link>

                    <Link
                      to="/analytics"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6]"
                    >
                      <BarChart3 className="h-4 w-4 text-[#57534E]" />
                      Travel Insights
                    </Link>

                    <Link
                      to="/preferences"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6]"
                    >
                      <Settings className="h-4 w-4 text-[#57534E]" />
                      Settings
                    </Link>

                    {isAdmin && (
                      <Link
                        to="/admin"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-[#0D5C54] transition hover:bg-[#EAF4F2]"
                      >
                        <ShieldCheck className="h-4 w-4 text-[#0D5C54]" />
                        Admin
                      </Link>
                    )}
                    <div className="mt-1 border-t border-[#E8E4DC]/70 px-3 pt-2 pb-1">
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">Currency</p>
                      <div className="flex flex-wrap gap-1">
                        {currencies.map((c) => (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => setCurrency(c.code)}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold transition ${
                              currency === c.code
                                ? 'bg-[#0D5C54] text-white'
                                : 'border border-[#E8E4DC] bg-[#FAF9F6] text-[#57534E] hover:text-[#0F172A]'
                            }`}
                          >
                            {c.symbol} {c.code}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[#E8E4DC]/70 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-rose-600 transition hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white px-4 text-[13px] font-semibold text-[#0F172A] transition hover:border-[#D3CDC2]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </Link>
          )}
        </div>

        {/* Mobile: clean minimal app bar (Home, Explore, Plan Trip, Ask AI, Dashboard live in bottom bar) */}
        <div className="flex items-center lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#0F172A] transition active:scale-95"
            aria-label="Toggle more menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {/* Mobile collapsible menu — ONLY extra tools & account (zero repetition with bottom bar) */}
      <div
        className={`overflow-y-auto border-b border-[#E8E4DC] bg-[#FAF9F6] shadow-lg transition-all duration-200 ease-out pb-safe lg:hidden ${
          mobileOpen ? 'max-h-[calc(100dvh-62px)] opacity-100' : 'max-h-0 overflow-hidden border-b-0 opacity-0'
        }`}
      >
        <div className="space-y-1 px-4 pb-5 pt-3">
          <p className="px-4 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#57534E]">
            More Tools
          </p>

          <Link
            to="/budget"
            onClick={() => setMobileOpen(false)}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
              location.pathname === '/budget'
                ? 'bg-[#EAF4F2] font-semibold text-[#0D5C54]'
                : 'text-[#0F172A] hover:bg-white'
            }`}
          >
            <Wallet className="h-4 w-4 text-[#0D5C54]" /> Budget &amp; Expenses
          </Link>

          <Link
            to="/maps-weather"
            onClick={() => setMobileOpen(false)}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
              location.pathname === '/maps-weather'
                ? 'bg-[#EAF4F2] font-semibold text-[#0D5C54]'
                : 'text-[#0F172A] hover:bg-white'
            }`}
          >
            <MapPin className="h-4 w-4 text-[#0D5C54]" /> Maps &amp; Weather
          </Link>

          <Link
            to="/recommendations"
            onClick={() => setMobileOpen(false)}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
              location.pathname === '/recommendations'
                ? 'bg-[#EAF4F2] font-semibold text-[#0D5C54]'
                : 'text-[#0F172A] hover:bg-white'
            }`}
          >
            <Sparkles className="h-4 w-4 text-[#0D5C54]" /> Smart Picks
          </Link>

          <Link
            to="/image-recognition"
            onClick={() => setMobileOpen(false)}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
              location.pathname === '/image-recognition' || location.pathname === '/photo-finder'
                ? 'bg-[#EAF4F2] font-semibold text-[#0D5C54]'
                : 'text-[#0F172A] hover:bg-white'
            }`}
          >
            <Camera className="h-4 w-4 text-[#57534E]" /> Photo Finder
          </Link>

          <Link
            to="/analytics"
            onClick={() => setMobileOpen(false)}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium transition ${
              location.pathname === '/analytics' || location.pathname === '/insights'
                ? 'bg-[#EAF4F2] font-semibold text-[#0D5C54]'
                : 'text-[#0F172A] hover:bg-white'
            }`}
          >
            <BarChart3 className="h-4 w-4 text-[#57534E]" /> Travel Insights
          </Link>

          <div className="my-2 border-t border-[#E8E4DC] pt-3">
            <p className="px-4 pb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#57534E]">
              Currency
            </p>
            <div className="flex flex-wrap gap-1.5 px-4 pb-2">
              {currencies.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setCurrency(c.code)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    currency === c.code
                      ? 'bg-[#0D5C54] text-white'
                      : 'border border-[#E8E4DC] bg-white text-[#57534E]'
                  }`}
                >
                  {c.symbol} {c.code}
                </button>
              ))}
            </div>
          </div>

          <div className="my-2 border-t border-[#E8E4DC] pt-3 space-y-1">
            {isAuthenticated ? (
              <>
                <p className="px-4 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#57534E]">
                  Account ({firstName})
                </p>
                <Link
                  to="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
                >
                  <Bookmark className="h-4 w-4 text-[#0D5C54]" /> My Trips &amp; Saved
                </Link>
                <Link
                  to="/preferences"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
                >
                  <Settings className="h-4 w-4 text-[#57534E]" /> Settings
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#0D5C54] hover:bg-[#EAF4F2]"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#0D5C54]" /> Admin
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" /> Logout
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary min-h-[44px] w-full">
                  <LogIn className="h-4 w-4" /> Sign In
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-dark min-h-[44px] w-full">
                  <UserPlus className="h-4 w-4" /> Join
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
