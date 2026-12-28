import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  Sparkles,
  CloudSun,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  MapPin,
  Hotel,
  ExternalLink,
  RotateCcw,
  Navigation,
  Star,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import DayRouteMap from '../components/DayRouteMap';
import aiClient from '../api/aiClient';

function StopThumbnail({ src, alt, step }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative h-36 w-full shrink-0 overflow-hidden rounded-xl bg-[#0B3A36]/10 sm:h-24 sm:w-24">
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[#EAF4F2] text-[#0D5C54]">
          <MapPin className="h-6 w-6 sm:h-5 sm:w-5" />
        </div>
      )}
      <span className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#0D5C54] text-[11px] font-bold text-white shadow sm:left-1.5 sm:top-1.5 sm:h-5 sm:w-5 sm:text-[10px]">
        {step}
      </span>
    </div>
  );
}
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { readDraft, writeDraft, removeDraft } from '../hooks/usePersistedState';

const INTERESTS = ['Heritage', 'Beach', 'Mountain', 'Nature', 'Adventure', 'Culture'];

const MONTH_MAP = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function addDaysISO(startStr, days) {
  const d = new Date(startStr);
  d.setDate(d.getDate() + Math.max(0, days - 1));
  return d.toISOString().slice(0, 10);
}

// Picks the next upcoming date inside the destination's best season (e.g., "Oct-Mar" or "Apr-Jun")
function getBestSeasonStartDate(seasonStr) {
  const now = new Date();
  const soon = new Date(now);
  soon.setDate(now.getDate() + 7);
  if (!seasonStr || !seasonStr.includes('-')) return soon.toISOString().slice(0, 10);

  const [startRaw, endRaw] = seasonStr.split('-').map((s) => s.trim().slice(0, 3).toLowerCase());
  const startM = MONTH_MAP[startRaw];
  const endM = MONTH_MAP[endRaw];
  if (startM === undefined || endM === undefined) return soon.toISOString().slice(0, 10);

  const curM = soon.getMonth();
  const inSeason =
    startM <= endM ? curM >= startM && curM <= endM : curM >= startM || curM <= endM;
  if (inSeason) return soon.toISOString().slice(0, 10);

  const year = startM > curM ? soon.getFullYear() : soon.getFullYear() + 1;
  const target = new Date(year, startM, 10);
  return target.toISOString().slice(0, 10);
}

