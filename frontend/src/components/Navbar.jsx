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
  ShieldCheck,
  Wallet,
  LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar({ onOpenAskAi, onOpenPlanner, onOpenWorkspace }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const role = String(user?.role || '').toUpperCase();
  const isAdmin = isAuthenticated && (role === 'ADMIN' || role === 'ROLE_ADMIN');
  const firstName = (user?.name || 'Traveler').trim().split(/\s+/)[0];
  const initial = (user?.name || 'V').trim().charAt(0).toUpperCase();
  const onHome = location.pathname === '/';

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

  const scrollToSection = (id) => {
    setMobileOpen(false);
    if (onHome) {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    navigate(`/#${id}`);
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

  const handleOpenTrips = () => {
    setMenuOpen(false);
    setMobileOpen(false);
    if (onOpenWorkspace) {
      onOpenWorkspace('trips');
    } else {
      navigate('/dashboard');
    }
  };

  const handleOpenAdmin = () => {
    setMenuOpen(false);
    setMobileOpen(false);
    if (onOpenWorkspace) {
      onOpenWorkspace('admin');
    } else {
      navigate('/admin');
    }
  };

  const pillClass = (active) =>
    `inline-flex items-center rounded-full px-3.5 py-1.5 text-[13px] transition-all duration-150 ${
      active
        ? 'bg-[#0F172A] font-semibold text-white'
        : 'font-medium text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#0F172A]'
    }`;

  return (
    <header
      className="sticky top-0 z-50 h-[72px] w-full border-b border-[#E8E4DC] backdrop-blur-md"
      style={{ backgroundColor: 'rgba(250, 249, 246, 0.85)' }}
    >
      <nav className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: Clean VoyageAI compass logo mark */}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap transition-opacity hover:opacity-85"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
            <Compass className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </span>
          <span className="text-[19px] font-bold tracking-tight text-[#0F172A]">
            Voyage<span className="font-editorial text-[23px] font-normal italic text-[#0D5C54]">AI</span>
          </span>
        </Link>

        {/* Center: Compact white pill nav container with ONLY 4 links */}
        <div className="hidden items-center gap-1 rounded-full border border-[#E8E4DC] bg-white p-1 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] lg:flex">
          {onHome ? (
            <button type="button" onClick={() => scrollToSection('explore')} className={pillClass(false)}>
              Explore
            </button>
          ) : (
            <Link to="/destinations" className={pillClass(location.pathname === '/destinations')}>
              Explore
            </Link>
          )}
          <Link to="/itinerary" className={pillClass(location.pathname === '/itinerary')}>
            Plan Trip
          </Link>
          {onHome ? (
            <button type="button" onClick={() => scrollToSection('budget')} className={pillClass(false)}>
              Budget
            </button>
          ) : (
            <Link to="/budget" className={pillClass(location.pathname === '/budget')}>
              Budget
            </Link>
          )}
          <button type="button" onClick={() => scrollToSection('features')} className={pillClass(false)}>
            Features
          </button>
        </div>

        {/* Right: Subtle Ask AI soft-teal pill + primary New Trip + ONE user dropdown */}
        <div className="hidden shrink-0 items-center gap-2.5 whitespace-nowrap lg:flex">
          <button
            type="button"
            onClick={handleAskAi}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#EAF4F2] px-4 text-[13px] font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3] active:scale-[0.98]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask AI</span>
          </button>

          <button
            type="button"
            onClick={handleNewTrip}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0D5C54] px-4 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#09423C] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            <span>New Trip</span>
          </button>

          {isAuthenticated ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-[#E8E4DC] bg-white pl-1.5 pr-3 text-[13px] font-semibold text-[#0F172A] transition hover:border-[#D3CDC2] hover:bg-white active:scale-[0.98]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0F172A] text-xs font-bold text-white">
                  {initial}
                </span>
                <span className="max-w-[100px] truncate">{firstName}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#57534E] transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-12 z-50 w-60 rounded-2xl border border-[#E8E4DC] bg-white p-1.5 shadow-editorial"
                >
                  <div className="border-b border-[#E8E4DC]/70 px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">{user?.name || 'Traveler'}</p>
                    <p className="truncate text-xs text-[#57534E]">{user?.email || (isAdmin ? 'Admin' : 'Member')}</p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleOpenTrips}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6]"
                    >
                      <Bookmark className="h-4 w-4 text-[#0D5C54]" />
                      My Trips &amp; Saved
                    </button>

                    <Link
                      to="/dashboard"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6]"
                    >
                      <LayoutDashboard className="h-4 w-4 text-[#57534E]" />
                      Dashboard
                    </Link>

                    {isAdmin && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleOpenAdmin}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6]"
                      >
                        <ShieldCheck className="h-4 w-4 text-[#0D5C54]" />
                        Admin Panel
                      </button>
                    )}

                    <Link
                      to="/budget"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6]"
                    >
                      <Wallet className="h-4 w-4 text-[#57534E]" />
                      Budget Calculator
                    </Link>
                  </div>

                  <div className="border-t border-[#E8E4DC]/70 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-rose-600 transition hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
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

        {/* Mobile hamburger trigger */}
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={handleAskAi}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-[#EAF4F2] px-3 text-xs font-semibold text-[#0D5C54] active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ask AI</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#0F172A] transition active:scale-95"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {/* Mobile collapsible menu */}
      <div
        className={`overflow-hidden border-b border-[#E8E4DC] bg-[#FAF9F6] shadow-lg transition-all duration-250 ease-out lg:hidden ${
          mobileOpen ? 'max-h-[540px] opacity-100' : 'max-h-0 border-b-0 opacity-0'
        }`}
      >
        <div className="space-y-1 px-4 pb-5 pt-3">
          {onHome ? (
            <button
              type="button"
              onClick={() => scrollToSection('explore')}
              className="flex w-full items-center rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
            >
              Explore
            </button>
          ) : (
            <Link
              to="/destinations"
              onClick={() => setMobileOpen(false)}
              className="flex w-full items-center rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
            >
              Explore
            </Link>
          )}
          <Link
            to="/itinerary"
            onClick={() => setMobileOpen(false)}
            className="flex w-full items-center rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
          >
            Plan Trip
          </Link>
          {onHome ? (
            <button
              type="button"
              onClick={() => scrollToSection('budget')}
              className="flex w-full items-center rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
            >
              Budget
            </button>
          ) : (
            <Link
              to="/budget"
              onClick={() => setMobileOpen(false)}
              className="flex w-full items-center rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
            >
              Budget
            </Link>
          )}
          <button
            type="button"
            onClick={() => scrollToSection('features')}
            className="flex w-full items-center rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
          >
            Features
          </button>

          <div className="my-2 border-t border-[#E8E4DC] pt-3 space-y-2">
            <button type="button" onClick={handleNewTrip} className="btn-primary w-full">
              <Plus className="h-4 w-4" /> New Trip
            </button>

            {isAuthenticated ? (
              <div className="space-y-1 pt-1">
                <button
                  type="button"
                  onClick={handleOpenTrips}
                  className="flex w-full items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
                >
                  <Bookmark className="h-4 w-4 text-[#0D5C54]" /> My Trips &amp; Saved
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenAdmin}
                    className="flex w-full items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-white"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#0D5C54]" /> Admin Panel
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" /> Sign Out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary w-full">
                  <LogIn className="h-4 w-4" /> Sign In
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-dark w-full">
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
