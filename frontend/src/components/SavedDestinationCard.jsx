import { Link } from 'react-router-dom';
import { MapPin, Star, Heart, Sun, Sparkles, CalendarPlus, ExternalLink } from 'lucide-react';
import PlaceImage from './PlaceImage';
import { useCurrency } from '../context/CurrencyContext';
import { buildGoogleMapsPlaceUrl } from '../utils/mapUtils';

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
  const { formatMoney } = useCurrency();
  if (!destination) return null;

  const seasonLabel = destination.bestSeason || destination.season || '';

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D3CDC2] hover:shadow-card-hover">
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
          enableGallery
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/25 to-transparent"
        />

        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[#0F172A] shadow-sm backdrop-blur-md">
          {destination.category || 'Getaway'}
        </span>

        {seasonLabel && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full border border-white/25 bg-[#0F172A]/55 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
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
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to={`/destinations?q=${encodeURIComponent(destination.name)}`}
              className="block truncate font-display text-[15px] font-bold tracking-tight text-[#0F172A] transition-colors group-hover:text-[#0D5C54]"
            >
              {destination.name}
            </Link>
            <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[#57534E]">
              <span className="flex min-w-0 items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0 text-[#57534E]/80" />
                <span className="truncate">{destination.country}</span>
              </span>
              <span aria-hidden="true" className="text-[#D3CDC2]">·</span>
              <a
                href={buildGoogleMapsPlaceUrl(destination.name, destination.latitude, destination.longitude, '', destination.country || '')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#0D5C54] hover:underline"
              >
                Maps <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
          </div>

          {destination.rating != null && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D97706]/20 bg-[#FEF3C7]/70 px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
              <Star className="h-2.5 w-2.5 fill-[#D97706] text-[#D97706]" />
              {Number(destination.rating).toFixed(1)}
            </span>
          )}
        </div>

        {destination.description && (
          <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-snug text-[#57534E]">
            {destination.description}
          </p>
        )}

        {/* Footer */}
        <div className="mt-auto pt-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#E8E4DC]/80 pt-2.5">
            <div className="min-w-0">
              {destination.avgDailyCost != null ? (
                <>
                  <span className="text-[13.5px] font-bold text-[#0F172A]">
                    {formatMoney(destination.avgDailyCost)}
                  </span>
                  <span className="ml-0.5 text-[11px] font-medium text-[#57534E]">/ day</span>
                </>
              ) : (
                <span className="text-[11px] font-medium text-[#57534E]">Flexible budget</span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {onAskAi && (
                <button
                  type="button"
                  onClick={() => onAskAi(destination)}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-2.5 text-[11px] font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54] active:scale-95"
                >
                  <Sparkles className="h-3 w-3 text-[#0D5C54]" />
                  Ask AI
                </button>
              )}
              {onPlanTrip && (
                <button
                  type="button"
                  onClick={() => onPlanTrip(destination)}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0F172A] px-2.5 text-[11px] font-semibold text-white transition hover:bg-[#0D5C54] active:scale-95"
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
