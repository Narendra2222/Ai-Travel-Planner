import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  MapPin,
  Navigation,
  ExternalLink,
  Sparkles,
  CalendarPlus,
  Star,
} from 'lucide-react';
import PlaceImage from './PlaceImage';
import { useCurrency } from '../context/CurrencyContext';
import { isValidCoord } from '../utils/dateUtils';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  formatDistance,
  haversineKm,
} from '../utils/mapUtils';

const CAT_COLORS = {
  Heritage: '#b45309',
  Beach: '#0284c7',
  Mountain: '#475569',
  Nature: '#059669',
  Adventure: '#dc2626',
  Culture: '#7c3aed',
};

function createDestPin(color, active) {
  const size = active ? 26 : 18;
  const ring = active
    ? '0 0 0 5px rgba(13,92,84,0.28), 0 4px 12px rgba(15,23,42,0.45)'
    : '0 2px 6px rgba(15,23,42,0.38)';
  return L.divIcon({
    className: 'travelai-dest-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${active ? '#0D5C54' : color};border:3px solid #ffffff;box-shadow:${ring};"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function FitAllDestBounds({ pins, selectedPin }) {
  const map = useMap();
  const prevSig = useRef('');
  useEffect(() => {
    if (selectedPin && isValidCoord(selectedPin.latitude, selectedPin.longitude)) {
      map.flyTo([Number(selectedPin.latitude), Number(selectedPin.longitude)], selectedPin.isWorld ? 10 : 7, {
        duration: 0.5,
      });
      return;
    }
    if (pins.length === 0) return;
    const sig = pins.map((p) => `${Number(p.latitude).toFixed(2)},${Number(p.longitude).toFixed(2)}`).join('|');
    if (sig === prevSig.current) return;
    prevSig.current = sig;
    if (pins.length === 1) {
      map.setView([Number(pins[0].latitude), Number(pins[0].longitude)], 9, { animate: false });
      return;
    }
    const bounds = L.latLngBounds(pins.map((p) => [Number(p.latitude), Number(p.longitude)]));
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 7, animate: false });
  }, [map, pins, selectedPin]);

  useEffect(() => () => {
    try { map.stop(); } catch {}
  }, [map]);

  return null;
}

/**
 * Clean interactive map of Explore destinations (no redundant inner toggle toolbar).
 */
