import { useEffect, useState } from 'react';
import {
  User,
  History,
  Heart,
  Trash2,
  MapPin,
  Loader2,
  CalendarDays,
  Pencil,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import DashboardLayout from '../components/DashboardLayout';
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

  useEffect(() => {
    Promise.all([apiClient.get('/saved-destinations'), apiClient.get('/trips')])
      .then(([savedRes, tripsRes]) => {
        setSaved(Array.isArray(savedRes.data) ? savedRes.data : []);
        setTrips(Array.isArray(tripsRes.data) ? tripsRes.data : []);
      })
      .catch((err) => setError(err.message || 'Unable to load your profile data.'))
      .finally(() => setLoading(false));
  }, []);

  const handleRemoveSaved = async (destId) => {
    setError('');
    try {
      await apiClient.delete(`/saved-destinations/${destId}`);
      setSaved((prev) => prev.filter((item) => item.destination.id !== destId));
    } catch (err) {
      setError(err.message || 'Could not remove destination.');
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
      subtitle="Your account details, bookmarked places, and saved itineraries."
    >
      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white">
              <User className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-[#0F172A]">{user?.name || 'Traveler'}</h2>
              <p className="truncate text-sm text-[#57534E]">{user?.email}</p>
            </div>
          </div>
          <div className="mt-5 space-y-2.5 border-t border-[#E8E4DC]/80 pt-4 text-sm text-[#57534E]">
            <div className="flex justify-between">
              <span>Account Type</span>
              <span className="font-semibold text-[#0F172A]">{roleLabel}</span>
            </div>
            <div className="flex justify-between">
              <span>Saved Places</span>
              <span className="font-semibold text-[#0F172A]">{saved.length}</span>
            </div>
            <div className="flex justify-between">
              <span>Planned Trips</span>
              <span className="font-semibold text-[#0F172A]">{trips.length}</span>
            </div>
          </div>
          <Link to="/preferences" className="btn-secondary mt-5 w-full text-xs">
            Travel Settings
          </Link>
        </div>

        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <Heart className="h-4 w-4 text-rose-500" /> Saved Destinations
            </h3>
            <Link to="/destinations" className="text-xs font-semibold text-[#0D5C54] hover:underline">
              Explore more
            </Link>
          </div>

          {loading ? (
            <div className="flex items-center py-10 text-sm text-[#57534E]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0D5C54]" /> Loading saved places...
            </div>
          ) : saved.length === 0 ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAF9F6] p-5">
              <p className="text-sm text-[#57534E]">
                No saved destinations yet. Tap the heart icon on any place to bookmark it.
              </p>
              <Link to="/destinations" className="btn-primary h-9 px-4 py-0 text-xs">
                Explore Places →
              </Link>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#E8E4DC]/70">
              {saved.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                  <Link
                    to={`/destinations?q=${encodeURIComponent(item.destination.name)}`}
                    className="flex-1 rounded-xl px-2 py-1 transition hover:bg-[#FAF9F6]"
                  >
                    <p className="font-semibold text-[#0F172A]">{item.destination.name}</p>
                    <p className="flex items-center gap-1 text-xs text-[#57534E]">
                      <MapPin className="h-3 w-3" /> {item.destination.country} ·{' '}
                      {item.destination.category}
                    </p>
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleRemoveSaved(item.destination.id)}
                    className="rounded-full p-2 text-[#57534E] hover:bg-rose-50 hover:text-rose-600"
                    title="Remove saved destination"
                    aria-label={`Remove ${item.destination.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mt-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
            <History className="h-4 w-4 text-[#0D5C54]" /> Saved Trips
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
          <ul className="mt-4 divide-y divide-[#E8E4DC]/70">
            {trips.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-2 py-3 transition hover:bg-[#FAF9F6]"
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
