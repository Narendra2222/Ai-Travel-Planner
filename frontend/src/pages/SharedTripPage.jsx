import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Compass, CalendarDays, Users, MapPin, Printer, AlertCircle, Loader2, Route } from 'lucide-react';
import apiClient from '../api/apiClient';
import { useCurrency } from '../context/CurrencyContext';
import PlaceImage from '../components/PlaceImage';

export default function SharedTripPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { formatMoney } = useCurrency();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setError('This share link is missing its token.');
      setLoading(false);
      return;
    }
    setLoading(true);
    apiClient
      .get('/trips/shared', { params: { token } })
      .then(({ data }) => setTrip(data))
      .catch((err) => setError(err.message || 'This shared trip link is invalid or expired.'))
      .finally(() => setLoading(false));
  }, [token]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const item of trip?.itinerary || []) {
      const d = item.dayNumber || 1;
      if (!map.has(d)) map.set(d, []);
      map.get(d).push(item);
    }
    return [...map.entries()].sort(([a], [b]) => a - b);
  }, [trip]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#0F172A]">
      <header className="border-b border-[#E8E4DC] bg-white/90 px-4 py-3 print:hidden">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2 font-bold text-[#0F172A]">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0D5C54] text-white">
              <Compass className="h-4 w-4" />
            </span>
            <span>
              Travel<span className="font-editorial text-xl font-normal italic text-[#0D5C54]">AI</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            {trip && (
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary h-9 px-3 text-xs"
              >
                <Printer className="h-3.5 w-3.5" /> Print / PDF
              </button>
            )}
            <Link to="/itinerary" className="btn-primary h-9 px-3.5 text-xs">
              Plan Your Own
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-sm text-[#57534E]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#0D5C54]" /> Loading shared itinerary...
          </div>
        ) : error ? (
          <div className="card mx-auto max-w-md text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
            <h1 className="mt-3 font-display text-lg font-bold text-[#0F172A]">Link unavailable</h1>
            <p className="mt-1 text-sm text-[#57534E]">{error}</p>
            <Link to="/" className="btn-primary mt-5">Explore TravelAI</Link>
          </div>
        ) : (
          <div className="space-y-4">
            <section className="relative overflow-hidden rounded-2xl border border-[#0B3A36]/15 bg-[#0B3A36] text-white shadow-editorial">
              <div className="relative min-h-[210px]">
                <div className="pointer-events-none absolute inset-0">
                  <PlaceImage
                    name={trip.destinationName}
                    country={trip.country}
                    aspectClass="h-full w-full"
                    compact
                  />
                </div>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#0F172A]/50 to-[#0F172A]/25" />
                <div className="relative z-10 flex min-h-[210px] flex-col justify-end p-5">
                  <span className="mb-2 inline-flex w-fit items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md">
                    Shared Itinerary (Read-Only)
                  </span>
                  <h1 className="font-editorial text-3xl leading-tight sm:text-4xl">{trip.title}</h1>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-white/90">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {trip.destinationName}, {trip.country}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" /> {trip.startDate} → {trip.endDate}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {trip.numTravelers} traveler{trip.numTravelers > 1 ? 's' : ''}
                    </span>
                    <span className="font-semibold text-[#FEF3C7]">
                      Est. {formatMoney(trip.plannedBudget)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {byDay.map(([day, stops]) => (
              <section key={day} className="card space-y-2.5">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F172A]">
                  <span className="rounded-full bg-[#0D5C54] px-2.5 py-0.5 text-xs font-bold text-white">
                    Day {day}
                  </span>
                  <span className="text-xs font-medium text-[#57534E]">
                    {stops.length} stop{stops.length === 1 ? '' : 's'}
                  </span>
                </h2>
                <ul className="space-y-2">
                  {stops.map((s) => (
                    <li key={s.id} className="rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0D5C54]">
                            {s.timeSlot}
                          </span>
                          <p className="text-sm font-bold text-[#0F172A]">{s.activityTitle}</p>
                          {s.locationName && (
                            <p className="flex items-center gap-1 text-xs text-[#57534E]">
                              <Route className="h-3 w-3" /> {s.locationName}
                            </p>
                          )}
                          {s.activityDescription && (
                            <p className="mt-1 text-xs text-[#57534E]">{s.activityDescription}</p>
                          )}
                        </div>
                        {Number(s.estimatedCost) > 0 && (
                          <span className="shrink-0 text-xs font-bold text-[#0F172A]">
                            {formatMoney(s.estimatedCost)}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
