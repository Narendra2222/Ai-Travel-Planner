import { useEffect, useMemo, useRef, useState } from 'react';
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
  Utensils,
  Trees,
  Landmark,
  Compass,
  ArrowRight,
  Images,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import DayRouteMap from '../components/DayRouteMap';
import PlaceImage from '../components/PlaceImage';
import aiClient from '../api/aiClient';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { usePlaceGallery } from '../context/PlaceGalleryContext';
import { addDaysISO, isValidCoord, toLocalISO } from '../utils/dateUtils';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  findRouteLeg,
  formatDistance,
  formatDuration,
  haversineKm as mapHaversineKm,
} from '../utils/mapUtils';
import { readDraft, writeDraft, removeDraft } from '../hooks/usePersistedState';
import {
  getCachedPlaceImage,
  isValidPlaceImageUrl,
  resolvePlaceImage,
} from '../utils/placeImage';

const INTERESTS = ['Heritage', 'Beach', 'Mountain', 'Nature', 'Adventure', 'Culture'];

const MONTH_MAP = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

const SLOT_LABELS = ['Morning', 'Afternoon', 'Evening'];

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

// Picks the next upcoming date inside the destination's best season (e.g., "Oct-Mar" or "Apr–Jun")
function getBestSeasonStartDate(seasonStr) {
  const now = new Date();
  const soon = new Date(now);
  soon.setDate(now.getDate() + 7);
  if (!seasonStr || !/[-–]/.test(seasonStr)) return toLocalISO(soon);

  const [startRaw, endRaw] = seasonStr.split(/[-–]/).map((s) => s.trim().slice(0, 3).toLowerCase());
  const startM = MONTH_MAP[startRaw];
  const endM = MONTH_MAP[endRaw];
  if (startM === undefined || endM === undefined) return toLocalISO(soon);

  const curM = soon.getMonth();
  const inSeason =
    startM <= endM ? curM >= startM && curM <= endM : curM >= startM || curM <= endM;
  if (inSeason) return toLocalISO(soon);

  const year = startM > curM ? soon.getFullYear() : soon.getFullYear() + 1;
  return toLocalISO(new Date(year, startM, 10));
}

function isBadWeatherToken(val) {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  return !s || /^(none|null|undefined|nan)$/i.test(s);
}

/**
 * Guards missing / null / undefined / "None" weather values so the UI
 * never renders strings like "Wind None km/h".
 */
function formatWeatherSummary(weather) {
  if (!weather) return null;

  const parts = [];
  const tempNum = Number(weather.current_temp_c);
  if (!isBadWeatherToken(weather.current_temp_c) && Number.isFinite(tempNum)) {
    parts.push(`${tempNum.toFixed(1).replace(/\.0$/, '')}°C`);
  }

  const humRaw = weather.humidity_pct ?? weather.humidity;
  const humNum = Number(humRaw);
  if (!isBadWeatherToken(humRaw) && Number.isFinite(humNum)) {
    parts.push(`Humidity ${Math.round(humNum)}%`);
  }

  const windRaw = weather.wind_kmh ?? weather.wind_speed_kmh ?? weather.wind_kph;
  const windNum = Number(windRaw);
  if (!isBadWeatherToken(windRaw) && Number.isFinite(windNum)) {
    parts.push(`Wind ${windNum.toFixed(1).replace(/\.0$/, '')} km/h`);
  }

  if (parts.length > 0) return parts.join(' · ');

  // Fallback to sanitized summary string (strips any segment containing None/null/undefined/NaN)
  if (typeof weather.summary === 'string' && weather.summary.trim()) {
    const cleaned = weather.summary
      .split(/[,·]/)
      .map((seg) => seg.trim())
      .filter((seg) => seg && !/\b(none|null|undefined|nan)\b/i.test(seg));
    if (cleaned.length > 0) return cleaned.join(' · ');
  }

  return null;
}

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

function classifyStopSlot(item) {
  const title = String(item?.activityTitle || '').toLowerCase();
  const desc = String(item?.activityDescription || '').toLowerCase();
  const loc = String(item?.locationName || '').toLowerCase();
  const rawSlot = String(item?.timeSlot || '').toLowerCase();
  const text = `${title} ${desc} ${loc}`;

  // Strong evening / sunset / dinner signals
  if (
    /\b(dinner|sunset|evening stroll|evening walk|night market|aarti|illumination|nightlife|evening)\b/.test(
      title
    ) ||
    /\b(dinner|sunset|evening stroll|night market|aarti)\b/.test(desc)
  ) {
    return 2;
  }

  // Strong afternoon / lunch / indoor signals (never allow lunch in Morning!)
  if (
    /\b(lunch|dining hall|midday|brunch|thali|museum|gallery|indoor|aquarium|planetarium|shopping|mall|cafe)\b/.test(
      title
    ) ||
    /\b(lunch|midday meal|vegetarian meal)\b/.test(desc)
  ) {
    return 1;
  }

  // Strong morning / early visit / temple / hike signals
  if (
    /\b(breakfast|sunrise|morning|early morning|arrive early|darshan|nature walk|hike|temple|shrine|samadhi|chavadi|cottage)\b/.test(
      title
    ) ||
    /\b(early morning|arrive early|in the morning|sunrise)\b/.test(desc)
  ) {
    return 0;
  }

  // Otherwise respect backend time slot label
  if (rawSlot.includes('evening') || rawSlot.includes('night')) return 2;
  if (rawSlot.includes('afternoon') || rawSlot.includes('midday')) return 1;
  return 0;
}

function sanitizeDescriptionForSlot(desc, slotIdx) {
  if (!desc || typeof desc !== 'string') return '';
  if (slotIdx === 0) return desc;
  const replacement = slotIdx === 1 ? 'midday' : 'early evening';
  return desc
    .replace(/\bearly morning\b/gi, replacement)
    .replace(/\bin the morning\b/gi, slotIdx === 1 ? 'in the afternoon' : 'in the evening')
    .replace(/\bsunrise\b/gi, slotIdx === 1 ? 'afternoon light' : 'sunset');
}