export default function DestinationsGoogleMap({
  destinations = [],
  worldPlaces = [],
  userCoords = null,
  onAskAi,
  onPlanTrip,
}) {
  const { formatMoney } = useCurrency();
  const [selectedKey, setSelectedKey] = useState(null);

  const pins = useMemo(() => {
    const curated = destinations
      .filter((d) => isValidCoord(d.latitude, d.longitude))
      .map((d) => ({
        key: `cat-${d.id}`,
        isWorld: false,
        id: d.id,
        name: d.name,
        country: d.country || '',
        category: d.category || 'Getaway',
        rating: d.rating,
        avgDailyCost: d.avgDailyCost,
        imageUrl: d.imageUrl,
        latitude: Number(d.latitude),
        longitude: Number(d.longitude),
        raw: d,
      }));
    const world = worldPlaces
      .filter((w) => isValidCoord(w.latitude, w.longitude))
      .map((w, i) => ({
        key: `world-${w.name}-${i}`,
        isWorld: true,
        name: w.name,
        country: w.country || '',
        category: w.type || 'Place',
        avgDailyCost: w.estimatedDailyCostInr,
        imageUrl: w.imageUrl,
        latitude: Number(w.latitude),
        longitude: Number(w.longitude),
        raw: w,
      }));
    return [...curated, ...world];
  }, [destinations, worldPlaces]);

  const selected = useMemo(
    () => pins.find((p) => p.key === selectedKey) || pins[0] || null,
    [pins, selectedKey]
  );

  const userDistKm =
    selected && userCoords && isValidCoord(userCoords.lat, userCoords.lon)
      ? haversineKm(userCoords.lat, userCoords.lon, selected.latitude, selected.longitude)
      : null;

  const openGoogleUrl = selected
    ? userCoords && isValidCoord(userCoords.lat, userCoords.lon)
      ? buildGoogleMapsDirectionsUrl(
          { latitude: userCoords.lat, longitude: userCoords.lon },
          { latitude: selected.latitude, longitude: selected.longitude },
          'drive'
        )
      : buildGoogleMapsPlaceUrl(selected.name, selected.latitude, selected.longitude, '', selected.country)
    : '';

  if (pins.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E8E4DC] bg-white p-8 text-center text-sm text-[#57534E]">
        No mapped coordinates available for these results yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-card">
        <div className="h-[340px] w-full sm:h-[440px]">
          <MapContainer
            center={[pins[0].latitude, pins[0].longitude]}
            zoom={4}
            scrollWheelZoom
            className="z-0 h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitAllDestBounds pins={pins} selectedPin={pins.find((p) => p.key === selectedKey) || null} />
            {pins.map((p) => {
              const isActive = selected?.key === p.key;
              const color = p.isWorld ? '#0D5C54' : CAT_COLORS[p.category] || '#0F172A';
              return (
                <Marker
                  key={p.key}
                  position={[p.latitude, p.longitude]}
                  icon={createDestPin(color, isActive)}
                  eventHandlers={{ click: () => setSelectedKey(p.key) }}
                >
                  <Tooltip direction="top" offset={[0, -10]}>
                    <strong>{p.name}</strong> ({p.category})
                  </Tooltip>
                  <Popup>
                    <div className="min-w-[160px] space-y-1.5">
                      <p className="text-sm font-bold text-[#0F172A]">{p.name}</p>
                      <p className="text-xs text-[#57534E]">
                        {p.country || 'Worldwide'} · {p.category}
                      </p>
                      <a
                        href={buildGoogleMapsPlaceUrl(p.name, p.latitude, p.longitude, '', p.country)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-[#0D5C54] px-2.5 py-0.5 text-[11px] font-semibold text-white"
                      >
                        <MapPin className="h-3 w-3" /> Google Maps
                      </a>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>

        {selected && (
          <div className="flex flex-col gap-3 border-t border-[#E8E4DC] bg-[#FAF9F6] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E8E4DC] bg-[#0B3A36]">
                <PlaceImage
                  src={selected.imageUrl}
                  name={selected.name}
                  country={selected.country}
                  aspectClass="h-full w-full"
                  compact
                  enableGallery
                  mapsUrl={openGoogleUrl || null}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate font-display text-sm font-bold text-[#0F172A]">{selected.name}</p>
                  {selected.rating != null && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-semibold text-[#B45309]">
                      <Star className="h-2.5 w-2.5 fill-[#D97706] text-[#D97706]" />
                      {Number(selected.rating).toFixed(1)}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-[#57534E]">
                  {selected.country || 'Worldwide'} · {selected.category}
                  {selected.avgDailyCost != null ? ` · ${formatMoney(selected.avgDailyCost)}/day` : ''}
                  {userDistKm != null ? ` · ${formatDistance(userDistKm)} away` : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <a
                href={openGoogleUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0D5C54] px-3 text-xs font-semibold text-white hover:bg-[#09423C]"
              >
                <Navigation className="h-3.5 w-3.5" />
                {userDistKm != null ? 'Directions' : 'Google Maps'}
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
              <button
                type="button"
                onClick={() => onAskAi?.(selected.raw, selected.isWorld)}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C54]/40"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#0D5C54]" /> Ask AI
              </button>
              <button
                type="button"
                onClick={() => onPlanTrip?.(selected.raw, selected.isWorld)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0F172A] px-3.5 text-xs font-semibold text-white hover:bg-[#0D5C54]"
              >
                <CalendarPlus className="h-3.5 w-3.5" /> Plan
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {pins.map((p) => {
          const isActive = selected?.key === p.key;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => setSelectedKey(p.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                isActive
                  ? 'bg-[#0D5C54] text-white shadow-sm'
                  : 'border border-[#E8E4DC] bg-white text-[#0F172A] hover:bg-[#EAF4F2]'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: isActive ? '#ffffff' : p.isWorld ? '#0D5C54' : CAT_COLORS[p.category] || '#0F172A' }}
              />
              {p.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
