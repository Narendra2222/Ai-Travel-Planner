import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import {
  Search,
  Sparkles,
  ArrowRight,
  Star,
  MapPin,
  Sun,
  Sunset,
  Moon,
  CloudSun,
  Camera,
  MessageSquare,
  Wallet,
  CalendarDays,
  Users,
  BedDouble,
  Utensils,
  Car,
  ShieldCheck,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MobileBottomNav from '../components/MobileBottomNav';
import DestinationCard from '../components/DestinationCard';
import TripPlannerModal from '../components/TripPlannerModal';
import AskAiDrawer from '../components/AskAiDrawer';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

const FILTER_PILLS = ['All Places', 'Culture', 'Heritage', 'Under ₹15k/day', 'Saved'];
const QUICK_HERO_PILLS = [
  { label: 'Near Me', type: 'route', value: '/destinations?nearby=1' },
  { label: 'Kyoto', type: 'search', value: 'Kyoto' },
  { label: 'Agra', type: 'search', value: 'Agra' },
  { label: 'Paris', type: 'search', value: 'Paris' },
  { label: 'Under ₹15k/day', type: 'filter', value: 'Under ₹15k/day' },
];

const TIERS = [
  { id: 'budget', label: 'Budget', mult: 0.72 },
  { id: 'standard', label: 'Standard', mult: 1.0 },
  { id: 'luxury', label: 'Luxury', mult: 1.65 },
];

const BREAKDOWN_META = [
  { key: 'stays', label: 'Stays', ratio: 0.42, color: '#0D5C54', icon: BedDouble },
  { key: 'food', label: 'Food & Dining', ratio: 0.26, color: '#0F172A', icon: Utensils },
  { key: 'transit', label: 'Transit & Stops', ratio: 0.22, color: '#64748B', icon: Car },
  { key: 'buffer', label: '10% Buffer', ratio: 0.1, color: '#D97706', icon: ShieldCheck },
];

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function HeroPhoto({ dest, className = '' }) {
  const [failed, setFailed] = useState(false);
  if (!dest?.imageUrl || failed) {
    return (
      <div className={`flex items-center justify-center bg-[#0B3A36] text-white/50 ${className}`}>
        <MapPin className="h-10 w-10" />
      </div>
    );
  }
  return (
    <img
      src={dest.imageUrl}
      alt={dest.name}
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105 ${className}`}
    />
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  // Live catalog & saved state
  const [catalog, setCatalog] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Hero search & Explore controls
  const [heroQuery, setHeroQuery] = useState('');
  const [maxDailyBudget, setMaxDailyBudget] = useState('');
  const [activeFilter, setActiveFilter] = useState('All Places');
  const [sortBy, setSortBy] = useState('rating');

  // Interactive Budget Estimator state
  const [estCityId, setEstCityId] = useState('');
  const [estTier, setEstTier] = useState('standard');
  const [estDays, setEstDays] = useState(5);
  const [estTravelers, setEstTravelers] = useState(2);

  // Modal & Slide-over drawer states
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [plannerDest, setPlannerDest] = useState(null);
  const [plannerDays, setPlannerDays] = useState(5);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiContextDest, setAiContextDest] = useState(null);

  const loadCatalog = useCallback(() => {
    setLoading(true);
    apiClient
      .get('/destinations')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : [];
        setCatalog(list);
        if (list.length > 0) {
          setEstCityId((prev) => prev || String(list[0].id));
        }
      })
      .catch(() => setCatalog([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Smoothly scroll to section hash when arriving from another page (e.g. /#features, /#budget)
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    const timer = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => clearTimeout(timer);
  }, [location.hash]);

  const loadSaved = useCallback(() => {
    if (!isAuthenticated) {
      setSavedItems([]);
      return;
    }
    apiClient
      .get('/saved-destinations')
      .then(({ data }) => setSavedItems(Array.isArray(data) ? data : []))
      .catch(() => setSavedItems([]));
  }, [isAuthenticated]);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  const savedIds = useMemo(
    () => new Set(savedItems.map((s) => s.destination?.id).filter(Boolean)),
    [savedItems]
  );

  // Pick photographic hero collage destinations from real live catalog
  const { heroPrimary, heroSecondary } = useMemo(() => {
    const withPhotos = catalog.filter((d) => Boolean(d.imageUrl));
    const findByName = (name) =>
      withPhotos.find((d) => d.name?.toLowerCase() === name.toLowerCase());
    const primary = findByName('Kyoto') || findByName('Santorini') || findByName('Paris') || withPhotos[0] || null;
    const secondary =
      [findByName('Agra'), findByName('Paris'), findByName('Jaipur'), findByName('Udaipur'), ...withPhotos].find(
        (d) => d && d.id !== primary?.id
      ) || null;
    return { heroPrimary: primary, heroSecondary: secondary };
  }, [catalog]);

  // Filtered & sorted Explore grid
  const filteredDestinations = useMemo(() => {
    const q = heroQuery.trim().toLowerCase();
    const maxBudgetNum = Number(maxDailyBudget) || 0;

    const list = catalog.filter((d) => {
      if (q) {
        const hay = `${d.name || ''} ${d.country || ''} ${d.category || ''} ${d.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (maxBudgetNum > 0 && Number(d.avgDailyCost) > maxBudgetNum) {
        return false;
      }
      if (activeFilter === 'Culture') {
        return (d.category || '').toLowerCase() === 'culture';
      }
      if (activeFilter === 'Heritage') {
        return (d.category || '').toLowerCase() === 'heritage';
      }
      if (activeFilter === 'Under ₹15k/day') {
        return Number(d.avgDailyCost) > 0 && Number(d.avgDailyCost) <= 15000;
      }
      if (activeFilter === 'Saved') {
        return savedIds.has(d.id);
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'cost_asc') return (Number(a.avgDailyCost) || 999999) - (Number(b.avgDailyCost) || 999999);
      if (sortBy === 'cost_desc') return (Number(b.avgDailyCost) || 0) - (Number(a.avgDailyCost) || 0);
      return (Number(b.rating) || 0) - (Number(a.rating) || 0);
    });
  }, [catalog, heroQuery, maxDailyBudget, activeFilter, sortBy, savedIds]);

  const displayedCards = filteredDestinations.slice(0, 9);

  // Interactive Budget Estimator calculations grounded in real catalog daily cost
  const estimatorCity = useMemo(
    () => catalog.find((d) => String(d.id) === String(estCityId)) || catalog[0] || null,
    [catalog, estCityId]
  );

  const estimatorData = useMemo(() => {
    const baseDaily = Number(estimatorCity?.avgDailyCost) || 8500;
    const tierObj = TIERS.find((t) => t.id === estTier) || TIERS[1];
    const subtotal = baseDaily * tierObj.mult * estDays * estTravelers;
    const grandTotal = Math.round(subtotal / 100) * 100;
    const perPerson = Math.round(grandTotal / Math.max(1, estTravelers));
    const segments = BREAKDOWN_META.map((meta) => ({
      ...meta,
      value: Math.round(grandTotal * meta.ratio),
    }));
    return { grandTotal, perPerson, segments };
  }, [estimatorCity, estTier, estDays, estTravelers]);

  // Handlers
  const scrollToExplore = () => {
    document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleHeroSearch = (e) => {
    e.preventDefault();
    setActiveFilter('All Places');
    scrollToExplore();
  };

  const handleQuickPill = (pill) => {
    if (pill.type === 'route') {
      navigate(pill.value);
      return;
    }
    if (pill.type === 'search') {
      setHeroQuery(pill.value);
      setActiveFilter('All Places');
      setMaxDailyBudget('');
    } else {
      setHeroQuery('');
      setActiveFilter(pill.value);
    }
    scrollToExplore();
  };

  const handleToggleSave = async (dest) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    const already = savedIds.has(dest.id);
    try {
      if (already) {
        await apiClient.delete(`/saved-destinations/${dest.id}`);
        setSavedItems((prev) => prev.filter((item) => item.destination?.id !== dest.id));
      } else {
        const { data } = await apiClient.post(`/saved-destinations/${dest.id}`, {});
        setSavedItems((prev) => [data, ...prev]);
      }
    } catch {
      // ignore gracefully
    }
  };

  const openPlanner = (dest = null, days = 5) => {
    setPlannerDest(dest || heroPrimary || catalog[0] || null);
    setPlannerDays(days || dest?.idealDurationDays || 5);
    setPlannerOpen(true);
  };

  const openAskAi = (prompt = '', dest = null) => {
    setAiContextDest(dest);
    setAiPrompt(prompt);
    setAiOpen(true);
  };

  const openAskAiForDest = (dest) => {
    const prompt = `Give a concise, editorial-style travel guide for ${dest.name}, ${dest.country} (${dest.category || 'getaway'}): top 3 highlights, best time to visit, must-try local food, and a realistic budget breakdown per day in INR.`;
    openAskAi(prompt, dest);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0F172A]">
      <Navbar
        onOpenAskAi={() => openAskAi('', null)}
        onOpenPlanner={() => openPlanner(null, 5)}
      />

      {/* ================================================================
          1. EDITORIAL SPLIT HERO (Warm Alabaster + Photographic Collage)
      ================================================================ */}
      <section className="relative overflow-hidden bg-[#FAF9F6]">
        {/* Very subtle editorial radial tint */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 12% 20%, rgba(13, 92, 84, 0.08) 0%, transparent 45%), radial-gradient(circle at 88% 18%, rgba(217, 119, 6, 0.07) 0%, transparent 42%)',
          }}
        />

        <div className="relative mx-auto max-w-[1320px] px-4 pb-10 pt-6 sm:px-6 sm:pb-20 sm:pt-14 lg:px-8 lg:pb-24 lg:pt-16">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left column */}
            <div className="animate-fade-in-up lg:col-span-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-3.5 py-1.5 text-xs font-semibold text-[#0D5C54]">
                <Sparkles className="h-3.5 w-3.5" />
                Your personal travel companion
              </span>

              <h1 className="mt-4 font-editorial text-[44px] font-normal leading-[1.03] tracking-normal text-[#0F172A] sm:mt-6 sm:text-[66px] lg:text-[74px]">
                Plan every trip{' '}
                <span className="block italic text-[#0D5C54]">without the stress.</span>
              </h1>

              <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-[#57534E] sm:mt-6 sm:text-[17px]">
                Curated places, honest rupee budgets, seasonal weather, and calm day-by-day plans—all
                in one warm, uncluttered workspace.
              </p>

              {/* ONE elevated white rounded-2xl search bar */}
              <form
                onSubmit={handleHeroSearch}
                className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl border border-[#E8E4DC] bg-white p-2 shadow-editorial sm:flex-row sm:items-center"
              >
                <div className="flex flex-1 items-center gap-2.5 px-3">
                  <Search className="h-4 w-4 shrink-0 text-[#57534E]" />
                  <input
                    type="text"
                    value={heroQuery}
                    onChange={(e) => setHeroQuery(e.target.value)}
                    placeholder="Search city or country..."
                    className="w-full bg-transparent py-2.5 text-sm text-[#0F172A] placeholder-[#57534E]/60 focus:outline-none"
                  />
                </div>

                <div className="hidden h-7 w-px bg-[#E8E4DC] sm:block" aria-hidden="true" />

                <select
                  value={maxDailyBudget}
                  onChange={(e) => setMaxDailyBudget(e.target.value)}
                  aria-label="Maximum daily budget"
                  className="h-10 rounded-xl bg-[#FAF9F6] px-3 text-xs font-semibold text-[#0F172A] focus:outline-none sm:bg-transparent"
                >
                  <option value="">Any budget (₹)</option>
                  <option value="5000">Up to ₹5k / day</option>
                  <option value="10000">Up to ₹10k / day</option>
                  <option value="15000">Up to ₹15k / day</option>
                  <option value="25000">Up to ₹25k / day</option>
                </select>

                <button
                  type="submit"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D5C54] px-5 text-sm font-semibold text-white transition hover:bg-[#09423C] active:scale-[0.98]"
                >
                  Explore <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {/* Quick clickable pills — single scrollable row on phone */}
              <div className="mt-4 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible">
                <span className="shrink-0 text-xs font-medium text-[#57534E]">Popular:</span>
                {QUICK_HERO_PILLS.map((pill) => (
                  <button
                    key={pill.label}
                    type="button"
                    onClick={() => handleQuickPill(pill)}
                    className="shrink-0 rounded-full border border-[#E8E4DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Right column: Photographic Bento Collage (clean single card + plan preview on mobile) */}
            <div className="relative lg:col-span-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-start">
                {/* Tall aspect-[4/5] hero destination card */}
                <button
                  type="button"
                  onClick={() => openPlanner(heroPrimary, 5)}
                  className="group relative aspect-[4/3] overflow-hidden rounded-3xl border border-[#E8E4DC] bg-[#0B3A36] text-left shadow-editorial transition duration-300 hover:-translate-y-1 hover:shadow-card-hover sm:col-span-7 sm:aspect-[4/5]"
                >
                  <HeroPhoto dest={heroPrimary} />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/25 to-transparent" />

                  {heroPrimary?.rating != null && (
                    <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-1 text-xs font-semibold text-[#0F172A] shadow-sm backdrop-blur-md">
                      <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                      {Number(heroPrimary.rating).toFixed(1)}
                    </span>
                  )}

                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    {heroPrimary ? (
                      <>
                        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/80">
                          {heroPrimary.bestSeason || 'Top Pick'}
                        </p>
                        <p className="mt-0.5 font-editorial text-3xl leading-tight sm:text-4xl">
                          {heroPrimary.name}
                        </p>
                        <p className="flex items-center gap-1 text-xs text-white/85">
                          <MapPin className="h-3 w-3" />
                          {heroPrimary.country}
                          {heroPrimary.avgDailyCost != null && (
                            <span className="ml-auto font-semibold">
                              {formatINR(heroPrimary.avgDailyCost)}/day
                            </span>
                          )}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs font-medium text-white/80">
                        {loading ? 'Loading featured destination...' : 'Explore curated getaways'}
                      </p>
                    )}
                  </div>
                </button>

                {/* Right stack: smaller destination photo (tablet/desktop) + Sample 5-Day Plan */}
                <div className="flex flex-col gap-4 sm:col-span-5">
                  <button
                    type="button"
                    onClick={() => openPlanner(heroSecondary, 4)}
                    className="group relative hidden aspect-[4/3] w-full overflow-hidden rounded-3xl border border-[#E8E4DC] bg-[#0B3A36] text-left shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-card-hover sm:block"
                  >
                    <HeroPhoto dest={heroSecondary} />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0F172A]/80 to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      {heroSecondary ? (
                        <>
                          <p className="font-editorial text-2xl leading-none">{heroSecondary.name}</p>
                          <p className="mt-0.5 text-[11px] text-white/80">{heroSecondary.country}</p>
                        </>
                      ) : (
                        <p className="text-[11px] text-white/80">
                          {loading ? 'Loading...' : 'More destinations'}
                        </p>
                      )}
                    </div>
                  </button>

                  {/* Clean floating white Sample 5-Day Plan card */}
                  <div className="rounded-3xl border border-[#E8E4DC] bg-white p-4 shadow-editorial sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="whitespace-nowrap rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#0D5C54]">
                        Sample 5-Day Plan
                      </span>
                      <CalendarDays className="h-4 w-4 shrink-0 text-[#0D5C54]" />
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold text-[#0F172A]">
                      {heroPrimary ? `${heroPrimary.name} Slow Escape` : 'Balanced City Break'}
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-[11.5px] text-[#57534E]">
                      <li className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D5C54]" />
                        Day 1 · Old town &amp; local market
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97706]" />
                        Day 2–3 · Iconic sights &amp; cafés
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F172A]" />
                        Day 4–5 · Gardens &amp; sunset stroll
                      </li>
                    </ul>
                    <button
                      type="button"
                      onClick={() => openPlanner(heroPrimary, 5)}
                      className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C54] transition hover:gap-2"
                    >
                      Customize this trip <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          2. PHOTO-FIRST DESTINATION CARDS (Explore Section)
      ================================================================ */}
      <section id="explore" className="scroll-mt-20 border-t border-[#E8E4DC]/80 bg-[#FAF9F6] py-10 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C54]">
                Curated Collection
              </p>
              <h2 className="mt-1.5 font-editorial text-4xl leading-tight text-[#0F172A] sm:text-5xl">
                Explore <span className="italic text-[#0D5C54]">unforgettable</span> places
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-select" className="text-xs font-medium text-[#57534E]">
                Sort
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="h-9 rounded-full border border-[#E8E4DC] bg-white px-3.5 text-xs font-semibold text-[#0F172A] focus:border-[#0D5C54] focus:outline-none"
              >
                <option value="rating">Top Rated</option>
                <option value="cost_asc">Cost: Low to High</option>
                <option value="cost_desc">Cost: High to Low</option>
              </select>
            </div>
          </div>

          {/* Filter pills */}
          <div className="mt-6 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible">
            {FILTER_PILLS.map((pill) => {
              const active = activeFilter === pill;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => setActiveFilter(pill)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition active:scale-95 ${
                    active
                      ? 'bg-[#0F172A] text-white shadow-sm'
                      : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40 hover:text-[#0F172A]'
                  }`}
                >
                  {pill}
                  {pill === 'Saved' && savedIds.size > 0 ? ` (${savedIds.size})` : ''}
                </button>
              );
            })}

            {(heroQuery || maxDailyBudget) && (
              <button
                type="button"
                onClick={() => {
                  setHeroQuery('');
                  setMaxDailyBudget('');
                }}
                className="shrink-0 rounded-full bg-[#EAF4F2] px-3.5 py-2 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3]"
              >
                Clear search ×
              </button>
            )}
          </div>

          {/* 3-Column Photo-First Grid */}
          {loading ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-[360px] animate-pulse rounded-3xl border border-[#E8E4DC] bg-white/70" />
              ))}
            </div>
          ) : displayedCards.length === 0 ? (
            <div className="mt-8 rounded-3xl border border-[#E8E4DC] bg-white p-12 text-center">
              <p className="font-editorial text-3xl text-[#0F172A]">No matches found</p>
              <p className="mt-2 text-sm text-[#57534E]">
                Try clearing your search or switch to All Places to browse all {catalog.length}{' '}
                destinations.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setHeroQuery('');
                    setMaxDailyBudget('');
                    setActiveFilter('All Places');
                  }}
                  className="btn-primary"
                >
                  Reset Filters
                </button>
                {heroQuery.trim() && (
                  <Link
                    to={`/destinations?q=${encodeURIComponent(heroQuery.trim())}`}
                    className="btn-secondary"
                  >
                    Search worldwide <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {displayedCards.map((dest) => (
                <DestinationCard
                  key={dest.id}
                  destination={dest}
                  isSaved={savedIds.has(dest.id)}
                  onSelect={handleToggleSave}
                  onAskAi={openAskAiForDest}
                  onPlanTrip={(d) => openPlanner(d, d.idealDurationDays || 5)}
                />
              ))}
            </div>
          )}

          {catalog.length > displayedCards.length && (
            <div className="mt-10 text-center">
              <Link
                to="/destinations"
                className="btn-secondary px-6 py-2.5 text-sm"
              >
                Browse all {catalog.length} destinations <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ================================================================
          3. UNIFIED 12-COLUMN ASYMMETRIC BENTO FEATURE SHOWCASE
      ================================================================ */}
      <section id="features" className="scroll-mt-20 py-10 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C54]">
              Thoughtfully Designed
            </p>
            <h2 className="mt-1.5 font-editorial text-4xl leading-tight text-[#0F172A] sm:text-5xl">
              Everything you need, <span className="italic text-[#0D5C54]">nothing noisy.</span>
            </h2>
          </div>

          <div className="mt-10 grid gap-5 lg:grid-cols-12">
            {/* Large 7-col card: Day-by-Day Smart Plans */}
            <div className="flex flex-col justify-between rounded-3xl border border-[#E8E4DC] bg-white p-6 shadow-card transition hover:shadow-card-hover sm:p-8 lg:col-span-7">
              <div>
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4F2] text-[#0D5C54]">
                  <CalendarDays className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-editorial text-3xl text-[#0F172A] sm:text-[34px]">
                  Day-by-Day Smart Plans
                </h3>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#57534E]">
                  Build unhurried schedules with real landmarks, mapped driving legs, and realistic
                  hotel suggestions tailored to your group size.
                </p>
              </div>

              {/* Mini Morning / Afternoon / Evening preview tiles */}
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4">
                  <Sun className="h-4 w-4 text-[#D97706]" />
                  <p className="mt-2 text-xs font-bold text-[#0F172A]">Morning</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#57534E]">
                    Temples &amp; heritage quarters before the crowds
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4">
                  <Sunset className="h-4 w-4 text-[#0D5C54]" />
                  <p className="mt-2 text-xs font-bold text-[#0F172A]">Afternoon</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#57534E]">
                    Neighborhood lunches, museums &amp; artisan lanes
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4">
                  <Moon className="h-4 w-4 text-[#0F172A]" />
                  <p className="mt-2 text-xs font-bold text-[#0F172A]">Evening</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#57534E]">
                    Scenic overlooks, night markets &amp; relaxed dinners
                  </p>
                </div>
              </div>
            </div>

            {/* Dark 5-col contrast card: Live Rupee Budgeting */}
            <div className="flex flex-col justify-between rounded-3xl bg-[#0F172A] p-6 text-white shadow-editorial sm:p-8 lg:col-span-5">
              <div>
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-[#99D1C9]">
                  <Wallet className="h-5 w-5" />
                </span>
                <h3 className="mt-5 font-editorial text-3xl text-white sm:text-[34px]">
                  Live Rupee Budgeting
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  See exactly how stays, meals, transit, and a safety buffer add up before you book
                  a single ticket.
                </p>
              </div>

              {/* Sleek segmented progress bar */}
              <div className="mt-7">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-slate-300">Typical trip split</span>
                  <span className="text-sm font-bold text-white">100% transparent</span>
                </div>
                <div className="mt-3 flex h-3 w-full gap-1 overflow-hidden rounded-full bg-white/10 p-0.5">
                  <span className="h-full w-[42%] rounded-full bg-[#16766C]" title="Stays 42%" />
                  <span className="h-full w-[26%] rounded-full bg-[#99D1C9]" title="Food 26%" />
                  <span className="h-full w-[22%] rounded-full bg-slate-400" title="Transit 22%" />
                  <span className="h-full w-[10%] rounded-full bg-[#D97706]" title="Buffer 10%" />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300">
                  <span>● Stays 42%</span>
                  <span>● Food 26%</span>
                  <span>● Transit 22%</span>
                  <span>● Buffer 10%</span>
                </div>

                <a
                  href="#budget"
                  className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#99D1C9] transition hover:text-white"
                >
                  Try the budget calculator <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Bottom 3 balanced 4-col cards */}
            <Link
              to="/maps-weather"
              className="group rounded-3xl border border-[#E8E4DC] bg-white p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover lg:col-span-4"
            >
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FAF9F6] text-[#D97706] ring-1 ring-[#E8E4DC]">
                <CloudSun className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-[#0F172A] group-hover:text-[#0D5C54]">
                Weather &amp; Seasons
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                Match every getaway to its ideal travel window with 5-day forecasts and mapped
                distances.
              </p>
            </Link>

            <Link
              to="/image-recognition"
              className="group rounded-3xl border border-[#E8E4DC] bg-white p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover lg:col-span-4"
            >
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FAF9F6] text-[#0F172A] ring-1 ring-[#E8E4DC]">
                <Camera className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-[#0F172A] group-hover:text-[#0D5C54]">
                Photo Place Finder
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                Drop in any travel snapshot to recognize the scene, estimate trip details, and start
                a plan immediately.
              </p>
            </Link>

            <button
              type="button"
              onClick={() => openAskAi('', null)}
              className="group rounded-3xl border border-[#D2E7E3] bg-[#EAF4F2] p-6 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover lg:col-span-4"
            >
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0D5C54] text-white">
                <MessageSquare className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-[#0F172A]">24/7 Travel Assistant</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                Instant guidance on street food, packing checklists, transit passes, and local
                etiquette.
              </p>
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================
          4. INTERACTIVE BUDGET ESTIMATOR SECTION
      ================================================================ */}
      <section id="budget" className="scroll-mt-20 py-10 sm:py-14 lg:py-20">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-[#E8E4DC] bg-white p-6 shadow-editorial sm:p-8 lg:p-10">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E8E4DC]/80 pb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C54]">
                  Interactive Estimator
                </p>
                <h2 className="mt-1.5 font-editorial text-4xl leading-tight text-[#0F172A] sm:text-5xl">
                  Plan your <span className="italic text-[#0D5C54]">rupee budget</span>
                </h2>
              </div>
              <Link to="/budget" className="btn-secondary text-xs">
                Full Expense Tracker <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-8 grid items-center gap-8 lg:grid-cols-12">
              {/* Left Controls */}
              <div className="space-y-6 lg:col-span-5">
                <div>
                  <label htmlFor="est-city" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                    Destination
                  </label>
                  <select
                    id="est-city"
                    value={estCityId}
                    onChange={(e) => setEstCityId(e.target.value)}
                    className="input-field font-medium"
                  >
                    {catalog.length === 0 ? (
                      <option value="">Loading destinations...</option>
                    ) : (
                      catalog.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}, {d.country} — {formatINR(d.avgDailyCost)}/day
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* Budget / Standard / Luxury segmented toggle */}
                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                    Travel Style
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-1">
                    {TIERS.map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setEstTier(tier.id)}
                        className={`rounded-full py-2 text-xs font-semibold transition ${
                          estTier === tier.id
                            ? 'bg-[#0D5C54] text-white shadow-sm'
                            : 'text-[#57534E] hover:text-[#0F172A]'
                        }`}
                      >
                        {tier.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Days slider */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                    <span className="inline-flex items-center gap-1.5 text-[#57534E]">
                      <CalendarDays className="h-3.5 w-3.5" /> Duration
                    </span>
                    <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[#0D5C54]">
                      {estDays} {estDays === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={14}
                    value={estDays}
                    onChange={(e) => setEstDays(Number(e.target.value))}
                    className="editorial-range"
                  />
                </div>

                {/* Travelers slider */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                    <span className="inline-flex items-center gap-1.5 text-[#57534E]">
                      <Users className="h-3.5 w-3.5" /> Travelers
                    </span>
                    <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[#0D5C54]">
                      {estTravelers} {estTravelers === 1 ? 'person' : 'people'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    value={estTravelers}
                    onChange={(e) => setEstTravelers(Number(e.target.value))}
                    className="editorial-range"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => openPlanner(estimatorCity, estDays)}
                  className="btn-primary w-full py-3"
                >
                  Plan {estimatorCity?.name || 'this trip'} with this budget
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* Center/Right: 4 Breakdown Stat Tiles + Doughnut Chart */}
              <div className="grid items-center gap-6 md:grid-cols-12 lg:col-span-7">
                <div className="grid grid-cols-2 gap-3.5 md:col-span-6">
                  {estimatorData.segments.map((seg) => {
                    const Icon = seg.icon;
                    return (
                      <div
                        key={seg.key}
                        className="rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: seg.color }}
                          />
                          <Icon className="h-4 w-4 text-[#57534E]" />
                        </div>
                        <p className="mt-3 text-xs font-medium text-[#57534E]">{seg.label}</p>
                        <p className="mt-0.5 text-lg font-bold text-[#0F172A]">
                          {formatINR(seg.value)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Doughnut chart with centered total & per-person ₹ */}
                <div className="relative mx-auto h-64 w-64 md:col-span-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={estimatorData.segments}
                        dataKey="value"
                        nameKey="label"
                        innerRadius={78}
                        outerRadius={106}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {estimatorData.segments.map((seg) => (
                          <Cell key={seg.key} fill={seg.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v) => formatINR(v)}
                        contentStyle={{
                          borderRadius: '14px',
                          border: '1px solid #E8E4DC',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>

                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#57534E]">
                      Estimated Total
                    </span>
                    <span className="mt-0.5 font-editorial text-3xl text-[#0F172A]">
                      {formatINR(estimatorData.grandTotal)}
                    </span>
                    <span className="mt-0.5 text-[11px] font-semibold text-[#0D5C54]">
                      {formatINR(estimatorData.perPerson)} / person
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          5. FINAL DEEP FOREST-TEAL CTA BANNER
      ================================================================ */}
      <section className="mx-auto w-full max-w-[1320px] px-4 pb-10 pt-2 sm:px-6 sm:pb-16 lg:px-8 lg:pb-20 lg:pt-4">
        <div className="relative overflow-hidden rounded-3xl bg-[#0B3A36] px-6 py-12 text-center text-white shadow-editorial sm:px-12 sm:py-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 80%, #16766C 0%, transparent 48%), radial-gradient(circle at 82% 20%, rgba(217,119,6,0.35) 0%, transparent 42%)',
            }}
          />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="font-editorial text-4xl font-normal leading-tight sm:text-6xl">
              Where will you <span className="italic text-[#BFE2DC]">go next?</span>
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#E0EFEA] sm:text-base">
              Save favorite destinations, tune every budget in rupees, and keep calm day-by-day
              plans ready for departure.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openPlanner(null, 5)}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-[#0B3A36] shadow-sm transition hover:bg-[#FAF9F6] active:scale-[0.98]"
              >
                Start a New Trip <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                to={isAuthenticated ? '/dashboard' : '/register'}
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-7 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-[0.98]"
              >
                {isAuthenticated ? 'Open My Dashboard' : 'Create Free Account'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="pb-16 lg:pb-0">
        <Footer />
      </div>
      <MobileBottomNav />

      {/* Interactive Overlays */}
      <TripPlannerModal
        open={plannerOpen}
        onClose={() => setPlannerOpen(false)}
        destination={plannerDest}
        catalog={catalog}
        initialDays={plannerDays}
        onAskAiTips={(prompt, dest) => openAskAi(prompt, dest)}
        onTripSaved={() => loadSaved()}
      />

      <AskAiDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        initialPrompt={aiPrompt}
        contextDestination={aiContextDest}
      />
    </div>
  );
}
