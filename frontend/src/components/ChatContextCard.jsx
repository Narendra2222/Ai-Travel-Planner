import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  CloudSun,
  CalendarPlus,
  ExternalLink,
  Hotel,
  Plane,
  Star,
  Navigation,
} from 'lucide-react';
import { isSafeHttpUrl } from '../utils/dateUtils';

/**
 * Rich live-grounded companion card displayed under Ask AI answers:
 * destination photo, live weather, realistic INR estimate, verified places, real hotels, and booking/planner links.
 */
export default function ChatContextCard({ context, onNavigate }) {
  const navigate = useNavigate();
  if (!context?.destination) return null;

  const handlePlan = () => {
    const params = new URLSearchParams({
      dest: context.destination,
      category: context.category || '',
      days: String(context.days || context.ideal_days || 4),
      cost: String(Math.round(context.estimated_daily_cost_inr || 4500)),
      season: context.best_season || '',
      auto: '1',
    });
    onNavigate?.();
    navigate(`/itinerary?${params.toString()}`);
  };

  return (
    <div className="mt-3 space-y-3 rounded-2xl border border-[#E8E4DC] bg-white p-3.5 shadow-card sm:p-4">
      {/* Top summary strip */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
        {context.imageUrl && isSafeHttpUrl(context.imageUrl) && (
          <img
            src={context.imageUrl}
            alt={context.destination}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
            className="h-36 w-full shrink-0 rounded-2xl object-cover sm:h-20 sm:w-28"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-base font-bold text-[#0F172A]">
              {context.destination}
              {context.country && (
                <span className="ml-1.5 text-sm font-normal text-[#57534E]">{context.country}</span>
              )}
            </h4>
            {context.best_season && (
              <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54]">
                Best: {context.best_season}
              </span>
            )}
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#57534E]">
            {context.weather?.summary && (
              <span className="inline-flex items-center gap-1">
                <CloudSun className="h-3.5 w-3.5 text-[#D97706]" />
                {context.weather.summary}
              </span>
            )}
            {context.estimated_total_inr != null && (
              <span className="font-semibold text-[#0F172A]">
                Est. ₹{Number(context.estimated_total_inr).toLocaleString('en-IN')} ({context.days}d ·{' '}
                {context.travelers}p)
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handlePlan}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#0D5C54] px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#09423C] active:scale-95"
        >
          <CalendarPlus className="h-4 w-4" />
          Plan Trip
        </button>
      </div>

      {/* Quick external real links */}
      <div className="flex flex-nowrap gap-2 overflow-x-auto pb-0.5 no-scrollbar sm:flex-wrap sm:overflow-visible">
        {isSafeHttpUrl(context.links?.maps_url) && (
          <a
            href={context.links.maps_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C54]/40 hover:text-[#0D5C54]"
          >
            <MapPin className="h-3.5 w-3.5 text-[#0D5C54]" /> Map
          </a>
        )}
        {isSafeHttpUrl(context.links?.hotels_url) && (
          <a
            href={context.links.hotels_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C54]/40 hover:text-[#0D5C54]"
          >
            <Hotel className="h-3.5 w-3.5 text-[#0D5C54]" /> Hotels <ExternalLink className="h-3 w-3" />
          </a>
        )}
        {isSafeHttpUrl(context.links?.flights_url) && (
          <a
            href={context.links.flights_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#0F172A] hover:border-[#0D5C54]/40 hover:text-[#0D5C54]"
          >
            <Plane className="h-3.5 w-3.5 text-[#0D5C54]" /> Flights <ExternalLink className="h-3 w-3" />
          </a>
        )}
        {isSafeHttpUrl(context.wikiUrl) && (
          <a
            href={context.wikiUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3 text-xs font-semibold text-[#57534E] hover:text-[#0D5C54]"
          >
            Wikipedia <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {/* Real Attractions Horizontal Strip */}
      {context.top_places?.length > 0 && (
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
            Verified Top Places
          </p>
          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {context.top_places.slice(0, 6).map((p, idx) => (
              <div
                key={`${p.name}-${idx}`}
                className="flex w-44 shrink-0 flex-col overflow-hidden rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] sm:w-52"
              >
                {isSafeHttpUrl(p.imageUrl) ? (
                  <img
                    src={p.imageUrl}
                    alt={p.name}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="h-24 w-full object-cover sm:h-28"
                  />
                ) : (
                  <div className="flex h-24 w-full items-center justify-center bg-[#EAF4F2] text-[#0D5C54] sm:h-28">
                    <MapPin className="h-5 w-5" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-2.5 sm:p-3">
                  <p className="line-clamp-1 text-xs font-bold text-[#0F172A]">{p.name}</p>
                  <p className="mt-0.5 text-[11px] text-[#57534E]">
                    {p.distance_km != null ? `${p.distance_km} km · ` : ''}
                    {p.category}
                  </p>
                  <div className="mt-auto flex items-center gap-1.5 pt-2">
                    {isSafeHttpUrl(p.mapsUrl) && (
                      <a
                        href={p.mapsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0D5C54] ring-1 ring-[#D2E7E3]"
                      >
                        <Navigation className="h-2.5 w-2.5" /> Map
                      </a>
                    )}
                    {isSafeHttpUrl(p.wikiUrl) && (
                      <a
                        href={p.wikiUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#57534E] ring-1 ring-[#E8E4DC]"
                      >
                        Wiki
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Real Hotels Compact Row */}
      {context.real_hotels?.length > 0 && (
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
            Real Nearby Stays
          </p>
          <div className="flex flex-wrap gap-2">
            {context.real_hotels.map((h, i) => {
              const href = isSafeHttpUrl(h.website) ? h.website : isSafeHttpUrl(h.mapsUrl) ? h.mapsUrl : '';
              if (!href) return null;
              return (
                <a
                  key={`${h.name}-${i}`}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2]"
                >
                  <Hotel className="h-3.5 w-3.5 shrink-0 text-[#0D5C54]" />
                  <span className="max-w-[180px] truncate">{h.name}</span>
                  {h.stars && (
                    <span className="inline-flex items-center text-[11px] font-semibold text-[#B45309]">
                      <Star className="mr-0.5 h-3 w-3 fill-[#D97706] text-[#D97706]" />
                      {h.stars}
                    </span>
                  )}
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
