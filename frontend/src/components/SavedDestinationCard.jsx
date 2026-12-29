import { Link } from 'react-router-dom';
import { MapPin, Star, Heart, Sun, Sparkles, CalendarPlus } from 'lucide-react';
import PlaceImage from './PlaceImage';

function formatINR(value) {
  return `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
}

/**
 * Clean editorial photo-first card for bookmarked/saved destinations.
 * Used across both DashboardPage and ProfilePage ("My Trips & Saved").
 */
export default function SavedDestinationCard({
  destination,
  onRemove,
  onAskAi,
  onPlanTrip,
  removing = false,
}) {
  if (!destination) return null;

  const seasonLabel = destination.bestSeason || destination.season || '';

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-3xl border border-[#E8E4DC] bg-white shadow-card transition-all duration-300 hover:-translate-y-1 hover:border-[#D3CDC2] hover:shadow-card-hover">
      {/* Aspect 4/3 photo header with frosted pills & remove heart */}
      <Link
        to={`/destinations?q=${encodeURIComponent(destination.name)}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-[#0B3A36]"
      >
        <PlaceImage
          src={destination.imageUrl}
          name={destination.name}
          country={destination.country || ''}
          alt={`${destination.name}${destination.country ? `, ${destination.country}` : ''}`}
          imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/25 to-transparent"
        />

        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10.5px] font-semibold tracking-wide text-[#0F172A] shadow-sm backdrop-blur-md">
          {destination.category || 'Getaway'}
        </span>

        {seasonLabel && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#0F172A]/55 px-2.5 py-0.5 text-[10.5px] font-medium text-white backdrop-blur-md">
            <Sun className="h-3 w-3 text-[#FCD34D]" />
            {seasonLabel}
          </span>
        )}

        <button
          type="button"
          disabled={removing}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRemove?.(destination);
          }}
          title="Remove from saved"
          aria-label={`Remove ${destination.name} from saved`}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-rose-500 shadow-sm backdrop-blur-md transition hover:scale-110 hover:bg-white active:scale-90 disabled:opacity-50"
        >
          <Heart className="h-4 w-4 fill-rose-500" />
        </button>
      </Link>

      {/* Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to={`/destinations?q=${encodeURIComponent(destination.name)}`}
              className="block truncate text-[16px] font-bold tracking-tight text-[#0F172A] transition-colors group-hover:text-[#0D5C54]"
            >
              {destination.name}
            </Link>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-[#57534E]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#57534E]/80" />
              <span className="truncate">{destination.country}</span>
            </p>
          </div>

          {destination.rating != null && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D97706]/20 bg-[#FEF3C7]/70 px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
              <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
              {Number(destination.rating).toFixed(1)}
            </span>
          )}
        </div>

        {destination.description && (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#57534E]">
            {destination.description}
          </p>
        )}

        {/* Footer */}
        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E4DC]/80 pt-3.5">
            <div className="min-w-0">
              {destination.avgDailyCost != null ? (
                <>
                  <span className="text-[14.5px] font-bold text-[#0F172A]">
                    {formatINR(destination.avgDailyCost)}
                  </span>
                  <span className="ml-1 text-[11px] font-medium text-[#57534E]">/ day</span>
                </>
              ) : (
                <span className="text-xs font-medium text-[#57534E]">Flexible budget</span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {onAskAi && (
                <button
                  type="button"
                  onClick={() => onAskAi(destination)}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-2.5 text-[11.5px] font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54] active:scale-95"
                >
                  <Sparkles className="h-3 w-3 text-[#0D5C54]" />
                  Ask AI
                </button>
              )}
              {onPlanTrip && (
                <button
                  type="button"
                  onClick={() => onPlanTrip(destination)}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0F172A] px-3 text-[11.5px] font-semibold text-white transition hover:bg-[#0D5C54] active:scale-95"
                >
                  <CalendarPlus className="h-3 w-3" />
                  Plan
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
