import aiClient from '../api/aiClient';
import { isValidCoord } from './dateUtils';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const ROUTE_CACHE_PREFIX = 'travelai_route_v1_';
const memRouteCache = new Map();

/**
 * Great-circle distance in km (exact Haversine formula).
 */
export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLon = toRad(Number(lon2) - Number(lon1));
  const p1 = toRad(Number(lat1));
  const p2 = toRad(Number(lat2));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

export function formatDistance(km) {
  const n = Number(km);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1) {
    const meters = Math.max(10, Math.round(n * 1000));
    return `${meters.toLocaleString('en-IN')} m`;
  }
  if (n >= 100) return `${Math.round(n).toLocaleString('en-IN')} km`;
  return `${n.toFixed(1).replace(/\.0$/, '')} km`;
}

export function formatDuration(minutes) {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n <= 0) return '';
  const rounded = Math.max(1, Math.round(n));
  if (rounded < 60) return `${rounded} min`;
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export function buildGoogleMapsPlaceUrl(name, lat, lon, city = '', country = '') {
  if (isValidCoord(lat, lon)) {
    const label = name ? `${name} @${lat},${lon}` : `${lat},${lon}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}`;
  }
  const parts = [name, city, country]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  const unique = [];
  parts.forEach((part) => {
    if (!unique.some((u) => u.toLowerCase().includes(part.toLowerCase()))) {
      unique.push(part);
    }
  });
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(unique.join(', '))}`;
}

function encodeMapsPoint(pt) {
  if (!pt) return '';
  if (typeof pt === 'string') return encodeURIComponent(pt.trim());
  const lat = pt.latitude ?? pt.lat;
  const lon = pt.longitude ?? pt.lon;
  if (isValidCoord(lat, lon)) {
    // Keep comma raw so Google Maps & mobile intents always parse lat,lon reliably
    return `${Number(lat)},${Number(lon)}`;
  }
  return encodeURIComponent(String(pt.locationName || pt.name || pt.activityTitle || '').trim());
}

export function buildGoogleMapsDirectionsUrl(from, to, mode = 'drive', { navigate = true } = {}) {
  const gmode = mode === 'walk' ? 'walking' : 'driving';
  const origin = encodeMapsPoint(from);
  const dest = encodeMapsPoint(to);
  if (!origin || !dest) return '';
  const nav = navigate ? '&dir_action=navigate' : '';
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}&travelmode=${gmode}${nav}`;
}

export function buildGoogleMapsMultiStopUrl(stops = [], mode = 'drive') {
  const gmode = mode === 'walk' ? 'walking' : 'driving';
  const modeCode = mode === 'walk' ? '2' : '0'; // 0 = driving, 2 = walking
  const pts = stops.map(encodeMapsPoint).filter(Boolean);

  if (pts.length === 0) return '';
  if (pts.length === 1) {
    return `https://www.google.com/maps/search/?api=1&query=${pts[0]}`;
  }
  if (pts.length === 2) {
    // Direct 2-point turn-by-turn directions
    return `https://www.google.com/maps/dir/?api=1&origin=${pts[0]}&destination=${pts[1]}&travelmode=${gmode}&dir_action=navigate`;
  }
  // 3+ stops: path format opens Google Maps directly in full multi-stop Directions mode
  // (all stops listed in exact order with blue route line & Start button on Android, iOS, and Web)
  return `https://www.google.com/maps/dir/${pts.join('/')}/data=!4m2!4m1!3e${modeCode}`;
}

/**
 * Builds an embeddable Google Maps iframe URL.
 * Uses the official Maps Embed API v1 when VITE_GOOGLE_MAPS_API_KEY is set,
 * otherwise uses Google Maps' public embed endpoint with raw lat,lon & literal +to: waypoints.
 */
