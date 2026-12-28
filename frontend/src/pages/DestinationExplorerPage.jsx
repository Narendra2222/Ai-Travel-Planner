import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Search, AlertCircle, Loader2, Globe, Sparkles, MapPin, CalendarPlus, Plus, X, LocateFixed } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MobileBottomNav from '../components/MobileBottomNav';
import DestinationCard from '../components/DestinationCard';
import NearbyPlacesCard from '../components/NearbyPlacesCard';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { readDraft, writeDraft } from '../hooks/usePersistedState';

export default function DestinationExplorerPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const userId = user?.id;
  const qParam = searchParams.get('q') || '';
  const nearbyParam = searchParams.get('nearby') === '1';

  const [showNearby, setShowNearby] = useState(nearbyParam);
  const [query, setQuery] = useState(() => qParam || readDraft('explore_query', userId, ''));
  const [category, setCategory] = useState(() =>
    qParam ? 'All' : readDraft('explore_category', userId, 'All')
  );
  const [categories, setCategories] = useState(['All']);
  const [destinations, setDestinations] = useState([]);
  const [worldResults, setWorldResults] = useState(() =>
    qParam ? [] : readDraft('explore_world_results', userId, [])
  );
  const [worldLoading, setWorldLoading] = useState(false);
  const [addingPlace, setAddingPlace] = useState('');
  const [savedIds, setSavedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Persist user's search query, category filter & Geoapify results across tab switches
  useEffect(() => {
    writeDraft('explore_query', userId, query);
  }, [query, userId]);

  useEffect(() => {
    writeDraft('explore_category', userId, category);
  }, [category, userId]);

  useEffect(() => {
    writeDraft('explore_world_results', userId, worldResults);
  }, [worldResults, userId]);

  // Load distinct categories from MySQL via Spring Boot
  useEffect(() => {
    apiClient
      .get('/destinations/categories')
      .then(({ data }) => setCategories(['All', ...data]))
      .catch(() => {
        // Error surfaced by main destinations request below
      });
  }, []);

  // Load destinations filtered by query + category
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');
      const params = {};
      if (query.trim()) params.q = query.trim();
      if (category && category !== 'All') params.category = category;

      apiClient
        .get('/destinations', { params })
        .then(({ data }) => {
          if (active) setDestinations(data);
        })
        .catch((err) => {
          if (active) {
            setDestinations([]);
            setError(err.message);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, category]);

  // Live worldwide place search (Geoapify primary, OpenStreetMap Nominatim fallback)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setWorldResults([]);
      setWorldLoading(false);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setWorldLoading(true);
      apiClient
        .get('/destinations/search-worldwide', { params: { q: trimmed } })
        .then(({ data }) => {
          if (active) setWorldResults(Array.isArray(data) ? data : []);
        })
        .catch(() => {
          if (active) setWorldResults([]);
        })
        .finally(() => {
          if (active) setWorldLoading(false);
        });
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  // Load user's saved destinations when signed in
  useEffect(() => {
    if (!isAuthenticated) {
      setSavedIds(new Set());
      return;
    }
    apiClient
      .get('/saved-destinations')
      .then(({ data }) => setSavedIds(new Set(data.map((item) => item.destination.id))))
      .catch(() => {});
  }, [isAuthenticated]);

  const handleToggleSave = useCallback(
    async (dest) => {
      if (!isAuthenticated) {
        setNotice('Please sign in to save destinations to your account.');
        navigate('/login');
        return;
      }
      setNotice('');
      const alreadySaved = savedIds.has(dest.id);
      try {
        if (alreadySaved) {
          await apiClient.delete(`/saved-destinations/${dest.id}`);
          setSavedIds((prev) => {
            const next = new Set(prev);
            next.delete(dest.id);
            return next;
          });
          setNotice(`Removed "${dest.name}" from saved destinations.`);
        } else {
          await apiClient.post(`/saved-destinations/${dest.id}`, {});
          setSavedIds((prev) => new Set(prev).add(dest.id));
          setNotice(`Saved "${dest.name}" to your account.`);
        }
      } catch (err) {
        setError(err.message);
      }
    },
    [isAuthenticated, savedIds, navigate]
  );

  const isAdmin = isAuthenticated && (user?.role === 'ADMIN' || user?.role === 'ROLE_ADMIN');

  const handleQuickAddWorld = async (place) => {
    setAddingPlace(place.displayName);
    setError('');
    setNotice('');
    try {
      const { data: created } = await apiClient.post('/admin/destinations/quick-add', {
        query: place.name,
      });
      setDestinations((prev) => [created, ...prev]);
      setNotice(
        `Added "${created.name}, ${created.country}"` +
          (created.imageUrl ? ' with a real photo' : '') +
          ' to Explore Places!'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingPlace('');
    }
  };

  const localNamesLower = new Set(destinations.map((d) => d.name.toLowerCase()));
  const filteredWorldResults = worldResults.filter(
    (w) => w.name && !localNamesLower.has(w.name.toLowerCase())
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6]">
      <Navbar />
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 border-b border-[#E8E4DC]/80 pb-6">
          <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
            Explore Places
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#57534E] sm:text-[15px]">
            {destinations.length > 0
              ? `Browse ${destinations.length} curated destinations by style, season, or budget—or search anywhere worldwide.`
              : 'Discover destinations by style, season, or budget—or search anywhere worldwide.'}
          </p>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mb-4 rounded-xl border border-navy-100 bg-white px-4 py-2.5 text-sm text-navy-900 shadow-sm">
            {notice}
          </div>
        )}

        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex w-full gap-2 md:max-w-lg">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any city or place worldwide..."
                className="input-field pl-10 pr-10"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2 flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-navy-900"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowNearby((v) => !v)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition active:scale-95 ${
                showNearby
                  ? 'bg-[#0D5C54] text-white shadow-sm'
                  : 'border border-[#D2E7E3] bg-[#EAF4F2] text-[#0D5C54] hover:bg-[#D2E7E3]'
              }`}
            >
              <LocateFixed className="h-4 w-4" />
              <span>Near Me</span>
            </button>
          </div>

          <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 no-scrollbar md:flex-wrap md:overflow-visible">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition active:scale-95 ${
                  category === cat
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40 hover:text-[#0F172A]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {showNearby && (
          <NearbyPlacesCard catalog={destinations} onClose={() => setShowNearby(false)} />
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-navy-700">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading destinations from backend...
          </div>
        ) : destinations.length === 0 && filteredWorldResults.length === 0 && !worldLoading ? (
          <div className="card text-center">
            <p className="font-semibold text-navy-900">No matching destinations</p>
            <p className="mt-1 text-sm text-slate-500">
              {error
                ? 'Unable to load destinations right now. Please try again shortly.'
                : 'Try searching any city or landmark worldwide (at least 3 letters).'}
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {destinations.length > 0 && (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {destinations.map((dest) => (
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

            {(worldLoading || filteredWorldResults.length > 0) && (
              <section>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900">
                    <Globe className="h-5 w-5 text-teal-600" />
                    Worldwide Matches for &ldquo;{query.trim()}&rdquo;
                  </h2>
                  {worldLoading && (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching worldwide...
                    </span>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredWorldResults.map((place, idx) => (
                    <div key={`${place.displayName}-${idx}`} className="card flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-navy-900">{place.name}</h3>
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              {place.country || 'Worldwide'}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-teal-700 border border-teal-100">
                            {place.type || 'place'}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs text-slate-600">{place.displayName}</p>
                        <p className="mt-1 text-[11px] text-slate-400">
                          GPS: {Number(place.latitude).toFixed(4)}, {Number(place.longitude).toFixed(4)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/chatbot?dest=${encodeURIComponent(place.name)}&country=${encodeURIComponent(place.country || '')}&auto=1`
                            )
                          }
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-navy-50 active:scale-95 sm:min-h-[32px] sm:flex-none"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-teal-600" /> Ask AI
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/itinerary?dest=${encodeURIComponent(place.name)}&auto=1`
                            )
                          }
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 active:scale-95 sm:min-h-[32px] sm:flex-none"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" /> Plan
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            disabled={addingPlace === place.displayName}
                            onClick={() => handleQuickAddWorld(place)}
                            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 active:scale-95 sm:min-h-[32px] sm:w-auto"
                          >
                            {addingPlace === place.displayName ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                            Add to App
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
      <div className="pb-16 lg:pb-0">
        <Footer />
      </div>
      <MobileBottomNav />
    </div>
  );
}
