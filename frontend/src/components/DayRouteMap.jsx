import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  MapPin,
  Navigation,
  ExternalLink,
  Car,
  Footprints,
  Loader2,
  Route,
  ArrowRight,
  X,
  Map as MapIcon,
} from 'lucide-react';
import { isValidCoord } from '../utils/dateUtils';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsMultiStopUrl,
  buildGoogleMapsPlaceUrl,
  fetchRoadRoute,
  formatDistance,
  formatDuration,
  getRouteSourceLabel,
  haversineKm,
  midpointCoord,
} from '../utils/mapUtils';

function createStepIcon(num, active = false) {
  const size = active ? 30 : 26;
  const bg = active ? '#D97706' : '#0D5C54';
  const ring = active
    ? '0 0 0 5px rgba(217,119,6,0.28), 0 4px 12px rgba(15,23,42,0.4)'
    : '0 3px 10px rgba(15,23,42,0.32)';
  return L.divIcon({
    className: 'travelai-step-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#ffffff;font-weight:700;font-size:${active ? 13 : 12}px;display:flex;align-items:center;justify-content:center;border:2.5px solid #ffffff;box-shadow:${ring};transition:all 0.15s ease;">${num}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createDistanceBadgeIcon(text, active = false) {
  const bg = active ? '#0F172A' : '#FFFFFF';
  const fg = active ? '#FFFFFF' : '#0D5C54';
  const border = active ? '#0F172A' : '#BFE2DC';
  return L.divIcon({
    className: 'travelai-dist-badge',
    html: `<div style="display:inline-flex;align-items:center;white-space:nowrap;padding:2px 7px;border-radius:9999px;background:${bg};color:${fg};border:1.5px solid ${border};font-size:11px;font-weight:700;line-height:1.25;box-shadow:0 2px 8px rgba(15,23,42,0.18);cursor:pointer;transform:translate(-50%,-50%);">${text}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function FitRouteBounds({ points, focusPoints }) {
  const map = useMap();
  const prevKey = useRef('');
  useEffect(() => {
    const target = focusPoints && focusPoints.length > 0 ? focusPoints : points;
    if (!target || target.length === 0) return;
    const key = target.map((p) => `${Number(p[0]).toFixed(4)},${Number(p[1]).toFixed(4)}`).join('|');
    if (key === prevKey.current) return;
    prevKey.current = key;
    if (target.length === 1) {
      map.setView(target[0], 14, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(target);
    map.fitBounds(bounds, { padding: [34, 34], maxZoom: 15, animate: false });
  }, [map, points, focusPoints]);
  useEffect(() => () => {
    try { map.stop(); } catch {}
  }, [map]);
  return null;
}

/**
 * Interactive day-wise map with:
 * - Route Map (Leaflet numbered pins + real road polylines + clickable distance badges)
 * - Google Maps (embedded live Google Maps view for the whole day, a selected stop, or a selected From->To leg)
 * - Drive / Walk toggle powered by POST /api/ai/route (Geoapify / OSRM exact road distances)
 * - Auto-geocoding for saved trips whose MySQL rows don't store coordinates
 * - Click-to-inspect exact From -> To distances + direct Google Maps Directions links
 */
export default function DayRouteMap({
  items = [],
  route = null,
  dayNumber = 1,
  city = '',
  country = '',
  originCity = '',
  originCoords = null,
  selectedIndex = null,
  onSelectIndex = null,
  selectedLegIndex = null,
  onSelectLegIndex = null,
  onRouteResolved = null,
  autoFetchMissing = false,
  compact = false,
}) {
  const [viewMode, setViewMode] = useState('route'); // 'route' | 'google'
  const [travelMode, setTravelMode] = useState(route?.mode === 'walk' ? 'walk' : 'drive');
  const [internalRoute, setInternalRoute] = useState(route);
  const [resolvedStops, setResolvedStops] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [internalStopIdx, setInternalStopIdx] = useState(null);
  const [internalLegIdx, setInternalLegIdx] = useState(null);
  const lastEmittedRouteRef = useRef(null);

  const activeStopIdx = selectedIndex !== null ? selectedIndex : internalStopIdx;
  const activeLegIdx = selectedLegIndex !== null ? selectedLegIndex : internalLegIdx;

  // Keep synced with incoming route prop when parent changes plan/day (without wiping self-resolved stops!)
  useEffect(() => {
    if (route && route === lastEmittedRouteRef.current) return;
    setInternalRoute(route);
    setResolvedStops(null);
    if (route?.mode === 'walk') setTravelMode('walk');
  }, [route]);

  const setActiveStop = (idx) => {
    if (onSelectIndex) onSelectIndex(idx);
    else setInternalStopIdx(idx);
    if (onSelectLegIndex) onSelectLegIndex(null);
    else setInternalLegIdx(null);
  };

  const setActiveLeg = (legIdx) => {
    if (onSelectLegIndex) onSelectLegIndex(legIdx);
    else setInternalLegIdx(legIdx);
    if (onSelectIndex) onSelectIndex(null);
    else setInternalStopIdx(null);
  };

  const mergedItems = useMemo(() => {
    return items.map((it, idx) => {
      const rStop = resolvedStops?.[idx];
      const lat = isValidCoord(it.latitude, it.longitude)
        ? Number(it.latitude)
        : rStop && isValidCoord(rStop.latitude, rStop.longitude)
          ? Number(rStop.latitude)
          : null;
      const lon = isValidCoord(it.latitude, it.longitude)
        ? Number(it.longitude)
        : rStop && isValidCoord(rStop.latitude, rStop.longitude)
          ? Number(rStop.longitude)
          : null;
      return { ...it, step: idx + 1, idx, lat, lon };
    });
  }, [items, resolvedStops]);

  const pins = useMemo(
    () => mergedItems.filter((p) => isValidCoord(p.lat, p.lon)),
    [mergedItems]
  );

  // Auto-resolve missing coordinates + real road route for saved trips
  const stopsSignature = useMemo(
    () =>
      items
        .map((it) => `${it.locationName || it.activityTitle || ''}@${it.latitude ?? ''},${it.longitude ?? ''}`)
        .join('|'),
    [items]
  );

  useEffect(() => {
    if (!autoFetchMissing || items.length === 0) return;
    const allHaveCoords = items.every((it) => isValidCoord(it.latitude, it.longitude));
    if (allHaveCoords && internalRoute?.source && internalRoute.source !== 'haversine_estimate') return;
    let active = true;
    setLoadingRoute(true);
    fetchRoadRoute({
      city,
      country,
      originCity: '',
      stops: items,
      mode: travelMode,
    })
      .then((res) => {
        if (!active || !res) return;
        if (Array.isArray(res.stops)) setResolvedStops(res.stops);
        if (res.route) {
          lastEmittedRouteRef.current = res.route;
          setInternalRoute(res.route);
          onRouteResolved?.(res.route, res.stops);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingRoute(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFetchMissing, city, country, stopsSignature]);

  const handleToggleTravelMode = async (nextMode) => {
    if (nextMode === travelMode || pins.length < 2) return;
    setTravelMode(nextMode);
    setLoadingRoute(true);
    try {
      const res = await fetchRoadRoute({
        city,
        country,
        stops: mergedItems.map((it) => ({
          ...it,
          latitude: it.lat,
          longitude: it.lon,
        })),
        mode: nextMode,
      });
      if (res?.route) {
        lastEmittedRouteRef.current = res.route;
        setInternalRoute(res.route);
        onRouteResolved?.(res.route, res.stops);
      }
    } catch {
      // keep existing route cleanly
    } finally {
      setLoadingRoute(false);
    }
  };

  // Compute legs matching consecutive pins (real backend legs or honest Haversine fallback)
  const legs = useMemo(() => {
    if (pins.length < 2) return [];
    const out = [];
    for (let i = 0; i < pins.length - 1; i += 1) {
      const a = pins[i];
      const b = pins[i + 1];
      const match = internalRoute?.legs?.[i];
      const airKm = Math.round(haversineKm(a.lat, a.lon, b.lat, b.lon) * 10) / 10;
      const distKm =
        match?.distance_km != null && Number.isFinite(Number(match.distance_km))
          ? Number(match.distance_km)
          : airKm;
      const durMin = match?.duration_min != null ? Number(match.duration_min) : null;
      out.push({
        idx: i,
        fromIdx: a.idx,
        toIdx: b.idx,
        fromStep: a.step,
        toStep: b.step,
        from: a.locationName || a.activityTitle,
        to: b.locationName || b.activityTitle,
        fromLat: a.lat,
        fromLon: a.lon,
        toLat: b.lat,
        toLon: b.lon,
        distance_km: distKm,
        air_distance_km: match?.air_distance_km ?? airKm,
        duration_min: durMin,
        google_maps_url:
          match?.google_maps_url ||
          buildGoogleMapsDirectionsUrl(
            { latitude: a.lat, longitude: a.lon },
            { latitude: b.lat, longitude: b.lon },
            travelMode
          ),
      });
    }
    return out;
  }, [pins, internalRoute, travelMode]);

  const totalDistanceKm = useMemo(() => {
    if (internalRoute?.total_distance_km != null && Number.isFinite(Number(internalRoute.total_distance_km))) {
      return Number(internalRoute.total_distance_km);
    }
    return legs.reduce((s, l) => s + (Number(l.distance_km) || 0), 0);
  }, [internalRoute, legs]);

  const totalDurationMin = internalRoute?.total_duration_min ?? null;
  const isRealRoad =
    internalRoute?.source === 'geoapify_routing' || internalRoute?.source === 'osrm_routing';

  const polylinePts = useMemo(() => {
    if (Array.isArray(internalRoute?.polyline) && internalRoute.polyline.length >= 2) {
      return internalRoute.polyline;
    }
    return pins.map((p) => [p.lat, p.lon]);
  }, [internalRoute, pins]);

  const multiStopMapsUrl = useMemo(() => {
    return buildGoogleMapsMultiStopUrl(
      pins.map((p) => ({ latitude: p.lat, longitude: p.lon, locationName: p.locationName })),
      travelMode
    );
  }, [pins, travelMode]);

  // Always compute active directions link matching the current leg/stop selection
  const activeDirectionsUrl = useMemo(() => {
    if (activeLegIdx !== null && legs[activeLegIdx]) {
      return legs[activeLegIdx].google_maps_url;
    }
    if (activeStopIdx !== null && mergedItems[activeStopIdx]) {
      const stopLeg = legs.find((l) => l.fromIdx === activeStopIdx) || legs.find((l) => l.toIdx === activeStopIdx);
      if (stopLeg) return stopLeg.google_maps_url;
    }
    return multiStopMapsUrl;
  }, [activeLegIdx, activeStopIdx, legs, mergedItems, multiStopMapsUrl]);

  // Determine focused Leaflet points when a user clicks a stop or leg
  const focusPoints = useMemo(() => {
    if (activeLegIdx !== null && legs[activeLegIdx]) {
      const l = legs[activeLegIdx];
      return [
        [l.fromLat, l.fromLon],
        [l.toLat, l.toLon],
      ];
    }
    if (activeStopIdx !== null && mergedItems[activeStopIdx] && isValidCoord(mergedItems[activeStopIdx].lat, mergedItems[activeStopIdx].lon)) {
      const p = mergedItems[activeStopIdx];
      return [[p.lat, p.lon]];
    }
    return null;
  }, [activeLegIdx, activeStopIdx, legs, mergedItems]);

  // Build Google Maps Embed URL — ALWAYS prefer real directions (saddr -> daddr) over pin-only preview!
  const googleEmbedUrl = useMemo(() => {
    if (activeLegIdx !== null && legs[activeLegIdx]) {
      const l = legs[activeLegIdx];
      return buildGoogleMapsEmbedUrl({
        from: { latitude: l.fromLat, longitude: l.fromLon },
        to: { latitude: l.toLat, longitude: l.toLon },
        mode: travelMode,
      });
    }
    if (activeStopIdx !== null && mergedItems[activeStopIdx]) {
      // Show live Google Maps directions INTO or FROM the selected stop rather than a lonely pin preview
      const connectedLeg =
        legs.find((l) => l.toIdx === activeStopIdx) ||
        legs.find((l) => l.fromIdx === activeStopIdx);
      if (connectedLeg) {
        return buildGoogleMapsEmbedUrl({
          from: { latitude: connectedLeg.fromLat, longitude: connectedLeg.fromLon },
          to: { latitude: connectedLeg.toLat, longitude: connectedLeg.toLon },
          mode: travelMode,
        });
      }
      const p = mergedItems[activeStopIdx];
      return buildGoogleMapsEmbedUrl({
        lat: p.lat,
        lon: p.lon,
        query: `${p.locationName || p.activityTitle}, ${city}, ${country}`.replace(/^,\s*|,\s*$/g, ''),
        zoom: 15,
      });
    }
    if (pins.length >= 2) {
      return buildGoogleMapsEmbedUrl({
        from: { latitude: pins[0].lat, longitude: pins[0].lon },
        to: { latitude: pins[pins.length - 1].lat, longitude: pins[pins.length - 1].lon },
        waypoints: pins.slice(1, -1).map((p) => ({ latitude: p.lat, longitude: p.lon })),
        mode: travelMode,
      });
    }
    if (pins.length === 1) {
      return buildGoogleMapsEmbedUrl({
        lat: pins[0].lat,
        lon: pins[0].lon,
        query: `${pins[0].locationName || pins[0].activityTitle}, ${city}`,
        zoom: 15,
      });
    }
    if (city) {
      return buildGoogleMapsEmbedUrl({ query: `${city}, ${country}`.trim(), zoom: 12 });
    }
    return '';
  }, [activeLegIdx, activeStopIdx, legs, mergedItems, pins, city, country, travelMode]);

  const activeStop = activeStopIdx !== null ? mergedItems[activeStopIdx] : null;
  const activeLeg = activeLegIdx !== null ? legs[activeLegIdx] : null;

  const prevLegForStop = activeStop ? legs.find((l) => l.toIdx === activeStop.idx) : null;
  const nextLegForStop = activeStop ? legs.find((l) => l.fromIdx === activeStop.idx) : null;
  const originDistToStop =
    activeStop && isValidCoord(activeStop.lat, activeStop.lon) && originCoords && isValidCoord(originCoords.latitude, originCoords.longitude)
      ? haversineKm(originCoords.latitude, originCoords.longitude, activeStop.lat, activeStop.lon)
      : null;

  if (pins.length === 0 && !loadingRoute && !autoFetchMissing) return null;
  if (pins.length === 0 && !loadingRoute) {
    return (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] px-3 py-2 text-xs text-[#57534E]">
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-[#0D5C54]" />
          Map coordinates unavailable for these saved stops yet.
        </span>
        {city && (
          <a
            href={buildGoogleMapsPlaceUrl(city, null, null, '', country)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#0D5C54] hover:underline"
          >
            Open {city} in Google Maps <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6]">
      {/* Compact Header Toolbar */}
      <div className="space-y-1.5 border-b border-[#E8E4DC]/80 bg-white px-2.5 py-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-2 sm:space-y-0 sm:px-3">
        <div className="flex items-center justify-between gap-1.5 sm:justify-start">
          {/* View Toggle: Route Map vs Google Maps */}
          <div className="inline-flex shrink-0 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('route')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition ${
                viewMode === 'route'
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
              onClick={() => setViewMode('google')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 transition ${
                viewMode === 'google'
                  ? 'bg-[#0D5C54] text-white shadow-sm'
                  : 'text-[#57534E] hover:text-[#0D5C54]'
              }`}
            >
              <MapIcon className="h-3 w-3 shrink-0" /> Google Maps
            </button>
          </div>

          {activeDirectionsUrl && (
            <a
              href={activeDirectionsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0D5C54] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#09423C] active:scale-95 sm:hidden"
            >
              <Navigation className="h-3 w-3 shrink-0" />
              Directions
              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
            </a>
          )}
        </div>

        <div className="flex items-center justify-between gap-1.5 sm:justify-end">
          {/* Drive / Walk Mode Toggle */}
          {pins.length >= 2 && (
            <div className="inline-flex rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                disabled={loadingRoute}
                onClick={() => handleToggleTravelMode('drive')}
                title="Exact driving distance & time"
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 transition ${
                  travelMode === 'drive'
                    ? 'bg-white text-[#0D5C54] shadow-sm'
                    : 'text-[#57534E] hover:text-[#0F172A]'
                }`}
              >
                <Car className="h-3 w-3" /> Drive
              </button>
              <button
                type="button"
                disabled={loadingRoute}
                onClick={() => handleToggleTravelMode('walk')}
                title="Exact walking distance & time"
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 transition ${
                  travelMode === 'walk'
                    ? 'bg-white text-[#0D5C54] shadow-sm'
                    : 'text-[#57534E] hover:text-[#0F172A]'
                }`}
              >
                <Footprints className="h-3 w-3" /> Walk
              </button>
            </div>
          )}

          {loadingRoute && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D5C54]" />}
          {activeDirectionsUrl && (
            <a
              href={activeDirectionsUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1 rounded-full bg-[#0D5C54] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#09423C] active:scale-95 sm:inline-flex"
            >
              <Navigation className="h-3 w-3 shrink-0" />
              <span>Start Day {dayNumber} Directions</span>
              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
            </a>
          )}
        </div>
      </div>

      {/* Exact Total & Clickable Leg Pills */}
      {legs.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E8E4DC]/70 bg-[#FAF9F6] px-2.5 py-1.5 text-[11px] sm:px-3">
          <span className="inline-flex items-center gap-1 font-bold text-[#0F172A]">
            {formatDistance(totalDistanceKm)}
            {totalDurationMin ? ` · ${formatDuration(totalDurationMin)}` : ''}
          </span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[#57534E] ring-1 ring-[#E8E4DC]">
            {getRouteSourceLabel(internalRoute?.source, travelMode)}
          </span>
          <div className="flex flex-nowrap gap-1 overflow-x-auto no-scrollbar sm:flex-wrap">
            {legs.map((leg) => {
              const selected = activeLegIdx === leg.idx;
              return (
                <button
                  key={leg.idx}
                  type="button"
                  onClick={() => setActiveLeg(selected ? null : leg.idx)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-semibold transition ${
                    selected
                      ? 'border-[#0F172A] bg-[#0F172A] text-white'
                      : 'border-[#D2E7E3] bg-white text-[#0D5C54] hover:border-[#0D5C54] hover:bg-[#EAF4F2]'
                  }`}
                >
                  <span>
                    {leg.fromStep}→{leg.toStep}
                  </span>
                  <span>{formatDistance(leg.distance_km)}</span>
                  {leg.duration_min ? <span className="opacity-75">· {formatDuration(leg.duration_min)}</span> : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Map Body */}
      <div className={compact ? 'h-48 w-full' : 'h-52 w-full sm:h-64'}>
        {viewMode === 'google' ? (
          googleEmbedUrl ? (
            <iframe
              key={googleEmbedUrl}
              title={`Day ${dayNumber} Google Maps`}
              src={googleEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-full w-full border-0"
              allowFullScreen
            />
          ) : (
            <div className="flex h-full items-center justify-center p-4 text-xs text-[#57534E]">
              Google Maps preview unavailable for these stops.
            </div>
          )
        ) : pins.length === 0 ? (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-[#57534E]">
            <Loader2 className="h-4 w-4 animate-spin text-[#0D5C54]" />
            Loading Day {dayNumber} map &amp; exact distances...
          </div>
        ) : (
          <MapContainer
            key={`day-${dayNumber}-${pins.map((p) => `${p.lat},${p.lon}`).join('|')}`}
            center={[pins[0].lat, pins[0].lon]}
            zoom={13}
            scrollWheelZoom={false}
            dragging={true}
            className="z-0 h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitRouteBounds
              points={polylinePts.length >= 2 ? polylinePts : pins.map((p) => [p.lat, p.lon])}
              focusPoints={focusPoints}
            />

            {/* Main road polyline */}
            {polylinePts.length >= 2 && (
              <Polyline
                positions={polylinePts}
                pathOptions={{
                  color: isRealRoad ? '#0D5C54' : '#57534E',
                  weight: isRealRoad ? 4 : 2.5,
                  opacity: activeLeg ? 0.35 : 0.85,
                  dashArray: isRealRoad ? undefined : '6 6',
                }}
              />
            )}

            {/* Highlighted active leg */}
            {activeLeg && (
              <Polyline
                positions={[
                  [activeLeg.fromLat, activeLeg.fromLon],
                  [activeLeg.toLat, activeLeg.toLon],
                ]}
                pathOptions={{
                  color: '#D97706',
                  weight: 5,
                  opacity: 0.95,
                  dashArray: isRealRoad ? '8 6' : '6 6',
                }}
              />
            )}

            {/* Clickable midpoint distance badges on legs with comfortable pin spacing */}
            {legs
              .filter((leg) => Number(leg.air_distance_km) >= 0.45 || activeLegIdx === leg.idx)
              .map((leg) => {
                const mid = midpointCoord(leg.fromLat, leg.fromLon, leg.toLat, leg.toLon);
                const badgeText = formatDistance(leg.distance_km);
                const isSelected = activeLegIdx === leg.idx;
                return (
                  <Marker
                    key={`mid-${dayNumber}-${leg.idx}-${isSelected ? 'on' : 'off'}`}
                    position={mid}
                    icon={createDistanceBadgeIcon(badgeText, isSelected)}
                    zIndexOffset={isSelected ? 900 : 200}
                    eventHandlers={{
                      click: () => setActiveLeg(isSelected ? null : leg.idx),
                    }}
                  />
                );
              })}

            {/* Numbered Stop Pins */}
            {pins.map((p) => {
              const isSelected = activeStopIdx === p.idx;
              return (
                <Marker
                  key={`${dayNumber}-${p.step}-${isSelected ? 'on' : 'off'}`}
                  position={[p.lat, p.lon]}
                  icon={createStepIcon(p.step, isSelected)}
                  zIndexOffset={isSelected ? 800 : 400}
                  eventHandlers={{
                    click: () => setActiveStop(p.idx),
                  }}
                >
                  <Popup>
                    <div className="min-w-[175px] max-w-[230px] space-y-1.5">
                      {p.imageUrl && (
                        <img
                          src={p.imageUrl}
                          alt={p.locationName || p.activityTitle}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="h-20 w-full rounded-lg object-cover"
                        />
                      )}
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0D5C54]">
                        Stop {p.step} · {p.timeSlot || 'Stop'}
                      </p>
                      <p className="text-xs font-bold leading-snug text-[#0F172A]">
                        {p.activityTitle}
                      </p>
                      {p.locationName && (
                        <p className="text-[11px] text-[#57534E]">{p.locationName}</p>
                      )}
                      <a
                        href={buildGoogleMapsPlaceUrl(p.locationName || p.activityTitle, p.lat, p.lon, city, country)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-semibold text-[#0D5C54] hover:underline"
                      >
                        Open in Google Maps <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        )}
      </div>

      {/* Selected Leg Details Strip */}
      {activeLeg && (
        <div className="border-t border-[#FDE68A] bg-[#FEF3C7]/45 px-3 py-2.5 text-xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-1.5 font-bold leading-snug text-[#0F172A]">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-[11px] text-white">
                  {activeLeg.fromStep}
                </span>
                <span className="break-words">{activeLeg.from}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-[11px] text-white">
                  {activeLeg.toStep}
                </span>
                <span className="break-words">{activeLeg.to}</span>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[#57534E]">
                <strong className="text-[#0F172A]">
                  {formatDistance(activeLeg.distance_km)} ({isRealRoad ? (travelMode === 'walk' ? 'walk' : 'road') : 'est.'})
                </strong>
                {activeLeg.duration_min ? <span>~{formatDuration(activeLeg.duration_min)}</span> : null}
                {isRealRoad && activeLeg.air_distance_km != null && (
                  <span>Straight-line: {formatDistance(activeLeg.air_distance_km)}</span>
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {viewMode !== 'google' && (
                <button
                  type="button"
                  onClick={() => setViewMode('google')}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[#D2E7E3] bg-white px-2.5 text-[11px] font-semibold text-[#0D5C54] hover:bg-[#EAF4F2]"
                >
                  <MapIcon className="h-3 w-3" /> Route Map
                </button>
              )}
              <a
                href={activeLeg.google_maps_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0D5C54] px-2.5 text-[11px] font-semibold text-white hover:bg-[#09423C]"
              >
                <Navigation className="h-3 w-3" /> Start Directions
              </a>
              <button
                type="button"
                onClick={() => setActiveLeg(null)}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0F172A]"
                aria-label="Clear selected route leg"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Stop Details & Exact From/To Distances */}
      {!activeLeg && activeStop && (
        <div className="border-t border-[#D2E7E3] bg-[#EAF4F2]/55 px-3 py-2.5 text-xs">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706] text-[11px] text-white">
                  {activeStop.step}
                </span>
                <span className="break-words">{activeStop.locationName || activeStop.activityTitle}</span>
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                {prevLegForStop && (
                  <button
                    type="button"
                    onClick={() => setActiveLeg(prevLegForStop.idx)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 font-semibold text-[#0F172A] hover:border-[#0D5C54]"
                  >
                    From Stop {prevLegForStop.fromStep}: {formatDistance(prevLegForStop.distance_km)}
                    {prevLegForStop.duration_min ? ` · ${formatDuration(prevLegForStop.duration_min)}` : ''}
                  </button>
                )}
                {nextLegForStop && (
                  <button
                    type="button"
                    onClick={() => setActiveLeg(nextLegForStop.idx)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 font-semibold text-[#0D5C54] hover:border-[#0D5C54]"
                  >
                    To Stop {nextLegForStop.toStep}: {formatDistance(nextLegForStop.distance_km)}
                    {nextLegForStop.duration_min ? ` · ${formatDuration(nextLegForStop.duration_min)}` : ''}
                  </button>
                )}
                {originDistToStop != null && originCity && (
                  <a
                    href={buildGoogleMapsDirectionsUrl(
                      { latitude: originCoords.latitude, longitude: originCoords.longitude },
                      { latitude: activeStop.lat, longitude: activeStop.lon },
                      'drive'
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-2.5 py-0.5 font-semibold text-[#57534E] hover:text-[#0D5C54]"
                  >
                    From {originCity}: ~{formatDistance(originDistToStop)}
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {viewMode !== 'google' && (
                <button
                  type="button"
                  onClick={() => setViewMode('google')}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[#D2E7E3] bg-white px-2.5 text-[11px] font-semibold text-[#0D5C54] hover:bg-[#EAF4F2]"
                >
                  <MapIcon className="h-3 w-3" /> Google View
                </button>
              )}
              <a
                href={buildGoogleMapsPlaceUrl(
                  activeStop.locationName || activeStop.activityTitle,
                  activeStop.lat,
                  activeStop.lon,
                  city,
                  country
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0D5C54] px-2.5 text-[11px] font-semibold text-white hover:bg-[#09423C]"
              >
                <ExternalLink className="h-3 w-3" /> Maps
              </a>
              <button
                type="button"
                onClick={() => setActiveStop(null)}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0F172A]"
                aria-label="Clear selected stop"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer bar when in Google Maps mode */}
      {viewMode === 'google' && activeDirectionsUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E4DC] bg-white px-3 py-2 text-[11px] text-[#57534E]">
          <span>
            {legs.length > 0
              ? 'Tap any leg pill (1→2, 2→3) above to switch live route, or launch turn-by-turn navigation.'
              : 'Open in Google Maps app for turn-by-turn navigation.'}
          </span>
          <a
            href={activeDirectionsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-[#0D5C54] px-3 py-1 font-semibold text-white hover:bg-[#09423C]"
          >
            <Navigation className="h-3 w-3" /> Start in Google Maps <ExternalLink className="h-2.5 w-2.5" />
          </a>
        </div>
      )}
    </div>
  );
}
