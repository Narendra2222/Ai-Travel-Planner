import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  MapPin,
  Navigation,
  ExternalLink,
  Loader2,
  ArrowRight,
  X,
} from 'lucide-react';
import { isValidCoord } from '../utils/dateUtils';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsMultiStopUrl,
  buildGoogleMapsPlaceUrl,
  fetchRoadRoute,
  formatDistance,
  formatDuration,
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
 * Clean interactive day-wise route map:
 * - Single header with total distance/time + ONE Google Maps Directions button
 * - Clickable leg pills (1->2, 2->3) and numbered pins with exact From -> To distances
 * - Auto-geocodes saved trips missing coordinates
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
  const [internalRoute, setInternalRoute] = useState(route);
  const [resolvedStops, setResolvedStops] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [internalStopIdx, setInternalStopIdx] = useState(null);
  const [internalLegIdx, setInternalLegIdx] = useState(null);
  const lastEmittedRouteRef = useRef(null);

  const activeStopIdx = selectedIndex !== null ? selectedIndex : internalStopIdx;
  const activeLegIdx = selectedLegIndex !== null ? selectedLegIndex : internalLegIdx;

  useEffect(() => {
    if (route && route === lastEmittedRouteRef.current) return;
    setInternalRoute(route);
    setResolvedStops(null);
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

  const mergedItems = useMemo(
    () =>
      items.map((it, idx) => {
        const rStop = resolvedStops?.[idx];
        const hasOwn = isValidCoord(it.latitude, it.longitude);
        const hasRes = rStop && isValidCoord(rStop.latitude, rStop.longitude);
        return {
          ...it,
          step: idx + 1,
          idx,
          lat: hasOwn ? Number(it.latitude) : hasRes ? Number(rStop.latitude) : null,
          lon: hasOwn ? Number(it.longitude) : hasRes ? Number(rStop.longitude) : null,
        };
      }),
    [items, resolvedStops]
  );

  const pins = useMemo(() => mergedItems.filter((p) => isValidCoord(p.lat, p.lon)), [mergedItems]);

  const stopsSignature = useMemo(
    () => items.map((it) => `${it.locationName || it.activityTitle || ''}@${it.latitude ?? ''},${it.longitude ?? ''}`).join('|'),
    [items]
  );

  useEffect(() => {
    if (!autoFetchMissing || items.length === 0) return;
    const allHaveCoords = items.every((it) => isValidCoord(it.latitude, it.longitude));
    if (allHaveCoords && internalRoute?.source && internalRoute.source !== 'haversine_estimate') return;
    let active = true;
    setLoadingRoute(true);
    fetchRoadRoute({ city, country, originCity: '', stops: items, mode: 'drive' })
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
        duration_min: match?.duration_min != null ? Number(match.duration_min) : null,
        google_maps_url:
          match?.google_maps_url ||
          buildGoogleMapsDirectionsUrl({ latitude: a.lat, longitude: a.lon }, { latitude: b.lat, longitude: b.lon }, 'drive'),
      });
    }
    return out;
  }, [pins, internalRoute]);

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

  const multiStopMapsUrl = useMemo(
    () => buildGoogleMapsMultiStopUrl(pins.map((p) => ({ latitude: p.lat, longitude: p.lon, locationName: p.locationName })), 'drive'),
    [pins]
  );

  const activeLeg = activeLegIdx !== null ? legs[activeLegIdx] : null;
  const activeStop = !activeLeg && activeStopIdx !== null ? mergedItems[activeStopIdx] : null;

  const focusPoints = useMemo(() => {
    if (activeLeg) {
      return [
        [activeLeg.fromLat, activeLeg.fromLon],
        [activeLeg.toLat, activeLeg.toLon],
      ];
    }
    if (activeStop && isValidCoord(activeStop.lat, activeStop.lon)) {
      return [[activeStop.lat, activeStop.lon]];
    }
    return null;
  }, [activeLeg, activeStop]);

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
          Map coordinates unavailable for these stops.
        </span>
        {city && (
          <a
            href={buildGoogleMapsPlaceUrl(city, null, null, '', country)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#0D5C54] hover:underline"
          >
            Google Maps <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6]">
      {/* Single compact toolbar: distance total + ONE Google Maps Directions button */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC]/80 bg-white px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          {loadingRoute && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0D5C54]" />}
          <span className="font-bold text-[#0F172A]">
            {legs.length > 0
              ? `${formatDistance(totalDistanceKm)}${totalDurationMin ? ` · ~${formatDuration(totalDurationMin)}` : ''}`
              : `${pins.length} stop${pins.length === 1 ? '' : 's'}`}
          </span>
          {legs.length > 0 && (
            <div className="flex flex-nowrap gap-1 overflow-x-auto no-scrollbar sm:flex-wrap">
              {legs.map((leg) => {
                const selected = activeLegIdx === leg.idx;
                return (
                  <button
                    key={leg.idx}
                    type="button"
                    onClick={() => setActiveLeg(selected ? null : leg.idx)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${
                      selected
                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                        : 'border-[#D2E7E3] bg-[#FAF9F6] text-[#0D5C54] hover:border-[#0D5C54] hover:bg-[#EAF4F2]'
                    }`}
                  >
                    {leg.fromStep}→{leg.toStep} · {formatDistance(leg.distance_km)}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {multiStopMapsUrl && (
          <a
            href={multiStopMapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0D5C54] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#09423C] active:scale-95"
          >
            <Navigation className="h-3 w-3 shrink-0" />
            Directions
            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
          </a>
        )}
      </div>

      {/* Interactive Day Route Map */}
      <div className={compact ? 'h-44 w-full' : 'h-48 w-full sm:h-60'}>
        {pins.length === 0 ? (
          <div className="flex h-full items-center justify-center gap-2 text-xs text-[#57534E]">
            <Loader2 className="h-4 w-4 animate-spin text-[#0D5C54]" />
            Loading Day {dayNumber} map...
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

            {legs
              .filter((leg) => Number(leg.air_distance_km) >= 0.45 || activeLegIdx === leg.idx)
              .map((leg) => {
                const mid = midpointCoord(leg.fromLat, leg.fromLon, leg.toLat, leg.toLon);
                const isSelected = activeLegIdx === leg.idx;
                return (
                  <Marker
                    key={`mid-${dayNumber}-${leg.idx}-${isSelected ? 'on' : 'off'}`}
                    position={mid}
                    icon={createDistanceBadgeIcon(formatDistance(leg.distance_km), isSelected)}
                    zIndexOffset={isSelected ? 900 : 200}
                    eventHandlers={{ click: () => setActiveLeg(isSelected ? null : leg.idx) }}
                  />
                );
              })}

            {pins.map((p) => {
              const isSelected = activeStopIdx === p.idx;
              return (
                <Marker
                  key={`${dayNumber}-${p.step}-${isSelected ? 'on' : 'off'}`}
                  position={[p.lat, p.lon]}
                  icon={createStepIcon(p.step, isSelected)}
                  zIndexOffset={isSelected ? 800 : 400}
                  eventHandlers={{ click: () => setActiveStop(p.idx) }}
                >
                  <Popup>
                    <div className="min-w-[165px] max-w-[220px] space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0D5C54]">
                        Stop {p.step} · {p.timeSlot || 'Stop'}
                      </p>
                      <p className="text-xs font-bold leading-snug text-[#0F172A]">{p.activityTitle}</p>
                      {p.locationName && <p className="text-[11px] text-[#57534E]">{p.locationName}</p>}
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
        <div className="flex flex-col gap-2 border-t border-[#FDE68A] bg-[#FEF3C7]/45 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-1.5 font-bold text-[#0F172A]">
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
            <p className="mt-0.5 text-[11.5px] font-semibold text-[#57534E]">
              <span className="text-[#0F172A]">{formatDistance(activeLeg.distance_km)}</span>
              {activeLeg.duration_min ? ` · ~${formatDuration(activeLeg.duration_min)}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={activeLeg.google_maps_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0D5C54] px-3 text-[11px] font-semibold text-white hover:bg-[#09423C]"
            >
              <Navigation className="h-3 w-3" /> Directions
            </a>
            <button
              type="button"
              onClick={() => setActiveLeg(null)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0F172A]"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Selected Stop Details Strip */}
      {!activeLeg && activeStop && (
        <div className="flex flex-col gap-2 border-t border-[#D2E7E3] bg-[#EAF4F2]/55 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-bold text-[#0F172A]">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D97706] text-[11px] text-white">
                {activeStop.step}
              </span>
              <span className="break-words">{activeStop.locationName || activeStop.activityTitle}</span>
            </p>
            <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
              {prevLegForStop && (
                <button
                  type="button"
                  onClick={() => setActiveLeg(prevLegForStop.idx)}
                  className="rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 font-semibold text-[#0F172A] hover:border-[#0D5C54]"
                >
                  From {prevLegForStop.fromStep}: {formatDistance(prevLegForStop.distance_km)}
                </button>
              )}
              {nextLegForStop && (
                <button
                  type="button"
                  onClick={() => setActiveLeg(nextLegForStop.idx)}
                  className="rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 font-semibold text-[#0D5C54] hover:border-[#0D5C54]"
                >
                  To {nextLegForStop.toStep}: {formatDistance(nextLegForStop.distance_km)}
                </button>
              )}
              {originDistToStop != null && originCity && (
                <span className="rounded-full border border-[#E8E4DC] bg-white px-2.5 py-0.5 font-medium text-[#57534E]">
                  From {originCity}: ~{formatDistance(originDistToStop)}
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={
                nextLegForStop?.google_maps_url ||
                prevLegForStop?.google_maps_url ||
                buildGoogleMapsPlaceUrl(activeStop.locationName || activeStop.activityTitle, activeStop.lat, activeStop.lon, city, country)
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0D5C54] px-3 text-[11px] font-semibold text-white hover:bg-[#09423C]"
            >
              <Navigation className="h-3 w-3" /> Directions
            </a>
            <button
              type="button"
              onClick={() => setActiveStop(null)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0F172A]"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
