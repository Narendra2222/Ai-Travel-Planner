import { useState } from 'react';
import { MapPin, Star, Heart, Sparkles, CalendarPlus } from 'lucide-react';

export default function DestinationCard({
  destination,
  onSelect,
  onAskAi,
  onPlanTrip,
  isSaved = false,
}) {
  const [imgError, setImgError] = useState(false);

  const budgetLabel =
    destination.avgBudgetLabel ||
    (destination.avgDailyCost != null
      ? `₹${Number(destination.avgDailyCost).toLocaleString('en-IN')} / day`
      : '—');
  const seasonLabel = destination.bestSeason || destination.season || 'All Season';

  return (
    <article className="card-interactive group overflow-hidden p-0 flex flex-col">
      {/* Clicking the image opens the Trip Planner for this place */}
      <div
        onClick={() => onPlanTrip?.(destination)}
        className={`relative h-48 overflow-hidden bg-gradient-to-br from-navy-800 to-navy-600 ${
          onPlanTrip ? 'cursor-pointer' : ''
        }`}
      >
        {!imgError && destination.imageUrl ? (
          <img
            src={destination.imageUrl}
            alt={destination.name}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-white/80">
            <MapPin className="h-10 w-10" />
          </div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-navy-900 shadow-sm">
          {destination.category}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.(destination);
          }}
          className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-sm transition hover:bg-white active:scale-90 ${
            isSaved ? 'text-rose-500' : 'text-navy-900 hover:text-rose-500'
          }`}
          aria-label={isSaved ? `Remove ${destination.name} from saved` : `Save ${destination.name}`}
        >
          <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500' : ''}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div
          onClick={() => onPlanTrip?.(destination)}
          className={`flex items-start justify-between gap-2 ${onPlanTrip ? 'cursor-pointer' : ''}`}
        >
          <div>
            <h3 className="text-lg font-bold text-navy-900 group-hover:text-navy-600 transition-colors">
              {destination.name}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5" />
              {destination.country}
            </p>
          </div>
          {destination.rating && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {destination.rating}
            </span>
          )}
        </div>

        <p className="mt-3 flex-1 text-sm text-slate-600 line-clamp-2">{destination.description}</p>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
          <div>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {seasonLabel}
            </span>
            <span className="text-sm font-bold text-navy-900">{budgetLabel}</span>
          </div>

          <div className="flex items-center gap-1.5">
            {onAskAi && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAskAi(destination);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 transition hover:bg-navy-50 active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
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
                className="inline-flex items-center gap-1 rounded-xl bg-navy-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-800 active:scale-95"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Plan
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
