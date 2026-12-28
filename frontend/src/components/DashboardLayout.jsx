import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  LogIn,
  Home,
  Bell,
  Menu,
  X,
} from 'lucide-react';
import MobileBottomNav from './MobileBottomNav';
import { useAuth } from '../context/AuthContext';
import apiClient from '../api/apiClient';

const navSections = [
  {
    heading: 'Plan Your Trip',
    links: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, match: 'exact' },
      { to: '/destinations', label: 'Explore Places', icon: Compass },
      { to: '/preferences', label: 'My Preferences', icon: SlidersHorizontal, match: 'preferences' },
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
      { to: '/preferences?section=settings', label: 'Settings', icon: Settings, match: 'settings' },
      { to: '/admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
    ],
  },
];

function getInitials(name) {
  if (!name) return 'VA';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isLinkActive(link, location) {
  const path = location.pathname;
  const search = location.search || '';
  if (link.match === 'exact') return path === link.to;
  if (link.match === 'preferences') return path === '/preferences' && !search.includes('section=settings');
  if (link.match === 'settings') return path === '/preferences' && search.includes('section=settings');
  const base = link.to.split('?')[0];
  return path === base || (base !== '/' && path.startsWith(`${base}/`));
}

export default function DashboardLayout({
  title,
  subtitle,
  children,
  actions,
  notifications: externalNotifications,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [autoNotifs, setAutoNotifs] = useState(null);
  const notifRef = useRef(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const role = String(user?.role || '').toUpperCase();
  const isAdmin = isAuthenticated && (role === 'ADMIN' || role === 'ROLE_ADMIN');
  const initials = getInitials(user?.name);

  // Close notification popover on outside click
  useEffect(() => {
    if (!notifOpen) return;
    const onClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [notifOpen]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  // Lazily load real reminders for notification bell only when opened on pages that don't pass them
  const handleToggleNotif = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && !externalNotifications && isAuthenticated && autoNotifs === null) {
      Promise.all([
        apiClient.get('/trips').catch(() => ({ data: [] })),
        apiClient.get('/saved-destinations').catch(() => ({ data: [] })),
      ]).then(([tRes, sRes]) => {
        const items = [];
        const today = new Date().toISOString().slice(0, 10);
        const upcoming = (tRes.data || []).filter(
          (t) => t.startDate >= today && t.status !== 'CANCELLED' && t.status !== 'COMPLETED'
        );
        if (upcoming.length > 0) {
          upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate));
          const first = upcoming[0];
          items.push({
            id: `trip-${first.id}`,
            title: `Upcoming: ${first.destinationName}`,
            detail: `Departs ${first.startDate} · ${first.numTravelers} traveler${first.numTravelers > 1 ? 's' : ''}`,
            to: `/trips/${first.id}`,
          });
        }
        const savedCount = (sRes.data || []).length;
        if (savedCount > 0) {
          items.push({
            id: 'saved-places',
            title: `${savedCount} saved destination${savedCount > 1 ? 's' : ''}`,
            detail: 'Tap to review your bookmarked places.',
            to: '/profile',
          });
        }
        setAutoNotifs(items);
      });
    }
  };

  const notifList = externalNotifications ?? autoNotifs ?? [];
  const notifCount = notifList.length;

  const handleLogout = () => {
    setMobileMenuOpen(false);
    logout();
    navigate('/login');
  };

  const renderNavLinks = (isMobile = false) =>
    navSections.map((section) => {
      const visibleLinks = section.links.filter((link) => !link.adminOnly || isAdmin);
      if (visibleLinks.length === 0) return null;
      return (
        <div key={section.heading}>
          <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.08em] text-[#57534E]">
            {section.heading}
          </p>
          <div className="space-y-0.5">
            {visibleLinks.map((link) => {
              const Icon = link.icon;
              const active = isLinkActive(link, location);
              return (
                <Link
                  key={link.label}
                  to={link.to}
                  onClick={() => isMobile && setMobileMenuOpen(false)}
                  className={`group relative flex ${
                    isMobile ? 'min-h-[42px]' : 'min-h-[34px]'
                  } items-center gap-2.5 rounded-xl px-3 ${
                    isMobile ? 'py-2.5' : 'py-1.5'
                  } text-[13px] font-medium transition-all duration-150 ${
                    active
                      ? 'bg-[#EAF4F2] font-semibold text-[#0D5C54]'
                      : 'text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#0F172A]'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r-full bg-[#0D5C54]"
                    />
                  )}
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                      active ? 'text-[#0D5C54]' : 'text-[#57534E] group-hover:text-[#0F172A]'
                    }`}
                  />
                  <span className="truncate">{link.label}</span>
                </Link>
              );
            })}

            {section.heading === 'Account' && isAuthenticated && (
              <button
                type="button"
                onClick={handleLogout}
                className={`group flex w-full ${
                  isMobile ? 'min-h-[42px]' : 'min-h-[34px]'
                } items-center gap-2.5 rounded-xl px-3 ${
                  isMobile ? 'py-2.5' : 'py-1.5'
                } text-[13px] font-medium text-[#57534E] transition-all duration-150 hover:bg-rose-50 hover:text-rose-600`}
              >
                <LogOut className="h-[17px] w-[17px] shrink-0 text-[#57534E] transition-colors group-hover:text-rose-600" />
                <span>Logout</span>
              </button>
            )}
          </div>
        </div>
      );
    });

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] text-[#0F172A]">
      {/* Fixed collapsible desktop sidebar */}
      <aside
        className={`hidden h-screen shrink-0 overflow-hidden border-[#E8E4DC] bg-white transition-[width,opacity] duration-200 ease-out lg:block ${
          sidebarOpen ? 'w-[252px] border-r opacity-100' : 'w-0 border-r-0 opacity-0'
        }`}
      >
        <div
          className={`flex h-full w-[252px] flex-col transition-transform duration-200 ease-out ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Brand */}
          <div className="flex h-16 shrink-0 items-center border-b border-[#E8E4DC] px-5">
            <Link to="/" className="flex items-center gap-2.5 text-lg font-bold text-[#0F172A]">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
                <Compass className="h-4 w-4" />
              </span>
              <span className="tracking-tight">
                Voyage<span className="font-editorial text-[22px] font-normal italic text-[#0D5C54]">AI</span>
              </span>
            </Link>
          </div>

          {/* Navigation — tuned to fit cleanly on 1366x768 laptops without unnecessary scrolling */}
          <nav className="flex-1 space-y-3.5 overflow-y-auto px-3 py-3 no-scrollbar">
            {renderNavLinks(false)}
          </nav>

          {/* Bottom user card */}
          <div className="shrink-0 border-t border-[#E8E4DC] p-3">
            {isAuthenticated ? (
              <Link
                to="/profile"
                className="flex items-center gap-2.5 rounded-2xl bg-[#FAF9F6] p-2.5 ring-1 ring-[#E8E4DC] transition hover:bg-[#EAF4F2]/60"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-xs font-bold text-white">
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-[#0F172A]">{user?.name || 'Traveler'}</p>
                  <p className="truncate text-[11px] text-[#57534E]">
                    {isAdmin ? 'Administrator' : user?.email || 'Traveler'}
                  </p>
                </div>
              </Link>
            ) : (
              <Link to="/login" className="btn-primary w-full justify-center">
                <LogIn className="h-4 w-4" /> Sign In
              </Link>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
        {/* Modern Top Header */}
        <header
          className="sticky top-0 z-30 h-16 w-full shrink-0 border-b border-[#E8E4DC] backdrop-blur-md"
          style={{ backgroundColor: 'rgba(250, 249, 246, 0.88)' }}
        >
          <div className="flex h-full items-center justify-between gap-3 px-3.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {/* Desktop sidebar toggle */}
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E8E4DC] bg-white text-[#475569] transition hover:bg-slate-50 hover:text-[#0F172A] active:scale-95 lg:inline-flex"
                title={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
                aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
              </button>

              {/* Mobile drawer trigger */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E8E4DC] bg-white text-[#0F172A] transition hover:bg-slate-50 active:scale-95 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Mobile brand mark */}
              <Link to="/" className="hidden shrink-0 items-center gap-1.5 sm:flex lg:hidden">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-white">
                  <Compass className="h-4 w-4 text-[#2DD4BF]" />
                </span>
              </Link>

              <div className="min-w-0">
                <h1 className="truncate font-editorial text-2xl font-normal leading-tight text-[#0F172A] sm:text-[26px]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden truncate text-xs text-[#57534E] md:block">{subtitle}</p>
                )}
              </div>
            </div>

            {/* Right controls */}
            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <div className="hidden items-center gap-2 md:flex">{actions}</div>

              <Link
                to="/"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E8E4DC] bg-white px-2.5 text-xs font-semibold text-[#1E293B] transition hover:bg-slate-50 active:scale-95 sm:px-3"
                title="Home"
              >
                <Home className="h-4 w-4 text-[#475569]" />
                <span className="hidden xl:inline">Home</span>
              </Link>

              {/* Notification bell (real data only) */}
              {isAuthenticated && (
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={handleToggleNotif}
                    className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E4DC] bg-white text-[#475569] transition hover:bg-slate-50 hover:text-[#0F172A] active:scale-95"
                    aria-label="Notifications"
                    title="Notifications"
                  >
                    <Bell className="h-4 w-4" />
                    {notifCount > 0 && (
                      <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#0D5C54] ring-2 ring-white" />
                    )}
                  </button>

                  {notifOpen && (
                    <div className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-[#E8E4DC] bg-white p-2 shadow-lg">
                      <div className="flex items-center justify-between px-2.5 py-1.5">
                        <span className="text-xs font-bold text-[#0F172A]">Notifications</span>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#57534E]">
                          {notifCount > 0 ? `${notifCount} active` : 'Up to date'}
                        </span>
                      </div>
                      <div className="mt-1 border-t border-slate-100 pt-1">
                        {notifList.length === 0 ? (
                          <p className="px-2.5 py-4 text-center text-xs text-[#57534E]">
                            No upcoming trip reminders right now.
                          </p>
                        ) : (
                          notifList.map((item) => (
                            <Link
                              key={item.id}
                              to={item.to}
                              onClick={() => setNotifOpen(false)}
                              className="block rounded-lg px-2.5 py-2 transition hover:bg-[#FAF9F6]"
                            >
                              <p className="text-xs font-semibold text-[#0F172A]">{item.title}</p>
                              <p className="mt-0.5 text-[11px] text-[#57534E]">{item.detail}</p>
                            </Link>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Compact user profile avatar */}
              {isAuthenticated && (
                <Link
                  to="/profile"
                  title={user?.name || 'Profile'}
                  className="hidden h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-xs font-bold text-white transition hover:bg-navy-800 active:scale-95 sm:inline-flex"
                >
                  {initials}
                </Link>
              )}
            </div>
          </div>
        </header>

        {/* Single primary vertical scrolling area */}
        <main className="w-full flex-1 overflow-y-auto overflow-x-hidden px-3.5 pb-24 pt-4 sm:px-6 sm:pt-5 lg:px-8 lg:py-6">
          <div className="mx-auto w-full max-w-[1440px] animate-fade-in-up">
            {actions && (
              <div className="mb-3 flex flex-wrap items-center gap-2 md:hidden">{actions}</div>
            )}
            {children}
            <footer className="mt-10 border-t border-[#E8E4DC] pt-4 text-center text-xs text-[#57534E]">
              © {new Date().getFullYear()}{' '}
              <span className="font-semibold text-[#0F172A]">Narendra Gopavarapu</span> — VoyageAI. All rights reserved.
            </footer>
          </div>
        </main>
      </div>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#E8E4DC] px-4">
              <Link
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 font-display text-lg font-extrabold text-[#0F172A]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F172A] text-white">
                  <Compass className="h-4 w-4 text-[#2DD4BF]" />
                </span>
                <span>
                  Voyage<span className="text-[#0D5C54]">AI</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8E4DC] text-[#475569] hover:bg-slate-50 active:scale-95"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
              {renderNavLinks(true)}
            </nav>

            <div className="border-t border-[#E8E4DC] p-3 pb-safe">
              {isAuthenticated ? (
                <Link
                  to="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl bg-[#FAF9F6] p-2.5 ring-1 ring-[#E8E4DC]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-xs font-bold text-white">
                    {initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#0F172A]">{user?.name || 'Traveler'}</p>
                    <p className="truncate text-[11px] text-[#57534E]">
                      {isAdmin ? 'Administrator' : user?.email || 'Traveler'}
                    </p>
                  </div>
                </Link>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn-blue w-full justify-center"
                >
                  <LogIn className="h-4 w-4" /> Sign In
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
