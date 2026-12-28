import { useEffect, useState } from 'react';
import { MapPin, Star, Heart, Sparkles, CalendarPlus } from 'lucide-react';

function isValidImageUrl(url) {
  return typeof url === 'string' && /^https?:\/\/.+/i.test(url.trim()) && !/skirmish/i.test(url);
}

export default function DestinationCard({
  destination,
  onSelect,
  onAskAi,
  onPlanTrip,
  isSaved = false,
  className = '',
  style,
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [destination?.imageUrl]);

  const hasValidImage = !imgError && isValidImageUrl(destination?.imageUrl);

  const budgetLabel =
    destination.avgBudgetLabel ||
    (destination.avgDailyCost != null
      ? `₹${Number(destination.avgDailyCost).toLocaleString('en-IN')}`
      : '—');
  const seasonLabel = destination.bestSeason || destination.season || 'Year-round';

  return (
    <article
      style={style}
      className={`group flex flex-col overflow-hidden rounded-3xl border border-[#E8E4DC] bg-white shadow-card transition-all duration-300 hover:-translate-y-1.5 hover:border-[#D3CDC2] hover:shadow-card-hover ${className}`}
    >
      {/* Photo-first aspect-[4/3] header */}
      <div
        onClick={() => onPlanTrip?.(destination)}
        className={`relative aspect-[4/3] w-full overflow-hidden bg-[#0B3A36] ${
          onPlanTrip ? 'cursor-pointer' : ''
        }`}
      >
        {hasValidImage ? (
          <img
            src={destination.imageUrl}
            alt={`${destination.name}${destination.country ? `, ${destination.country}` : ''}`}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0D5C54] to-[#0B3A36] text-white/80">
            <MapPin className="h-9 w-9" />
            <span className="font-editorial text-2xl text-white/90">{destination.name}</span>
          </div>
        )}

        {/* Subtle bottom gradient for badge readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0F172A]/65 via-[#0F172A]/20 to-transparent"
        />

        {/* Frosted top-left category pill */}
        <span className="absolute left-3.5 top-3.5 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#0F172A] shadow-sm backdrop-blur-md">
          {destination.category || 'Getaway'}
        </span>

        {/* Frosted top-right heart toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.(destination);
          }}
          className={`absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/85 shadow-sm backdrop-blur-md transition hover:bg-white active:scale-90 ${
            isSaved ? 'text-rose-500' : 'text-[#0F172A] hover:text-rose-500'
          }`}
          aria-label={isSaved ? `Remove ${destination.name} from saved` : `Save ${destination.name}`}
        >
          <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500' : ''}`} />
        </button>

        {/* Bottom-left season badge */}
        <span className="absolute bottom-3.5 left-3.5 rounded-full border border-white/25 bg-[#0F172A]/45 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
          {seasonLabel}
        </span>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-5">
        <div
          onClick={() => onPlanTrip?.(destination)}
          className={`flex items-start justify-between gap-2 ${onPlanTrip ? 'cursor-pointer' : ''}`}
        >
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-bold tracking-tight text-[#0F172A] transition-colors group-hover:text-[#0D5C54]">
              {destination.name}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-[#57534E]">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#57534E]/80" />
              <span className="truncate">{destination.country}</span>
            </p>
          </div>

          {destination.rating != null && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D97706]/20 bg-[#FEF3C7]/60 px-2.5 py-0.5 text-xs font-semibold text-[#B45309]">
              <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
              {Number(destination.rating).toFixed(1)}
            </span>
          )}
        </div>

        <p className="mt-3 line-clamp-2 flex-1 text-[13.5px] leading-relaxed text-[#57534E]">
          {destination.description}
        </p>

        {/* Clean footer */}
        <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#E8E4DC]/80 pt-4">
          <div className="min-w-0">
            <span className="text-[15px] font-bold text-[#0F172A]">{budgetLabel}</span>
            {!destination.avgBudgetLabel && destination.avgDailyCost != null && (
              <span className="ml-1 text-xs font-medium text-[#57534E]">/ day</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onAskAi && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAskAi(destination);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54] active:scale-95"
              >
                <Sparkles className="h-3 w-3 text-[#0D5C54]" />
                Ask AI
              </button>
            )}
            {onPlanTrip && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlanTrip(destination);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0D5C54] active:scale-95"
              >
                <CalendarPlus className="h-3 w-3" />
                Plan
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