export default function ItineraryPlannerPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const userId = user?.id;
  const autoRan = useRef(false);
  const destParam = searchParams.get('dest') || '';
  const catParam = searchParams.get('category') || '';
  const daysParam = Number(searchParams.get('days')) || 0;
  const costParam = Number(searchParams.get('cost')) || 0;
  const seasonParam = searchParams.get('season') || '';
  const autoParam = searchParams.get('auto') === '1';
  const hasRouteParams = Boolean(destParam || catParam || daysParam || costParam || seasonParam || autoParam);

  const defaultForm = {
    starting_location: 'Bengaluru',
    destination: '',
    budget_inr: 45000,
    num_travelers: 2,
    duration_days: 4,
    region_preference: 'BOTH',
    interests: ['Heritage'],
    start_date: new Date().toISOString().slice(0, 10),
  };

  const initialTravelers = 2;
  const initialDays = daysParam > 0 ? Math.min(14, daysParam) : 4;
  const initialBudget =
    costParam > 0 ? Math.round((costParam * initialDays * initialTravelers) / 100) * 100 : 45000;
  const initialDate = seasonParam
    ? getBestSeasonStartDate(seasonParam)
    : new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState(() => {
    if (hasRouteParams) {
      return {
        starting_location: 'Bengaluru',
        destination: destParam,
        budget_inr: initialBudget,
        num_travelers: initialTravelers,
        duration_days: initialDays,
        region_preference: 'BOTH',
        interests: catParam && INTERESTS.includes(catParam) ? [catParam] : ['Heritage'],
        start_date: initialDate,
      };
    }
    const saved = readDraft('itinerary_form', userId, null);
    return saved ? { ...defaultForm, ...saved } : defaultForm;
  });
  const [catalog, setCatalog] = useState([]);
  const [hotels, setHotels] = useState([]);
  const [plan, setPlan] = useState(() =>
    hasRouteParams ? null : readDraft('itinerary_plan', userId, null)
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  // Load live catalog destinations for exact autocomplete picker
  useEffect(() => {
    apiClient
      .get('/destinations')
      .then(({ data }) => setCatalog(data))
      .catch(() => {});
  }, []);

  // Load matching typical hotel prices from backend whenever plan changes
  useEffect(() => {
    if (!plan?.destination || catalog.length === 0) {
      setHotels([]);
      return;
    }
    const match = catalog.find(
      (d) => d.name.toLowerCase() === plan.destination.toLowerCase()
    );
    if (!match) {
      setHotels([]);
      return;
    }
    apiClient
      .get(`/destinations/${match.id}/hotels`)
      .then(({ data }) => setHotels(data))
      .catch(() => setHotels([]));
  }, [plan, catalog]);

  // Persist user's entered form & generated plan across tab switches / refreshes
  useEffect(() => {
    writeDraft('itinerary_form', userId, form);
  }, [form, userId]);

  useEffect(() => {
    if (plan) {
      writeDraft('itinerary_plan', userId, plan);
    }
  }, [plan, userId]);

  // Keep form in sync whenever route query params specify a NEW destination
  useEffect(() => {
    if (!hasRouteParams) return;
    const nextDays = daysParam > 0 ? Math.min(14, daysParam) : 4;
    const nextBudget =
      costParam > 0 ? Math.round((costParam * nextDays * 2) / 100) * 100 : 45000;
    const nextDate = seasonParam
      ? getBestSeasonStartDate(seasonParam)
      : new Date().toISOString().slice(0, 10);

    setForm((prev) => ({
      ...prev,
      destination: destParam,
      duration_days: daysParam > 0 ? nextDays : prev.duration_days,
      budget_inr: costParam > 0 ? nextBudget : prev.budget_inr,
      start_date: seasonParam ? nextDate : prev.start_date,
      interests: catParam && INTERESTS.includes(catParam) ? [catParam] : prev.interests,
    }));
    autoRan.current = false;
  }, [hasRouteParams, destParam, catParam, daysParam, costParam, seasonParam]);

  const handleResetPlan = () => {
    removeDraft('itinerary_form', userId);
    removeDraft('itinerary_plan', userId);
    setForm(defaultForm);
    setPlan(null);
    setSavedMsg('');
    setError('');
    autoRan.current = false;
    if (hasRouteParams) navigate('/itinerary', { replace: true });
  };

  const runGenerate = async (payload) => {
    setLoading(true);
    setError('');
    setSavedMsg('');
    try {
      const { data } = await aiClient.post('/api/ai/itinerary', payload, { timeout: 60000 });
      setPlan(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Auto-generate when arriving from Photo Finder (?auto=1)
  useEffect(() => {
    if (autoParam && !autoRan.current) {
      autoRan.current = true;
      runGenerate({
        starting_location: form.starting_location,
        destination: destParam.trim() || null,
        budget_inr: Number(form.budget_inr),
        num_travelers: Number(form.num_travelers),
        duration_days: Number(form.duration_days),
        region_preference: 'BOTH',
        interests: catParam && INTERESTS.includes(catParam) ? [catParam] : form.interests,
      });
    }
  }, [autoParam, destParam, catParam]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    await runGenerate({
      starting_location: form.starting_location,
      destination: form.destination.trim() || null,
      budget_inr: Number(form.budget_inr),
      num_travelers: Number(form.num_travelers),
      duration_days: Number(form.duration_days),
      region_preference: form.region_preference,
      interests: form.interests,
    });
  };

  const handleSaveTrip = async () => {
    if (!plan) return;
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const items = plan.days.flatMap((d) => d.items);
      const { data: savedTrip } = await apiClient.post('/trips', {
        destinationName: plan.destination,
        title: `${plan.duration_days || form.duration_days}-Day ${plan.destination} Trip`,
        startingLocation: form.starting_location,
        startDate: form.start_date,
        endDate: addDaysISO(form.start_date, Number(form.duration_days)),
        numTravelers: Number(form.num_travelers),
        plannedBudget: Number(form.budget_inr),
        transportMode: 'FLIGHT',
        weatherSummary: plan.weather?.summary || 'Weather unavailable at generation time',
        notes: plan.ai_narrative || `Planned with VoyageAI for ${plan.destination}`,
        itineraryItems: items,
      });
      setSavedMsg(`Trip to ${plan.destination} saved! Opening trip details...`);
      navigate(`/trips/${savedTrip.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleInterest = (cat) => {
    setForm((prev) => ({
      ...prev,
      interests: prev.interests.includes(cat)
        ? prev.interests.filter((x) => x !== cat)
        : [...prev.interests, cat],
    }));
  };

  return (
    <DashboardLayout
      title="Trip Planner"
      subtitle="Build a balanced day-by-day schedule with budget splits and weather checks"
      actions={
        (plan || form.destination) && (
          <button type="button" onClick={handleResetPlan} className="btn-secondary h-9 py-0">
            <RotateCcw className="h-4 w-4" /> New Plan
          </button>
        )
      }
    >
      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {savedMsg && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={handleGenerate} className="card mb-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Starting City</label>
            <input
              type="text"
              value={form.starting_location}
              onChange={(e) => setForm({ ...form, starting_location: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Destination (leave blank for smart pick)
            </label>
            <input
              type="text"
              list="voyage-destinations-list"
              value={form.destination}
              onChange={(e) => {
                const val = e.target.value;
                const hit = catalog.find((d) => d.name.toLowerCase() === val.trim().toLowerCase());
                if (hit) {
                  const days = Math.min(14, Number(hit.idealDurationDays) || 4);
                  const budget =
                    Math.round((Number(hit.avgDailyCost) * days * Number(form.num_travelers || 2)) / 100) * 100;
                  setForm((prev) => ({
                    ...prev,
                    destination: hit.name,
                    duration_days: days,
                    budget_inr: budget,
                    start_date: getBestSeasonStartDate(hit.bestSeason),
                    interests: INTERESTS.includes(hit.category) ? [hit.category] : prev.interests,
                  }));
                } else {
                  setForm((prev) => ({ ...prev, destination: val }));
                }
              }}
              placeholder="Choose or type any city (e.g., Goa, Ooty, Paris)"
              className="input-field"
            />
            <datalist id="voyage-destinations-list">
              {catalog.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}, {d.country}
                </option>
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Start Date</label>
            <input
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Total Budget (₹)</label>
            <input
              type="number"
              min="5000"
              step="2500"
              value={form.budget_inr}
              onChange={(e) => setForm({ ...form, budget_inr: Number(e.target.value) })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Travelers</label>
            <input
              type="number"
              min="1"
              max="20"
              value={form.num_travelers}
              onChange={(e) => setForm({ ...form, num_travelers: Number(e.target.value) })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Duration (Days)</label>
            <input
              type="number"
              min="1"
              max="14"
              value={form.duration_days}
              onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })}
              className="input-field"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => toggleInterest(cat)}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                  form.interests.includes(cat)
                    ? 'bg-navy-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full justify-center px-6 sm:w-auto">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Generating...' : 'Generate Itinerary'}
          </button>
        </div>
      </form>

      {plan && (
        <div className="space-y-5">
          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF4F2] px-3 py-1 text-xs font-semibold text-[#0D5C54]">
                  {plan.suitability_percent}% match for your trip
                </span>
                <h2 className="mt-1.5 flex items-center gap-2 text-2xl font-bold text-[#0F172A]">
                  <MapPin className="h-5 w-5 text-[#0D5C54]" /> {plan.destination}, {plan.country}
                </h2>
                <p className="mt-1 flex items-center gap-2 text-sm text-[#57534E]">
                  <CloudSun className="h-4 w-4 text-[#D97706]" />
                  {plan.weather ? `Live Weather: ${plan.weather.summary}` : 'Live weather unavailable'}
                </p>
              </div>
              <button onClick={handleSaveTrip} disabled={saving} className="btn-primary w-full justify-center sm:w-auto">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Trip Plan
              </button>
            </div>

            {/* Realistic Trip Cost Summary */}
            {plan.estimated_total_cost_inr != null && (
              <div className="grid gap-3 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                    Realistic Est. Total
                  </p>
                  <p className="mt-0.5 text-xl font-bold text-[#0F172A]">
                    ₹{Number(plan.estimated_total_cost_inr).toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-[#57534E]">
                    {plan.estimated_per_person_inr != null
                      ? `₹${Number(plan.estimated_per_person_inr).toLocaleString('en-IN')} / person`
                      : `${form.num_travelers} travelers`}
                  </p>
                </div>

                {plan.budget_daily_split?.room_per_night_inr != null && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                      Stay ({plan.budget_daily_split.rooms} room{plan.budget_daily_split.rooms > 1 ? 's' : ''})
                    </p>
                    <p className="mt-0.5 text-base font-bold text-[#0F172A]">
                      ₹{Number(plan.budget_daily_split.room_per_night_inr).toLocaleString('en-IN')} / night
                    </p>
                    <p className="text-[11px] text-[#57534E]">
                      {plan.budget_daily_split.nights} night{plan.budget_daily_split.nights > 1 ? 's' : ''} estimated
                    </p>
                  </div>
                )}

                {plan.budget_daily_split?.round_trip_transport_inr != null && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                      Round-Trip Travel
                    </p>
                    <p className="mt-0.5 text-base font-bold text-[#0F172A]">
                      ₹{Number(plan.budget_daily_split.round_trip_transport_inr).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] text-[#57534E]">
                      Estimated total incl. buffer below
                    </p>
                  </div>
                )}

                {plan.budget_status && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                      vs. Your Budget
                    </p>
                    <p
                      className={`mt-0.5 text-base font-bold ${
                        plan.budget_status === 'within'
                          ? 'text-[#0D5C54]'
                          : plan.budget_status === 'tight'
                          ? 'text-[#B45309]'
                          : 'text-rose-600'
                      }`}
                    >
                      {plan.budget_status === 'within'
                        ? `₹${Math.abs(Number(plan.budget_diff_inr || 0)).toLocaleString('en-IN')} under`
                        : `₹${Math.abs(Number(plan.budget_diff_inr || 0)).toLocaleString('en-IN')} over`}
                    </p>
                    <p className="text-[11px] text-[#57534E]">
                      Est. INR — tap hotel/flight links for live fares
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {plan.ai_narrative && (
            <div className="rounded-2xl border border-navy-100 bg-navy-50 p-5 text-sm text-navy-900">
              <strong className="block mb-1">AI Travel Brief</strong>
              {plan.ai_narrative}
            </div>
          )}

          {/* Hotel Price Tiers + Live Real-World Price Links */}
          <div className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                  <Hotel className="h-4 w-4 text-navy-700" /> Stays & Real-World Pricing in {plan.destination}
                </h3>
                <p className="text-xs text-slate-500">
                  Typical estimated nightly prices (INR). Tap below to verify live rates for your dates.
                </p>
              </div>
              <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible">
                <a
                  href={`https://www.google.com/travel/hotels?q=${encodeURIComponent(`hotels in ${plan.destination} ${form.start_date}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary h-9 shrink-0 px-3.5 py-0 text-xs"
                >
                  Google Hotels <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={`https://www.booking.com/searchresults.html?ss=${encodeURIComponent(plan.destination)}&checkin=${form.start_date}&checkout=${addDaysISO(form.start_date, Number(form.duration_days))}&group_adults=${form.num_travelers}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary h-9 shrink-0 px-3.5 py-0 text-xs"
                >
                  Booking.com <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={`https://www.google.com/travel/flights?q=${encodeURIComponent(`flights from ${form.starting_location} to ${plan.destination}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary h-9 shrink-0 px-3.5 py-0 text-xs"
                >
                  Google Flights <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            {hotels.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {hotels.map((h) => (
                  <div key={h.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-navy-900">{h.name}</p>
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-navy-700 border border-slate-200">
                        {h.tier}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{h.address || plan.destination}</p>
                    <p className="mt-2 font-display text-lg font-extrabold text-navy-900">
                      ₹{Number(h.pricePerNight).toLocaleString('en-IN')}
                      <span className="text-xs font-normal text-slate-500"> / night (est.)</span>
                    </p>
                  </div>
                ))}
              </div>
            )}

            {plan.real_hotels?.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  Real Nearby Hotels in {plan.destination} (Geoapify Live)
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {plan.real_hotels.map((h, idx) => (
                    <div key={`${h.name}-${idx}`} className="flex flex-col justify-between rounded-xl border border-teal-100 bg-teal-50/40 p-3.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-navy-900">{h.name}</p>
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-teal-200 bg-white px-2 py-0.5 text-[10px] font-bold text-teal-700">
                            {h.stars ? (
                              <>
                                <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                                {h.stars}★
                              </>
                            ) : (
                              h.tier
                            )}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 line-clamp-2">{h.address || plan.destination}</p>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name} @${h.latitude},${h.longitude}`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-navy-50"
                        >
                          <MapPin className="h-3 w-3 text-teal-600" /> Map
                        </a>
                        {h.website && (
                          <a
                            href={h.website}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-navy-50"
                          >
                            Website <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {hotels.length === 0 && !(plan.real_hotels?.length > 0) && (
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                No hotel list stored for {plan.destination} yet — use the live Google Hotels & Booking.com buttons above to check real-time rates for your dates.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
              <CalendarDays className="h-4 w-4 text-navy-700" /> Day-by-Day Plan ({plan.days.length} Days)
            </h3>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                plan.places_source === 'template_fallback'
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              {plan.places_source === 'geoapify_and_ai'
                ? `Verified real places (Geoapify + AI${plan.verified_places_count ? ` · ${plan.verified_places_count} found` : ''})`
                : plan.places_source === 'geoapify_places'
                ? `Verified real places (Geoapify${plan.verified_places_count ? ` · ${plan.verified_places_count} found` : ''})`
                : plan.places_source === 'ai_real_places'
                ? 'Real places powered by AI'
                : 'Suggested template (AI unavailable)'}
            </span>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {plan.days.map((d) => (
              <div key={d.day} className="card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                    <CalendarDays className="h-4 w-4 text-[#0D5C54]" /> Day {d.day}
                  </h3>
                  {d.route && (
                    <a
                      href={d.route.google_maps_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-3 py-1 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3] active:scale-95"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>
                        {d.route.total_distance_km} km
                        {d.route.total_duration_min ? ` · ~${d.route.total_duration_min} min` : ' (est.)'}
                      </span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                {/* Inline day-wise route map with numbered pins & road polyline */}
                <DayRouteMap items={d.items} route={d.route} dayNumber={d.day} />

                <ul className="mt-4 space-y-2.5">
                  {d.items.map((item, i) => {
                    const leg = d.route?.legs?.[i];
                    return (
                      <li key={i}>
                        <div className="flex flex-col gap-3 rounded-2xl border border-[#E8E4DC]/80 bg-[#FAF9F6] p-3 sm:flex-row">
                          <StopThumbnail
                            src={item.imageUrl}
                            alt={item.locationName || item.activityTitle}
                            step={i + 1}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0D5C54]">
                              <span>{item.timeSlot}</span>
                              <span className="text-[#57534E]">
                                ₹{Number(item.estimatedCost).toLocaleString('en-IN')}
                              </span>
                            </div>
                            <p className="mt-0.5 text-sm font-bold leading-snug text-[#0F172A]">
                              {item.activityTitle}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-[#57534E] sm:line-clamp-3">
                              {item.activityDescription}
                            </p>
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              {item.locationName && (
                                <a
                                  href={
                                    item.latitude && item.longitude
                                      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                          `${item.locationName} @${item.latitude},${item.longitude}`
                                        )}`
                                      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                          item.locationName.toLowerCase().includes(plan.destination.toLowerCase())
                                            ? `${item.locationName}, ${plan.country}`
                                            : `${item.locationName}, ${plan.destination}, ${plan.country}`
                                        )}`
                                  }
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-full border border-[#D2E7E3] bg-white px-3 py-1 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#EAF4F2] active:scale-95 sm:min-h-[28px] sm:px-2.5 sm:py-0.5 sm:text-[11px]"
                                >
                                  <MapPin className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                                  <span className="truncate">{item.locationName}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0 sm:h-2.5 sm:w-2.5" />
                                </a>
                              )}
                              {item.wikiUrl && (
                                <a
                                  href={item.wikiUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white px-3 py-1 text-xs font-semibold text-[#57534E] transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54] active:scale-95 sm:min-h-[28px] sm:px-2.5 sm:py-0.5 sm:text-[11px]"
                                >
                                  Wikipedia <ExternalLink className="h-3 w-3 shrink-0 sm:h-2.5 sm:w-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                        {leg && i < d.items.length - 1 && (
                          <div className="flex items-center gap-1.5 px-3 pt-1.5 text-[11px] font-medium text-[#57534E]">
                            <Navigation className="h-3 w-3 text-[#0D5C54]" />
                            <span>
                              Next stop: {leg.distance_km} km
                              {leg.duration_min ? ` · ~${leg.duration_min} min drive` : ' (straight-line est.)'}
                            </span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
