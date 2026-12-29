import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, Tooltip, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  MapPin,
  CloudSun,
  Wind,
  Droplets,
  AlertCircle,
  Loader2,
  Navigation,
  Search,
  Globe,
  Maximize2,
  Sparkles,
  CalendarPlus,
  LocateFixed,
  ExternalLink,
  Route,
  Map as MapIcon,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { isValidCoord } from '../utils/dateUtils';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsPlaceUrl,
  fetchRoadRoute,
  formatDistance,
  formatDuration,
  getRouteSourceLabel,
} from '../utils/mapUtils';
import { readDraft, writeDraft } from '../hooks/usePersistedState';

const CATEGORY_COLORS = {
  Heritage: '#b45309',
  Beach: '#0284c7',
  Mountain: '#475569',
  Nature: '#059669',
  Adventure: '#dc2626',
  Culture: '#7c3aed',
};

function createPinIcon(color, isActive) {
  const size = isActive ? 26 : 18;
  const ring = isActive ? '0 0 0 5px rgba(13,148,136,0.28), 0 4px 12px rgba(15,31,58,0.45)' : '0 2px 6px rgba(15,31,58,0.38)';
  return L.divIcon({
    className: 'voyage-map-pin',
      html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${isActive ? '#0D5C54' : color};border:3px solid #ffffff;box-shadow:${ring};transition:transform 0.15s;"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function haversineKm(a, b) {
  if (!a || !b) return 0;
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(Number(b.latitude) - Number(a.latitude));
  const dLon = toRad(Number(b.longitude) - Number(a.longitude));
  const lat1 = toRad(Number(a.latitude));
  const lat2 = toRad(Number(b.latitude));
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function MapController({ destinations, flyTarget, fitSignal }) {
  const map = useMap();
  const initialFitted = useRef(false);

  // Fit map once so ALL destinations (India + International) are visible immediately
  useEffect(() => {
    if (destinations.length > 0 && (!initialFitted.current || fitSignal > 0)) {
      const valid = destinations.filter((d) => isValidCoord(d.latitude, d.longitude));
      if (valid.length > 0) {
        const bounds = L.latLngBounds(valid.map((d) => [Number(d.latitude), Number(d.longitude)]));
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 6, animate: false });
        initialFitted.current = true;
      }
    }
  }, [destinations, fitSignal, map]);

  // Fly smoothly only when the user explicitly selects a destination
  useEffect(() => {
    if (flyTarget) {
      map.flyTo([Number(flyTarget.latitude), Number(flyTarget.longitude)], flyTarget.isWorldwide ? 8 : 6, {
        duration: 0.6,
      });
    }
  }, [flyTarget, map]);

  useEffect(() => () => {
    try { map.stop(); } catch {}
  }, [map]);

  return null;
}

export default function MapsWeatherPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const userId = user?.id;
  const isAdmin =
    isAuthenticated &&
    ['ADMIN', 'ROLE_ADMIN'].includes(String(user?.role || '').toUpperCase());
  const [destinations, setDestinations] = useState([]);
  const [savingWorld, setSavingWorld] = useState('');
  const [worldMsg, setWorldMsg] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(() => readDraft('map_category', userId, 'All'));
  const [selected, setSelected] = useState(() => readDraft('map_selected', userId, null));
  const [flyTarget, setFlyTarget] = useState(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [compareWith, setCompareWith] = useState(null);
  const [worldQuery, setWorldQuery] = useState(() => readDraft('map_world_query', userId, ''));
  const [worldResults, setWorldResults] = useState(() => readDraft('map_world_results', userId, []));
  const [searchingWorld, setSearchingWorld] = useState(false);
  const [locating, setLocating] = useState(false);
  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState('');
  const [error, setError] = useState('');
  const [mapView, setMapView] = useState('route'); // 'route' | 'google'
  const [roadRoute, setRoadRoute] = useState(null);
  const [loadingRoad, setLoadingRoad] = useState(false);

  useEffect(() => {
    writeDraft('map_category', userId, categoryFilter);
  }, [categoryFilter, userId]);

  useEffect(() => {
    if (selected) writeDraft('map_selected', userId, selected);
  }, [selected, userId]);

  useEffect(() => {
    writeDraft('map_world_query', userId, worldQuery);
  }, [worldQuery, userId]);

  useEffect(() => {
    writeDraft('map_world_results', userId, worldResults);
  }, [worldResults, userId]);

  useEffect(() => {
    apiClient
      .get('/destinations')
      .then(({ data }) => {
        setDestinations(data);
        if (data.length > 0) setSelected((prev) => prev || data[0]);
        if (data.length > 1) setCompareWith((prev) => prev || data[1]);
      })
      .catch((err) => setError(err.message));
  }, []);

  const visibleDestinations = useMemo(() => {
    if (categoryFilter === 'All') return destinations;
    return destinations.filter((d) => d.category === categoryFilter);
  }, [destinations, categoryFilter]);

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(destinations.map((d) => d.category))).sort();
    return ['All', ...uniq];
  }, [destinations]);

  useEffect(() => {
    if (!selected || !isValidCoord(selected.latitude, selected.longitude)) {
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    setWeatherLoading(true);
    setWeatherError('');
    setWeather(null);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${selected.latitude}&longitude=${selected.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=5&timezone=auto`;

    fetch(url, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error('Weather API error');
        return r.json();
      })
      .then((data) => {
        if (active) setWeather(data);
      })
      .catch((err) => {
        if (active && err?.name !== 'AbortError') {
          setWeatherError('Live weather could not be loaded right now.');
        }
      })
      .finally(() => {
        if (active) setWeatherLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [selected]);

  const selectAndFocus = (dest) => {
    setSelected(dest);
    setFlyTarget(dest);
  };

  const handleShowAll = () => {
    setCategoryFilter('All');
    setFlyTarget(null);
    setFitSignal((n) => n + 1);
  };

  const handleWorldSearch = async (e) => {
    e.preventDefault();
    if (worldQuery.trim().length < 2) return;
    setSearchingWorld(true);
    setError('');
    try {
      const { data } = await apiClient.get('/destinations/search-worldwide', {
        params: { q: worldQuery.trim() },
      });
      setWorldResults(data);
      if (data.length === 0) setError('No matching locations found.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSearchingWorld(false);
    }
  };

  const selectWorldwidePlace = (place) => {
    const item = {
      id: `world-${place.latitude}-${place.longitude}`,
      name: place.name,
      country: place.country || 'Worldwide',
      category: place.type || 'Place',
      bestSeason: 'Check forecast',
      latitude: place.latitude,
      longitude: place.longitude,
      isWorldwide: true,
    };
    selectAndFocus(item);
    setWorldResults([]);
  };

  const handleLocateMe = () => {
    setError('');
    if (!navigator.geolocation) {
      setError('Your browser does not support location detection.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const myPin = {
          id: 'my-current-location',
          name: 'My Current Location',
          country: 'GPS Position',
          category: 'Current Location',
          bestSeason: 'Live weather',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          isWorldwide: true,
        };
        selectAndFocus(myPin);
        setWorldMsg('Showing live weather and distances from your current location.');
        setLocating(false);
      },
      (geoErr) => {
        setLocating(false);
        setError(
          geoErr.code === 1
            ? 'Location permission was denied. Allow location access in your browser to use My Location.'
            : 'Could not detect your location right now.'
        );
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  };

  const distanceKm = selected && compareWith ? Math.round(haversineKm(selected, compareWith)) : 0;

  useEffect(() => {
    if (
      !selected ||
      !compareWith ||
      !isValidCoord(selected.latitude, selected.longitude) ||
      !isValidCoord(compareWith.latitude, compareWith.longitude) ||
      selected.id === compareWith.id
    ) {
      setRoadRoute(null);
      return;
    }
    let active = true;
    setLoadingRoad(true);
    fetchRoadRoute({
      city: compareWith.name || '',
      country: compareWith.country || '',
      originCity: selected.name || '',
      stops: [
        { name: selected.name, locationName: selected.name, latitude: Number(selected.latitude), longitude: Number(selected.longitude) },
        { name: compareWith.name, locationName: compareWith.name, latitude: Number(compareWith.latitude), longitude: Number(compareWith.longitude) },
      ],
      mode: 'drive',
    })
      .then((res) => {
        if (active) setRoadRoute(res?.route || null);
      })
      .catch(() => {
        if (active) setRoadRoute(null);
      })
      .finally(() => {
        if (active) setLoadingRoad(false);
      });
    return () => {
      active = false;
    };
  }, [selected?.id, selected?.latitude, selected?.longitude, compareWith?.id, compareWith?.latitude, compareWith?.longitude]);

  const googleEmbedSrc = useMemo(() => {
    if (
      selected &&
      compareWith &&
      selected.id !== compareWith.id &&
      isValidCoord(selected.latitude, selected.longitude) &&
      isValidCoord(compareWith.latitude, compareWith.longitude)
    ) {
      return buildGoogleMapsEmbedUrl({
        from: { latitude: Number(selected.latitude), longitude: Number(selected.longitude) },
        to: { latitude: Number(compareWith.latitude), longitude: Number(compareWith.longitude) },
        mode: 'drive',
      });
    }
    if (selected && isValidCoord(selected.latitude, selected.longitude)) {
      return buildGoogleMapsEmbedUrl({
        lat: Number(selected.latitude),
        lon: Number(selected.longitude),
        zoom: selected.isWorldwide ? 11 : 10,
      });
    }
    return '';
  }, [selected, compareWith]);

  return (
    <DashboardLayout
      title="Maps & Weather"
      subtitle={
        destinations.length > 0
          ? `Showing ${visibleDestinations.length} destinations across the map with live forecasts.`
          : 'Search any city or landmark worldwide to check its map pin and live weather.'
      }
      actions={
        destinations.length > 0 && (
          <button onClick={handleShowAll} className="btn-secondary h-9 py-0 text-xs">
            <Maximize2 className="h-3.5 w-3.5" /> Show All Pins ({destinations.length})
          </button>
        )
      }
    >
      {/* Worldwide search */}
      <form onSubmit={handleWorldSearch} className="card mb-4 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Globe className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]" />
            <input
              type="text"
              value={worldQuery}
              onChange={(e) => setWorldQuery(e.target.value)}
              placeholder="Search any city or landmark worldwide..."
              className="input-field pl-10"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locating}
              className="btn-soft-teal flex-1 justify-center px-4 sm:flex-none"
            >
              {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
              <span>My Location</span>
            </button>
            <button type="submit" disabled={searchingWorld} className="btn-primary flex-1 justify-center px-5 sm:flex-none">
              {searchingWorld ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Find Place
            </button>
          </div>
        </div>

        {worldResults.length > 0 && (
          <ul className="mt-3 divide-y divide-[#E8E4DC]/70 rounded-xl border border-[#E8E4DC]/70 bg-[#FAF9F6]">
            {worldResults.map((place, idx) => (
              <li key={idx} className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                <button
                  type="button"
                  onClick={() => selectWorldwidePlace(place)}
                  className="min-w-0 flex-1 text-left text-sm font-medium text-[#0F172A] hover:text-[#0D5C54] sm:truncate"
                >
                  {place.displayName}
                </button>
                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  <span className="text-xs text-[#57534E]">
                    {Number(place.latitude).toFixed(2)}, {Number(place.longitude).toFixed(2)}
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={savingWorld === place.name}
                      onClick={async () => {
                        setSavingWorld(place.name);
                        setWorldMsg('');
                        setError('');
                        try {
                          const { data: created } = await apiClient.post('/admin/destinations/quick-add', {
                            query: place.name,
                          });
                          setDestinations((prev) => [...prev, created]);
                          setWorldMsg(`Saved "${created.name}" dynamically to your catalog!`);
                        } catch (err) {
                          setError(err.message);
                        } finally {
                          setSavingWorld('');
                        }
                      }}
                          className="min-h-[34px] rounded-full bg-[#0D5C54] px-3 py-1 text-xs font-semibold text-white hover:bg-[#09423C] active:scale-95 sm:min-h-0"
                    >
                      {savingWorld === place.name ? 'Saving...' : '+ Add to App'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {worldMsg && <p className="mt-2 text-xs font-semibold text-emerald-700">{worldMsg}</p>}
      </form>

      {/* Category filter + legend */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setCategoryFilter(cat);
                setFlyTarget(null);
                setFitSignal((n) => n + 1);
              }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                  categoryFilter === cat
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40'
                }`}
            >
              {cat !== 'All' && (
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: CATEGORY_COLORS[cat] || '#0f1f3a' }}
                />
              )}
              {cat}
            </button>
          ))}
        </div>

        <button onClick={handleShowAll} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D5C54] hover:underline sm:hidden">
          <Maximize2 className="h-3.5 w-3.5" /> Fit all pins
        </button>
      </div>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Interactive Map (Route Map | Google Maps) */}
        <div className="card min-w-0 overflow-hidden p-0 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC]/80 bg-white px-3 py-2">
            <div className="inline-flex rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setMapView('route')}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition ${
                  mapView === 'route'
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-[#57534E] hover:text-[#0F172A]'
                }`}
              >
                <Route className="h-3 w-3 shrink-0" />
                <span className="sm:hidden">Route</span>
                <span className="hidden sm:inline">Route Map</span>
              </button>
              <button
                type="button"
                onClick={() => setMapView('google')}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition ${
                  mapView === 'google'
                    ? 'bg-[#0D5C54] text-white shadow-sm'
                    : 'text-[#57534E] hover:text-[#0D5C54]'
                }`}
              >
                <MapIcon className="h-3 w-3 shrink-0" /> Google Maps
              </button>
            </div>
            {selected && (
              <a
                href={
                  compareWith && selected.id !== compareWith.id
                    ? buildGoogleMapsDirectionsUrl(
                        { latitude: selected.latitude, longitude: selected.longitude },
                        { latitude: compareWith.latitude, longitude: compareWith.longitude },
                        'drive'
                      )
                    : buildGoogleMapsPlaceUrl(selected.name, selected.latitude, selected.longitude, '', selected.country || '')
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-2.5 py-1 text-[11px] font-semibold text-[#0D5C54] hover:bg-[#D2E7E3]"
              >
                <Navigation className="h-3 w-3 shrink-0" />
                {compareWith && selected.id !== compareWith.id ? 'Directions' : 'Open'}
                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
              </a>
            )}
          </div>
          <div className="h-[300px] w-full sm:h-[440px] lg:h-[520px]">
            {mapView === 'google' && googleEmbedSrc ? (
              <iframe
                key={googleEmbedSrc}
                title="Google Maps Preview"
                src={googleEmbedSrc}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="h-full w-full border-0"
                allowFullScreen
              />
            ) : (
            <MapContainer center={[22.5, 60.0]} zoom={3} scrollWheelZoom className="h-full w-full z-0">
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapController
                destinations={visibleDestinations}
                flyTarget={flyTarget}
                fitSignal={fitSignal}
              />
              {selected && compareWith && (
                <Polyline
                  positions={
                    Array.isArray(roadRoute?.polyline) && roadRoute.polyline.length >= 2
                      ? roadRoute.polyline
                      : [
                          [Number(selected.latitude), Number(selected.longitude)],
                          [Number(compareWith.latitude), Number(compareWith.longitude)],
                        ]
                  }
                  pathOptions={{
                    color: '#0D5C54',
                    weight: Array.isArray(roadRoute?.polyline) && roadRoute.polyline.length >= 2 ? 4 : 3,
                    dashArray: Array.isArray(roadRoute?.polyline) && roadRoute.polyline.length >= 2 ? undefined : '6 6',
                  }}
                />
              )}
              {visibleDestinations.map((d) => {
                const active = selected?.id === d.id;
                const color = CATEGORY_COLORS[d.category] || '#0f1f3a';
                return (
                  <Marker
                    key={d.id}
                    position={[Number(d.latitude), Number(d.longitude)]}
                    icon={createPinIcon(color, active)}
                    eventHandlers={{ click: () => selectAndFocus(d) }}
                  >
                    <Tooltip direction="top" offset={[0, -10]}>
                      <strong>{d.name}</strong> ({d.category})
                    </Tooltip>
                    <Popup>
                      <div className="min-w-[160px] space-y-1.5">
                        <p className="text-sm font-bold text-[#0F172A]">{d.name}</p>
                        <p className="text-xs text-[#57534E]">
                          {d.country} · {d.category} · Best: {d.bestSeason}
                        </p>
                        <p className="text-xs font-semibold text-[#1E293B]">
                          ₹{Number(d.avgDailyCost).toLocaleString('en-IN')} / day
                        </p>
                        <div className="flex gap-1.5 pt-1">
                          <button
                            onClick={() =>
                              navigate(
                                `/chatbot?dest=${encodeURIComponent(d.name)}&country=${encodeURIComponent(d.country)}&category=${encodeURIComponent(d.category)}`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0f1f3a] px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            <Sparkles className="h-3 w-3" /> Ask AI
                          </button>
                          <button
                            onClick={() =>
                              navigate(
                                `/itinerary?dest=${encodeURIComponent(d.name)}&category=${encodeURIComponent(d.category || '')}&days=${encodeURIComponent(d.idealDurationDays || 4)}&cost=${encodeURIComponent(d.avgDailyCost || 3500)}&season=${encodeURIComponent(d.bestSeason || '')}&auto=1`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0D5C54] px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            <CalendarPlus className="h-3 w-3" /> Plan
                          </button>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
              {selected?.isWorldwide && (
                <Marker
                  position={[Number(selected.latitude), Number(selected.longitude)]}
                  icon={createPinIcon('#0d9488', true)}
                >
                  <Tooltip permanent direction="top" offset={[0, -12]}>
                    {selected.name}
                  </Tooltip>
                  <Popup>
                    <strong>{selected.name}</strong> ({selected.country})
                  </Popup>
                </Marker>
              )}
            </MapContainer>
            )}
          </div>
        </div>

        {/* Live Weather + Distance */}
        <div className="min-w-0 space-y-5 lg:col-span-4">
          <div className="card space-y-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <CloudSun className="h-5 w-5 text-amber-500" /> Live Weather
            </h2>

            <select
              value={selected?.isWorldwide ? '' : selected?.id || ''}
              onChange={(e) => {
                const hit = destinations.find((d) => d.id === Number(e.target.value));
                if (hit) selectAndFocus(hit);
              }}
              className="input-field"
            >
              {destinations.length === 0 && !selected?.isWorldwide && (
                <option value="">No destinations loaded yet</option>
              )}
              {selected?.isWorldwide && (
                <option value="">{selected.name} (Worldwide)</option>
              )}
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}, {d.country}
                </option>
              ))}
            </select>

            {weatherLoading && (
              <div className="flex items-center py-6 text-sm text-[#57534E]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading forecast...
              </div>
            )}

            {weatherError && (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{weatherError}</p>
            )}

            {weather?.current && (
              <>
                <div className="rounded-2xl bg-[#0F172A] p-4 text-white">
                  <p className="text-xs uppercase tracking-wider text-[#D3CDC2]">
                    {selected?.name} · Right Now
                  </p>
                  <p className="mt-1 font-display text-3xl font-bold">
                    {weather.current.temperature_2m != null
                      ? `${weather.current.temperature_2m}°C`
                      : '—'}
                  </p>
                  <div className="mt-3 flex gap-4 text-xs text-[#E8E4DC]">
                    <span className="flex items-center gap-1">
                      <Droplets className="h-3.5 w-3.5" />{' '}
                      {weather.current.relative_humidity_2m != null
                        ? `${weather.current.relative_humidity_2m}%`
                        : '—'}
                    </span>
                    <span className="flex items-center gap-1">
                      <Wind className="h-3.5 w-3.5" />{' '}
                      {weather.current.wind_speed_10m != null
                        ? `${weather.current.wind_speed_10m} km/h`
                        : '—'}
                    </span>
                  </div>
                </div>

                {Array.isArray(weather.daily?.time) && (
                  <div className="space-y-1.5 text-xs">
                    <p className="font-semibold text-[#57534E]">5-Day Forecast</p>
                    {weather.daily.time.map((day, idx) => (
                      <div key={day} className="flex items-center justify-between rounded-lg bg-[#FAF9F6] px-3 py-2">
                        <span className="font-medium text-[#0F172A]">{day}</span>
                        <span className="text-[#57534E]">
                          {weather.daily.temperature_2m_min?.[idx] ?? '—'}° /{' '}
                          {weather.daily.temperature_2m_max?.[idx] ?? '—'}°C
                        </span>
                        <span className="text-sky-700">
                          {weather.daily.precipitation_probability_max?.[idx] ?? 0}% rain
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="card space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <Navigation className="h-4 w-4 text-teal-600" /> Distance Estimator
            </h3>
            <select
              value={compareWith?.id || ''}
              disabled={destinations.length === 0}
              onChange={(e) => setCompareWith(destinations.find((d) => d.id === Number(e.target.value)))}
              className="input-field disabled:opacity-60"
            >
              {destinations.length === 0 && <option value="">No destinations loaded yet</option>}
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  Compare to: {d.name}
                </option>
              ))}
            </select>
            {selected && compareWith && (
              <div className="space-y-2">
                {loadingRoad ? (
                  <div className="flex items-center gap-2 rounded-xl bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#57534E]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D5C54]" /> Calculating exact road distance...
                  </div>
                ) : roadRoute && roadRoute.source !== 'haversine_estimate' ? (
                  <div className="rounded-xl border border-[#D2E7E3] bg-[#EAF4F2]/70 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0D5C54]">
                        {getRouteSourceLabel(roadRoute.source, roadRoute.mode)}
                      </span>
                      <strong className="text-sm text-[#0F172A]">
                        {formatDistance(roadRoute.distance_km ?? roadRoute.total_distance_km)}
                      </strong>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#57534E]">
                      <span>
                        {roadRoute.total_duration_min ? `~${formatDuration(roadRoute.total_duration_min)} drive` : ''}
                      </span>
                      <span>Straight-line: {distanceKm.toLocaleString('en-IN')} km</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-xl bg-[#FAF9F6] px-3.5 py-2.5 text-sm">
                    <span className="flex items-center gap-1 text-[#57534E]">
                      <MapPin className="h-3.5 w-3.5" /> Straight-line
                    </span>
                    <strong className="text-[#0F172A]">{distanceKm.toLocaleString('en-IN')} km</strong>
                  </div>
                )}

                {selected.id !== compareWith.id && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMapView('google')}
                      className="btn-soft-teal h-8 flex-1 justify-center px-3 text-xs"
                    >
                      <MapIcon className="h-3.5 w-3.5" /> Google Maps View
                    </button>
                    <a
                      href={buildGoogleMapsDirectionsUrl(
                        { latitude: selected.latitude, longitude: selected.longitude },
                        { latitude: compareWith.latitude, longitude: compareWith.longitude },
                        'drive'
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary h-8 flex-1 justify-center px-3 text-xs"
                    >
                      <Navigation className="h-3.5 w-3.5" /> Directions
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Clickable chip directory of ALL destinations */}
      {visibleDestinations.length > 0 && (
        <div className="card mt-5">
          <h3 className="text-sm font-bold text-[#0F172A]">
            All Destinations on Map ({visibleDestinations.length})
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {visibleDestinations.map((d) => {
              const active = selected?.id === d.id;
              return (
                <button
                  key={d.id}
                  onClick={() => selectAndFocus(d)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                    active
                      ? 'bg-[#0D5C54] text-white shadow-sm'
                      : 'border border-[#E8E4DC] bg-[#FAF9F6] text-[#0F172A] hover:bg-[#EAF4F2]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: active ? '#ffffff' : CATEGORY_COLORS[d.category] || '#0f1f3a' }}
                  />
                  {d.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
