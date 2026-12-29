import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';

function createStepIcon(num) {
  return L.divIcon({
    className: 'voyage-step-pin',
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:#0D5C54;color:#ffffff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2.5px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.35);">${num}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function FitRouteBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points || points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 13);
      return;
    }
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
  }, [map, points]);
  return null;
}

/**
 * Compact inline Leaflet map displaying a single day's numbered stops (1 -> 2 -> 3)
 * and its Geoapify road polyline (or straight-line dashed fallback).
 */
import { isValidCoord } from '../utils/dateUtils';

export default function DayRouteMap({ items = [], route = null, dayNumber = 1 }) {
  const pins = useMemo(
    () =>
      items
        .map((it, idx) => ({
          ...it,
          step: idx + 1,
          lat: Number(it.latitude),
          lon: Number(it.longitude),
        }))
        .filter((p) => isValidCoord(p.latitude, p.longitude)),
    [items]
  );

  const polylinePts = useMemo(() => {
    if (Array.isArray(route?.polyline) && route.polyline.length >= 2) {
      return route.polyline;
    }
    return pins.map((p) => [p.lat, p.lon]);
  }, [route, pins]);

  const boundPts = useMemo(
    () => (polylinePts.length >= 2 ? polylinePts : pins.map((p) => [p.lat, p.lon])),
    [polylinePts, pins]
  );

  if (pins.length === 0) return null;

  const isRealRoad = route?.source === 'geoapify_routing';

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6]">
      <div className="h-40 w-full sm:h-48">
        <MapContainer
          key={`day-${dayNumber}-${pins.map((p) => `${p.lat},${p.lon}`).join('|')}`}
          center={[pins[0].lat, pins[0].lon]}
          zoom={12}
          scrollWheelZoom={false}
          dragging={true}
          className="z-0 h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitRouteBounds points={boundPts} />
          {polylinePts.length >= 2 && (
            <Polyline
              positions={polylinePts}
              pathOptions={{
                color: isRealRoad ? '#0D5C54' : '#57534E',
                weight: isRealRoad ? 4 : 2.5,
                opacity: 0.85,
                dashArray: isRealRoad ? undefined : '6 6',
              }}
            />
          )}
          {pins.map((p) => (
            <Marker key={`${dayNumber}-${p.step}`} position={[p.lat, p.lon]} icon={createStepIcon(p.step)}>
              <Popup>
                <div className="min-w-[160px] max-w-[210px] space-y-1.5">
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
                    Stop {p.step} · {p.timeSlot}
                  </p>
                  <p className="text-xs font-bold leading-snug text-[#0F172A]">
                    {p.activityTitle}
                  </p>
                  {p.locationName && (
                    <p className="text-[11px] text-[#57534E]">{p.locationName}</p>
                  )}
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}
