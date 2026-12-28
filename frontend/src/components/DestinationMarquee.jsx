import { useState } from 'react';
import { MapPin, Star } from 'lucide-react';

function MarqueeChip({ dest, onPick }) {
  const [failed, setFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={() => onPick?.(dest)}
      className="group flex shrink-0 items-center gap-3 rounded-2xl border border-[#E8E4DC] bg-white p-2 pr-4 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#0D5C54]/40 hover:shadow-card active:scale-[0.98]"
    >
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#0B3A36]">
        {!failed && dest.imageUrl ? (
          <img
            src={dest.imageUrl}
            alt={dest.name}
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-110"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-white/70">
            <MapPin className="h-4 w-4" />
          </div>
        )}
      </div>

      <div className="min-w-0">
        <p className="truncate text-[13px] font-bold leading-tight text-[#0F172A] group-hover:text-[#0D5C54]">
          {dest.name}
        </p>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#57534E]">
          <span className="truncate">{dest.country}</span>
          {dest.rating != null && (
            <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#B45309]">
              <Star className="h-2.5 w-2.5 fill-[#D97706] text-[#D97706]" />
              {Number(dest.rating).toFixed(1)}
            </span>
          )}
        </div>
      </div>

      {dest.avgDailyCost != null && (
        <span className="ml-1 shrink-0 rounded-full bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-semibold text-[#0D5C54] ring-1 ring-[#E8E4DC]">
          ₹{Math.round(Number(dest.avgDailyCost)).toLocaleString('en-IN')}
        </span>
      )}
    </button>
  );
}

export default function DestinationMarquee({ destinations = [], totalCount = 0, onPick }) {
  if (!destinations.length) return null;

  // Duplicate list once so translate3d(-50%) loops seamlessly
  const loopItems = [...destinations, ...destinations];

  return (
    <section
      aria-label="Live destinations preview"
      className="relative overflow-hidden border-y border-[#E8E4DC]/80 bg-white/60 py-5 backdrop-blur-sm"
    >
      <div className="mx-auto mb-3 flex max-w-[1320px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0D5C54]">
          <span className="relative flex h-2 w-2">
            <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#0D5C54]/50" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0D5C54]" />
          </span>
          Live rotating destinations
        </div>
        <span className="text-[11px] font-medium text-[#57534E]">
          {totalCount || destinations.length} curated places · Hover to pause
        </span>
      </div>

      {/* Soft alabaster edge fades */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 top-10 z-10 w-12 bg-gradient-to-r from-[#FAF9F6] via-[#FAF9F6]/70 to-transparent sm:w-24"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 top-10 z-10 w-12 bg-gradient-to-l from-[#FAF9F6] via-[#FAF9F6]/70 to-transparent sm:w-24"
      />

      <div className="marquee-wrap overflow-hidden">
        <div className="animate-marquee flex w-max gap-3.5 px-4">
          {loopItems.map((dest, idx) => (
            <MarqueeChip key={`${dest.id}-${idx}`} dest={dest} onPick={onPick} />
          ))}
        </div>
      </div>
    </section>
  );
}