export function buildGoogleMapsEmbedUrl({ from, to, waypoints = [], query, lat, lon, mode = 'drive', zoom = 14 } = {}) {
  const gmode = mode === 'walk' ? 'walking' : 'driving';
  const toRaw = (pt) => {
    if (!pt) return '';
    if (typeof pt === 'string') return pt.trim();
    const la = pt.latitude ?? pt.lat;
    const lo = pt.longitude ?? pt.lon;
    if (isValidCoord(la, lo)) {
      return `${Number(la)},${Number(lo)}`;
    }
    return String(pt.locationName || pt.name || pt.activityTitle || '').trim();
  };

  const originStr = toRaw(from);
  const destStr = toRaw(to);

  if (GOOGLE_MAPS_API_KEY) {
    if (originStr && destStr) {
      let url = `https://www.google.com/maps/embed/v1/directions?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}&origin=${encodeURIComponent(originStr)}&destination=${encodeURIComponent(destStr)}&mode=${gmode}`;
      const wpList = waypoints.map(toRaw).filter(Boolean);
      if (wpList.length > 0) {
        url += `&waypoints=${encodeURIComponent(wpList.join('|'))}`;
      }
      return url;
    }
    const q = isValidCoord(lat, lon) ? `${Number(lat)},${Number(lon)}` : String(query || '').trim();
    if (q) {
      return `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}&q=${encodeURIComponent(q)}&zoom=${zoom}`;
    }
  }

  // Keyless Google Maps embed URLs — keep commas and +to: literal so Google renders full blue directions!
  if (originStr && destStr) {
    const dirFlag = mode === 'walk' ? 'w' : 'd';
    const encS = encodeMapsPoint(from);
    const encStops = [...waypoints, to].map(encodeMapsPoint).filter(Boolean);
    const daddr = encStops.join('+to:');
    return `https://maps.google.com/maps?saddr=${encS}&daddr=${daddr}&dirflg=${dirFlag}&output=embed`;
  }

  if (isValidCoord(lat, lon)) {
    return `https://maps.google.com/maps?q=${Number(lat)},${Number(lon)}&z=${zoom}&output=embed`;
  }

  if (query) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(String(query).trim())}&z=${zoom}&output=embed`;
  }

  return '';
}

function makeRouteCacheKey({ city, country, originCity, mode, stops }) {
  const sig = (stops || [])
    .map((s) => `${(s.locationName || s.name || '').trim().toLowerCase()}@${s.latitude ?? ''},${s.longitude ?? ''}`)
    .join('|');
  return `${ROUTE_CACHE_PREFIX}${(city || '').toLowerCase()}|${(country || '').toLowerCase()}|${(originCity || '').toLowerCase()}|${mode}|${sig}`;
}

function readCachedRoute(key) {
  if (memRouteCache.has(key)) return memRouteCache.get(key);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Date.now() - (parsed._ts || 0) < 1000 * 60 * 60 * 24) {
      memRouteCache.set(key, parsed.data);
      return parsed.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedRoute(key, data) {
  memRouteCache.set(key, data);
  if (memRouteCache.size > 120) {
    const oldest = memRouteCache.keys().next().value;
    memRouteCache.delete(oldest);
  }
  try {
    window.localStorage.setItem(key, JSON.stringify({ _ts: Date.now(), data }));
  } catch {
    // ignore quota errors
  }
}

/**
 * Fetches exact road route (Geoapify / OSRM server-side via AI service) and resolves
 * missing coordinates for saved trip stops or toggled drive/walk modes.
 */
export async function fetchRoadRoute({ city = '', country = '', originCity = '', stops = [], mode = 'drive' }) {
  const cleanedStops = (stops || [])
    .map((s) => ({
      name: String(s.activityTitle || s.name || s.locationName || 'Stop').trim().slice(0, 180),
      location_name: String(s.locationName || s.name || s.activityTitle || '').trim().slice(0, 180) || null,
      time_slot: String(s.timeSlot || '').trim().slice(0, 40) || null,
      latitude: isValidCoord(s.latitude, s.longitude) ? Number(s.latitude) : null,
      longitude: isValidCoord(s.latitude, s.longitude) ? Number(s.longitude) : null,
    }))
    .filter((s) => s.name);

  if (cleanedStops.length === 0 && !originCity) return null;

  const key = makeRouteCacheKey({ city, country, originCity, mode, stops: cleanedStops });
  const cached = readCachedRoute(key);
  if (cached) return cached;

  const { data } = await aiClient.post(
    '/api/ai/route',
    {
      city: city || '',
      country: country || '',
      origin_city: originCity || null,
      stops: cleanedStops,
      mode: mode === 'walk' ? 'walk' : 'drive',
    },
    { timeout: 20000 }
  );
  if (data) writeCachedRoute(key, data);
  return data;
}

export function getRouteSourceLabel(source, mode = 'drive') {
  if (source === 'geoapify_routing' || source === 'osrm_routing') {
    return mode === 'walk' ? 'Exact walk route' : 'Exact road route';
  }
  if (mode === 'flight_estimate') return 'Direct air distance';
  return 'Straight-line est.';
}

/**
 * Computes honest midpoint [lat, lon] of two coordinates for placing clickable leg badges.
 */
export function midpointCoord(lat1, lon1, lat2, lon2) {
  return [(Number(lat1) + Number(lat2)) / 2, (Number(lon1) + Number(lon2)) / 2];
}
