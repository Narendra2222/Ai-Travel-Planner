import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Search,
  AlertCircle,
  Loader2,
  Globe,
  Sparkles,
  MapPin,
  CalendarPlus,
  Plus,
  X,
  LocateFixed,
  Star,
  Heart,
  Navigation,
  ExternalLink,
  CloudSun,
  Compass,
  Info,
  Utensils,
  LayoutGrid,
  Map as MapIcon,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MobileBottomNav from '../components/MobileBottomNav';
import PlaceImage from '../components/PlaceImage';
import DestinationInfoModal from '../components/DestinationInfoModal';
import DestinationsGoogleMap from '../components/DestinationsGoogleMap';
import apiClient from '../api/apiClient';
import aiClient from '../api/aiClient';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { isValidCoord } from '../utils/dateUtils';
import { buildGoogleMapsDirectionsUrl, buildGoogleMapsPlaceUrl } from '../utils/mapUtils';
import { readDraft, writeDraft } from '../hooks/usePersistedState';

const BASE_CATEGORIES = ['All', 'Adventure', 'Beach', 'Culture', 'Heritage', 'Mountain', 'Nature'];
const NEARBY_RADII = [10, 25, 50];

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function ExploreDestinationCard({ destination, isSaved, onSave, onAskAi, onPlanTrip, onOpenInfo, index = 0 }) {
  const { formatMoney } = useCurrency();
  const budgetLabel =
    destination.avgBudgetLabel ||
    (destination.avgDailyCost != null
      ? formatMoney(destination.avgDailyCost)
      : '—');
  const seasonLabel = destination.bestSeason || destination.season || 'Year-round';

  return (
    <article
      style={{ animationDelay: `${Math.min(index * 45, 320)}ms` }}
      className="animate-fade-in-up group flex flex-col overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-[#D3CDC2] hover:shadow-xl"
    >
      <div
        onClick={() => onPlanTrip?.(destination)}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#0B3A36]"
      >
        <PlaceImage
          src={destination.imageUrl}
          name={destination.name}
          country={destination.country}
          alt={`${destination.name}${destination.country ? `, ${destination.country}` : ''}`}
          imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
          enableGallery
          mapsUrl={buildGoogleMapsPlaceUrl(destination.name, destination.latitude, destination.longitude, '', destination.country || '')}
        />

        {/* Darker smooth bottom gradient for strong legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/30 to-transparent"
        />

        {/* Frosted top-left category pill */}
        <span className="absolute left-3.5 top-3.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#0F172A] shadow-sm backdrop-blur-md">
          {destination.category || 'Getaway'}
        </span>

        {/* Animated Heart save toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSave?.(destination);
          }}
          aria-label={isSaved ? `Remove ${destination.name} from saved` : `Save ${destination.name}`}
          className={`absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow-sm backdrop-blur-md transition-all duration-200 hover:scale-110 hover:bg-white active:scale-90 ${
            isSaved ? 'text-rose-500' : 'text-[#0F172A] hover:text-rose-500'
          }`}
        >
          <Heart className={`h-4 w-4 transition-transform duration-200 ${isSaved ? 'scale-110 fill-rose-500' : ''}`} />
        </button>

        {/* Bottom-left season pill */}
        <span className="absolute bottom-3.5 left-3.5 rounded-full border border-white/25 bg-[#0F172A]/55 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
          {seasonLabel}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-3.5 sm:p-5">
        <div
          onClick={() => onPlanTrip?.(destination)}
          className="flex cursor-pointer items-start justify-between gap-2"
        >
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-bold tracking-tight text-[#0F172A] transition-colors group-hover:text-[#0D5C54]">
              {destination.name}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-[#57534E]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#57534E]/80" />
              <span className="truncate">{destination.country}</span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {destination.rating != null && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D97706]/20 bg-[#FEF3C7]/70 px-2.5 py-0.5 text-xs font-semibold text-[#B45309]">
                <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                {Number(destination.rating).toFixed(1)}
              </span>
            )}
          </div>
        </div>

        <p className="mt-2.5 line-clamp-2 text-[13.5px] leading-relaxed text-[#57534E]">
          {destination.description}
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {destination.id && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenInfo?.(destination);
              }}
              className="inline-flex w-fit items-center gap-1 font-medium text-[#0D5C54] hover:underline"
            >
              <Utensils className="h-3 w-3" /> Food &amp; Reviews
            </button>
          )}
          <a
            href={buildGoogleMapsPlaceUrl(destination.name, destination.latitude, destination.longitude, '', destination.country || '')}
            onClick={(e) => e.stopPropagation()}
            target="_blank"
            rel="noreferrer"
            className="inline-flex w-fit items-center gap-1 font-medium text-[#0D5C54] hover:underline"
          >
            <MapPin className="h-3 w-3" /> Google Maps <ExternalLink className="h-2.5 w-2.5" />
          </a>
        </div>

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-2 border-t border-[#E8E4DC]/80 pt-3.5">
            <div className="min-w-0">
              <span className="text-[15px] font-bold text-[#0F172A]">{budgetLabel}</span>
              {!destination.avgBudgetLabel && destination.avgDailyCost != null && (
                <span className="ml-1 text-xs font-medium text-[#57534E]">/ day</span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAskAi?.(destination);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54] active:scale-95"
              >
                <Sparkles className="h-3 w-3 text-[#0D5C54]" />
                Ask AI
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlanTrip?.(destination);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0D5C54] active:scale-95"
              >
                <CalendarPlus className="h-3 w-3" />
                Plan
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function DestinationExplorerPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const userId = user?.id;
  const qParam = searchParams.get('q') || '';
  const nearbyParam = searchParams.get('nearby') === '1';

  const [query, setQuery] = useState(() => qParam || readDraft('explore_query', userId, ''));
  const [category, setCategory] = useState(() =>
    qParam ? 'All' : readDraft('explore_category', userId, 'All')
  );

  useEffect(() => {
    if (qParam) {
      setQuery(qParam);
      setCategory('All');
      setDropdownOpen(false);
    }
  }, [qParam]);
  const [categories, setCategories] = useState(BASE_CATEGORIES);
  const [allCatalog, setAllCatalog] = useState([]);
  const [worldResults, setWorldResults] = useState(() =>
    qParam ? [] : readDraft('explore_world_results', userId, [])
  );
  const [worldLoading, setWorldLoading] = useState(false);
  const [nlpData, setNlpData] = useState(null);
  const [nlpLoading, setNlpLoading] = useState(false);
  const [addingPlace, setAddingPlace] = useState('');
  const [savedIds, setSavedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [infoDest, setInfoDest] = useState(null);
  const [displayMode, setDisplayMode] = useState('grid'); // 'grid' | 'map'

  // Autocomplete dropdown state
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const searchWrapRef = useRef(null);
  const inputRef = useRef(null);

  // Upgraded Near Me state
  const [showNearby, setShowNearby] = useState(false);
  const [radiusKm, setRadiusKm] = useState(25);
  const [coords, setCoords] = useState(null);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyNotice, setNearbyNotice] = useState('');
  const [nearbyResult, setNearbyResult] = useState(null);
  const autoNearbyTriggered = useRef(false);

  // Persist user's search query, category filter & worldwide results (scoped per account)
  const draftOwnerRef = useRef(userId);
  useEffect(() => {
    if (draftOwnerRef.current !== userId) {
      draftOwnerRef.current = userId;
      if (!qParam) {
        setQuery(readDraft('explore_query', userId, ''));
        setCategory(readDraft('explore_category', userId, 'All'));
        setWorldResults(readDraft('explore_world_results', userId, []));
      }
      return;
    }
    writeDraft('explore_query', userId, query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, userId]);

  useEffect(() => {
    if (draftOwnerRef.current === userId) {
      writeDraft('explore_category', userId, category);
    }
  }, [category, userId]);

  useEffect(() => {
    if (draftOwnerRef.current === userId) {
      writeDraft('explore_world_results', userId, worldResults);
    }
  }, [worldResults, userId]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const onOutside = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setDropdownOpen(false);
        setActiveIdx(-1);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Load full catalog ONCE (cached in apiClient + sessionStorage) and derive categories + instant 0ms filters
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiClient
      .get('/destinations')
      .then(({ data }) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setAllCatalog(list);
        const merged = [...BASE_CATEGORIES];
        list.forEach((d) => {
          const c = d?.category;
          if (c && !merged.some((m) => m.toLowerCase() === String(c).toLowerCase())) {
            merged.push(c);
          }
        });
        setCategories(merged);
      })
      .catch((err) => {
        if (active) {
          setAllCatalog([]);
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Instant (0ms) client-side filtering — zero network wait per keystroke
  const destinations = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activeCat = (category || 'All').toLowerCase();
    return allCatalog.filter((d) => {
      if (activeCat !== 'all' && String(d.category || '').toLowerCase() !== activeCat) {
        return false;
      }
      if (q) {
        const hay = `${d.name || ''} ${d.country || ''} ${d.category || ''} ${d.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allCatalog, query, category]);

  // Fast debounced (200ms) live worldwide search with AbortController cancelling stale requests
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setWorldResults([]);
      setWorldLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => {
      setWorldLoading(true);
      apiClient
        .get('/destinations/search-worldwide', {
          params: { q: trimmed },
          signal: controller.signal,
        })
        .then(({ data }) => {
          if (active) setWorldResults(Array.isArray(data) ? data : []);
        })
        .catch((err) => {
          if (!active || err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError') return;
          setWorldResults([]);
        })
        .finally(() => {
          if (active) setWorldLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Semantic NLP search (TF-IDF + cosine + typo recovery) for descriptive queries or 0-hit searches
  useEffect(() => {
    const trimmed = query.trim();
    const isMultiWord = trimmed.split(/\s+/).filter(Boolean).length >= 2;
    const shouldRun = trimmed.length >= 3 && (destinations.length === 0 || isMultiWord);
    if (!shouldRun) {
      setNlpData(null);
      setNlpLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => {
      setNlpLoading(true);
      const extraDestinations = allCatalog.slice(0, 120).map((d) => ({
        id: d.id,
        name: d.name,
        country: d.country || '',
        category: d.category || '',
        description: d.description || '',
        bestSeason: d.bestSeason || '',
        avgDailyCost: d.avgDailyCost != null ? Number(d.avgDailyCost) : null,
        rating: d.rating != null ? Number(d.rating) : null,
      }));
      aiClient
        .post(
          '/api/nlp/search',
          {
            query: trimmed.slice(0, 240),
            top_n: 6,
            category: category && category !== 'All' ? category : null,
            extra_destinations: extraDestinations,
          },
          { signal: controller.signal, timeout: 10000 }
        )
        .then(({ data }) => {
          if (active) setNlpData(data);
        })
        .catch(() => {
          if (active) setNlpData(null);
        })
        .finally(() => {
          if (active) setNlpLoading(false);
        });
    }, 240);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, category, destinations.length, allCatalog]);

  const nlpMatchedCards = useMemo(() => {
    const results = nlpData?.results;
    if (!Array.isArray(results) || results.length === 0) return [];
    const exactNames = new Set(destinations.map((d) => String(d.name || '').toLowerCase()));
    const byName = new Map(allCatalog.map((d) => [String(d.name || '').toLowerCase(), d]));
    return results
      .filter((hit) => !exactNames.has(String(hit.destination || '').toLowerCase()))
      .map((hit) => {
        const catalogItem = byName.get(String(hit.destination || '').toLowerCase());
        return catalogItem ? { hit, dest: catalogItem } : null;
      })
      .filter(Boolean);
  }, [nlpData, destinations, allCatalog]);

  // Load user's saved destinations when signed in
  useEffect(() => {
    if (!isAuthenticated) {
      setSavedIds(new Set());
      return;
    }
    let active = true;
    apiClient
      .get('/saved-destinations')
      .then(({ data }) => {
        if (!active) return;
        const ids = Array.isArray(data)
          ? data.map((item) => item?.destination?.id).filter(Boolean)
          : [];
        setSavedIds(new Set(ids));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const fetchNearbyPlaces = useCallback(async (lat, lon, rKm) => {
    setNearbyLoading(true);
    setNearbyNotice('');
    try {
      const { data } = await aiClient.post(
        '/api/ai/nearby-places',
        { latitude: lat, longitude: lon, radius_km: rKm, limit: 12 },
        { timeout: 35000 }
      );
      setNearbyResult(data);
    } catch (err) {
      setNearbyNotice(err.message || 'Could not load nearby places right now. Please try again.');
    } finally {
      setNearbyLoading(false);
    }
  }, []);

  const handleNearMeClick = useCallback(() => {
    setShowNearby(true);
    setNearbyNotice('');

    if (!navigator.geolocation) {
      setNearbyNotice(
        'Your browser does not support location detection. Try searching your city above instead.'
      );
      return;
    }

    setNearbyLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setCoords({ lat, lon });
        fetchNearbyPlaces(lat, lon, radiusKm);
      },
      (geoErr) => {
        setNearbyLoading(false);
        if (geoErr.code === 1) {
          setNearbyNotice(
            'Location permission was denied. Allow location access in your browser settings to discover places near you—or search any city above.'
          );
        } else if (geoErr.code === 2) {
          setNearbyNotice(
            'We could not detect your position right now. Try moving closer to a window or searching by city name.'
          );
        } else {
          setNearbyNotice('Location lookup timed out. Tap Near Me again or search any city.');
        }
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  }, [fetchNearbyPlaces, radiusKm]);

  // Honor ?nearby=1 deep-link from HomePage once
  useEffect(() => {
    if (nearbyParam && !autoNearbyTriggered.current) {
      autoNearbyTriggered.current = true;
      handleNearMeClick();
    }
  }, [nearbyParam, handleNearMeClick]);

  const handleRadiusChange = (nextRadius) => {
    setRadiusKm(nextRadius);
    if (coords) {
      fetchNearbyPlaces(coords.lat, coords.lon, nextRadius);
    }
  };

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

  const isAdmin =
    isAuthenticated &&
    ['ADMIN', 'ROLE_ADMIN'].includes(String(user?.role || '').toUpperCase());

  const handleQuickAddWorld = async (place) => {
    setAddingPlace(place.displayName);
    setError('');
    setNotice('');
    try {
      const { data: created } = await apiClient.post('/admin/destinations/quick-add', {
        query: place.name,
      });
      setAllCatalog((prev) => [created, ...prev]);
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

  const localNamesLower = useMemo(
    () => new Set(destinations.map((d) => String(d?.name || '').toLowerCase()).filter(Boolean)),
    [destinations]
  );

  const filteredWorldResults = useMemo(
    () => worldResults.filter((w) => w.name && !localNamesLower.has(w.name.toLowerCase())),
    [worldResults, localNamesLower]
  );

  // Unified autocomplete suggestions (local matches + worldwide matches)
  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const seen = new Set();
    const list = [];

    allCatalog
      .filter((d) =>
        `${d.name || ''} ${d.country || ''} ${d.category || ''}`.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .forEach((d) => {
        const key = String(d?.name || '').toLowerCase();
        if (!key || seen.has(key)) return;
        seen.add(key);
        list.push({
          key: `local-${d.id}`,
          kind: 'local',
          name: d.name,
          subtitle: d.country || '',
          badge: d.category || 'Curated',
          imageUrl: d.imageUrl,
          country: d.country || '',
          state: '',
          raw: d,
        });
      });

    worldResults.slice(0, 5).forEach((w, i) => {
      const key = String(w.name || '').toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      const subtitleParts = [w.state, w.country].filter(Boolean);
      list.push({
        key: `world-${key}-${i}`,
        kind: 'world',
        name: w.name,
        subtitle: subtitleParts.join(', ') || w.displayName || 'Worldwide',
        badge: w.type || 'Place',
        imageUrl: w.imageUrl,
        country: w.country || '',
        state: w.state || '',
        raw: w,
      });
    });

    return list.slice(0, 7);
  }, [query, allCatalog, worldResults]);

  const handleSelectSuggestion = (item) => {
    setQuery(item.name);
    setCategory('All');
    setDropdownOpen(false);
    setActiveIdx(-1);
    inputRef.current?.blur();
  };

  const handleSearchKeyDown = (e) => {
    if (!dropdownOpen || suggestions.length === 0) {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIdx >= 0) {
      e.preventDefault();
      handleSelectSuggestion(suggestions[activeIdx]);
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
      setActiveIdx(-1);
    }
  };

  const closestCatalog = useMemo(() => {
    if (!coords || allCatalog.length === 0) return [];
    return allCatalog
      .filter((d) => isValidCoord(d.latitude, d.longitude))
      .map((d) => ({
        ...d,
        distance_km: Math.round(
          haversineKm(coords.lat, coords.lon, Number(d.latitude), Number(d.longitude))
        ),
      }))
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, 4);
  }, [coords, allCatalog]);

  const showDropdown = dropdownOpen && query.trim().length >= 2;

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#FAF9F6] font-sans text-[#0F172A]">
      <Navbar />
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-3 pb-6 pt-3 sm:px-5 sm:pt-5 lg:px-6 lg:pb-10 lg:pt-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-[#E8E4DC]/80 pb-2.5 sm:mb-5 sm:pb-4">
          <div className="min-w-0">
            <h1 className="font-display text-[19px] font-bold tracking-tight text-[#0F172A] sm:text-2xl lg:text-[28px] lg:leading-tight">
              Explore Places
            </h1>
            <p className="mt-0.5 max-w-2xl text-[12px] leading-snug text-[#57534E] sm:text-[13.5px]">
              {destinations.length > 0
                ? `Browse ${destinations.length} curated destinations by style, season, or budget—or explore on Google Maps.`
                : 'Discover destinations by style, season, or budget—or search any city worldwide.'}
            </p>
          </div>

          <div className="inline-flex shrink-0 rounded-full border border-[#E8E4DC] bg-white p-0.5 text-xs font-semibold shadow-sm">
            <button
              type="button"
              onClick={() => setDisplayMode('grid')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 transition ${
                displayMode === 'grid' ? 'bg-[#0F172A] text-white' : 'text-[#57534E] hover:text-[#0F172A]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('map')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 transition ${
                displayMode === 'map' ? 'bg-[#0D5C54] text-white' : 'text-[#57534E] hover:text-[#0D5C54]'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" /> Google Maps
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-[#D2E7E3] bg-white px-4 py-2.5 text-sm text-[#0F172A] shadow-sm">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notice"
              className="rounded-full p-1 text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#0F172A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Smarter Search Bar + Near Me + Horizontal Scrollable Filter Pills */}
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex w-full gap-2 lg:max-w-xl">
            <div ref={searchWrapRef} className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onFocus={() => setDropdownOpen(true)}
                onKeyDown={handleSearchKeyDown}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDropdownOpen(true);
                  setActiveIdx(-1);
                }}
                placeholder="Search any city or place worldwide..."
                maxLength={240}
                aria-label="Search destinations"
                aria-expanded={showDropdown}
                aria-autocomplete="list"
                role="combobox"
                className="input-field pl-10 pr-16 shadow-sm"
              />

              <div className="absolute right-2 top-1.5 flex items-center gap-0.5">
                {worldLoading && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#0D5C54]" aria-hidden="true" />
                )}
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setActiveIdx(-1);
                      setDropdownOpen(false);
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-[#57534E] transition hover:bg-[#FAF9F6] hover:text-[#0F172A]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Debounced Autocomplete Dropdown */}
              {showDropdown && (
                <div
                  role="listbox"
                  className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-xl"
                >
                  {suggestions.length === 0 ? (
                    <div className="flex items-center gap-2.5 px-4 py-4 text-xs text-[#57534E]">
                      {worldLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-[#0D5C54]" />
                          Searching worldwide places...
                        </>
                      ) : (
                        <>
                          <Compass className="h-4 w-4 text-[#57534E]/60" />
                          No matches for &ldquo;{query.trim()}&rdquo; yet.
                        </>
                      )}
                    </div>
                  ) : (
                    <ul className="max-h-96 divide-y divide-[#E8E4DC]/60 overflow-y-auto py-1">
                      {suggestions.map((item, idx) => {
                        const active = idx === activeIdx;
                        return (
                          <li key={item.key} role="option" aria-selected={active}>
                            <button
                              type="button"
                              onMouseEnter={() => setActiveIdx(idx)}
                              onClick={() => handleSelectSuggestion(item)}
                              className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition ${
                                active ? 'bg-[#EAF4F2]' : 'hover:bg-[#FAF9F6]'
                              }`}
                            >
                              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#E8E4DC]/80">
                                <PlaceImage
                                  src={item.imageUrl}
                                  name={item.name}
                                  country={item.country}
                                  state={item.state}
                                  aspectClass="aspect-square"
                                  compact
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-bold text-[#0F172A]">
                                  {item.name}
                                </p>
                                <p className="truncate text-xs text-[#57534E]">{item.subtitle}</p>
                              </div>

                              <span className="shrink-0 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#0D5C54]">
                                {item.badge}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleNearMeClick}
              disabled={nearbyLoading}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition active:scale-95 disabled:opacity-75 ${
                showNearby
                  ? 'bg-[#0D5C54] text-white shadow-sm hover:bg-[#09423C]'
                  : 'border border-[#D2E7E3] bg-[#EAF4F2] text-[#0D5C54] hover:bg-[#D2E7E3]'
              }`}
            >
              {nearbyLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LocateFixed className="h-4 w-4" />
              )}
              <span>{nearbyLoading ? 'Locating...' : 'Near Me'}</span>
            </button>
          </div>

          <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 no-scrollbar lg:flex-wrap lg:overflow-visible">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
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

        {/* Upgraded Inline Near Me Panel */}
        {showNearby && (
          <section className="animate-fade-in-up mb-5 overflow-hidden rounded-2xl border border-[#D2E7E3] bg-white p-4 shadow-editorial sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-16 w-20 shrink-0 overflow-hidden rounded-2xl border border-[#E8E4DC]">
                  <PlaceImage
                    src={nearbyResult?.places?.[0]?.imageUrl}
                    name={nearbyResult?.location?.city || 'Nearby'}
                    country={nearbyResult?.location?.country || ''}
                    aspectClass="h-full w-full"
                    compact
                  />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54]">
                    <LocateFixed className="h-3 w-3" />
                    Near Your Location
                  </span>
                  <h2 className="mt-1 text-lg font-bold text-[#0F172A] sm:text-xl">
                    {nearbyResult?.location?.city
                      ? `${nearbyResult.location.city}${
                          nearbyResult.location.country ? `, ${nearbyResult.location.country}` : ''
                        }`
                      : nearbyLoading
                      ? 'Detecting your city...'
                      : 'Places near you'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#57534E]">
                    {nearbyResult?.location?.label
                      ? `${nearbyResult.location.label}${
                          nearbyResult.weather?.current_temp_c != null
                            ? ` · ${nearbyResult.weather.current_temp_c}°C now`
                            : ''
                        }`
                      : 'Allow location access to discover landmarks, photos, and directions nearby.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-1">
                  {NEARBY_RADII.map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={nearbyLoading}
                      onClick={() => handleRadiusChange(r)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        radiusKm === r
                          ? 'bg-[#0F172A] text-white'
                          : 'text-[#57534E] hover:text-[#0F172A]'
                      }`}
                    >
                      {r} km
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowNearby(false)}
                  aria-label="Close nearby panel"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E4DC] bg-[#FAF9F6] text-[#57534E] transition hover:text-[#0F172A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {nearbyResult?.weather?.summary && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3 py-1 text-xs font-medium text-[#0F172A]">
                <CloudSun className="h-3.5 w-3.5 text-[#D97706]" />
                {nearbyResult.weather.summary}
              </div>
            )}

            {nearbyNotice && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 sm:text-sm">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div className="flex-1">
                  <p>{nearbyNotice}</p>
                  <button
                    type="button"
                    onClick={handleNearMeClick}
                    className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C54] hover:underline"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}

            {nearbyLoading && !nearbyResult && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-64 animate-pulse rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6]"
                  />
                ))}
              </div>
            )}

            {nearbyResult?.places?.length > 0 && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {nearbyResult.places.map((p, idx) => (
                  <article
                    key={`${p.name}-${idx}`}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] transition-all duration-300 hover:-translate-y-1 hover:border-[#D3CDC2] hover:bg-white hover:shadow-lg"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden">
                      <PlaceImage
                        src={p.imageUrl}
                        name={p.name}
                        country={nearbyResult.location?.country || ''}
                        state={nearbyResult.location?.city || ''}
                        imgClassName="transition-transform duration-500 group-hover:scale-105"
                        enableGallery
                        mapsUrl={p.directions_url || null}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0F172A]/75 via-[#0F172A]/20 to-transparent"
                      />
                      {p.category && (
                        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A] backdrop-blur-md">
                          {p.category}
                        </span>
                      )}
                      <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#0F172A]/60 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
                        <Navigation className="h-3 w-3 text-[#BFE2DC]" />
                        {p.distance_km} km away
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="text-base font-bold text-[#0F172A]">{p.name}</h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#57534E]">
                        {p.wikiSummary || p.address || `Popular landmark near you.`}
                      </p>

                      <div className="mt-auto pt-4">
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E8E4DC]/80 pt-3">
                          <a
                            href={p.directions_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-full bg-[#0D5C54] px-3 text-xs font-semibold text-white transition hover:bg-[#09423C] active:scale-95"
                          >
                            <Navigation className="h-3 w-3" /> Directions
                          </a>
                          {p.wikiUrl && (
                            <a
                              href={p.wikiUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#57534E] transition hover:text-[#0D5C54] active:scale-95"
                            >
                              Wiki <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/chatbot?dest=${encodeURIComponent(p.name)}&country=${encodeURIComponent(
                                  nearbyResult.location?.country || ''
                                )}&auto=1`
                              )
                            }
                            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-3 text-xs font-semibold text-[#0D5C54] active:scale-95"
                          >
                            <Sparkles className="h-3 w-3" /> Ask AI
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {closestCatalog.length > 0 && (
              <div className="mt-6 border-t border-[#E8E4DC]/80 pt-5">
                <h3 className="mb-3 text-sm font-bold text-[#0F172A]">Closest Curated Trips</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {closestCatalog.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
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
                      className="flex items-center gap-3 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-2.5 text-left transition hover:border-[#0D5C54]/40 hover:bg-white hover:shadow-sm"
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl">
                        <PlaceImage
                          src={d.imageUrl}
                          name={d.name}
                          country={d.country}
                          aspectClass="aspect-square"
                          compact
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#0F172A]">{d.name}</p>
                        <p className="truncate text-[11px] text-[#57534E]">
                          {d.distance_km.toLocaleString('en-IN')} km · {d.category}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Main Grids */}
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-sm"
              >
                <div className="aspect-[4/3] animate-pulse bg-gradient-to-br from-[#EAF4F2] via-[#E8E4DC] to-[#D2E7E3]" />
                <div className="space-y-3 p-5">
                  <div className="h-5 w-1/2 animate-pulse rounded-lg bg-[#E8E4DC]" />
                  <div className="h-3.5 w-full animate-pulse rounded-lg bg-[#FAF9F6]" />
                  <div className="h-9 w-full animate-pulse rounded-full bg-[#FAF9F6]" />
                </div>
              </div>
            ))}
          </div>
        ) : destinations.length === 0 &&
          nlpMatchedCards.length === 0 &&
          filteredWorldResults.length === 0 &&
          !worldLoading &&
          !nlpLoading ? (
          <div className="rounded-2xl border border-[#E8E4DC] bg-white p-8 text-center shadow-sm">
            <Compass className="mx-auto h-10 w-10 text-[#0D5C54]/70" />
            <p className="mt-3 text-lg font-bold text-[#0F172A]">No matching destinations</p>
            <p className="mt-1 text-sm text-[#57534E]">
              {error
                ? 'Unable to load destinations right now. Please try again shortly.'
                : `We couldn't find "${query.trim()}" in our catalog or worldwide search.`}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
              className="btn-primary mt-5"
            >
              Reset Search &amp; Filters
            </button>
          </div>
        ) : displayMode === 'map' ? (
          <DestinationsGoogleMap
            destinations={destinations}
            worldPlaces={filteredWorldResults}
            userCoords={coords}
            onAskAi={(d, isWorld) =>
              navigate(
                `/chatbot?dest=${encodeURIComponent(d.name)}&country=${encodeURIComponent(d.country || '')}${
                  isWorld ? '&auto=1' : `&category=${encodeURIComponent(d.category || '')}&auto=1`
                }`
              )
            }
            onPlanTrip={(d, isWorld) => {
              const params = new URLSearchParams({
                dest: d.name,
                cost: String(isWorld ? d.estimatedDailyCostInr || 8500 : d.avgDailyCost || 3500),
                auto: '1',
              });
              if (!isWorld) {
                params.set('category', d.category || '');
                params.set('days', String(d.idealDurationDays || 4));
                params.set('season', d.bestSeason || '');
              }
              navigate(`/itinerary?${params.toString()}`);
            }}
          />
        ) : (
          <div className="space-y-6">
            {(nlpMatchedCards.length > 0 || (nlpData?.typo_correction && destinations.length === 0)) && (
              <section className="space-y-3 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2]/40 p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0D5C54] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      <Sparkles className="h-3 w-3" /> Smart Matches
                    </span>
                    {nlpData?.typo_correction?.to ? (
                      <button
                        type="button"
                        onClick={() => setQuery(nlpData.typo_correction.to)}
                        className="text-xs font-medium text-[#0F172A] hover:text-[#0D5C54]"
                      >
                        Showing closest match for &ldquo;{nlpData.typo_correction.from}&rdquo; →{' '}
                        <span className="font-bold underline">{nlpData.typo_correction.to}</span>
                      </button>
                    ) : (
                      <span className="text-xs text-[#57534E]">
                        Best semantic matches for &ldquo;{query.trim()}&rdquo;
                      </span>
                    )}
                  </div>
                  {nlpLoading && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D5C54]" />
                  )}
                </div>

                {nlpMatchedCards.length > 0 && (
                  <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
                    {nlpMatchedCards.map(({ hit, dest }, idx) => (
                      <div key={`nlp-${dest.id}`} className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 px-1">
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54] ring-1 ring-[#D2E7E3]">
                            {hit.match_percent}% match
                          </span>
                          {(hit.matched_terms || []).slice(0, 3).map((term) => (
                            <span
                              key={term}
                              className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-medium capitalize text-[#57534E]"
                            >
                              {term}
                            </span>
                          ))}
                        </div>
                        <ExploreDestinationCard
                          destination={dest}
                          index={idx}
                          isSaved={savedIds.has(dest.id)}
                          onSave={handleToggleSave}
                          onOpenInfo={(d) => setInfoDest(d)}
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
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {destinations.length > 0 && (
              <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 lg:gap-6">
                {destinations.map((dest, idx) => (
                  <ExploreDestinationCard
                    key={dest.id}
                    destination={dest}
                    index={idx}
                    isSaved={savedIds.has(dest.id)}
                    onSave={handleToggleSave}
                    onOpenInfo={(d) => setInfoDest(d)}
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
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
                    <Globe className="h-5 w-5 text-[#0D5C54]" />
                    Worldwide Matches for &ldquo;{query.trim()}&rdquo;
                  </h2>
                  {worldLoading && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D5C54]" /> Searching...
                    </span>
                  )}
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredWorldResults.map((place, idx) => (
                    <article
                      key={`${place.displayName}-${idx}`}
                      style={{ animationDelay: `${Math.min(idx * 50, 280)}ms` }}
                      className="animate-fade-in-up group flex flex-col overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-[#D3CDC2] hover:shadow-xl"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0B3A36]">
                        <PlaceImage
                          src={place.imageUrl}
                          name={place.name}
                          country={place.country || ''}
                          state={place.state || ''}
                          imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
                          enableGallery
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0F172A]/75 via-[#0F172A]/25 to-transparent"
                        />
                        <span className="absolute left-3.5 top-3.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold capitalize text-[#0F172A] shadow-sm backdrop-blur-md">
                          {place.type || 'Place'}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col p-3.5 sm:p-5">
                        <h3 className="text-[17px] font-bold tracking-tight text-[#0F172A] transition-colors group-hover:text-[#0D5C54]">
                          {place.name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[#57534E]">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {[place.state, place.country].filter(Boolean).join(', ') || 'Worldwide'}
                          </span>
                        </p>
                        <p className="mt-2.5 line-clamp-2 text-[13px] leading-relaxed text-[#57534E]">
                          {place.displayName}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <a
                            href={buildGoogleMapsPlaceUrl(place.name, place.latitude, place.longitude, place.state || '', place.country || '')}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#0D5C54] hover:underline"
                          >
                            <MapPin className="h-3 w-3" /> Google Maps <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                          {coords && isValidCoord(coords.lat, coords.lon) && isValidCoord(place.latitude, place.longitude) && (
                            <a
                              href={buildGoogleMapsDirectionsUrl(
                                { latitude: coords.lat, longitude: coords.lon },
                                { latitude: place.latitude, longitude: place.longitude },
                                'drive'
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[#57534E] hover:text-[#0D5C54] hover:underline"
                            >
                              <Navigation className="h-3 w-3" /> Directions
                            </a>
                          )}
                        </div>

                        <div className="mt-auto pt-5">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E4DC]/80 pt-4">
                            <div>
                              <span className="text-[15px] font-bold text-[#0F172A]">
                                ~₹{Number(place.estimatedDailyCostInr || 8500).toLocaleString('en-IN')}
                              </span>
                              <span className="ml-1 text-xs font-medium text-[#57534E]">
                                / day (est.)
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/chatbot?dest=${encodeURIComponent(place.name)}&country=${encodeURIComponent(place.country || '')}&auto=1`
                                  )
                                }
                                className="inline-flex h-9 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54] active:scale-95"
                              >
                                <Sparkles className="h-3 w-3 text-[#0D5C54]" /> Ask AI
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/itinerary?dest=${encodeURIComponent(place.name)}&cost=${encodeURIComponent(
                                      place.estimatedDailyCostInr || 8500
                                    )}&auto=1`
                                  )
                                }
                                className="inline-flex h-9 items-center gap-1 rounded-full bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0D5C54] active:scale-95"
                              >
                                <CalendarPlus className="h-3 w-3" /> Plan
                              </button>
                            </div>
                          </div>

                          {isAdmin && (
                            <button
                              type="button"
                              disabled={addingPlace === place.displayName}
                              onClick={() => handleQuickAddWorld(place)}
                              className="mt-2.5 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full bg-[#0D5C54] px-3 text-xs font-semibold text-white transition hover:bg-[#09423C] active:scale-95"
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
                    </article>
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
      <DestinationInfoModal
        open={Boolean(infoDest)}
        destination={infoDest}
        onClose={() => setInfoDest(null)}
      />
    </div>
  );
}
