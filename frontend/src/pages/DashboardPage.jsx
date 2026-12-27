import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Heart,
  Sparkles,
  Wallet,
  SlidersHorizontal,
  MessageSquare,
  Camera,
  MapPin,
  BarChart3,
  ArrowRight,
  Pencil,
  Trash2,
  ShieldCheck,
  Compass,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

const planningActions = [
  { to: '/destinations', label: 'Explore Places', desc: 'Browse cities & filter by style', icon: Compass, tone: 'bg-navy-900 text-white' },
  { to: '/itinerary', label: 'Trip Planner', desc: 'Create day-by-day schedules', icon: CalendarDays, tone: 'bg-teal-600 text-white' },
  { to: '/budget', label: 'Budget & Expenses', desc: 'Estimate & log spending', icon: Wallet, tone: 'bg-sky-600 text-white' },
  { to: '/maps-weather', label: 'Maps & Weather', desc: 'Forecasts & distances', icon: MapPin, tone: 'bg-indigo-600 text-white' },
];

const smartActions = [
  { to: '/recommendations', label: 'Smart Picks', desc: 'Top matches for your style', icon: Sparkles, tone: 'bg-amber-500 text-white' },
  { to: '/chatbot', label: 'Ask AI', desc: 'Quick travel answers & tips', icon: MessageSquare, tone: 'bg-navy-700 text-white' },
  { to: '/analytics', label: 'Travel Insights', desc: 'Seasons & price trends', icon: BarChart3, tone: 'bg-emerald-600 text-white' },
  { to: '/image-recognition', label: 'Photo Finder', desc: 'Explore places by photo', icon: Camera, tone: 'bg-slate-700 text-white' },
];

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const role = String(user?.role || '').toUpperCase();
  const isAdmin = role === 'ADMIN' || role === 'ROLE_ADMIN';

  const [trips, setTrips] = useState([]);
  const [savedPlaces, setSavedPlaces] = useState([]);

  useEffect(() => {
    Promise.all([apiClient.get('/trips'), apiClient.get('/saved-destinations')])
      .then(([tRes, sRes]) => {
        setTrips(tRes.data);
        setSavedPlaces(sRes.data);
      })
      .catch(() => {});
  }, []);

  const handleDeleteTrip = async (tripId, title) => {
    if (!window.confirm(`Delete "${title}"?`)) return;
    try {
      await apiClient.delete(`/trips/${tripId}`);
      setTrips((prev) => prev.filter((t) => t.id !== tripId));
    } catch {
      // handled silently in overview
    }
  };

  return (
    <DashboardLayout
      title="Welcome Back"
      subtitle="Everything for planning, budgeting, and managing your trips in one place"
      actions={
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link to="/admin" className="btn-secondary h-9 py-0">
              <ShieldCheck className="h-4 w-4" /> Admin
            </Link>
          )}
          <Link to="/chatbot" className="btn-secondary h-9 py-0">
            <MessageSquare className="h-4 w-4" /> Ask AI
          </Link>
          <Link to="/itinerary" className="btn-primary h-9 py-0">
            Plan Trip <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      }
    >
      {/* Top KPI summary row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        <Link to="/profile" className="card-interactive p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 sm:text-sm">Your Trips</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <CalendarDays className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">{trips.length}</p>
          <p className="mt-1 hidden text-xs text-slate-400 sm:block">Click any trip below to open</p>
        </Link>

        <Link to="/profile" className="card-interactive p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 sm:text-sm">Saved Places</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Heart className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">{savedPlaces.length}</p>
          <p className="mt-1 hidden text-xs text-slate-400 sm:block">Your bookmarked destinations</p>
        </Link>

        <Link to="/preferences" className="card-interactive p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 sm:text-sm">Preferences</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 text-navy-800">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">Edit</p>
          <p className="mt-1 hidden text-xs text-slate-400 sm:block">Budget, season & interests</p>
        </Link>

        <Link to="/budget" className="card-interactive p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 sm:text-sm">Budget Tool</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">Open</p>
          <p className="mt-1 hidden text-xs text-slate-400 sm:block">Estimate & track expenses</p>
        </Link>
      </div>

      {/* Clearly grouped functionalities for effortless scanning */}
      <div className="mt-7 grid gap-6 xl:grid-cols-2">
        <div>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-400">
            Plan & Explore
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {planningActions.map(({ to, label, desc, icon: Icon, tone }) => (
              <Link
                key={to}
                to={to}
                className="card-interactive flex flex-col items-center gap-2 p-4 text-center active:scale-95 sm:items-start sm:p-5 sm:text-left"
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm ${tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-xs font-bold text-navy-900 sm:text-sm">{label}</h3>
                <p className="hidden text-xs text-slate-500 sm:block">{desc}</p>
              </Link>
            ))}
          </div>
        </div>

        <div>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-400">
            Smart Travel Tools
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {smartActions.map(({ to, label, desc, icon: Icon, tone }) => (
              <Link
                key={to}
                to={to}
                className="card-interactive flex flex-col items-center gap-2 p-4 text-center active:scale-95 sm:items-start sm:p-5 sm:text-left"
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm ${tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-xs font-bold text-navy-900 sm:text-sm">{label}</h3>
                <p className="hidden text-xs text-slate-500 sm:block">{desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom 2-column desktop summary: Saved Trips + Saved Places */}
      <div className="mt-7 grid gap-6 lg:grid-cols-12">
        <div className="card lg:col-span-8">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-navy-900">Your Saved Trips</h3>
            <Link to="/profile" className="text-xs font-semibold text-navy-700 hover:underline">
              View all
            </Link>
          </div>
          {trips.length === 0 ? (
            <div className="mt-4 rounded-xl bg-slate-50 p-6 text-center">
              <p className="text-sm font-medium text-navy-900">No trips saved yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Build your first day-by-day schedule in the Trip Planner.
              </p>
              <Link to="/itinerary" className="btn-primary mt-4 h-9 py-0">
                Plan a Trip
              </Link>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {trips.slice(0, 6).map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-2 py-2.5 text-sm transition hover:bg-slate-50"
                >
                  <div onClick={() => navigate(`/trips/${t.id}`)} className="min-w-0 flex-1 cursor-pointer">
                    <p className="truncate font-semibold text-navy-900 hover:text-navy-600">{t.title}</p>
                    <p className="text-xs text-slate-500">
                      {t.startDate} → {t.endDate} · ₹{Number(t.plannedBudget).toLocaleString('en-IN')} · {t.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => navigate(`/trips/${t.id}?edit=1`)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-navy-50 hover:text-navy-900"
                      title="Edit trip"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteTrip(t.id, t.title)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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

        <div className="card lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-navy-900">Saved Places</h3>
            <Link to="/destinations" className="text-xs font-semibold text-navy-700 hover:underline">
              Explore
            </Link>
          </div>
          {savedPlaces.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Tap the heart icon on any destination to save it here.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {savedPlaces.slice(0, 6).map((item) => (
                <li key={item.id}>
                  <Link
                    to={`/destinations?q=${encodeURIComponent(item.destination.name)}`}
                    className="flex items-center justify-between rounded-lg px-2 py-2.5 text-sm transition hover:bg-navy-50"
                  >
                    <span className="font-semibold text-navy-900">{item.destination.name}</span>
                    <span className="text-xs text-slate-500">{item.destination.country}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