/**
 * Enforces strict Morning → Afternoon → Evening logical ordering per day
 * (e.g. moves "Lunch" out of Morning, keeps "arrive early" in Morning),
 * fixes slot labels, and updates route legs if the stop order changed.
 */
function normalizeDaySchedule(day) {
  const originalItems = Array.isArray(day?.items) ? day.items : [];
  if (originalItems.length === 0) return day;

  const indexed = originalItems.map((item, origIdx) => ({
    item,
    origIdx,
    desired: classifyStopSlot(item),
  }));

  const sorted = [...indexed].sort((a, b) => {
    if (a.desired !== b.desired) return a.desired - b.desired;
    return a.origIdx - b.origIdx;
  });

  const reordered = sorted.some((entry, idx) => entry.origIdx !== idx);

  // Assign strict non-decreasing slot indices (Morning -> Afternoon -> Evening)
  const normalizedItems = sorted.map((entry, idx) => {
    let slotIdx = entry.desired;
    if (sorted.length === 3) {
      // With 3 stops, ensure distinct clean Morning / Afternoon / Evening progression
      if (idx === 0 && entry.desired > 0) slotIdx = entry.desired;
      if (idx === 1 && sorted[0].desired === 0 && entry.desired === 0) slotIdx = 1;
      if (idx === 2 && entry.desired < 2) slotIdx = 2;
    } else if (sorted.length === 2) {
      if (idx === 0 && entry.desired === 2) slotIdx = 1;
      if (idx === 1 && sorted[0].desired === entry.desired) {
        slotIdx = Math.min(2, entry.desired + 1);
      }
    }

    return {
      ...entry.item,
      timeSlot: SLOT_LABELS[slotIdx] || entry.item.timeSlot || 'Stop',
      activityDescription: sanitizeDescriptionForSlot(entry.item.activityDescription, slotIdx),
    };
  });

  if (!reordered || !day.route) {
    return { ...day, items: normalizedItems };
  }

  // Rebuild legs cleanly for the reordered sequence
  const legs = [];
  let totalKm = 0;
  let totalMin = 0;
  for (let i = 0; i < normalizedItems.length - 1; i += 1) {
    const a = normalizedItems[i];
    const b = normalizedItems[i + 1];
    const lat1 = Number(a.latitude);
    const lon1 = Number(a.longitude);
    const lat2 = Number(b.latitude);
    const lon2 = Number(b.longitude);

    const matchLeg = (day.route.legs || []).find(
      (l) =>
        (l.from === a.locationName && l.to === b.locationName) ||
        (l.from === b.locationName && l.to === a.locationName)
    );

    if (matchLeg) {
      legs.push({
        ...matchLeg,
        from: a.locationName,
        to: b.locationName,
        from_lat: isValidCoord(lat1, lon1) ? lat1 : matchLeg.from_lat,
        from_lon: isValidCoord(lat1, lon1) ? lon1 : matchLeg.from_lon,
        to_lat: isValidCoord(lat2, lon2) ? lat2 : matchLeg.to_lat,
        to_lon: isValidCoord(lat2, lon2) ? lon2 : matchLeg.to_lon,
        google_maps_url:
          matchLeg.google_maps_url ||
          buildGoogleMapsDirectionsUrl(
            { latitude: lat1, longitude: lon1, locationName: a.locationName },
            { latitude: lat2, longitude: lon2, locationName: b.locationName }
          ),
      });
      totalKm += Number(matchLeg.distance_km) || 0;
      totalMin += Number(matchLeg.duration_min) || 0;
    } else if ([lat1, lon1, lat2, lon2].every((n) => Number.isFinite(n) && n !== 0)) {
      const airKm = Math.round(haversineKm(lat1, lon1, lat2, lon2) * 10) / 10;
      const km = Math.max(0.2, Math.round(airKm * 1.25 * 10) / 10);
      const min = Math.max(1, Math.round((km / 24) * 60));
      legs.push({
        from: a.locationName,
        to: b.locationName,
        from_lat: lat1,
        from_lon: lon1,
        to_lat: lat2,
        to_lon: lon2,
        distance_km: km,
        air_distance_km: airKm,
        duration_min: min,
        google_maps_url: buildGoogleMapsDirectionsUrl(
          { latitude: lat1, longitude: lon1 },
          { latitude: lat2, longitude: lon2 }
        ),
      });
      totalKm += km;
      totalMin += min;
    } else {
      legs.push(null);
    }
  }

  // Rebuild Google Maps URL in the updated stop order
  const coordsItems = normalizedItems.filter((it) => isValidCoord(it.latitude, it.longitude));
  let googleMapsUrl = day.route.google_maps_url;
  if (coordsItems.length >= 2) {
    const origin = `${coordsItems[0].latitude},${coordsItems[0].longitude}`;
    const dest = `${coordsItems[coordsItems.length - 1].latitude},${coordsItems[coordsItems.length - 1].longitude}`;
    const middle = coordsItems.slice(1, -1).map((c) => `${c.latitude},${c.longitude}`);
    googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}&travelmode=driving${
      middle.length ? `&waypoints=${middle.join('|')}` : ''
    }`;
  }

  return {
    ...day,
    items: normalizedItems,
    route: {
      ...day.route,
      source: 'haversine_estimate',
      polyline: null,
      total_distance_km: Math.round(totalKm * 10) / 10 || day.route.total_distance_km,
      total_duration_min: totalMin || day.route.total_duration_min,
      legs,
      google_maps_url: googleMapsUrl,
    },
  };
}

function getStopCategoryMeta(item) {
  const hay = `${item?.activityTitle || ''} ${item?.activityDescription || ''} ${item?.locationName || ''}`.toLowerCase();
  if (/\b(lunch|dinner|breakfast|cafe|restaurant|dining|food|thali|bhojanalaya|bakery|tea|coffee)\b/.test(hay)) {
    return { Icon: Utensils, bg: 'bg-amber-50 text-amber-700 ring-amber-200/70' };
  }
  if (/\b(park|garden|lake|waterfall|beach|forest|hill|valley|botanical|river|nature|sanctuary|maidan)\b/.test(hay)) {
    return { Icon: Trees, bg: 'bg-emerald-50 text-[#0D5C54] ring-[#D2E7E3]' };
  }
  if (/\b(temple|mandir|shrine|samadhi|church|mosque|masjid|fort|palace|museum|monument|statue|heritage|chavadi|cottage|ashram|ghat)\b/.test(hay)) {
    return { Icon: Landmark, bg: 'bg-[#EAF4F2] text-[#0D5C54] ring-[#D2E7E3]' };
  }
  return { Icon: Compass, bg: 'bg-[#F4F2ED] text-[#0F172A] ring-[#E8E4DC]' };
}

function StopThumbnail({ item, city, country, step }) {
  const { openGallery } = usePlaceGallery();
  const curatedValid = isValidPlaceImageUrl(item?.imageUrl) ? item.imageUrl.trim() : null;
  const stopName = item?.locationName || item?.activityTitle || '';
  const { Icon, bg } = getStopCategoryMeta(item);

  const [url, setUrl] = useState(() => {
    if (curatedValid) return curatedValid;
    return getCachedPlaceImage(stopName, country, city) || null;
  });
  const [triedCurated, setTriedCurated] = useState(Boolean(curatedValid));
  const [triedWiki, setTriedWiki] = useState(() => {
    if (curatedValid) return false;
    return getCachedPlaceImage(stopName, country, city) !== undefined;
  });
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(() => {
    if (curatedValid) return false;
    return getCachedPlaceImage(stopName, country, city) === null;
  });
  const imgRef = useRef(null);

  useEffect(() => {
    const valid = isValidPlaceImageUrl(item?.imageUrl) ? item.imageUrl.trim() : null;
    if (valid) {
      setUrl(valid);
      setTriedCurated(true);
      setTriedWiki(false);
      setLoaded(false);
      setFailed(false);
      return;
    }
    const cached = getCachedPlaceImage(stopName, country, city);
    setTriedCurated(false);
    setLoaded(false);
    if (cached !== undefined) {
      setUrl(cached || null);
      setTriedWiki(true);
      setFailed(cached === null);
    } else {
      setUrl(null);
      setTriedWiki(false);
      setFailed(false);
    }
  }, [item?.imageUrl, stopName, city, country]);

  useEffect(() => {
    if (url && imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [url]);

  useEffect(() => {
    if (url || triedWiki || failed || !stopName.trim()) return;
    let cancelled = false;
    resolvePlaceImage(stopName, country, city).then((wikiUrl) => {
      if (cancelled) return;
      setTriedWiki(true);
      if (wikiUrl) {
        setUrl(wikiUrl);
      } else {
        setFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [url, triedWiki, failed, stopName, city, country]);

  const handleImgError = () => {
    setLoaded(false);
    if (triedCurated && !triedWiki) {
      setTriedCurated(false);
      setUrl(null);
      return;
    }
    setUrl(null);
    setFailed(true);
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (stopName.trim()) {
          openGallery({
            name: stopName,
            country: country || '',
            state: city || '',
            initialUrl: url || curatedValid || null,
          });
        }
      }}
      title={`View reference photos of ${stopName}`}
      aria-label={`View reference photos of ${stopName}`}
      className="relative h-16 w-16 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl bg-[#EAF4F2] shadow-sm ring-1 ring-[#E8E4DC] transition hover:ring-[#0D5C54] sm:h-20 sm:w-20"
    >
      {!failed && (!url || !loaded) && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-br from-[#EAF4F2] via-[#E8E4DC] to-[#D2E7E3]"
        />
      )}

      {url && !failed && (
        <img
          ref={imgRef}
          src={url}
          alt={stopName}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={handleImgError}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {failed && (
        <div className={`flex h-full w-full items-center justify-center ring-1 inset-0 ${bg}`}>
          <Icon className="h-7 w-7 opacity-85" />
        </div>
      )}

      <span className="absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#0D5C54] text-[11px] font-bold text-white shadow">
        {step}
      </span>
    </button>
  );
}

function buildCostBreakdown(plan, numDays, numTravelers) {
  const split = plan?.budget_daily_split;
  const estTotal = Number(plan?.estimated_total_cost_inr) || 0;
  if (!split && !estTotal) return null;

  if (split) {
    const days = Math.max(1, Number(numDays) || Number(plan?.days?.length) || 1);
    const travelers = Math.max(1, Number(numTravelers) || 1);
    const stay =
      split.room_per_night_inr != null && split.nights != null
        ? Number(split.room_per_night_inr) * Math.max(1, Number(split.rooms) || 1) * Number(split.nights)
        : (Number(split.accommodation_inr) || 0) * days;
    const food = (Number(split.food_inr) || 0) * days;
    const activities = (Number(split.activities_inr) || 0) * days;
    const localTransit = (Number(split.local_transit_inr) || 0) * days;
    const roundTrip = Number(split.round_trip_transport_inr) || 0;
    const travel = localTransit + roundTrip;
    const buffer = Number(split.buffer_inr) || 0;
    const computedSum = Math.round(stay + travel + food + activities + buffer);

    if (computedSum > 0) {
      const displayTotal = estTotal > 0 && Math.abs(estTotal - computedSum) <= 500 ? estTotal : computedSum;
      return {
        items: [
          { label: 'Stays', value: stay },
          { label: 'Travel', value: travel },
          { label: 'Food', value: food },
          { label: 'Activities', value: activities },
          { label: 'Buffer', value: buffer },
        ].filter((x) => x.value > 0),
        total: displayTotal,
        exactMatch: Math.abs(displayTotal - computedSum) <= 10,
      };
    }
  }

  return null;
}

export default function ItineraryPlannerPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { openGallery } = usePlaceGallery();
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
    start_date: toLocalISO(),
  };

  const initialTravelers = 2;
  const initialDays = daysParam > 0 ? Math.min(14, daysParam) : 4;
  const initialBudget =
    costParam > 0 ? Math.round((costParam * initialDays * initialTravelers) / 100) * 100 : 45000;
  const initialDate = seasonParam
    ? getBestSeasonStartDate(seasonParam)
    : toLocalISO();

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
  const [nlPrompt, setNlPrompt] = useState('');
  const [nlParsing, setNlParsing] = useState(false);
  const [nlChips, setNlChips] = useState([]);
  const [nlError, setNlError] = useState('');

  const handleParsePrompt = async () => {
    const trimmed = nlPrompt.trim();
    if (trimmed.length < 3) return;
    setNlParsing(true);
    setNlError('');
    try {
      const { data } = await aiClient.post(
        '/api/nlp/parse-trip',
        {
          text: trimmed.slice(0, 400),
          catalog_names: catalog.map((d) => d?.name).filter(Boolean).slice(0, 200),
        },
        { timeout: 10000 }
      );
      setForm((prev) => {
        const hit = data.destination
          ? catalog.find((d) => String(d?.name || '').toLowerCase() === data.destination.toLowerCase())
          : null;
        const nextDays = data.duration_days || (hit ? Math.min(14, Number(hit.idealDurationDays) || prev.duration_days) : prev.duration_days);
        const nextTravelers = data.num_travelers || prev.num_travelers;
        const nextBudget =
          data.budget_inr ||
          (hit ? Math.round((Number(hit.avgDailyCost) * nextDays * nextTravelers) / 100) * 100 : prev.budget_inr);
        const nextStartDate =
          data.start_date || (hit ? getBestSeasonStartDate(hit.bestSeason) : prev.start_date);
        return {
          ...prev,
          destination: data.destination || prev.destination,
          starting_location: data.starting_location || prev.starting_location,
          duration_days: nextDays,
          num_travelers: nextTravelers,
          budget_inr: nextBudget,
          start_date: nextStartDate,
          interests:
            Array.isArray(data.interests) && data.interests.length > 0
              ? data.interests
              : prev.interests,
        };
      });
      setNlChips(Array.isArray(data.extracted_chips) ? data.extracted_chips : []);
      if (!data.extracted_chips || data.extracted_chips.length === 0) {
        setNlError('Try mentioning a city, days, travelers, or budget (e.g. "4 days in Goa for 3 under ₹25k").');
      }
    } catch (err) {
      setNlError(err.message || 'Could not parse that description.');
    } finally {
      setNlParsing(false);
    }
  };
  const [error, setError] = useState('');
  const [selectedStopByDay, setSelectedStopByDay] = useState({});
  const [selectedLegByDay, setSelectedLegByDay] = useState({});
  const [dayRoutesOverride, setDayRoutesOverride] = useState({});

  // Load live catalog destinations for exact autocomplete picker
  useEffect(() => {
    apiClient
      .get('/destinations')
      .then(({ data }) => setCatalog(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const genReqRef = useRef(0);

  // Load matching typical hotel prices from backend whenever plan changes
  useEffect(() => {
    if (!plan?.destination || catalog.length === 0) {
      setHotels([]);
      return;
    }
    const match = catalog.find(
      (d) => String(d?.name || '').toLowerCase() === String(plan.destination || '').toLowerCase()
    );
    if (!match) {
      setHotels([]);
      return;
    }
    let active = true;
    apiClient
      .get(`/destinations/${match.id}/hotels`)
      .then(({ data }) => {
        if (active) setHotels(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (active) setHotels([]);
      });
    return () => {
      active = false;
    };
  }, [plan, catalog]);

  // Track which user owns the currently loaded draft so switching accounts never overwrites drafts
  const draftOwnerRef = useRef(userId);
  useEffect(() => {
    if (draftOwnerRef.current !== userId) {
      draftOwnerRef.current = userId;
      if (!hasRouteParams) {
        const savedForm = readDraft('itinerary_form', userId, null);
        setForm(savedForm ? { ...defaultForm, ...savedForm } : defaultForm);
        setPlan(readDraft('itinerary_plan', userId, null));
      }
      return;
    }
    writeDraft('itinerary_form', userId, form);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, userId]);

  useEffect(() => {
    if (draftOwnerRef.current === userId && plan) {
      writeDraft('itinerary_plan', userId, plan);
    }
  }, [plan, userId]);

  // Keep form in sync whenever route query params specify a NEW destination
  useEffect(() => {
    if (!hasRouteParams) return;
    const nextDays = daysParam > 0 ? Math.min(14, daysParam) : 4;
    const nextTravelers = 2;
    const nextBudget =
      costParam > 0 ? Math.round((costParam * nextDays * nextTravelers) / 100) * 100 : 45000;
    const nextDate = seasonParam
      ? getBestSeasonStartDate(seasonParam)
      : toLocalISO();

    setForm((prev) => ({
      ...prev,
      destination: destParam,
      num_travelers: nextTravelers,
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
    setSelectedStopByDay({});
    setSelectedLegByDay({});
    setDayRoutesOverride({});
    setNlPrompt('');
    setNlChips([]);
    setNlError('');
    setSavedMsg('');
    setError('');
    autoRan.current = false;
    if (hasRouteParams) navigate('/itinerary', { replace: true });
  };

  const runGenerate = async (payload) => {
    const reqId = ++genReqRef.current;
    setLoading(true);
    setError('');
    setSavedMsg('');
    try {
      const { data } = await aiClient.post('/api/ai/itinerary', payload, { timeout: 60000 });
      if (genReqRef.current === reqId) {
        setPlan(data);
        setSelectedStopByDay({});
        setSelectedLegByDay({});
        setDayRoutesOverride({});
      }
    } catch (err) {
      if (genReqRef.current === reqId) setError(err.message);
    } finally {
      if (genReqRef.current === reqId) setLoading(false);
    }
  };

  // Auto-generate when arriving from Photo Finder or Explore (?auto=1) using fresh URL params
  useEffect(() => {
    if (autoParam && !autoRan.current) {
      autoRan.current = true;
      const freshTravelers = 2;
      const freshDays = daysParam > 0 ? Math.min(14, daysParam) : Number(form.duration_days) || 4;
      const freshBudget =
        costParam > 0
          ? Math.round((costParam * freshDays * freshTravelers) / 100) * 100
          : Number(form.budget_inr) || 45000;
      const freshInterests = catParam && INTERESTS.includes(catParam) ? [catParam] : form.interests;
      runGenerate({
        starting_location: form.starting_location,
        destination: destParam.trim() || null,
        budget_inr: freshBudget,
        num_travelers: freshTravelers,
        duration_days: freshDays,
        region_preference: 'BOTH',
        interests: freshInterests,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoParam, destParam, catParam, daysParam, costParam]);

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

  const normalizedDays = useMemo(() => {
    if (!plan?.days) return [];
    return plan.days.map((d) => normalizeDaySchedule(d));
  }, [plan]);

  const totalStopsCount = useMemo(
    () => normalizedDays.reduce((sum, d) => sum + (d.items?.length || 0), 0),
    [normalizedDays]
  );

  const weatherText = useMemo(() => formatWeatherSummary(plan?.weather), [plan?.weather]);

  const catalogMatch = useMemo(() => {
    if (!plan?.destination || !catalog.length) return null;
    const target = String(plan.destination || '').toLowerCase();
    return catalog.find((d) => String(d?.name || '').toLowerCase() === target) || null;
  }, [plan?.destination, catalog]);

  const costBreakdown = useMemo(
    () =>
      plan
        ? buildCostBreakdown(
            plan,
            plan.duration_days || normalizedDays.length || form.duration_days,
            form.num_travelers
          )
        : null,
    [plan, normalizedDays.length, form.duration_days, form.num_travelers]
  );

  const handleSaveTrip = async () => {
    if (!plan) return;
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const items = normalizedDays
        .flatMap((d) => d.items || [])
        .slice(0, 100)
        .map((it) => ({
          ...it,
          dayNumber: Number(it.dayNumber) || 1,
          timeSlot: String(it.timeSlot || 'Stop').trim().slice(0, 40),
          activityTitle: String(it.activityTitle || 'Visit stop').trim().slice(0, 180),
          locationName: String(it.locationName || plan.destination || '').trim().slice(0, 150),
          activityDescription: String(it.activityDescription || '').trim().slice(0, 1000),
          estimatedCost: Math.max(0, Number(it.estimatedCost) || 0),
        }));
      const { data: savedTrip } = await apiClient.post('/trips', {
        destinationName: String(plan.destination || '').trim().slice(0, 120),
        title: `${plan.duration_days || form.duration_days}-Day ${plan.destination} Trip`.slice(0, 160),
        startingLocation: String(form.starting_location || 'Bengaluru').trim().slice(0, 120),
        startDate: form.start_date,
        endDate: addDaysISO(form.start_date, Number(form.duration_days)),
        numTravelers: Number(form.num_travelers),
        plannedBudget: Number(form.budget_inr),
        transportMode: 'FLIGHT',
        weatherSummary: (weatherText || 'Weather unavailable at generation time').slice(0, 255),
        notes: String(plan.ai_narrative || `Planned with TravelAI for ${plan.destination}`).slice(0, 2000),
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

  const stopsLabelCount = plan?.verified_places_count || totalStopsCount;

  return (
    <DashboardLayout
      title="Trip Planner"
      subtitle="Build a balanced day-by-day schedule with budget splits and weather checks"
    >
      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {savedMsg && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form onSubmit={handleGenerate} className="card mb-6 space-y-4">
        <div className="rounded-xl border border-[#D2E7E3] bg-[#EAF4F2]/55 p-2.5 sm:p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Sparkles className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#0D5C54]" />
              <input
                type="text"
                maxLength={400}
                value={nlPrompt}
                onChange={(e) => setNlPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleParsePrompt();
                  }
                }}
                placeholder='Quick fill: "4 days in Goa for 3 friends under ₹25k from Bengaluru"'
                aria-label="Describe your trip to auto-fill the form"
                className="input-field bg-white pl-9"
              />
            </div>
            <button
              type="button"
              onClick={handleParsePrompt}
              disabled={nlParsing || nlPrompt.trim().length < 3}
              className="btn-soft-teal h-[38px] shrink-0 justify-center whitespace-nowrap border border-[#0D5C54]/25 bg-white px-4 disabled:opacity-60"
            >
              {nlParsing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Auto-fill
            </button>
          </div>
          {nlError && (
            <p className="mt-1.5 text-[11px] font-medium text-amber-800">{nlError}</p>
          )}
          {nlChips.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[#0D5C54]">Filled:</span>
              {nlChips.map((chip) => (
                <span
                  key={chip}
                  className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A] ring-1 ring-[#D2E7E3]"
                >
                  {chip}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Starting City</label>
            <input
              type="text"
              value={form.starting_location}
              onChange={(e) => setForm({ ...form, starting_location: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">
              Destination (leave blank for smart pick)
            </label>
            <input
              type="text"
              list="voyage-destinations-list"
              value={form.destination}
              onChange={(e) => {
                const val = e.target.value;
                const hit = catalog.find((d) => String(d?.name || '').toLowerCase() === val.trim().toLowerCase());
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
              placeholder="Choose or type any city (e.g., Shirdi, Goa, Paris)"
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
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Start Date</label>
            <input
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              className="input-field"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Total Budget (₹)</label>
            <input
              type="number"
              min="5000"
              step="any"
              value={form.budget_inr}
              onChange={(e) => setForm({ ...form, budget_inr: Number(e.target.value) })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Travelers</label>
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
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Duration (Days)</label>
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

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible">
            {INTERESTS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => toggleInterest(cat)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                  form.interests.includes(cat)
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40 hover:text-[#0F172A]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:items-center">
            {(plan || form.destination) && (
              <button
                type="button"
                onClick={handleResetPlan}
                className="btn-secondary w-full justify-center whitespace-nowrap px-4 text-xs sm:w-auto sm:text-sm"
              >
                <RotateCcw className="h-4 w-4 shrink-0" /> Reset Plan
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full justify-center whitespace-nowrap px-6 sm:w-auto"
            >
              {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <Sparkles className="h-4 w-4 shrink-0" />}
              {loading ? 'Generating...' : 'Generate Itinerary'}
            </button>
          </div>
        </div>
      </form>

      {plan && (
        <div className="min-w-0 space-y-6">
          {/* Destination Header Banner Card */}
          <div className="min-w-0 overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-card">
            <div className="relative min-h-[250px] w-full overflow-hidden rounded-t-3xl bg-[#0B3A36] sm:h-60 sm:min-h-0">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <PlaceImage
                  src={catalogMatch?.imageUrl}
                  name={plan.destination}
                  country={plan.country || ''}
                  aspectClass="h-full w-full"
                  loading="eager"
                  compact
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/35 to-[#0F172A]/10"
              />

              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-5 text-white sm:p-6">
                <div className="min-w-0">
                  {plan.suitability_percent != null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#0D5C54] shadow-sm backdrop-blur-md">
                      {Math.round(Number(plan.suitability_percent))}% match for your trip
                    </span>
                  )}
                  <h2 className="mt-2 flex items-center gap-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                    <MapPin className="h-5 w-5 shrink-0 text-[#BFE2DC]" />
                    <span>
                      {plan.destination}
                      {plan.country ? `, ${plan.country}` : ''}
                    </span>
                  </h2>
                  <p className="mt-1 flex items-center gap-2 text-xs text-white/90 sm:text-sm">
                    <CloudSun className="h-4 w-4 shrink-0 text-[#FCD34D]" />
                    <span>{weatherText ? `Live Weather: ${weatherText}` : 'Live Weather: —'}</span>
                  </p>
                </div>

                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <button
                    type="button"
                    onClick={() =>
                      openGallery({
                        name: plan.destination,
                        country: plan.country || '',
                        initialUrl: catalogMatch?.imageUrl || null,
                      })
                    }
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-white/30 bg-[#0F172A]/55 px-4 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-[#0D5C54]"
                  >
                    <Images className="h-4 w-4" /> Photos
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTrip}
                    disabled={saving}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#0B3A36] shadow-md transition hover:bg-[#FAF9F6] active:scale-[0.98] disabled:opacity-60 sm:flex-none"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Trip Plan
                  </button>
                </div>
              </div>
            </div>

            {/* Realistic Trip Cost Summary + Transparent Math Strip */}
            {plan.estimated_total_cost_inr != null && (
              <div className="space-y-3 p-5 sm:p-6">
                <div className="grid gap-4 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                      Realistic Est. Total
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-[#0F172A]">
                      {formatINR(plan.estimated_total_cost_inr)}
                    </p>
                    <p className="text-[11px] text-[#57534E]">
                      {plan.estimated_per_person_inr != null
                        ? `${formatINR(plan.estimated_per_person_inr)} / person`
                        : `${form.num_travelers} travelers`}
                    </p>
                  </div>

                  {plan.budget_daily_split?.room_per_night_inr != null && (
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Stay ({plan.budget_daily_split.rooms || 1} room
                        {(plan.budget_daily_split.rooms || 1) > 1 ? 's' : ''})
                      </p>
                      <p className="mt-0.5 text-base font-bold text-[#0F172A]">
                        {formatINR(plan.budget_daily_split.room_per_night_inr)} / night
                      </p>
                      <p className="text-[11px] text-[#57534E]">
                        {plan.budget_daily_split.nights || 1} night
                        {(plan.budget_daily_split.nights || 1) > 1 ? 's' : ''} estimated
                      </p>
                    </div>
                  )}

                  {plan.budget_daily_split?.round_trip_transport_inr != null && (
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Round-Trip Travel
                      </p>
                      <p className="mt-0.5 text-base font-bold text-[#0F172A]">
                        {formatINR(plan.budget_daily_split.round_trip_transport_inr)}
                      </p>
                      <p className="text-[11px] text-[#57534E]">
                        Estimated from {form.starting_location}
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
                          ? `${formatINR(Math.abs(Number(plan.budget_diff_inr || 0)))} under`
                          : `${formatINR(Math.abs(Number(plan.budget_diff_inr || 0)))} over`}
                      </p>
                      <p className="text-[11px] text-[#57534E]">
                        Est. INR — check links below for live fares
                      </p>
                    </div>
                  )}
                </div>

                {/* Clear Cost Math Strip */}
                {costBreakdown && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2]/60 px-4 py-2.5 text-xs text-[#0F172A]">
                    <span className="mr-1 font-bold uppercase tracking-wider text-[#0D5C54]">
                      Cost breakdown:
                    </span>
                    {costBreakdown.items.map((part, idx) => (
                      <span key={part.label} className="inline-flex items-center gap-1.5">
                        {idx > 0 && <span className="font-bold text-[#0D5C54]">+</span>}
                        <span className="text-[#57534E]">{part.label}</span>
                        <strong className="font-semibold text-[#0F172A]">
                          {formatINR(part.value)}
                        </strong>
                      </span>
                    ))}
                    <span className="font-bold text-[#0D5C54]">=</span>
                    <span className="rounded-full bg-[#0D5C54] px-2.5 py-0.5 font-bold text-white">
                      {formatINR(costBreakdown.total)}
                    </span>
                  </div>
                )}

                {/* Origin -> Destination Distance & Google Directions Strip */}
                {form.starting_location &&
                  form.starting_location.trim().toLowerCase() !== (plan.destination || '').trim().toLowerCase() && (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E8E4DC] bg-white px-4 py-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#0F172A] sm:text-sm">
                          <span className="text-[#57534E]">From</span>
                          <span>{plan.origin_route?.from || form.starting_location}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#0D5C54]" />
                          <span>{plan.origin_route?.to || plan.destination}</span>
                        </p>
                        {plan.origin_route && (
                          <p className="mt-0.5 text-xs text-[#57534E]">
                            <strong className="text-[#0D5C54]">
                              {formatDistance(plan.origin_route.distance_km)}
                            </strong>
                            {plan.origin_route.duration_min ? ` · ~${formatDuration(plan.origin_route.duration_min)} drive` : ''}
                          </p>
                        )}
                      </div>

                      <a
                        href={
                          plan.origin_route?.google_maps_url ||
                          buildGoogleMapsDirectionsUrl(
                            form.starting_location,
                            isValidCoord(plan.latitude, plan.longitude)
                              ? { latitude: plan.latitude, longitude: plan.longitude }
                              : `${plan.destination}, ${plan.country || ''}`,
                            'drive'
                          )
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[#0D5C54] px-3.5 text-xs font-semibold text-white transition hover:bg-[#09423C]"
                      >
                        <Navigation className="h-3.5 w-3.5" /> Directions
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
              </div>
            )}
          </div>

          {plan.ai_narrative && (
            <div className="rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2]/70 p-5 text-sm leading-relaxed text-[#0F172A]">
              <strong className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0D5C54]">
                <Sparkles className="h-3.5 w-3.5" /> Trip Summary
              </strong>
              {plan.ai_narrative}
            </div>
          )}

          {/* Stays & Pricing Card */}
          <div className="card min-w-0 space-y-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                  <Hotel className="h-4 w-4 text-[#0D5C54]" /> Stays &amp; Real-World Pricing in{' '}
                  {plan.destination}
                </h3>
                <p className="mt-0.5 text-xs text-[#57534E]">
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
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {hotels.map((h) => (
                  <div
                    key={h.id}
                    className="flex h-full flex-col rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#0D5C54]/40 hover:bg-white hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#0F172A]">{h.name}</p>
                      {h.tier && h.tier.toUpperCase() !== 'HOTEL' && (
                        <span className="shrink-0 rounded-full border border-[#E8E4DC] bg-white px-2 py-0.5 text-[11px] font-bold text-[#0D5C54]">
                          {h.tier}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-[#57534E]">
                      {h.address || plan.destination}
                    </p>
                    <p className="mt-auto pt-3 text-lg font-bold text-[#0F172A]">
                      {formatINR(h.pricePerNight)}
                      <span className="text-xs font-normal text-[#57534E]"> / night (est.)</span>
                    </p>
                  </div>
                ))}
              </div>
            )}

            {plan.real_hotels?.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0D5C54]">
                  Nearby Stays in {plan.destination}
                </p>
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {plan.real_hotels.map((h, idx) => {
                    const showBadge =
                      Boolean(h.stars) || (h.tier && h.tier.toUpperCase() !== 'HOTEL');
                    return (
                      <div
                        key={`${h.name}-${idx}`}
                        className="flex h-full flex-col rounded-2xl border border-[#D2E7E3] bg-[#FAF9F6] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#0D5C54]/40 hover:bg-white hover:shadow-md"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold leading-snug text-[#0F172A]">{h.name}</p>
                            {showBadge && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#D2E7E3] bg-white px-2 py-0.5 text-[11px] font-bold text-[#0D5C54]">
                                {h.stars ? (
                                  <>
                                    <Star className="h-2.5 w-2.5 fill-[#D97706] text-[#D97706]" />
                                    {h.stars}★
                                  </>
                                ) : (
                                  h.tier
                                )}
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#57534E]">
                            {h.address || plan.destination}
                          </p>
                          {isValidCoord(plan.latitude, plan.longitude) && isValidCoord(h.latitude, h.longitude) && (
                            <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#EAF4F2] px-2 py-0.5 text-[11px] font-semibold text-[#0D5C54]">
                              <Navigation className="h-2.5 w-2.5" />
                              {formatDistance(mapHaversineKm(plan.latitude, plan.longitude, h.latitude, h.longitude))} from city center
                            </p>
                          )}
                        </div>

                        <div className="mt-auto flex flex-wrap gap-2 pt-3.5">
                          <a
                            href={buildGoogleMapsPlaceUrl(h.name, h.latitude, h.longitude, plan.destination, plan.country || '')}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                          >
                            <MapPin className="h-3 w-3 text-[#0D5C54]" /> Map
                          </a>
                          {h.website && (
                            <a
                              href={h.website}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                            >
                              Website <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {hotels.length === 0 && !(plan.real_hotels?.length > 0) && (
              <p className="rounded-2xl bg-[#FAF9F6] p-4 text-xs text-[#57534E]">
                No stay list saved for {plan.destination} yet — use the Google Hotels &amp; Booking.com
                buttons above to check live rates for your dates.
              </p>
            )}
          </div>

          {/* Day-by-Day Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <CalendarDays className="h-4 w-4 text-[#0D5C54]" /> Day-by-Day Plan (
              {normalizedDays.length} {normalizedDays.length === 1 ? 'Day' : 'Days'})
            </h3>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                plan.places_source === 'template_fallback'
                  ? 'border border-amber-200 bg-amber-50 text-amber-800'
                  : 'border border-[#D2E7E3] bg-[#EAF4F2] text-[#0D5C54]'
              }`}
            >
              {stopsLabelCount > 0
                ? `${stopsLabelCount} curated stops`
                : 'Curated schedule'}
            </span>
          </div>

          {/* Even Day Cards with min-w-0 + items-start so long names never blow out mobile width */}
          <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
            {normalizedDays.map((d) => {
              const activeRoute = dayRoutesOverride[d.day] || d.route;
              const selectedStopIdx = selectedStopByDay[d.day] ?? null;
              const selectedLegIdx = selectedLegByDay[d.day] ?? null;
              return (
              <div key={d.day} className="card min-w-0 overflow-hidden p-4 sm:p-6">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <h4 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                    <CalendarDays className="h-4 w-4 shrink-0 text-[#0D5C54]" /> Day {d.day}
                    <span className="text-xs font-medium text-[#57534E]">
                      ({d.items.length} stop{d.items.length === 1 ? '' : 's'})
                    </span>
                  </h4>
                </div>

                {/* Inline day-wise Google Maps & Route Map with clickable distance badges */}
                <DayRouteMap
                  items={d.items}
                  route={activeRoute}
                  dayNumber={d.day}
                  city={plan.destination}
                  country={plan.country || ''}
                  originCity={form.starting_location}
                  originCoords={
                    plan.origin_route
                      ? { latitude: plan.origin_route.origin_lat, longitude: plan.origin_route.origin_lon }
                      : null
                  }
                  selectedIndex={selectedStopIdx}
                  onSelectIndex={(idx) =>
                    setSelectedStopByDay((prev) => ({ ...prev, [d.day]: idx }))
                  }
                  selectedLegIndex={selectedLegIdx}
                  onSelectLegIndex={(legIdx) =>
                    setSelectedLegByDay((prev) => ({ ...prev, [d.day]: legIdx }))
                  }
                  onRouteResolved={(updatedRoute) =>
                    setDayRoutesOverride((prev) => ({ ...prev, [d.day]: updatedRoute }))
                  }
                  autoFetchMissing={!activeRoute || activeRoute.source === 'haversine_estimate'}
                />

                {/* Stops with Clickable Exact Distance & Vertical Route Connectors */}
                <ol className="relative mt-4 min-w-0 sm:mt-5">
                  {d.items.map((item, i) => {
                    const isLast = i === d.items.length - 1;
                    const leg = !isLast ? findRouteLeg(activeRoute?.legs, item, d.items[i + 1], i) : null;
                    const isSelected = selectedStopIdx === i;
                    const isLegSelected = selectedLegIdx === i;
                    return (
                      <li key={`${d.day}-${i}-${item.locationName || i}`} className="relative min-w-0">
                        <div
                          onClick={() => {
                            setSelectedLegByDay((prev) => ({ ...prev, [d.day]: null }));
                            setSelectedStopByDay((prev) => ({ ...prev, [d.day]: isSelected ? null : i }));
                          }}
                          className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-2xl border p-3 transition sm:gap-3.5 sm:p-3.5 ${
                            isSelected
                              ? 'border-[#D97706] bg-[#FEF3C7]/30 ring-2 ring-[#D97706]/25'
                              : 'border-[#E8E4DC]/80 bg-[#FAF9F6] hover:border-[#0D5C54]/40 hover:bg-white'
                          }`}
                        >
                          <StopThumbnail
                            item={item}
                            city={plan.destination}
                            country={plan.country || ''}
                            step={i + 1}
                          />

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-semibold">
                              <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[11px] text-[#0D5C54]">
                                {item.timeSlot}
                              </span>
                              <span className="whitespace-nowrap text-[#57534E]">
                                {formatINR(item.estimatedCost)}
                              </span>
                            </div>

                            <p className="mt-1.5 break-words text-[13.5px] font-bold leading-snug text-[#0F172A] sm:text-sm">
                              {item.activityTitle}
                            </p>
                            <p className="mt-1 break-words text-xs leading-relaxed text-[#57534E] sm:line-clamp-3">
                              {item.activityDescription}
                            </p>

                            <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                              {item.locationName && (
                                <a
                                  href={buildGoogleMapsPlaceUrl(
                                    item.locationName,
                                    item.latitude,
                                    item.longitude,
                                    plan.destination,
                                    plan.country || ''
                                  )}
                                  onClick={(e) => e.stopPropagation()}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex min-h-[30px] max-w-full min-w-0 items-center gap-1.5 rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54] transition hover:bg-[#EAF4F2] active:scale-95"
                                >
                                  <MapPin className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{item.locationName}</span>
                                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                </a>
                              )}
                              {item.wikiUrl && (
                                <a
                                  href={item.wikiUrl}
                                  onClick={(e) => e.stopPropagation()}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#57534E] transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54] active:scale-95"
                                >
                                  Wikipedia <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Clickable Vertical Timeline Route Connector between stops */}
                        {!isLast && (
                          <div className="relative flex min-w-0 flex-wrap items-center gap-1.5 py-2 pl-10 sm:pl-12">
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0 left-[44px] top-0 w-0.5 bg-[#D2E7E3] sm:left-[54px]"
                            />
                            {leg ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStopByDay((prev) => ({ ...prev, [d.day]: null }));
                                  setSelectedLegByDay((prev) => ({ ...prev, [d.day]: isLegSelected ? null : i }));
                                }}
                                className={`relative z-10 inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-sm transition ${
                                  isLegSelected
                                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                    : 'border-[#D2E7E3] bg-white text-[#0D5C54] hover:border-[#0D5C54] hover:bg-[#EAF4F2]'
                                }`}
                              >
                                <Navigation className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {i + 1}→{i + 2}: {formatDistance(leg.distance_km)}
                                  {leg.duration_min ? ` · ~${formatDuration(leg.duration_min)}` : ''}
                                </span>
                              </button>
                            ) : (
                              <span className="h-2" />
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
              );
            })}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
