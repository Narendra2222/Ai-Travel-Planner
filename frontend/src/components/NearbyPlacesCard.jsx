import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LocateFixed,
  Loader2,
  AlertCircle,
  MapPin,
  Navigation,
  ExternalLink,
  CloudSun,
  CalendarPlus,
  Sparkles,
  X,
} from 'lucide-react';
import aiClient from '../api/aiClient';

const RADIUS_OPTIONS = [10, 25, 50];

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

function PlacePhoto({ src, alt, distanceKm, category }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0B3A36]">
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#EAF4F2] text-[#0D5C54]">
          <MapPin className="h-9 w-9" />
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0F172A]/60 to-transparent"
      />
      {category && (
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A] backdrop-blur-md">
          {category}
        </span>
      )}
      <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#0F172A]/60 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-md">
        <Navigation className="h-3 w-3 text-[#BFE2DC]" />
        {distanceKm} km away
      </span>
    </div>
  );
}

/**
 * Location-aware recommendation panel using browser GPS + Geoapify + Wikipedia.
 * Never requests location automatically — only when the user taps "Use My Location".
 */
export default function NearbyPlacesCard({ catalog = [], onClose }) {
  const navigate = useNavigate();
  const [radiusKm, setRadiusKm] = useState(25);
  const [coords, setCoords] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const fetchNearby = async (lat, lon, rKm) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await aiClient.post(
        '/api/ai/nearby-places',
        { latitude: lat, longitude: lon, radius_km: rKm, limit: 12 },
        { timeout: 35000 }
      );
      setResult(data);
    } catch (err) {
      setError(err.message || 'Could not load nearby places right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleUseLocation = () => {
    setError('');
    if (!navigator.geolocation) {
      setError('Your browser does not support location detection. Try searching by city above.');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setCoords({ lat, lon });
        fetchNearby(lat, lon, radiusKm);
      },
      (geoErr) => {
        setLoading(false);
        if (geoErr.code === 1) {
          setError('Location access was denied. Please allow location permission in your browser settings and try again.');
        } else if (geoErr.code === 2) {
          setError('Could not detect your position right now. Try moving closer to a window or searching by city.');
        } else {
          setError('Location check timed out. Please tap Use My Location to try again.');
        }
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  };

  const handleRadiusChange = (nextRadius) => {
    setRadiusKm(nextRadius);
    if (coords) {
      fetchNearby(coords.lat, coords.lon, nextRadius);
    }
  };

  // Compute closest curated VoyageAI catalog destinations instantly on the client
  const closestCatalog = useMemo(() => {
    if (!coords || !Array.isArray(catalog) || catalog.length === 0) return [];
    return catalog
      .filter((d) => Number.isFinite(Number(d.latitude)) && Number.isFinite(Number(d.longitude)))
      .map((d) => ({
        ...d,
        distance_km: Math.round(
          haversineKm(coords.lat, coords.lon, Number(d.latitude), Number(d.longitude))
        ),
      }))
      .sort((a, b) => a.distance_km - b.distance_km)
      .slice(0, 4);
  }, [coords, catalog]);

  return (
    <section className="mb-8 rounded-3xl border border-[#D2E7E3] bg-white p-5 shadow-editorial sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F2] px-3 py-1 text-[11px] font-semibold text-[#0D5C54]">
            <LocateFixed className="h-3.5 w-3.5" />
            Based on Your Location
          </span>
          <h2 className="mt-2 text-xl font-bold text-[#0F172A] sm:text-2xl">
            {result?.location?.label
              ? `Best places near ${result.location.city}`
              : 'Find top places to visit near you'}
          </h2>
          <p className="mt-1 text-xs text-[#57534E] sm:text-sm">
            {result?.location?.label
              ? `${result.location.label}${
                  result.weather?.current_temp_c != null
                    ? ` · ${result.weather.current_temp_c}°C right now`
                    : ''
                }`
              : 'Tap below to discover real landmarks, photos, directions, and nearby getaways around your GPS spot.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close nearby places"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E4DC] bg-[#FAF9F6] text-[#57534E] transition hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleUseLocation}
          disabled={loading}
          className="btn-primary min-h-[42px] px-5 text-xs sm:text-sm"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="h-4 w-4" />
          )}
          {loading ? 'Finding places...' : coords ? 'Refresh My Location' : 'Use My Location'}
        </button>

        <div className="flex items-center gap-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-1">
          {RADIUS_OPTIONS.map((r) => (
            <button
              key={r}
              type="button"
              disabled={loading}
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

        {result?.weather?.summary && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#0F172A]">
            <CloudSun className="h-3.5 w-3.5 text-[#D97706]" />
            {result.weather.summary}
          </span>
        )}
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 sm:text-sm">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Nearby Real Landmarks Grid */}
      {loading && !result && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 animate-pulse rounded-3xl bg-[#FAF9F6] border border-[#E8E4DC]" />
          ))}
        </div>
      )}

      {result?.places?.length > 0 && (
        <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#0F172A]">
              Top Attractions Within {result.radius_km} km ({result.places.length})
            </h3>
            {result.location?.city && (
              <button
                type="button"
                onClick={() =>
                  navigate(`/itinerary?dest=${encodeURIComponent(result.location.city)}&days=2&auto=1`)
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C54] hover:underline"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Plan a day in {result.location.city}
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.places.map((p, idx) => (
              <article
                key={`${p.name}-${idx}`}
                className="group flex flex-col overflow-hidden rounded-3xl border border-[#E8E4DC] bg-[#FAF9F6] transition hover:-translate-y-0.5 hover:border-[#D3CDC2] hover:bg-white hover:shadow-card"
              >
                <PlacePhoto
                  src={p.imageUrl}
                  alt={p.name}
                  distanceKm={p.distance_km}
                  category={p.category}
                />
                <div className="flex flex-1 flex-col p-4">
                  <h4 className="text-base font-bold text-[#0F172A]">{p.name}</h4>
                  <p className="mt-1 line-clamp-3 flex-1 text-xs leading-relaxed text-[#57534E]">
                    {p.wikiSummary || p.address || `Popular ${p.category.toLowerCase()} near you.`}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E8E4DC]/80 pt-3">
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
                            result.location?.country || ''
                          )}&auto=1`
                        )
                      }
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-3 text-xs font-semibold text-[#0D5C54] active:scale-95"
                    >
                      <Sparkles className="h-3 w-3" /> Ask AI
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {result && result.places?.length === 0 && !loading && (
        <p className="mt-5 rounded-2xl bg-[#FAF9F6] px-4 py-4 text-center text-sm text-[#57534E]">
          No named attractions were found within {result.radius_km} km. Try expanding the radius to{' '}
          <button
            type="button"
            onClick={() => handleRadiusChange(50)}
            className="font-semibold text-[#0D5C54] underline"
          >
            50 km
          </button>
          .
        </p>
      )}

      {/* Closest Curated VoyageAI Destinations */}
      {closestCatalog.length > 0 && (
        <div className="mt-6 border-t border-[#E8E4DC]/80 pt-5">
          <h3 className="mb-3 text-sm font-bold text-[#0F172A]">
            Closest Curated Trips From You
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {closestCatalog.map((d) => (
              <div
                key={d.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-3.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-[#0F172A]">{d.name}</p>
                    <span className="shrink-0 rounded-full bg-[#EAF4F2] px-2 py-0.5 text-[10px] font-bold text-[#0D5C54]">
                      {d.distance_km.toLocaleString('en-IN')} km
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#57534E]">
                    {d.country} · {d.category}
                  </p>
                  {d.avgDailyCost != null && (
                    <p className="mt-1.5 text-xs font-semibold text-[#0F172A]">
                      ₹{Number(d.avgDailyCost).toLocaleString('en-IN')} / day
                    </p>
                  )}
                </div>
                <button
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
                  className="mt-3 inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-full bg-[#0F172A] px-3 text-xs font-semibold text-white transition hover:bg-[#0D5C54] active:scale-95"
                >
                  <CalendarPlus className="h-3 w-3" /> Plan Trip
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
