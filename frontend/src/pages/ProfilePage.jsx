import { useEffect, useState } from 'react';
import {
  User,
  History,
  Heart,
  Trash2,
  Loader2,
  CalendarDays,
  Pencil,
  ExternalLink,
  AlertCircle,
  RotateCcw,
  ArrowRight,
  Bookmark,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
import SavedDestinationCard from '../components/SavedDestinationCard';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

export default function ProfilePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [saved, setSaved] = useState([]);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmTripId, setConfirmTripId] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [undoItem, setUndoItem] = useState(null);

  useEffect(() => {
    Promise.all([apiClient.get('/saved-destinations'), apiClient.get('/trips')])
      .then(([savedRes, tripsRes]) => {
        setSaved(Array.isArray(savedRes.data) ? savedRes.data : []);
        setTrips(Array.isArray(tripsRes.data) ? tripsRes.data : []);
      })
      .catch((err) => setError(err.message || 'Unable to load your profile data.'))
      .finally(() => setLoading(false));
  }, []);

  const handleRemoveSaved = async (dest) => {
    if (!dest?.id) return;
    setError('');
    setRemovingId(dest.id);
    const removedEntry = saved.find((item) => item.destination?.id === dest.id);
    try {
      await apiClient.delete(`/saved-destinations/${dest.id}`);
      setSaved((prev) => prev.filter((item) => item.destination?.id !== dest.id));
      if (removedEntry) setUndoItem(removedEntry);
    } catch (err) {
      setError(err.message || 'Could not remove destination.');
    } finally {
      setRemovingId(null);
    }
  };

  const handleUndoRemove = async () => {
    if (!undoItem?.destination?.id) return;
    setError('');
    try {
      const { data } = await apiClient.post(`/saved-destinations/${undoItem.destination.id}`, {});
      setSaved((prev) => [data, ...prev]);
      setUndoItem(null);
    } catch (err) {
      setError(err.message || 'Could not restore destination.');
    }
  };

  const handleDeleteTrip = async (tripId) => {
    setError('');
    try {
      await apiClient.delete(`/trips/${tripId}`);
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
      setConfirmTripId(null);
    } catch (err) {
      setError(err.message || 'Could not delete trip.');
    }
  };

  const roleLabel =
    String(user?.role || '').toUpperCase().includes('ADMIN') ? 'Administrator' : 'Traveler';

  return (
    <DashboardLayout
      title="My Trips & Saved"
      subtitle="Your account summary, bookmarked destinations, and saved itineraries."
    >
      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {undoItem?.destination && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] px-4 py-3 text-sm text-[#0F172A]">
          <span>
            Removed <strong>{undoItem.destination.name}</strong> from your saved places.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUndoRemove}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-[#0D5C54] px-3.5 text-xs font-semibold text-white transition hover:bg-[#09423C]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Undo
            </button>
            <button
              type="button"
              onClick={() => setUndoItem(null)}
              className="rounded-full px-2 py-1 text-xs font-medium text-[#57534E] hover:text-[#0F172A]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Clean Account Card */}
        <aside className="card min-w-0 lg:col-span-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
              <User className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-[#0F172A]">{user?.name || 'Traveler'}</h2>
              <p className="truncate text-xs text-[#57534E] sm:text-sm">{user?.email}</p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#E8E4DC]/80 pt-4">
            <div className="rounded-2xl bg-[#FAF9F6] p-3 text-center">
              <p className="font-editorial text-3xl leading-none text-[#0F172A]">{saved.length}</p>
              <p className="mt-1 text-[11px] font-medium text-[#57534E]">Saved Places</p>
            </div>
            <div className="rounded-2xl bg-[#FAF9F6] p-3 text-center">
              <p className="font-editorial text-3xl leading-none text-[#0F172A]">{trips.length}</p>
              <p className="mt-1 text-[11px] font-medium text-[#57534E]">Planned Trips</p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-[#E8E4DC]/80 pt-3.5 text-sm text-[#57534E]">
            <span>Account Type</span>
            <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-xs font-semibold text-[#0D5C54]">
              {roleLabel}
            </span>
          </div>

          <Link to="/preferences" className="btn-secondary mt-5 w-full text-xs">
            Travel Settings
          </Link>
        </aside>

        {/* Clean Photo-First Saved Destinations Section */}
        <section className="card min-w-0 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E4DC]/80 pb-4">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
                <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />
                Saved Destinations
                <span className="rounded-full bg-[#FAF9F6] px-2.5 py-0.5 text-xs font-semibold text-[#57534E] ring-1 ring-[#E8E4DC]">
                  {saved.length}
                </span>
              </h3>
              <p className="mt-0.5 text-xs text-[#57534E]">
                Quickly ask AI or launch a full day-by-day plan for any bookmarked place.
              </p>
            </div>
            <Link
              to="/destinations"
              className="inline-flex items-center gap-1 rounded-full bg-[#EAF4F2] px-3.5 py-1.5 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3]"
            >
              Explore more <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="overflow-hidden rounded-3xl border border-[#E8E4DC] bg-[#FAF9F6]"
                >
                  <div className="aspect-[4/3] animate-pulse bg-[#E8E4DC]/60" />
                  <div className="space-y-2.5 p-4">
                    <div className="h-4 w-1/2 animate-pulse rounded bg-[#E8E4DC]" />
                    <div className="h-3 w-3/4 animate-pulse rounded bg-[#E8E4DC]/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : saved.length === 0 ? (
            <div className="mt-5 rounded-3xl border border-dashed border-[#D3CDC2] bg-[#FAF9F6] px-6 py-10 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
                <Bookmark className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-bold text-[#0F172A]">No saved destinations yet</p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#57534E]">
                Tap the heart icon on any destination card to save it here for quick planning later.
              </p>
              <Link to="/destinations" className="btn-primary mt-5 h-9 px-5 py-0 text-xs">
                Explore Places <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {saved.map((item) => (
                <SavedDestinationCard
                  key={item.id}
                  destination={item.destination}
                  removing={removingId === item.destination?.id}
                  onRemove={handleRemoveSaved}
                  onAskAi={(d) =>
                    navigate(
                      `/chatbot?dest=${encodeURIComponent(d.name)}&country=${encodeURIComponent(d.country || '')}&category=${encodeURIComponent(d.category || '')}&auto=1`
                    )
                  }
                  onPlanTrip={(d) => {
                    const params = new URLSearchParams({
                      dest: d.name,
                      category: d.category || '',
                      days: String(d.idealDurationDays || 4),
                      cost: String(d.avgDailyCost || 3500),
                      season: d.bestSeason || '',
                      auto: '1',
                    });
                    navigate(`/itinerary?${params.toString()}`);
                  }}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Saved Trips */}
      <div className="card mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC]/80 pb-4">
          <h3 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
            <History className="h-4 w-4 text-[#0D5C54]" /> Saved Trips
            <span className="rounded-full bg-[#FAF9F6] px-2.5 py-0.5 text-xs font-semibold text-[#57534E] ring-1 ring-[#E8E4DC]">
              {trips.length}
            </span>
          </h3>
          <Link to="/itinerary" className="text-xs font-semibold text-[#0D5C54] hover:underline">
            Plan new trip
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center py-8 text-sm text-[#57534E]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0D5C54]" /> Loading trips...
          </div>
        ) : trips.length === 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAF9F6] p-5">
            <p className="text-sm text-[#57534E]">
              No saved trips yet. Build a day-by-day plan and save it here.
            </p>
            <Link to="/itinerary" className="btn-primary h-9 px-4 py-0 text-xs">
              Plan your first trip →
            </Link>
          </div>
        ) : (
          <ul className="mt-2 divide-y divide-[#E8E4DC]/70">
            {trips.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-2 py-3.5 transition hover:bg-[#FAF9F6]"
              >
                <div
                  onClick={() => navigate(`/trips/${t.id}`)}
                  className="min-w-0 flex-1 cursor-pointer"
                >
                  <p className="flex items-center gap-1.5 font-semibold text-[#0F172A] hover:text-[#0D5C54]">
                    <span className="truncate">{t.title}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#57534E]" />
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#57534E]">
                    <CalendarDays className="h-3.5 w-3.5" /> {t.startDate} → {t.endDate} · ₹
                    {Number(t.plannedBudget).toLocaleString('en-IN')} · {t.status} ·{' '}
                    {t.itinerary?.length || 0} stops
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {confirmTripId === t.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDeleteTrip(t.id)}
                        className="rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmTripId(null)}
                        className="rounded-full border border-[#E8E4DC] px-3 py-1 text-xs font-semibold text-[#57534E]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate(`/trips/${t.id}?edit=1`)}
                        className="rounded-full p-2 text-[#57534E] hover:bg-white hover:text-[#0F172A]"
                        title="Edit trip"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmTripId(t.id)}
                        className="rounded-full p-2 text-[#57534E] hover:bg-rose-50 hover:text-rose-600"
                        title="Delete trip"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardLayout>
  );
}
