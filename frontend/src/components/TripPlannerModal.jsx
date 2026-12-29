import { useEffect, useMemo, useRef, useState } from 'react';
import { addDaysISO, toLocalISO } from '../utils/dateUtils';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Minus,
  Plus,
  MapPin,
  CalendarDays,
  Users,
  Sparkles,
  Save,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Sun,
  Moon,
  Sunset,
  ArrowRight,
  Hotel,
  Navigation,
  Map as MapIcon,
} from 'lucide-react';
import DayRouteMap from './DayRouteMap';
import aiClient from '../api/aiClient';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  formatDistance,
  formatDuration,
} from '../utils/mapUtils';

const MONTH_MAP = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function getBestStartDate(seasonStr) {
  const soon = new Date();
  soon.setDate(soon.getDate() + 10);
  if (!seasonStr || !/[-–]/.test(seasonStr)) return toLocalISO(soon);
  const [sRaw, eRaw] = seasonStr.split(/[-–]/).map((s) => s.trim().slice(0, 3).toLowerCase());
  const sM = MONTH_MAP[sRaw];
  const eM = MONTH_MAP[eRaw];
  if (sM === undefined || eM === undefined) return toLocalISO(soon);
  const curM = soon.getMonth();
  const inSeason = sM <= eM ? curM >= sM && curM <= eM : curM >= sM || curM <= eM;
  if (inSeason) return toLocalISO(soon);
  const year = sM > curM ? soon.getFullYear() : soon.getFullYear() + 1;
  return toLocalISO(new Date(year, sM, 10));
}

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export default function TripPlannerModal({
  open,
  onClose,
  destination,
  catalog = [],
  initialDays,
  onAskAiTips,
  onTripSaved,
}) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [selectedId, setSelectedId] = useState(destination?.id || '');
  const [days, setDays] = useState(initialDays || destination?.idealDurationDays || 5);
  const [travelers, setTravelers] = useState(2);
  const [startingCity, setStartingCity] = useState('Bengaluru');
  const [startDate, setStartDate] = useState(() => getBestStartDate(destination?.bestSeason));
  const [imgErr, setImgErr] = useState(false);

  const [plan, setPlan] = useState(null);
  const [hotels, setHotels] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [savedTripId, setSavedTripId] = useState(null);
  const [expandedMapDay, setExpandedMapDay] = useState(1);
  const [selectedStopByDay, setSelectedStopByDay] = useState({});

  const genReqRef = useRef(0);

  // Sync state when modal opens for a new destination (do NOT reset on catalog array identity changes)
  useEffect(() => {
    if (!open) return;
    const target = destination || catalog[0] || null;
    setSelectedId(target?.id || '');
    setDays(Math.min(14, Math.max(1, Number(initialDays || target?.idealDurationDays || 5))));
    setTravelers(2);
    setStartDate(getBestStartDate(target?.bestSeason));
    setPlan(null);
    setError('');
    setSavedNotice('');
    setSavedTripId(null);
    setImgErr(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, destination?.id, initialDays]);

  const activeDest = useMemo(() => {
    if (destination && (!selectedId || destination.id === Number(selectedId))) return destination;
    return catalog.find((d) => String(d.id) === String(selectedId)) || destination || catalog[0] || null;
  }, [destination, selectedId, catalog]);

  useEffect(() => {
    setImgErr(false);
    setPlan(null);
    setHotels([]);
    if (!open || !activeDest?.id) return;
    let active = true;
    apiClient
      .get(`/destinations/${activeDest.id}/hotels`)
      .then(({ data }) => {
        if (active) setHotels(Array.isArray(data) ? data.slice(0, 3) : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, activeDest?.id]);

  // Escape key & scroll lock
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const dailyRate = Number(activeDest?.avgDailyCost) || 6500;
  const estTotal = Math.round(dailyRate * days * travelers);
  const estPerPerson = Math.round(dailyRate * days);

  const handleGenerate = async () => {
    if (!activeDest?.name) return;
    const reqId = ++genReqRef.current;
    setGenerating(true);
    setError('');
    setSavedNotice('');
    try {
      const { data } = await aiClient.post(
        '/api/ai/itinerary',
        {
          starting_location: startingCity.trim() || 'Bengaluru',
          destination: activeDest.name,
          budget_inr: estTotal,
          num_travelers: travelers,
          duration_days: days,
          region_preference: 'BOTH',
          interests: activeDest.category ? [activeDest.category] : ['Culture'],
        },
        { timeout: 60000 }
      );
      if (genReqRef.current === reqId) setPlan(data);
    } catch (err) {
      if (genReqRef.current === reqId) setError(err.message || 'Could not generate a live schedule right now.');
    } finally {
      if (genReqRef.current === reqId) setGenerating(false);
    }
  };

  const handleSaveTrip = async () => {
    if (!isAuthenticated) {
      onClose?.();
      navigate('/login');
      return;
    }
    if (!activeDest?.name) return;
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      const items = plan?.days
        ? plan.days.flatMap((d) => d.items || [])
        : [];
      const { data: savedTrip } = await apiClient.post('/trips', {
        destinationName: activeDest.name,
        title: `${days}-Day ${activeDest.name} Trip`,
        startingLocation: startingCity.trim() || 'Bengaluru',
        startDate,
        endDate: addDaysISO(startDate, days),
        numTravelers: travelers,
        plannedBudget: estTotal,
        transportMode: 'FLIGHT',
        weatherSummary: (
          (typeof plan?.weather?.summary === 'string'
            ? plan.weather.summary
                .split(/[,·]/)
                .map((s) => s.trim())
                .filter((s) => s && !/\b(none|null|undefined|nan)\b/i.test(s))
                .join(' · ')
            : '') || `Best season: ${activeDest.bestSeason || 'Flexible'}`
        ).slice(0, 255),
        notes: plan?.ai_narrative || `Planned via TravelAI Editorial Planner for ${activeDest.name}.`,
        itineraryItems: items,
      });
      setSavedNotice(`Saved "${savedTrip.title}" to your trips.`);
      setSavedTripId(savedTrip.id || null);
      onTripSaved?.(savedTrip);
    } catch (err) {
      setError(err.message || 'Unable to save this trip right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleFullPlanner = () => {
    if (!activeDest) {
      onClose?.();
      navigate('/itinerary');
      return;
    }
    const params = new URLSearchParams({
      dest: activeDest.name,
      category: activeDest.category || '',
      days: String(days),
      cost: String(dailyRate),
      season: activeDest.bestSeason || '',
      auto: '1',
    });
    onClose?.();
    navigate(`/itinerary?${params.toString()}`);
  };

  const handleAskTips = () => {
    if (!activeDest) return;
    const prompt = `Give practical insider tips for a ${days}-day trip to ${activeDest.name}${
      activeDest.country ? `, ${activeDest.country}` : ''
    } for ${travelers} traveler${travelers > 1 ? 's' : ''} with a total budget of ${formatINR(
      estTotal
    )}. Include neighborhood stays, local food, transport shortcuts, and common mistakes to avoid.`;
    onClose?.();
    onAskAiTips?.(prompt, activeDest);
  };

  const dayNumbers = Array.from({ length: days }, (_, idx) => idx + 1);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Plan a trip to ${activeDest?.name || 'your destination'}`}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0F172A]/55 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal card — bottom sheet on phone, centered dialog on tablet/desktop */}
      <div className="relative z-10 flex h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-[#E8E4DC] bg-[#FAF9F6] shadow-2xl sm:h-auto sm:max-h-[92vh] sm:rounded-2xl">
        {/* Photo Header */}
        <div className="relative h-44 shrink-0 overflow-hidden bg-[#0B3A36] sm:h-52">
          {activeDest?.imageUrl && !imgErr ? (
            <img
              src={activeDest.imageUrl}
              alt={activeDest.name}
              onError={() => setImgErr(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-white/40">
              <MapPin className="h-12 w-12" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/35 to-transparent" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close planner"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-[#0F172A] backdrop-blur-md transition hover:bg-white active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white">
            <div>
              <span className="inline-block rounded-full border border-white/25 bg-white/15 px-3 py-0.5 text-[11px] font-semibold backdrop-blur-md">
                {activeDest?.category || 'Curated Trip'} · {activeDest?.bestSeason || 'Flexible'}
              </span>
              <h2 className="mt-2 font-editorial text-3xl leading-none sm:text-4xl">
                {activeDest?.name || 'Choose a destination'}
                {activeDest?.country && (
                  <span className="ml-2 font-sans text-sm font-normal text-white/80">
                    {activeDest.country}
                  </span>
                )}
              </h2>
            </div>

            <div className="rounded-2xl border border-white/20 bg-[#0F172A]/60 px-3.5 py-2 text-right backdrop-blur-md">
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/70">
                Est. Total
              </p>
              <p className="text-lg font-bold text-white">{formatINR(estTotal)}</p>
              <p className="text-[11px] text-white/75">{formatINR(estPerPerson)} / person</p>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Controls bar */}
          <div className="grid gap-3 rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
            {catalog.length > 0 && (
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#57534E]">
                  Destination
                </label>
                <select
                  value={activeDest?.id || ''}
                  onChange={(e) => setSelectedId(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] px-2.5 text-sm font-medium text-[#0F172A] focus:border-[#0D5C54] focus:outline-none"
                >
                  {catalog.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.country})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Days Stepper */}
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#57534E]">
                <CalendarDays className="h-3 w-3" /> Days
              </label>
              <div className="flex h-10 items-center justify-between rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] px-2">
                <button
                  type="button"
                  onClick={() => setDays((d) => Math.max(1, d - 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#0F172A] shadow-sm transition hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                  aria-label="Decrease days"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="text-sm font-bold text-[#0F172A]">{days}</span>
                <button
                  type="button"
                  onClick={() => setDays((d) => Math.min(14, d + 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#0F172A] shadow-sm transition hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                  aria-label="Increase days"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Travelers Stepper */}
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[#57534E]">
                <Users className="h-3 w-3" /> Travelers
              </label>
              <div className="flex h-10 items-center justify-between rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] px-2">
                <button
                  type="button"
                  onClick={() => setTravelers((t) => Math.max(1, t - 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#0F172A] shadow-sm transition hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                  aria-label="Decrease travelers"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="text-sm font-bold text-[#0F172A]">{travelers}</span>
                <button
                  type="button"
                  onClick={() => setTravelers((t) => Math.min(10, t + 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-[#0F172A] shadow-sm transition hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                  aria-label="Increase travelers"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Start Date */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#57534E]">
                Departing
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10 w-full rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] px-2.5 text-sm font-medium text-[#0F172A] focus:border-[#0D5C54] focus:outline-none"
              />
            </div>
          </div>

          {/* Alerts */}
          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {savedNotice && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] px-4 py-3 text-xs font-semibold text-[#0D5C54]">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {savedNotice}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  navigate(savedTripId ? `/trips/${savedTripId}` : '/profile');
                }}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0D5C54] px-3.5 text-[11.5px] font-semibold text-white transition hover:bg-[#09423C]"
              >
                {savedTripId ? 'View Saved Trip' : 'View Saved Trips'}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Day-by-Day Schedule Section */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-editorial text-2xl text-[#0F172A]">Day-by-Day Schedule</h3>
              <p className="text-xs text-[#57534E]">
                {plan?.days
                  ? `Generated live route from ${startingCity} (${plan.days.length} days)`
                  : 'Generate a live AI itinerary with real landmarks, routes, and timings.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={startingCity}
                onChange={(e) => setStartingCity(e.target.value)}
                placeholder="From city"
                className="hidden h-9 w-28 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs text-[#0F172A] focus:border-[#0D5C54] focus:outline-none sm:block"
              />
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#EAF4F2] px-4 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3] disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {generating ? 'Building...' : plan ? 'Refresh Plan' : 'Generate Live Plan'}
              </button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {plan?.origin_route && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2]/70 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#0F172A]">
                  <span>{plan.origin_route.from}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#0D5C54]" />
                  <span>{plan.origin_route.to}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#0D5C54]">
                    {formatDistance(plan.origin_route.distance_km)}
                    {plan.origin_route.duration_min ? ` · ~${formatDuration(plan.origin_route.duration_min)}` : ''}
                  </span>
                </div>
                <a
                  href={plan.origin_route.google_maps_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#0D5C54] hover:underline"
                >
                  <Navigation className="h-3 w-3" /> Google Directions <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
            )}

            {plan?.days?.length > 0 ? (
              plan.days.map((day) => {
                const dayNum = day.day ?? day.day_number;
                const routeUrl = day.route?.google_maps_url || day.route_summary?.maps_url;
                const routeKm = day.route?.total_distance_km ?? day.route_summary?.total_distance_km;
                const routeMin = day.route?.total_duration_min;
                const isMapOpen = expandedMapDay === dayNum;
                const selectedIdx = selectedStopByDay[dayNum] ?? null;
                return (
                  <div
                    key={dayNum}
                    className="rounded-2xl border border-[#E8E4DC] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC]/70 pb-2.5">
                      <h4 className="text-sm font-bold text-[#0F172A]">
                        Day {dayNum}
                        {day.theme ? ` — ${day.theme}` : ''}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setExpandedMapDay(isMapOpen ? null : dayNum)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                            isMapOpen
                              ? 'bg-[#0F172A] text-white'
                              : 'border border-[#D2E7E3] bg-white text-[#0D5C54] hover:bg-[#EAF4F2]'
                          }`}
                        >
                          <MapIcon className="h-3 w-3" />
                          {isMapOpen ? 'Hide Map' : 'Map & Distances'}
                        </button>
                        {routeUrl && (
                          <a
                            href={routeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3]"
                          >
                            {formatDistance(routeKm)}{routeMin ? ` · ~${formatDuration(routeMin)}` : ''}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    {isMapOpen && (
                      <DayRouteMap
                        items={day.items || []}
                        route={day.route}
                        dayNumber={dayNum}
                        city={plan.destination || activeDest?.name || ''}
                        country={plan.country || activeDest?.country || ''}
                        originCity={startingCity}
                        originCoords={
                          plan.origin_route
                            ? { latitude: plan.origin_route.origin_lat, longitude: plan.origin_route.origin_lon }
                            : null
                        }
                        selectedIndex={selectedIdx}
                        onSelectIndex={(idx) =>
                          setSelectedStopByDay((prev) => ({ ...prev, [dayNum]: idx }))
                        }
                        compact
                      />
                    )}

                    <ul className="mt-3 space-y-2">
                      {(day.items || []).map((item, idx) => {
                        const leg = day.route?.legs?.[idx];
                        const isLast = idx === (day.items || []).length - 1;
                        return (
                          <li key={idx} className="space-y-1.5">
                            <div
                              onClick={() => {
                                setExpandedMapDay(dayNum);
                                setSelectedStopByDay((prev) => ({ ...prev, [dayNum]: idx }));
                              }}
                              className={`flex cursor-pointer flex-col gap-2.5 rounded-2xl p-2.5 text-xs transition sm:flex-row sm:items-start ${
                                selectedIdx === idx
                                  ? 'border border-[#D97706] bg-[#FEF3C7]/35'
                                  : 'bg-[#FAF9F6] hover:bg-[#EAF4F2]/50'
                              }`}
                            >
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.locationName || item.activityTitle}
                                  loading="lazy"
                                  onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                  }}
                                  className="h-32 w-full shrink-0 rounded-xl object-cover sm:h-16 sm:w-16"
                                />
                              ) : (
                                <span className="w-fit shrink-0 rounded-full bg-white px-2.5 py-0.5 font-semibold text-[#0D5C54] ring-1 ring-[#E8E4DC]">
                                  {item.timeSlot || item.time_slot || `Stop ${idx + 1}`}
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                {item.imageUrl && (
                                  <span className="mb-0.5 inline-block text-[11px] font-semibold uppercase tracking-wide text-[#0D5C54]">
                                    Stop {idx + 1} · {item.timeSlot || item.time_slot || 'Stop'}
                                  </span>
                                )}
                                <div className="flex items-start justify-between gap-2">
                                  <p className="font-semibold text-[#0F172A]">
                                    {item.activityTitle || item.activity || item.title}
                                  </p>
                                  {item.estimatedCost != null && (
                                    <span className="shrink-0 font-semibold text-[#57534E]">
                                      {formatINR(item.estimatedCost)}
                                    </span>
                                  )}
                                </div>
                                {item.activityDescription && (
                                  <p className="mt-0.5 text-[#57534E]">{item.activityDescription}</p>
                                )}
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {item.locationName && (
                                    <a
                                      href={buildGoogleMapsPlaceUrl(
                                        item.locationName,
                                        item.latitude,
                                        item.longitude,
                                        plan.destination || activeDest?.name || '',
                                        plan.country || activeDest?.country || ''
                                      )}
                                      onClick={(e) => e.stopPropagation()}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54] hover:bg-[#EAF4F2] sm:min-h-0"
                                    >
                                      <MapPin className="h-3 w-3 shrink-0" />
                                      {item.locationName}
                                    </a>
                                  )}
                                  {item.wikiUrl && (
                                    <a
                                      href={item.wikiUrl}
                                      onClick={(e) => e.stopPropagation()}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#57534E] hover:text-[#0D5C54] sm:min-h-0"
                                    >
                                      Wikipedia <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                            {!isLast && leg && (
                              <div className="flex flex-wrap items-center gap-1.5 pl-4 text-[11px] text-[#57534E]">
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#D2E7E3] bg-white px-2 py-0.5 font-semibold text-[#0D5C54]">
                                  <Navigation className="h-2.5 w-2.5" />
                                  {idx + 1}→{idx + 2}: {formatDistance(leg.distance_km)}
                                  {leg.duration_min ? ` · ~${formatDuration(leg.duration_min)}` : ''}
                                </span>
                                <a
                                  href={
                                    leg.google_maps_url ||
                                    buildGoogleMapsDirectionsUrl(item, day.items[idx + 1], day.route?.mode || 'drive')
                                  }
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-semibold text-[#57534E] hover:text-[#0D5C54] hover:underline"
                                >
                                  Directions ↗
                                </a>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })
            ) : (
              dayNumbers.map((num) => (
                <div
                  key={num}
                  className="rounded-2xl border border-[#E8E4DC] bg-white p-4"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#0F172A]">Day {num}</h4>
                    <span className="text-[11px] font-medium text-[#57534E]">
                      {num === 1
                        ? 'Arrival & orientation'
                        : num === days
                          ? 'Farewell & departure'
                          : 'Sightseeing & local culture'}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF9F6] px-3 py-2 text-xs text-[#57534E]">
                      <Sun className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                      <span>Morning highlights</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF9F6] px-3 py-2 text-xs text-[#57534E]">
                      <Sunset className="h-3.5 w-3.5 shrink-0 text-[#0D5C54]" />
                      <span>Afternoon &amp; dining</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#FAF9F6] px-3 py-2 text-xs text-[#57534E]">
                      <Moon className="h-3.5 w-3.5 shrink-0 text-[#0F172A]" />
                      <span>Evening stroll</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Real hotel suggestions from DB if available */}
          {hotels.length > 0 && (
            <div className="mt-5 rounded-2xl border border-[#E8E4DC] bg-white p-4">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#57534E]">
                <Hotel className="h-3.5 w-3.5 text-[#0D5C54]" /> Sample Stays in {activeDest?.name}
              </h4>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {hotels.map((h) => (
                  <div key={h.id} className="rounded-xl bg-[#FAF9F6] p-3 text-xs">
                    <p className="truncate font-semibold text-[#0F172A]">{h.name}</p>
                    <p className="mt-0.5 text-[#57534E]">
                      {h.pricePerNight != null ? `${formatINR(h.pricePerNight)} / night` : h.tier || 'Stay'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-t border-[#E8E4DC] bg-white px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={handleFullPlanner}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#57534E] transition hover:text-[#0D5C54]"
          >
            Open Full Planner <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAskTips}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#EAF4F2] px-4 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3] active:scale-[0.98]"
            >
              <Sparkles className="h-3.5 w-3.5" /> Ask AI Tips
            </button>
            <button
              type="button"
              onClick={handleSaveTrip}
              disabled={saving}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0D5C54] px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#09423C] active:scale-[0.98] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {isAuthenticated ? 'Save Trip' : 'Sign In to Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
