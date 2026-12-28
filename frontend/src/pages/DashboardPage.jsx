import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import {
  CalendarDays,
  Heart,
  Sparkles,
  Wallet,
  MessageSquare,
  Camera,
  MapPin,
  BarChart3,
  ArrowRight,
  Pencil,
  Trash2,
  ShieldCheck,
  Compass,
  Users,
  PlaneTakeoff,
  AlertCircle,
  RefreshCw,
  CalendarPlus,
  ChevronRight,
  Sun,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

const TRAVEL_TOOLS = [
  {
    to: '/destinations',
    label: 'Explore Places',
    desc: 'Browse curated & worldwide spots',
    icon: Compass,
    iconWrap: 'bg-[#EAF4F2] text-[#0D5C54]',
  },
  {
    to: '/itinerary',
    label: 'AI Trip Planner',
    desc: 'Day-wise plans with real routes',
    icon: CalendarDays,
    iconWrap: 'bg-[#EAF4F2] text-[#0D5C54]',
  },
  {
    to: '/recommendations',
    label: 'Smart Picks',
    desc: 'Matches tailored to your style',
    icon: Sparkles,
    iconWrap: 'bg-[#FAF9F6] text-[#0F172A] ring-1 ring-[#E8E4DC]',
  },
  {
    to: '/chatbot',
    label: 'Ask AI',
    desc: 'Instant guides, food & packing tips',
    icon: MessageSquare,
    iconWrap: 'bg-[#EAF4F2] text-[#0D5C54]',
  },
  {
    to: '/budget',
    label: 'Budget & Expenses',
    desc: 'Estimate costs & log spending',
    icon: Wallet,
    iconWrap: 'bg-[#FEF3C7]/70 text-[#B45309]',
  },
  {
    to: '/maps-weather',
    label: 'Maps & Weather',
    desc: 'Live forecasts & distance checks',
    icon: MapPin,
    iconWrap: 'bg-[#FAF9F6] text-[#0F172A] ring-1 ring-[#E8E4DC]',
  },
  {
    to: '/analytics',
    label: 'Travel Insights',
    desc: 'Seasons, ratings & price trends',
    icon: BarChart3,
    iconWrap: 'bg-[#EAF4F2] text-[#0D5C54]',
  },
  {
    to: '/image-recognition',
    label: 'Photo Finder',
    desc: 'Identify any place from a photo',
    icon: Camera,
    iconWrap: 'bg-[#FAF9F6] text-[#0F172A] ring-1 ring-[#E8E4DC]',
  },
];

const EXPENSE_COLORS = ['#0D5C54', '#0F172A', '#64748B', '#D97706', '#16766C', '#E11D48'];

const STATUS_BADGES = {
  PLANNED: 'bg-[#EAF4F2] text-[#0D5C54] border-[#D2E7E3]',
  ONGOING: 'bg-[#EAF4F2] text-[#09423C] border-[#D2E7E3]',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  CANCELLED: 'bg-[#FAF9F6] text-[#57534E] border-[#E8E4DC]',
};

function formatCurrency(val) {
  const num = Number(val) || 0;
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDayMonth(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function SafeImage({ src, alt, className, fallbackClassName = 'h-6 w-6' }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0F172A] text-white/70">
        <MapPin className={fallbackClassName} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function EmptyTripsIllustration() {
  return (
    <svg
      viewBox="0 0 180 120"
      className="mx-auto h-28 w-44 text-[#0F172A]"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="90" cy="62" r="46" fill="#EAF4F2" />
      <circle cx="90" cy="62" r="34" stroke="#BFDBFE" strokeDasharray="5 5" strokeWidth="1.5" />
      <path
        d="M42 78 C66 44, 114 44, 138 78"
        stroke="#0D5C54"
        strokeWidth="2"
        strokeDasharray="4 4"
        strokeLinecap="round"
      />
      <rect x="64" y="64" width="52" height="32" rx="7" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <rect x="78" y="58" width="24" height="8" rx="3" fill="#0F172A" />
      <line x1="78" y1="64" x2="78" y2="96" stroke="#E8E4DC" strokeWidth="2" />
      <line x1="102" y1="64" x2="102" y2="96" stroke="#E8E4DC" strokeWidth="2" />
      <circle cx="90" cy="80" r="6" fill="#EAF4F2" stroke="#0D5C54" strokeWidth="1.5" />
      <path
        d="M126 36 L142 32 L134 45 L132 39 L126 36 Z"
        fill="#0D5C54"
      />
      <circle cx="50" cy="40" r="4" fill="#0D5C54" />
    </svg>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-44 rounded-2xl bg-slate-200/70" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-xl bg-slate-200/70" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="h-72 rounded-xl bg-slate-200/70 xl:col-span-8" />
        <div className="h-72 rounded-xl bg-slate-200/70 xl:col-span-4" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const role = String(user?.role || '').toUpperCase();
  const isAdmin = role === 'ADMIN' || role === 'ROLE_ADMIN';
  const firstName = (user?.name || 'Traveler').trim().split(/\s+/)[0];

  const [trips, setTrips] = useState([]);
  const [savedPlaces, setSavedPlaces] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [preferences, setPreferences] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tripsRes, savedRes, destRes, prefRes] = await Promise.all([
        apiClient.get('/trips'),
        apiClient.get('/saved-destinations'),
        apiClient.get('/destinations'),
        apiClient.get('/preferences').catch(() => ({ data: null })),
      ]);

      const tripList = Array.isArray(tripsRes.data) ? tripsRes.data : [];
      setTrips(tripList);
      setSavedPlaces(Array.isArray(savedRes.data) ? savedRes.data : []);
      setCatalog(Array.isArray(destRes.data) ? destRes.data : []);
      setPreferences(prefRes?.data || null);

      // Load real recorded expenses for each trip (graceful per-trip fallback)
      if (tripList.length > 0) {
        const expResults = await Promise.allSettled(
          tripList.map((t) => apiClient.get(`/trips/${t.id}/expenses`))
        );
        const allExpenses = expResults.flatMap((res) =>
          res.status === 'fulfilled' && Array.isArray(res.value.data) ? res.value.data : []
        );
        setExpenses(allExpenses);
      } else {
        setExpenses([]);
      }
    } catch (err) {
      setError(err.message || 'Unable to load your dashboard right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Map catalog by ID and lowercased name for crisp destination photos on trip cards
  const catalogMaps = useMemo(() => {
    const byId = new Map();
    const byName = new Map();
    catalog.forEach((d) => {
      byId.set(d.id, d);
      if (d.name) byName.set(d.name.toLowerCase(), d);
    });
    return { byId, byName };
  }, [catalog]);

  const savedDestIds = useMemo(
    () => new Set(savedPlaces.map((s) => s.destination?.id).filter(Boolean)),
    [savedPlaces]
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  // Derived real statistics (zero fake numbers)
  const stats = useMemo(() => {
    const upcomingTrips = trips
      .filter(
        (t) =>
          t.status !== 'CANCELLED' &&
          t.status !== 'COMPLETED' &&
          (t.endDate ? t.endDate >= todayIso : t.startDate >= todayIso)
      )
      .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

    const completedCount = trips.filter((t) => t.status === 'COMPLETED').length;
    const savedCountries = new Set(
      savedPlaces.map((s) => s.destination?.country).filter(Boolean)
    ).size;

    const totalPlannedBudget = trips.reduce((acc, t) => acc + (Number(t.plannedBudget) || 0), 0);
    const totalExpenses = expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
    const remainingBudget = totalPlannedBudget - totalExpenses;

    // Group real expenses by category for donut chart
    const catTotals = new Map();
    expenses.forEach((e) => {
      const cat = e.category || 'Other';
      catTotals.set(cat, (catTotals.get(cat) || 0) + (Number(e.amount) || 0));
    });
    const expenseBreakdown = Array.from(catTotals.entries())
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value);

    return {
      totalTrips: trips.length,
      completedCount,
      savedCount: savedPlaces.length,
      savedCountries,
      upcomingTrips,
      upcomingCount: upcomingTrips.length,
      nextTripDate: upcomingTrips[0]?.startDate || null,
      totalPlannedBudget,
      totalExpenses,
      remainingBudget,
      expenseCount: expenses.length,
      expenseBreakdown,
    };
  }, [trips, savedPlaces, expenses, todayIso]);

  // Prioritize upcoming trips first, then past/other trips
  const displayedTrips = useMemo(() => {
    const upcomingIds = new Set(stats.upcomingTrips.map((t) => t.id));
    const others = trips
      .filter((t) => !upcomingIds.has(t.id))
      .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
    return [...stats.upcomingTrips, ...others].slice(0, 4);
  }, [trips, stats.upcomingTrips]);

  // Pick scenic hero image from real destination catalog (prefer iconic photographed places)
  const heroDestination = useMemo(() => {
    if (catalog.length === 0) return null;
    const preferred = ['Santorini', 'Swiss Alps', 'Paris', 'Kyoto', 'Maldives', 'Jaipur', 'Udaipur', 'Goa'];
    for (const name of preferred) {
      const found = catalogMaps.byName.get(name.toLowerCase());
      if (found?.imageUrl) return found;
    }
    return catalog.find((d) => Boolean(d.imageUrl)) || null;
  }, [catalog, catalogMaps]);

  // Recommended for You: real catalog ranked by saved preferences (interests + budget) or rating/popularity
  const recommended = useMemo(() => {
    const withImages = catalog.filter((d) => d.name && d.country);
    if (withImages.length === 0) return [];

    const interestSet = new Set(
      (preferences?.travelInterests || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    const prefDays = Number(preferences?.tripDurationDays) || 4;
    const prefTravelers = Number(preferences?.numTravelers) || 2;
    const dailyCap =
      preferences?.budgetAmount && prefDays > 0 && prefTravelers > 0
        ? Number(preferences.budgetAmount) / (prefDays * prefTravelers)
        : 0;

    return [...withImages]
      .sort((a, b) => {
        const score = (d) => {
          let s = (Number(d.rating) || 0) * 10 + (Number(d.popularityScore) || 0) * 0.2;
          if (d.imageUrl) s += 8;
          if (interestSet.size > 0 && d.category && interestSet.has(d.category.toLowerCase())) {
            s += 25;
          }
          if (dailyCap > 0 && Number(d.avgDailyCost) > 0 && Number(d.avgDailyCost) <= dailyCap * 1.15) {
            s += 10;
          }
          return s;
        };
        return score(b) - score(a);
      })
      .slice(0, 4);
  }, [catalog, preferences]);

  // Real notifications fed to DashboardLayout header bell
  const headerNotifications = useMemo(() => {
    const list = [];
    if (stats.upcomingTrips.length > 0) {
      const next = stats.upcomingTrips[0];
      list.push({
        id: `upcoming-${next.id}`,
        title: `Upcoming trip: ${next.destinationName}`,
        detail: `Departs ${formatShortDate(next.startDate)} · ${next.numTravelers} traveler${next.numTravelers > 1 ? 's' : ''}`,
        to: `/trips/${next.id}`,
      });
    }
    if (stats.totalPlannedBudget > 0 && stats.remainingBudget < 0) {
      list.push({
        id: 'budget-alert',
        title: 'Expenses exceeded planned budget',
        detail: `${formatCurrency(Math.abs(stats.remainingBudget))} over estimated total.`,
        to: '/budget',
      });
    }
    if (stats.savedCount > 0) {
      list.push({
        id: 'saved-count',
        title: `${stats.savedCount} saved destination${stats.savedCount > 1 ? 's' : ''}`,
        detail: 'Ready to turn into a day-by-day itinerary.',
        to: '/profile',
      });
    }
    return list;
  }, [stats]);

  const handleDeleteTrip = async (tripId, title) => {
    if (!window.confirm(`Delete "${title}"?`)) return;
    setActionMsg('');
    try {
      await apiClient.delete(`/trips/${tripId}`);
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
      setExpenses((prev) => prev.filter((e) => e.tripId !== tripId));
      setActionMsg(`Deleted "${title}".`);
    } catch (err) {
      setError(err.message || 'Could not delete trip.');
    }
  };

  const handleToggleFavorite = async (dest) => {
    if (!dest?.id) return;
    const isSaved = savedDestIds.has(dest.id);
    setActionMsg('');
    try {
      if (isSaved) {
        await apiClient.delete(`/saved-destinations/${dest.id}`);
        setSavedPlaces((prev) => prev.filter((item) => item.destination?.id !== dest.id));
        setActionMsg(`Removed "${dest.name}" from saved destinations.`);
      } else {
        const { data } = await apiClient.post(`/saved-destinations/${dest.id}`, {});
        setSavedPlaces((prev) => [data, ...prev]);
        setActionMsg(`Saved "${dest.name}" to your destinations.`);
      }
    } catch (err) {
      setError(err.message || 'Could not update saved destination.');
    }
  };

  const budgetUsedPct =
    stats.totalPlannedBudget > 0
      ? Math.min(100, Math.round((stats.totalExpenses / stats.totalPlannedBudget) * 100))
      : 0;

  return (
    <DashboardLayout
      title={`Welcome Back, ${firstName}!`}
      subtitle="Your next adventure starts here. Plan, track, and explore with VoyageAI."
      notifications={headerNotifications}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Link to="/admin" className="btn-secondary h-9 px-3 py-0 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0D5C54]" /> Admin
            </Link>
          )}
          <Link to="/chatbot" className="btn-soft-teal h-9 px-3 py-0 text-xs">
            <MessageSquare className="h-3.5 w-3.5 text-[#0D5C54]" /> Ask AI
          </Link>
          <Link to="/itinerary" className="btn-primary h-9 px-3.5 py-0 text-xs">
            <CalendarPlus className="h-3.5 w-3.5" /> Plan Trip
          </Link>
        </div>
      }
    >
      {/* Inline error / action notice */}
      {error && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      )}

      {actionMsg && !error && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-teal-200 bg-[#EAF4F2] px-4 py-2.5 text-xs font-medium text-teal-800">
          <span>{actionMsg}</span>
          <button
            type="button"
            onClick={() => setActionMsg('')}
            className="font-semibold text-teal-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          {/* 1. Compact Scenic Personalized Hero Card */}
          <section className="relative overflow-hidden rounded-3xl border border-[#0B3A36]/15 bg-[#0B3A36] shadow-editorial">
            {/* Scenic photo on the right with crisp edge fade */}
            {heroDestination?.imageUrl && !heroImgFailed && (
              <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 md:block lg:w-[52%]">
                <img
                  src={heroDestination.imageUrl}
                  alt={heroDestination.name}
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover object-center opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0B3A36] via-[#0B3A36]/70 to-transparent" />
              </div>
            )}

            <div className="relative z-10 flex flex-col justify-between gap-4 px-6 py-7 sm:px-8 sm:py-8 md:max-w-[60%] lg:max-w-[56%]">
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#BFE2DC] backdrop-blur-sm">
                  <Sparkles className="h-3 w-3" />
                  Welcome Back, {firstName}
                </p>
                <h2 className="mt-3 font-editorial text-3xl font-normal leading-tight text-white sm:text-4xl">
                  Where will your next journey take you?
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#E0EFEA]">
                  Let VoyageAI plan your perfect trip with personalized recommendations and intelligent itineraries.
                </p>
              </div>

              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap">
                <Link
                  to="/itinerary"
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-[#0B3A36] shadow-sm transition hover:bg-[#FAF9F6] active:scale-[0.98]"
                >
                  <CalendarPlus className="h-4 w-4" /> Plan a New Trip
                </Link>
                <Link
                  to="/destinations"
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 py-2 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-[0.98]"
                >
                  <Compass className="h-4 w-4" /> Explore Destinations
                </Link>
              </div>
            </div>

            {heroDestination?.name && (
              <div className="pointer-events-none absolute bottom-3.5 right-4 z-10 hidden items-center gap-1.5 rounded-full bg-[#0F172A]/60 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm md:inline-flex">
                <MapPin className="h-3 w-3 text-[#BFE2DC]" />
                {heroDestination.name}, {heroDestination.country}
              </div>
            )}
          </section>

          {/* 2. Four Compact Real-Data Travel Statistics */}
          <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4 lg:gap-4">
            <Link to="/profile" className="card-interactive flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#57534E]">Total Trips</p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#0F172A] sm:text-[26px]">
                  {stats.totalTrips}
                </p>
                <p className="mt-1 truncate text-[11px] text-[#57534E]">
                  {stats.totalTrips === 0
                    ? 'Ready for your first trip'
                    : `${stats.completedCount} completed`}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF4F2] text-[#0D5C54]">
                <CalendarDays className="h-5 w-5" />
              </span>
            </Link>

            <Link to="/profile" className="card-interactive flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#57534E]">Saved Destinations</p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#0F172A] sm:text-[26px]">
                  {stats.savedCount}
                </p>
                <p className="mt-1 truncate text-[11px] text-[#57534E]">
                  {stats.savedCount === 0
                    ? 'Bookmark places you love'
                    : `Across ${stats.savedCountries} countr${stats.savedCountries === 1 ? 'y' : 'ies'}`}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <Heart className="h-5 w-5" />
              </span>
            </Link>

            <Link to="/itinerary" className="card-interactive flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#57534E]">Upcoming Trips</p>
                <p className="mt-1.5 font-display text-2xl font-extrabold text-[#0F172A] sm:text-[26px]">
                  {stats.upcomingCount}
                </p>
                <p className="mt-1 truncate text-[11px] text-[#57534E]">
                  {stats.nextTripDate
                    ? `Next: ${formatDayMonth(stats.nextTripDate)}`
                    : 'None scheduled yet'}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF4F2] text-[#0D5C54]">
                <PlaneTakeoff className="h-5 w-5" />
              </span>
            </Link>

            <Link to="/budget" className="card-interactive flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#57534E]">Total Travel Expenses</p>
                <p className="mt-1.5 truncate font-display text-xl font-extrabold text-[#0F172A] sm:text-[26px]">
                  {formatCurrency(stats.totalExpenses)}
                </p>
                <p className="mt-1 truncate text-[11px] text-[#57534E]">
                  {stats.expenseCount === 0
                    ? 'No expenses logged yet'
                    : `${stats.expenseCount} recorded entr${stats.expenseCount === 1 ? 'y' : 'ies'}`}
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Wallet className="h-5 w-5" />
              </span>
            </Link>
          </section>

          {/* 3. Asymmetric Core Section: Upcoming Trips + Budget Overview + AI Assistant */}
          <section className="grid gap-5 xl:grid-cols-12">
            {/* Left: Your Upcoming Trips */}
            <div className="card flex flex-col xl:col-span-8">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0F172A] sm:text-[17px]">
                    Your Upcoming Trips
                  </h2>
                  <p className="text-xs text-[#57534E]">
                    {stats.upcomingCount > 0
                      ? `${stats.upcomingCount} upcoming · ${stats.totalTrips} total saved`
                      : 'Manage and revisit your planned itineraries'}
                  </p>
                </div>
                <Link
                  to="/profile"
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0D5C54] hover:underline"
                >
                  View all <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {displayedTrips.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
                  <EmptyTripsIllustration />
                  <h3 className="mt-2 font-display text-base font-bold text-[#0F172A]">
                    No trips planned yet
                  </h3>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#57534E]">
                    Tell VoyageAI your destination, dates, and budget to generate a day-by-day itinerary with real routes and stays.
                  </p>
                  <Link to="/itinerary" className="btn-blue mt-4 h-9 px-4 text-xs">
                    <CalendarPlus className="h-4 w-4" /> Plan Your First Trip
                  </Link>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {displayedTrips.map((trip) => {
                    const destMeta =
                      catalogMaps.byId.get(trip.destinationId) ||
                      catalogMaps.byName.get((trip.destinationName || '').toLowerCase());
                    const badgeCls = STATUS_BADGES[trip.status] || STATUS_BADGES.PLANNED;
                    return (
                      <article
                        key={trip.id}
                        className="group flex flex-col gap-3 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6]/60 p-3 transition hover:border-slate-300 hover:bg-white sm:flex-row sm:items-center"
                      >
                        <Link
                          to={`/trips/${trip.id}`}
                          className="relative h-32 w-full shrink-0 overflow-hidden rounded-lg bg-[#0F172A] sm:h-24 sm:w-32"
                        >
                          <SafeImage
                            src={destMeta?.imageUrl}
                            alt={trip.destinationName}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                          <span
                            className={`absolute left-2 top-2 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide shadow-sm bg-white/95 ${badgeCls}`}
                          >
                            {trip.status}
                          </span>
                        </Link>

                        <div className="min-w-0 flex-1">
                          <Link to={`/trips/${trip.id}`} className="block">
                            <h3 className="truncate font-display text-sm font-bold text-[#0F172A] group-hover:text-[#0D5C54] sm:text-[15px]">
                              {trip.destinationName}
                              {trip.country && (
                                <span className="ml-1.5 font-sans text-xs font-normal text-[#57534E]">
                                  {trip.country}
                                </span>
                              )}
                            </h3>
                            <p className="truncate text-xs text-[#57534E]">{trip.title}</p>
                          </Link>

                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="h-3.5 w-3.5 text-[#57534E]" />
                              {formatShortDate(trip.startDate)} → {formatShortDate(trip.endDate)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-[#57534E]" />
                              {trip.numTravelers} traveler{trip.numTravelers > 1 ? 's' : ''}
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A]">
                              <Wallet className="h-3.5 w-3.5 text-[#0D5C54]" />
                              {formatCurrency(trip.plannedBudget)}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 pt-2.5 sm:justify-end sm:border-t-0 sm:pt-0">
                          <Link
                            to={`/trips/${trip.id}`}
                            className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-[#0F172A] px-3 text-xs font-semibold text-white transition hover:bg-navy-800 sm:flex-none"
                          >
                            View Trip <ArrowRight className="h-3 w-3" />
                          </Link>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => navigate(`/trips/${trip.id}?edit=1`)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E8E4DC] bg-white text-[#475569] transition hover:bg-slate-50 hover:text-[#0F172A]"
                              title="Edit trip"
                              aria-label={`Edit ${trip.title}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTrip(trip.id, trip.title)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E8E4DC] bg-white text-[#57534E] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                              title="Delete trip"
                              aria-label={`Delete ${trip.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Stack: Budget Overview + AI Travel Assistant Quick Access */}
            <div className="flex flex-col gap-5 xl:col-span-4">
              {/* Budget Overview */}
              <div className="card flex-1">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <h2 className="font-display text-base font-bold text-[#0F172A]">Budget Overview</h2>
                  <Link
                    to="/budget"
                    className="text-xs font-semibold text-[#0D5C54] hover:underline"
                  >
                    Open tool
                  </Link>
                </div>

                <div className="mt-3.5 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#57534E]">Estimated Trip Budget</span>
                    <span className="font-semibold text-[#0F172A]">
                      {formatCurrency(stats.totalPlannedBudget)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#57534E]">Actual Recorded Expenses</span>
                    <span className="font-semibold text-[#0D5C54]">
                      {formatCurrency(stats.totalExpenses)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-xs font-semibold text-[#1E293B]">Remaining Budget</span>
                    <span
                      className={`font-display text-base font-extrabold ${
                        stats.remainingBudget < 0 ? 'text-rose-600' : 'text-[#0F172A]'
                      }`}
                    >
                      {stats.remainingBudget < 0 ? '-' : ''}
                      {formatCurrency(Math.abs(stats.remainingBudget))}
                    </span>
                  </div>
                </div>

                {/* Progress bar */}
                {stats.totalPlannedBudget > 0 && (
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] font-medium text-[#57534E]">
                      <span>Budget used</span>
                      <span>{budgetUsedPct}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          stats.remainingBudget < 0 ? 'bg-rose-500' : 'bg-[#0D5C54]'
                        }`}
                        style={{ width: `${budgetUsedPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Chart ONLY when real recorded expense breakdown exists */}
                {stats.expenseBreakdown.length > 0 ? (
                  <div className="mt-4">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#57534E]">
                      Expense Breakdown
                    </p>
                    <div className="flex items-center gap-3">
                      <div className="h-28 w-28 shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={stats.expenseBreakdown}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={30}
                              outerRadius={48}
                              paddingAngle={2}
                            >
                              {stats.expenseBreakdown.map((entry, idx) => (
                                <Cell
                                  key={entry.name}
                                  fill={EXPENSE_COLORS[idx % EXPENSE_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <Tooltip
                              formatter={(val) => formatCurrency(val)}
                              contentStyle={{
                                borderRadius: '10px',
                                border: '1px solid #E8E4DC',
                                fontSize: '12px',
                              }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <ul className="min-w-0 flex-1 space-y-1.5 text-xs">
                        {stats.expenseBreakdown.slice(0, 4).map((entry, idx) => (
                          <li key={entry.name} className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5 text-[#475569]">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: EXPENSE_COLORS[idx % EXPENSE_COLORS.length] }}
                              />
                              <span className="truncate">{entry.name}</span>
                            </span>
                            <span className="shrink-0 font-semibold text-[#0F172A]">
                              {formatCurrency(entry.value)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 rounded-lg bg-[#FAF9F6] px-3 py-2.5 text-xs text-[#57534E]">
                    Log trip expenses inside{' '}
                    <Link to="/budget" className="font-semibold text-[#0D5C54] hover:underline">
                      Budget &amp; Expenses
                    </Link>{' '}
                    to view your live category chart.
                  </p>
                )}
              </div>

              {/* AI Travel Assistant Quick Access */}
              <div className="rounded-3xl border border-[#D2E7E3] bg-[#EAF4F2] p-5 text-[#0F172A] shadow-card">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0D5C54] text-white">
                  <Sparkles className="h-5 w-5" />
                </span>
                <h2 className="mt-3 font-editorial text-2xl leading-snug text-[#0F172A]">
                  Need help planning your next adventure?
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                  Ask VoyageAI for destinations, itineraries, budget ideas and travel suggestions.
                </p>
                <Link
                  to="/chatbot"
                  className="mt-4 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full bg-[#0D5C54] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#09423C] active:scale-[0.98]"
                >
                  <MessageSquare className="h-4 w-4" /> Chat with AI
                </Link>
              </div>
            </div>
          </section>

          {/* 4. Recommended for You (real catalog ranked by user preferences / ratings) */}
          {recommended.length > 0 && (
            <section>
              <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    Recommended for You
                  </h2>
                  <p className="text-xs text-[#57534E]">
                    {preferences?.travelInterests
                      ? `Tailored using your saved interests (${preferences.travelInterests})`
                      : 'Top-rated destinations — set your travel preferences for tighter matches'}
                  </p>
                </div>
                <Link
                  to="/recommendations"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C54] hover:underline"
                >
                  See Smart Picks <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {recommended.map((dest) => {
                  const isSaved = savedDestIds.has(dest.id);
                  return (
                    <article
                      key={dest.id}
                      className="group flex flex-col overflow-hidden rounded-xl border border-[#E8E4DC] bg-white shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card-hover"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0F172A]">
                        <SafeImage
                          src={dest.imageUrl}
                          alt={dest.name}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          fallbackClassName="h-7 w-7"
                        />
                        <span className="absolute left-2.5 top-2.5 rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-bold text-[#0F172A] shadow-sm">
                          {dest.category}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleFavorite(dest)}
                          aria-label={isSaved ? `Remove ${dest.name}` : `Save ${dest.name}`}
                          className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm transition hover:bg-white active:scale-90 ${
                            isSaved ? 'text-rose-500' : 'text-[#475569] hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500' : ''}`} />
                        </button>
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        <div className="min-w-0">
                          <h3 className="truncate font-display text-[15px] font-bold text-[#0F172A]">
                            {dest.name}
                          </h3>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-[#57534E]">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{dest.country}</span>
                          </p>
                        </div>

                        <p className="mt-2 flex-1 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                          {dest.description}
                        </p>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#0F172A]">
                              {dest.avgDailyCost != null
                                ? `${formatCurrency(dest.avgDailyCost)}/day`
                                : 'Flexible'}
                            </p>
                            {dest.bestSeason && (
                              <p className="inline-flex items-center gap-1 truncate text-[11px] text-[#57534E]">
                                <Sun className="h-3 w-3 text-amber-500" />
                                {dest.bestSeason}
                              </p>
                            )}
                          </div>
                          <Link
                            to={`/destinations?q=${encodeURIComponent(dest.name)}`}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54] hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                          >
                            Explore <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5. Saved Destinations (Separate real-data section) */}
          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F172A]">
                  Saved Destinations
                </h2>
                <p className="text-xs text-[#57534E]">
                  Places you&apos;ve bookmarked for future itineraries
                </p>
              </div>
              <Link
                to="/destinations"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C54] hover:underline"
              >
                Explore more <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {savedPlaces.length === 0 ? (
              <div className="flex flex-col items-center justify-between gap-3 rounded-xl bg-[#FAF9F6] px-4 py-5 text-center sm:flex-row sm:text-left">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
                    <Heart className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">No saved destinations yet</p>
                    <p className="text-xs text-[#57534E]">
                      Tap the heart icon on any place to keep your wishlist handy here.
                    </p>
                  </div>
                </div>
                <Link to="/destinations" className="btn-secondary h-9 shrink-0 px-4 text-xs">
                  Browse Places
                </Link>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {savedPlaces.slice(0, 8).map((item) => {
                  const d = item.destination;
                  if (!d) return null;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6]/60 p-2.5 transition hover:border-slate-300 hover:bg-white"
                    >
                      <Link
                        to={`/destinations?q=${encodeURIComponent(d.name)}`}
                        className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-[#0F172A]"
                      >
                        <SafeImage
                          src={d.imageUrl}
                          alt={d.name}
                          className="h-full w-full object-cover"
                          fallbackClassName="h-4 w-4"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/destinations?q=${encodeURIComponent(d.name)}`}
                          className="block truncate text-xs font-bold text-[#0F172A] hover:text-[#0D5C54]"
                        >
                          {d.name}
                        </Link>
                        <p className="truncate text-[11px] text-[#57534E]">{d.country}</p>
                        {d.avgDailyCost != null && (
                          <p className="mt-0.5 text-[11px] font-semibold text-[#0D5C54]">
                            {formatCurrency(d.avgDailyCost)}/day
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(d)}
                        title="Remove from saved"
                        aria-label={`Remove ${d.name} from saved`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-500 transition hover:bg-rose-50"
                      >
                        <Heart className="h-3.5 w-3.5 fill-rose-500" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 6. Quick Actions — "Your Travel Tools" (compact 4-col grid) */}
          <section>
            <div className="mb-3.5">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">Your Travel Tools</h2>
              <p className="text-xs text-[#57534E]">
                Jump directly into any planning, weather, analytics, or AI tool
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-3.5">
              {TRAVEL_TOOLS.map(({ to, label, desc, icon: Icon, iconWrap }) => (
                <Link
                  key={to}
                  to={to}
                  className="group flex flex-col gap-2.5 rounded-xl border border-[#E8E4DC] bg-white p-3.5 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card-hover sm:flex-row sm:items-start sm:gap-3 sm:p-4"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconWrap}`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="truncate text-xs font-bold text-[#0F172A] group-hover:text-[#0D5C54] sm:text-[13px]">
                        {label}
                      </h3>
                      <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-[#0D5C54] sm:block" />
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-[#57534E]">{desc}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
