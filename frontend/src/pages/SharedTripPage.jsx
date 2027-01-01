import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Compass, CalendarDays, Users, MapPin, Printer, AlertCircle, Loader2, Route, Navigation, ArrowRight, ExternalLink, Images } from 'lucide-react';
import apiClient from '../api/apiClient';
import { useCurrency } from '../context/CurrencyContext';
import { usePlaceGallery } from '../context/PlaceGalleryContext';
import PlaceImage from '../components/PlaceImage';
import DayRouteMap from '../components/DayRouteMap';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  fetchRoadRoute,
  findRouteLeg,
  formatDistance,
  formatDuration,
} from '../utils/mapUtils';

export default function SharedTripPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { formatMoney } = useCurrency();
  const { openGallery } = usePlaceGallery();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [originRoute, setOriginRoute] = useState(null);
  const [dayRoutes, setDayRoutes] = useState({});
  const [dayResolvedStops, setDayResolvedStops] = useState({});
  const [selectedStopByDay, setSelectedStopByDay] = useState({});
  const [selectedLegByDay, setSelectedLegByDay] = useState({});

  useEffect(() => {
    if (!trip?.startingLocation || !trip?.destinationName) return;
    if (trip.startingLocation.trim().toLowerCase() === trip.destinationName.trim().toLowerCase()) return;
    let active = true;
    fetchRoadRoute({
      city: trip.destinationName,
      country: trip.country || '',
      originCity: trip.startingLocation,
      stops: [],
      mode: 'drive',
    })
      .then((res) => {
        if (active && res?.origin_route) setOriginRoute(res.origin_route);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [trip?.startingLocation, trip?.destinationName, trip?.country]);

  useEffect(() => {
    if (!token) {
      setError('This share link is missing its token.');
      setLoading(false);
      return;
    }
    setLoading(true);
    apiClient
      .get('/trips/shared', { params: { token } })
      .then(({ data }) => setTrip(data))
      .catch((err) => setError(err.message || 'This shared trip link is invalid or expired.'))
      .finally(() => setLoading(false));
  }, [token]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const item of trip?.itinerary || []) {
      const d = item.dayNumber || 1;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(item);
    }
    return [...map.entries()].sort(([a], [b]) => a - b);
  }, [trip]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0F172A]">
      <header className="border-b border-[#E8E4DC] bg-white/90 px-4 py-3 print:hidden">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2 font-bold text-[#0F172A]">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0D5C54] text-white">
              <Compass className="h-4 w-4" />
            </span>
            <span>
              Travel<span className="font-editorial text-xl font-normal italic text-[#0D5C54]">AI</span>
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {trip && (
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary h-8 whitespace-nowrap px-2.5 text-xs sm:h-9 sm:px-3"
              >
                <Printer className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">PDF</span>
                <span className="hidden sm:inline">Print / PDF</span>
              </button>
            )}
            <Link to="/itinerary" className="btn-primary h-8 whitespace-nowrap px-3 text-xs sm:h-9 sm:px-3.5">
              <span className="sm:hidden">Plan</span>
              <span className="hidden sm:inline">Plan Your Own</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-sm text-[#57534E]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#0D5C54]" /> Loading shared itinerary...
          </div>
        ) : error ? (
          <div className="card mx-auto max-w-md text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
            <h1 className="mt-3 font-display text-lg font-bold text-[#0F172A]">Link unavailable</h1>
            <p className="mt-1 text-sm text-[#57534E]">{error}</p>
            <Link to="/" className="btn-primary mt-5">Explore TravelAI</Link>
          </div>
        ) : (
          <div className="space-y-4">
            <section className="relative overflow-hidden rounded-2xl border border-[#0B3A36]/15 bg-[#0B3A36] text-white shadow-editorial">
              <div className="relative min-h-[210px]">
                <div className="pointer-events-none absolute inset-0">
                  <PlaceImage
                    name={trip.destinationName}
                    country={trip.country}
                    aspectClass="h-full w-full"
                    compact
                  />
                </div>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#0F172A]/50 to-[#0F172A]/25" />
                <div className="relative z-10 flex min-h-[210px] flex-col justify-end p-5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex w-fit items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md">
                      Shared Itinerary (Read-Only)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        openGallery({
                          name: trip.destinationName,
                          country: trip.country || '',
                        })
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-white/25 bg-white/15 px-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/25 print:hidden"
                    >
                      <Images className="h-3.5 w-3.5" /> Photos
                    </button>
                  </div>
                  <h1 className="font-editorial text-3xl leading-tight sm:text-4xl">{trip.title}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-white/90">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {trip.destinationName}, {trip.country}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" /> {trip.startDate} → {trip.endDate}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {trip.numTravelers} traveler{trip.numTravelers > 1 ? 's' : ''}
                    </span>
                    <span className="font-semibold text-[#FEF3C7]">
                      Est. {formatMoney(trip.plannedBudget)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {trip.startingLocation &&
              trip.destinationName &&
              trip.startingLocation.trim().toLowerCase() !== trip.destinationName.trim().toLowerCase() && (
                <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8E4DC] bg-white px-4 py-3 shadow-card print:hidden">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                      <span className="text-[#57534E]">From</span>
                      <span>{originRoute?.from || trip.startingLocation}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#0D5C54]" />
                      <span>{originRoute?.to || trip.destinationName}</span>
                    </p>
                    {originRoute && (
                      <p className="mt-0.5 text-xs text-[#57534E]">
                        <strong className="text-[#0D5C54]">{formatDistance(originRoute.distance_km)}</strong>
                        {originRoute.duration_min ? ` · ~${formatDuration(originRoute.duration_min)} drive` : ''}
                      </p>
                    )}
                  </div>
                  <a
                    href={
                      originRoute?.google_maps_url ||
                      buildGoogleMapsDirectionsUrl(
                        trip.startingLocation,
                        `${trip.destinationName}, ${trip.country || ''}`,
                        'drive'
                      )
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#0D5C54] px-3 text-xs font-semibold text-white"
                  >
                    <Navigation className="h-3 w-3" /> Directions
                  </a>
                </section>
              )}

            {byDay.map(([day, stops]) => {
              const activeRoute = dayRoutes[day] || null;
              const resolvedList = dayResolvedStops[day] || [];
              const selectedStopIdx = selectedStopByDay[day] ?? null;
              const selectedLegIdx = selectedLegByDay[day] ?? null;
              return (
              <section key={day} className="card space-y-2.5">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F172A]">
                  <span className="rounded-full bg-[#0D5C54] px-2.5 py-0.5 text-xs font-bold text-white">
                    Day {day}
                  </span>
                  <span className="text-xs font-medium text-[#57534E]">
                    {stops.length} stop{stops.length === 1 ? '' : 's'}
                  </span>
                </h2>
                <div className="print:hidden">
                  <DayRouteMap
                    items={stops}
                    route={activeRoute}
                    dayNumber={day}
                    city={trip.destinationName}
                    country={trip.country || ''}
                    originCity={trip.startingLocation || ''}
                    originCoords={
                      originRoute
                        ? { latitude: originRoute.origin_lat, longitude: originRoute.origin_lon }
                        : null
                    }
                    selectedIndex={selectedStopIdx}
                    onSelectIndex={(idx) => setSelectedStopByDay((prev) => ({ ...prev, [day]: idx }))}
                    selectedLegIndex={selectedLegIdx}
                    onSelectLegIndex={(legIdx) => setSelectedLegByDay((prev) => ({ ...prev, [day]: legIdx }))}
                    onRouteResolved={(rt, list) => {
                      if (rt) setDayRoutes((prev) => ({ ...prev, [day]: rt }));
                      if (Array.isArray(list)) setDayResolvedStops((prev) => ({ ...prev, [day]: list }));
                    }}
                    autoFetchMissing={true}
                    compact
                  />
                </div>
                <ul className="space-y-2">
                  {stops.map((s, idx) => {
                    const rStop = resolvedList[idx];
                    const isLast = idx === stops.length - 1;
                    const leg = !isLast
                      ? findRouteLeg(
                          activeRoute?.legs,
                          { ...s, latitude: rStop?.latitude ?? s.latitude, longitude: rStop?.longitude ?? s.longitude },
                          {
                            ...stops[idx + 1],
                            latitude: resolvedList[idx + 1]?.latitude ?? stops[idx + 1]?.latitude,
                            longitude: resolvedList[idx + 1]?.longitude ?? stops[idx + 1]?.longitude,
                          },
                          idx
                        )
                      : null;
                    const isSelected = selectedStopIdx === idx;
                    return (
                    <li key={s.id || idx} className="space-y-1.5">
                      <div
                        onClick={() => {
                          setSelectedLegByDay((prev) => ({ ...prev, [day]: null }));
                          setSelectedStopByDay((prev) => ({ ...prev, [day]: isSelected ? null : idx }));
                        }}
                        className={`cursor-pointer rounded-xl border p-3 transition ${
                          isSelected
                            ? 'border-[#D97706] bg-[#FEF3C7]/30'
                            : 'border-[#E8E4DC] bg-[#FAF9F6] hover:border-[#D2E7E3]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0D5C54]">
                              Stop {idx + 1} · {s.timeSlot}
                            </span>
                            <p className="text-sm font-bold text-[#0F172A]">{s.activityTitle}</p>
                            {s.locationName && (
                              <a
                                href={buildGoogleMapsPlaceUrl(
                                  s.locationName,
                                  rStop?.latitude,
                                  rStop?.longitude,
                                  trip.destinationName,
                                  trip.country || ''
                                )}
                                onClick={(e) => e.stopPropagation()}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C54] hover:underline"
                              >
                                <Route className="h-3 w-3 shrink-0" /> {s.locationName} <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            )}
                            {s.activityDescription && (
                              <p className="mt-1 text-xs text-[#57534E]">{s.activityDescription}</p>
                            )}
                          </div>
                          {Number(s.estimatedCost) > 0 && (
                            <span className="shrink-0 text-xs font-bold text-[#0F172A]">
                              {formatMoney(s.estimatedCost)}
                            </span>
                          )}
                        </div>
                      </div>
                      {!isLast && leg && (
                        <div className="pl-3 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStopByDay((prev) => ({ ...prev, [day]: null }));
                              setSelectedLegByDay((prev) => ({ ...prev, [day]: idx }));
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 font-semibold text-[#0D5C54] hover:bg-[#EAF4F2]"
                          >
                            <Navigation className="h-2.5 w-2.5" />
                            {idx + 1}→{idx + 2}: {formatDistance(leg.distance_km)}
                            {leg.duration_min ? ` · ${formatDuration(leg.duration_min)}` : ''}
                          </button>
                        </div>
                      )}
                    </li>
                    );
                  })}
                </ul>
              </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
