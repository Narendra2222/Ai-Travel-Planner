import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  Heart,
  CalendarDays,
  ShieldCheck,
  MapPin,
  ArrowRight,
  Plus,
  Image as ImageIcon,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export default function WorkspaceDrawer({
  open,
  onClose,
  initialTab = 'trips',
  savedDestinations = [],
  catalogCount = 0,
  onToggleSave,
  onPlanDestination,
  onCatalogUpdated,
}) {
  const { isAuthenticated, user } = useAuth();
  const role = String(user?.role || '').toUpperCase();
  const isAdmin = isAuthenticated && (role === 'ADMIN' || role === 'ROLE_ADMIN');

  const [tab, setTab] = useState(initialTab);
  const [trips, setTrips] = useState([]);
  const [loadingTrips, setLoadingTrips] = useState(false);

  const [quickQuery, setQuickQuery] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminMsg, setAdminMsg] = useState('');
  const [adminErr, setAdminErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab === 'admin' && !isAdmin ? 'trips' : initialTab);
    setAdminMsg('');
    setAdminErr('');
  }, [open, initialTab, isAdmin]);

  useEffect(() => {
    if (!open || !isAuthenticated) return;
    setLoadingTrips(true);
    apiClient
      .get('/trips')
      .then(({ data }) => setTrips(Array.isArray(data) ? data : []))
      .catch(() => setTrips([]))
      .finally(() => setLoadingTrips(false));
  }, [open, isAuthenticated]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!quickQuery.trim()) return;
    setAdminBusy(true);
    setAdminMsg('');
    setAdminErr('');
    try {
      const { data: created } = await apiClient.post('/admin/destinations/quick-add', {
        query: quickQuery.trim(),
      });
      setQuickQuery('');
      setAdminMsg(`Added "${created.name}, ${created.country}" to catalog.`);
      onCatalogUpdated?.();
    } catch (err) {
      setAdminErr(err.message || 'Could not add destination.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleFillPhotos = async () => {
    setAdminBusy(true);
    setAdminMsg('');
    setAdminErr('');
    try {
      const { data } = await apiClient.post('/admin/destinations/fill-images', {});
      setAdminMsg(`Photo sync complete (${data?.updated ?? 0} updated).`);
      onCatalogUpdated?.();
    } catch (err) {
      setAdminErr(err.message || 'Could not refresh photos.');
    } finally {
      setAdminBusy(false);
    }
  };

  const tabs = [
    { id: 'trips', label: `Trips (${trips.length})`, icon: CalendarDays },
    { id: 'saved', label: `Saved (${savedDestinations.length})`, icon: Heart },
    ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  return (
    <div
      className="fixed inset-0 z-[75] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Travel workspace"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#E8E4DC] bg-[#FAF9F6] shadow-2xl">
        {/* Header */}
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-[#E8E4DC] bg-white px-5">
          <div>
            <h2 className="font-editorial text-2xl leading-none text-[#0F172A]">Your Workspace</h2>
            <p className="mt-0.5 text-[11px] font-medium text-[#57534E]">
              {isAuthenticated ? user?.name || 'Traveler' : 'Sign in to sync across devices'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace drawer"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#0F172A] transition hover:bg-[#FAF9F6]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="shrink-0 border-b border-[#E8E4DC] bg-white px-5 py-3">
          <div className="flex gap-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-semibold transition ${
                  tab === id
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-[#57534E] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Panel body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {!isAuthenticated ? (
            <div className="rounded-3xl border border-[#E8E4DC] bg-white p-8 text-center">
              <p className="font-editorial text-2xl text-[#0F172A]">Save your journeys</p>
              <p className="mt-2 text-sm text-[#57534E]">
                Sign in to access your bookmarked places, saved itineraries, and expense tracking.
              </p>
              <Link to="/login" onClick={onClose} className="btn-primary mt-5">
                Sign In
              </Link>
            </div>
          ) : tab === 'trips' ? (
            loadingTrips ? (
              <div className="flex items-center justify-center py-14 text-sm text-[#57534E]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0D5C54]" />
                Loading your trips...
              </div>
            ) : trips.length === 0 ? (
              <div className="rounded-3xl border border-[#E8E4DC] bg-white p-8 text-center">
                <CalendarDays className="mx-auto h-8 w-8 text-[#0D5C54]" />
                <p className="mt-3 font-editorial text-2xl text-[#0F172A]">No saved trips yet</p>
                <p className="mt-1.5 text-sm text-[#57534E]">
                  Pick any destination from Explore and save a customized day-by-day plan.
                </p>
                <Link to="/itinerary" onClick={onClose} className="btn-primary mt-5">
                  Start Planning
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {trips.map((t) => (
                  <Link
                    key={t.id}
                    to={`/trips/${t.id}`}
                    onClick={onClose}
                    className="group block rounded-2xl border border-[#E8E4DC] bg-white p-4 transition hover:border-[#0D5C54]/40 hover:shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#0F172A] group-hover:text-[#0D5C54]">
                          {t.destinationName}
                        </p>
                        <p className="mt-0.5 text-xs text-[#57534E]">{t.title}</p>
                      </div>
                      <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#0D5C54]">
                        {t.status}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-[#E8E4DC]/70 pt-2.5 text-xs text-[#57534E]">
                      <span>
                        {t.startDate} → {t.endDate}
                      </span>
                      <span className="font-bold text-[#0F172A]">{formatINR(t.plannedBudget)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )
          ) : tab === 'saved' ? (
            savedDestinations.length === 0 ? (
              <div className="rounded-3xl border border-[#E8E4DC] bg-white p-8 text-center">
                <Heart className="mx-auto h-8 w-8 text-rose-400" />
                <p className="mt-3 font-editorial text-2xl text-[#0F172A]">Wishlist is empty</p>
                <p className="mt-1.5 text-sm text-[#57534E]">
                  Tap the heart icon on any destination card to save it here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {savedDestinations.map((dest) => (
                  <div
                    key={dest.id}
                    className="flex items-center gap-3 rounded-2xl border border-[#E8E4DC] bg-white p-3"
                  >
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-[#0B3A36]">
                      {dest.imageUrl ? (
                        <img
                          src={dest.imageUrl}
                          alt={dest.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white/60">
                          <MapPin className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#0F172A]">{dest.name}</p>
                      <p className="truncate text-xs text-[#57534E]">{dest.country}</p>
                      <p className="mt-1 text-xs font-semibold text-[#0D5C54]">
                        {dest.avgDailyCost != null ? `${formatINR(dest.avgDailyCost)} / day` : 'Flexible'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleSave?.(dest)}
                        aria-label={`Remove ${dest.name}`}
                        className="text-rose-500 transition hover:scale-110"
                      >
                        <Heart className="h-4 w-4 fill-rose-500" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose?.();
                          onPlanDestination?.(dest);
                        }}
                        className="rounded-full bg-[#0F172A] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#0D5C54]"
                      >
                        Plan
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Live Catalog
                </p>
                <p className="mt-1 font-editorial text-3xl text-[#0F172A]">
                  {catalogCount} destinations
                </p>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  Add any real city worldwide with GPS coordinates and photography in one step.
                </p>
              </div>

              <form
                onSubmit={handleQuickAdd}
                className="rounded-2xl border border-[#E8E4DC] bg-white p-4"
              >
                <label className="mb-2 block text-xs font-semibold text-[#0F172A]">
                  Quick Add Destination
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder="e.g., Amalfi Coast, Italy"
                    className="h-10 flex-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-4 text-sm text-[#0F172A] focus:border-[#0D5C54] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={adminBusy || !quickQuery.trim()}
                    className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-[#0D5C54] px-4 text-xs font-semibold text-white transition hover:bg-[#09423C] disabled:opacity-50"
                  >
                    {adminBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                    Add
                  </button>
                </div>
              </form>

              <button
                type="button"
                disabled={adminBusy}
                onClick={handleFillPhotos}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#E8E4DC] bg-white px-4 py-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] disabled:opacity-50"
              >
                <ImageIcon className="h-4 w-4 text-[#0D5C54]" />
                Fill Missing Destination Photos
              </button>

              {adminMsg && (
                <div className="flex items-center gap-2 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] px-4 py-2.5 text-xs font-medium text-[#0D5C54]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{adminMsg}</span>
                </div>
              )}
              {adminErr && (
                <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{adminErr}</span>
                </div>
              )}

              <Link
                to="/admin"
                onClick={onClose}
                className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0F172A] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#0D5C54]"
              >
                Open Full Admin Panel <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Footer */}
        {isAuthenticated && (
          <div className="shrink-0 border-t border-[#E8E4DC] bg-white px-5 py-3.5">
            <Link
              to="/dashboard"
              onClick={onClose}
              className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E8E4DC] py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2]"
            >
              Go to Full Dashboard <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
