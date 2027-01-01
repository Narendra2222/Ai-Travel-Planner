import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Users,
  MapPin,
  ArrowRight,
  Pencil,
  Trash2,
  Plane,
  TrainFront,
  Car,
  Bus,
  Route,
  Clock,
} from 'lucide-react';
import PlaceImage from './PlaceImage';
import { useCurrency } from '../context/CurrencyContext';

export function getTripCountdownLabel(startDate, endDate, status) {
  const st = String(status || '').toUpperCase();
  if (st === 'CANCELLED' || st === 'COMPLETED' || !startDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(`${startDate}T00:00:00`);
  const end = endDate ? new Date(`${endDate}T00:00:00`) : start;
  if (Number.isNaN(start.getTime())) return null;
  const diffDays = Math.round((start - today) / 86400000);
  if (diffDays > 0) return diffDays === 1 ? 'Tomorrow' : `In ${diffDays} days`;
  if (end >= today) return 'Ongoing now';
  return null;
}

export const TRIP_STATUS_STYLES = {
  PLANNED: {
    label: 'Planned',
    badge: 'bg-white/95 text-[#0D5C54] border-[#D2E7E3]',
    pill: 'bg-[#EAF4F2] text-[#0D5C54] border-[#D2E7E3]',
    dot: 'bg-[#0D5C54]',
  },
  ONGOING: {
    label: 'Ongoing',
    badge: 'bg-white/95 text-[#B45309] border-[#FDE68A]',
    pill: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
    dot: 'bg-[#D97706]',
  },
  COMPLETED: {
    label: 'Completed',
    badge: 'bg-white/95 text-emerald-700 border-emerald-200',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  CANCELLED: {
    label: 'Cancelled',
    badge: 'bg-white/95 text-[#57534E] border-[#E8E4DC]',
    pill: 'bg-[#FAF9F6] text-[#57534E] border-[#E8E4DC]',
    dot: 'bg-[#78716C]',
  },
};

export function getTransportMeta(mode) {
  const m = String(mode || '').toUpperCase();
  if (m === 'TRAIN') return { label: 'Train', Icon: TrainFront };
  if (m === 'CAR') return { label: 'Car', Icon: Car };
  if (m === 'BUS') return { label: 'Bus', Icon: Bus };
  return { label: 'Flight', Icon: Plane };
}

export function formatTripINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export function formatTripDate(iso, includeYear = false) {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
}

export function getTripDurationDays(startDate, endDate, itinerary = []) {
  if (startDate && endDate) {
    const s = new Date(`${startDate}T00:00:00`);
    const e = new Date(`${endDate}T00:00:00`);
    if (!Number.isNaN(s.getTime()) && !Number.isNaN(e.getTime())) {
      const diff = Math.round((e - s) / 86400000) + 1;
      if (diff >= 1 && diff <= 365) return diff;
    }
  }
  const dayNums = new Set((itinerary || []).map((x) => x.dayNumber).filter(Boolean));
  return dayNums.size || null;
}

/**
 * Modern editorial photo-first card for saved trip plans.
 * Shared across ProfilePage ("Saved Trips") and DashboardPage ("Your Upcoming Trips").
 */
export default function SavedTripCard({
  trip,
  imageUrl = '',
  confirmingDelete = false,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) {
  const navigate = useNavigate();
  const { formatMoney } = useCurrency();
  if (!trip) return null;
  const countdown = getTripCountdownLabel(trip.startDate, trip.endDate, trip.status);

  const statusKey = String(trip.status || 'PLANNED').toUpperCase();
  const statusStyle = TRIP_STATUS_STYLES[statusKey] || TRIP_STATUS_STYLES.PLANNED;
  const { label: transportLabel, Icon: TransportIcon } = getTransportMeta(trip.transportMode);
  const days = getTripDurationDays(trip.startDate, trip.endDate, trip.itinerary);
  const stopCount = Array.isArray(trip.itinerary) ? trip.itinerary.length : 0;

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D3CDC2] hover:shadow-card-hover">
      {/* Photo header */}
      <Link
        to={`/trips/${trip.id}`}
        className="relative aspect-[16/10] w-full overflow-hidden bg-[#0B3A36]"
      >
        <PlaceImage
          src={imageUrl}
          name={trip.destinationName}
          country={trip.country || ''}
          alt={`${trip.destinationName || trip.title}${trip.country ? `, ${trip.country}` : ''}`}
          aspectClass="h-full w-full"
          imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
          enableGallery
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/30 to-transparent"
        />

        {/* Status badge */}
        <span
          className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md ${statusStyle.badge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
          {statusStyle.label}
        </span>

        {/* Edit / Delete quick buttons */}
        <div
          className="absolute right-3 top-3 flex items-center gap-1.5"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <button
            type="button"
            onClick={() => navigate(`/trips/${trip.id}?edit=1`)}
            title="Edit trip"
            aria-label={`Edit ${trip.title}`}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#0F172A] shadow-sm backdrop-blur-md transition hover:scale-105 hover:bg-white hover:text-[#0D5C54] active:scale-90"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete?.(trip.id)}
            title="Delete trip"
            aria-label={`Delete ${trip.title}`}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#57534E] shadow-sm backdrop-blur-md transition hover:scale-105 hover:bg-rose-50 hover:text-rose-600 active:scale-90"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Bottom-left duration & stops pill + countdown */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-1.5 text-white">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#0F172A]/55 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md">
            <Route className="h-3 w-3 text-[#86EFAC]" />
            {days ? `${days} day${days > 1 ? 's' : ''}` : 'Flexible'}
            {stopCount > 0 ? ` · ${stopCount} stop${stopCount > 1 ? 's' : ''}` : ''}
          </span>
          {countdown && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A]/50 bg-[#0D5C54]/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#FEF3C7] backdrop-blur-md">
              <Clock className="h-3 w-3" /> {countdown}
            </span>
          )}
        </div>
      </Link>

      {/* Body */}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <Link to={`/trips/${trip.id}`} className="block min-w-0">
          <h3 className="truncate font-display text-[15px] font-bold tracking-tight text-[#0F172A] transition-colors group-hover:text-[#0D5C54]">
            {trip.title}
          </h3>
          <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-[#57534E]">
            <MapPin className="h-3 w-3 shrink-0 text-[#0D5C54]/80" />
            <span className="truncate">
              {trip.destinationName}
              {trip.country ? `, ${trip.country}` : ''}
            </span>
          </p>
        </Link>

        {/* Meta chips */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[11px] font-medium text-[#57534E]">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF9F6] px-2 py-0.5 ring-1 ring-[#E8E4DC]">
            <CalendarDays className="h-3 w-3 text-[#0D5C54]" />
            {formatTripDate(trip.startDate)} → {formatTripDate(trip.endDate, true)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF9F6] px-2 py-0.5 ring-1 ring-[#E8E4DC]">
            <Users className="h-3 w-3 text-[#0D5C54]" />
            {trip.numTravelers || 1} traveler{(trip.numTravelers || 1) > 1 ? 's' : ''}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF9F6] px-2 py-0.5 ring-1 ring-[#E8E4DC]">
            <TransportIcon className="h-3 w-3 text-[#0D5C54]" />
            {transportLabel}
          </span>
        </div>

        {/* Footer */}
        <div className="mt-auto pt-3">
          {confirmingDelete ? (
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2">
              <span className="text-[11.5px] font-semibold text-rose-700">Delete this trip?</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onConfirmDelete?.(trip)}
                  className="inline-flex h-7 items-center rounded-full bg-rose-600 px-3 text-[11px] font-semibold text-white transition hover:bg-rose-700 active:scale-95"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => onCancelDelete?.()}
                  className="inline-flex h-7 items-center rounded-full border border-[#E8E4DC] bg-white px-2.5 text-[11px] font-semibold text-[#57534E] transition hover:text-[#0F172A]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 border-t border-[#E8E4DC]/80 pt-2.5">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#57534E]">
                  Planned budget
                </p>
                <p className="truncate text-[14px] font-bold leading-tight text-[#0F172A]">
                  {formatMoney(trip.plannedBudget)}
                </p>
              </div>

              <Link
                to={`/trips/${trip.id}`}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#0F172A] px-3.5 text-[11.5px] font-semibold text-white transition hover:bg-[#0D5C54] active:scale-95"
              >
                View Trip <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
