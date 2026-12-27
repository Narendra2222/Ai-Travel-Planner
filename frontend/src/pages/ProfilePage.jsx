import { useEffect, useState } from 'react';
import { User, History, Heart, Trash2, MapPin, Loader2, CalendarDays, Pencil, ExternalLink } from 'lucide-react';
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

  useEffect(() => {
    Promise.all([apiClient.get('/saved-destinations'), apiClient.get('/trips')])
      .then(([savedRes, tripsRes]) => {
        setSaved(savedRes.data);
        setTrips(tripsRes.data);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleRemoveSaved = async (destId) => {
    try {
      await apiClient.delete(`/saved-destinations/${destId}`);
      setSaved((prev) => prev.filter((item) => item.destination.id !== destId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteTrip = async (tripId, title) => {
    if (!window.confirm(`Delete "${title}"?`)) return;
    try {
      await apiClient.delete(`/trips/${tripId}`);
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <DashboardLayout
      title="My Profile & Trips"
      subtitle="Your account details, saved places, and past or upcoming trips"
    >
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-white">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-navy-900">{user?.name}</h2>
              <p className="text-sm text-slate-500">{user?.email}</p>
            </div>
          </div>
          <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
            <div className="flex justify-between">
              <span>Role</span>
              <span className="font-semibold text-navy-900">{user?.role}</span>
            </div>
            <div className="flex justify-between">
              <span>Saved Places</span>
              <span className="font-semibold text-navy-900">{saved.length}</span>
            </div>
            <div className="flex justify-between">
              <span>Planned Trips</span>
              <span className="font-semibold text-navy-900">{trips.length}</span>
            </div>
          </div>
        </div>

        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
              <Heart className="h-4 w-4 text-rose-500" /> Saved Destinations
            </h3>
            <Link to="/destinations" className="text-xs font-semibold text-navy-700 hover:underline">
              Explore more
            </Link>
          </div>

          {loading ? (
            <div className="flex items-center py-8 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading...
            </div>
          ) : saved.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No saved destinations yet. Tap the heart icon on any place in Destination Explorer.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {saved.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                  <Link
                    to={`/destinations?q=${encodeURIComponent(item.destination.name)}`}
                    className="flex-1 rounded-lg px-2 py-1 transition hover:bg-navy-50"
                  >
                    <p className="font-semibold text-navy-900">{item.destination.name}</p>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3 w-3" /> {item.destination.country} ·{' '}
                      {item.destination.category}
                    </p>
                  </Link>
                  <button
                    onClick={() => handleRemoveSaved(item.destination.id)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Remove saved destination"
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
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <History className="h-4 w-4 text-navy-700" /> Saved Trips (Click any trip to open)
          </h3>
          <Link to="/itinerary" className="text-xs font-semibold text-navy-700 hover:underline">
            Generate new trip
          </Link>
        </div>
        {trips.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No saved trips yet. Generate and save an itinerary to see your trips here.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {trips.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-2 py-3 transition hover:bg-slate-50"
              >
                <div
                  onClick={() => navigate(`/trips/${t.id}`)}
                  className="flex-1 cursor-pointer"
                >
                  <p className="flex items-center gap-1.5 font-semibold text-navy-900 hover:text-navy-600">
                    {t.title}
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-500">
                    <CalendarDays className="h-3.5 w-3.5" /> {t.startDate} → {t.endDate} ·{' '}
                    ₹{Number(t.plannedBudget).toLocaleString('en-IN')} · {t.status} ·{' '}
                    {t.itinerary?.length || 0} activities
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => navigate(`/trips/${t.id}?edit=1`)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-navy-50 hover:text-navy-900"
                    title="Edit trip"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteTrip(t.id, t.title)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete trip"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </DashboardLayout>
  );
}
