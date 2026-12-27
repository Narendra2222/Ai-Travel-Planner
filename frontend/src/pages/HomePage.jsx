import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Sparkles,
  CalendarPlus,
  Compass,
  Camera,
  MessageSquare,
  ArrowRight,
  ShieldCheck,
  MapPin,
  Wallet,
  CloudSun,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MobileBottomNav from '../components/MobileBottomNav';
import DestinationCard from '../components/DestinationCard';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

const highlights = [
  {
    icon: Sparkles,
    title: 'Personalized Picks',
    desc: 'Discover destinations matched to your budget, travel style, season, and favorite experiences.',
  },
  {
    icon: CalendarPlus,
    title: 'Day-by-Day Plans',
    desc: 'Build realistic trip schedules with balanced mornings, sightseeing stops, dining, and stays.',
  },
  {
    icon: Camera,
    title: 'Photo Place Finder',
    desc: 'Upload a travel photo to discover the type of destination and explore similar getaways.',
  },
  {
    icon: MessageSquare,
    title: 'Travel Assistant',
    desc: 'Ask quick questions about packing, local food, best months to visit, and budget tips.',
  },
];

const features = [
  { icon: MapPin, title: 'Maps & Distances', desc: 'Explore places worldwide and estimate travel distances.' },
  { icon: CloudSun, title: 'Live Weather', desc: 'Check 5-day forecasts before locking your dates.' },
  { icon: Wallet, title: 'Budget Tracker', desc: 'Estimate trip costs and log expenses as you go.' },
  { icon: ShieldCheck, title: 'Private & Secure', desc: 'Your saved trips and preferences stay protected.' },
];

export default function HomePage() {
  const [query, setQuery] = useState('');
  const [popular, setPopular] = useState([]);
  const [savedIds, setSavedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  // Load top 6 live destinations directly from backend
  useEffect(() => {
    apiClient
      .get('/destinations')
      .then(({ data }) => setPopular(data.slice(0, 6)))
      .catch(() => setPopular([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setSavedIds(new Set());
      return;
    }
    apiClient
      .get('/saved-destinations')
      .then(({ data }) => setSavedIds(new Set(data.map((x) => x.destination.id))))
      .catch(() => {});
  }, [isAuthenticated]);

  const handleToggleSave = async (dest) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    const already = savedIds.has(dest.id);
    try {
      if (already) {
        await apiClient.delete(`/saved-destinations/${dest.id}`);
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(dest.id);
          return next;
        });
      } else {
        await apiClient.post(`/saved-destinations/${dest.id}`, {});
        setSavedIds((prev) => new Set(prev).add(dest.id));
      }
    } catch {
      // handled gracefully
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/destinations?q=${encodeURIComponent(trimmed)}` : '/destinations');
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, #60a5fa 0, transparent 42%), radial-gradient(circle at 80% 70%, #14b8a6 0, transparent 38%)',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8 lg:py-28">
          <div className="max-w-3xl animate-fade-in-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold tracking-wide text-navy-100 backdrop-blur">
              <Compass className="h-3.5 w-3.5 text-teal-300" />
              Your Personal Travel Companion
            </span>
            <h1 className="mt-5 text-3xl font-extrabold leading-tight sm:mt-6 sm:text-5xl lg:text-6xl">
              Plan Every Trip{' '}
              <span className="bg-gradient-to-r from-sky-300 to-teal-300 bg-clip-text text-transparent">
                Without the Stress
              </span>
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-200 sm:mt-5 sm:text-lg">
              Find destinations that fit your budget, check live weather, build organized day-by-day
              schedules, and keep all your travel plans in one place.
            </p>

            {/* Search bar */}
            <form
              onSubmit={handleSearch}
              className="mt-7 flex max-w-2xl flex-col gap-2 rounded-2xl bg-white p-2 shadow-2xl sm:mt-8 sm:flex-row"
            >
              <div className="flex flex-1 items-center gap-2.5 px-3">
                <Search className="h-5 w-5 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search a city, beach, mountain, or country..."
                  className="w-full bg-transparent py-2.5 text-base text-slate-900 placeholder-slate-400 focus:outline-none sm:text-sm"
                />
              </div>
              <button type="submit" className="btn-primary w-full px-6 py-3 sm:w-auto">
                Explore <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5 flex flex-col gap-2.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:gap-3">
              <Link
                to="/itinerary"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-teal-500 active:scale-95 sm:w-auto"
              >
                <CalendarPlus className="h-4 w-4" />
                Start a Trip Plan
              </Link>
              <Link
                to="/budget"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/25 px-5 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-white/10 active:scale-95 sm:w-auto"
              >
                <Wallet className="h-4 w-4" />
                Estimate Budget
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Highlights */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="text-center">
          <span className="text-xs font-bold uppercase tracking-widest text-navy-600">
            Why VoyageAI
          </span>
          <h2 className="mt-2 text-2xl font-extrabold text-navy-900 sm:text-4xl">
            Everything You Need for a Great Trip
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 sm:text-base">
            From picking the right destination to tracking every rupee spent on the road.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="card-interactive">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-50 text-navy-900">
                <Icon className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-navy-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Live Popular Destinations */}
      <section className="bg-slate-50 py-14 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-navy-600">
                Featured Getaways
              </span>
              <h2 className="mt-2 text-2xl font-extrabold text-navy-900 sm:text-3xl">
                Popular Destinations
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Live top-rated picks updated automatically whenever new places are added.
              </p>
            </div>
            <Link to="/destinations" className="btn-secondary">
              Browse All Places <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {loading ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />
              ))}
            </div>
          ) : popular.length === 0 ? (
            <div className="card mt-8 text-center text-sm text-slate-500">
              Destinations are loading shortly. Visit Explore Places to browse the full catalog.
            </div>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {popular.map((dest) => (
                <DestinationCard
                  key={dest.id}
                  destination={dest}
                  isSaved={savedIds.has(dest.id)}
                  onSelect={handleToggleSave}
                  onPlanTrip={(d) => {
                    const params = new URLSearchParams({
                      dest: d.name,
                      category: d.category || '',
                      days: String(d.idealDurationDays || 4),
                      cost: String(d.avgDailyCost || 3500),
                      season: d.bestSeason || '',
                      auto: '1',
                    });
                    navigate(`/itinerary?${params.toString()}`);
                  }}
                  onAskAi={(d) =>
                    navigate(
                      `/chatbot?dest=${encodeURIComponent(d.name)}&country=${encodeURIComponent(d.country)}&category=${encodeURIComponent(d.category)}&auto=1`
                    )
                  }
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Features & CTA */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded-2xl border border-slate-100 bg-white p-6">
              <Icon className="h-6 w-6 text-navy-700" />
              <h3 className="mt-3 text-base font-bold text-navy-900">{title}</h3>
              <p className="mt-1.5 text-sm text-slate-600">{desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-12 overflow-hidden rounded-3xl bg-navy-900 px-6 py-12 text-center text-white sm:px-12">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Where will you go next?</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
            Create your free account to save favorite places, customize your budget, and organize
            every itinerary in one spot.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="btn-secondary bg-white text-navy-900 hover:bg-slate-100">
              Create Free Account
            </Link>
            <Link
              to="/destinations"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Explore Places <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <div className="pb-16 lg:pb-0">
        <Footer />
      </div>
      <MobileBottomNav />
    </div>
  );
}
