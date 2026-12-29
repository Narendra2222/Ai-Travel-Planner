import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Users,
  Wallet,
  CloudSun,
  Pencil,
  Trash2,
  Save,
  X,
  Plus,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Sunrise,
  Sun,
  Sunset,
  Utensils,
  Car,
  BedDouble,
  Ticket,
  ShoppingBag,
  TrendingUp,
  Compass,
  StickyNote,
  RefreshCw,
  Share2,
  Printer,
  ArrowUp,
  ArrowDown,
  CloudRain,
  Shuffle,
  Clock,
  Navigation,
  ArrowRight,
  Map as MapIcon,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import DayRouteMap from '../components/DayRouteMap';
import PlaceImage from '../components/PlaceImage';
import TripToolsPanel from '../components/TripToolsPanel';
import {
  TRIP_STATUS_STYLES,
  getTransportMeta,
  formatTripDate,
  getTripDurationDays,
  getTripCountdownLabel,
} from '../components/SavedTripCard';
import { isValidCoord, toLocalISO } from '../utils/dateUtils';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsPlaceUrl,
  fetchRoadRoute,
  formatDistance,
  formatDuration,
  getRouteSourceLabel,
} from '../utils/mapUtils';
import { useCurrency } from '../context/CurrencyContext';
import apiClient from '../api/apiClient';

const EXPENSE_META = {
  Food: { Icon: Utensils, pill: 'bg-amber-50 text-amber-800 border-amber-200/70' },
  Transport: { Icon: Car, pill: 'bg-sky-50 text-sky-800 border-sky-200/70' },
  Accommodation: { Icon: BedDouble, pill: 'bg-[#EAF4F2] text-[#0D5C54] border-[#D2E7E3]' },
  Activities: { Icon: Ticket, pill: 'bg-violet-50 text-violet-800 border-violet-200/70' },
  Shopping: { Icon: ShoppingBag, pill: 'bg-rose-50 text-rose-800 border-rose-200/70' },
};

function getTimeSlotMeta(slot) {
  const s = String(slot || '').toLowerCase();
  if (s.includes('morn') || s.includes('breakfast') || s.includes('early')) {
    return {
      Icon: Sunrise,
      cls: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
    };
  }
  if (s.includes('even') || s.includes('night') || s.includes('dinner') || s.includes('sunset')) {
    return {
      Icon: Sunset,
      cls: 'bg-[#F4F2ED] text-[#0F172A] border-[#E8E4DC]',
    };
  }
  return {
    Icon: Sun,
    cls: 'bg-[#EAF4F2] text-[#0D5C54] border-[#D2E7E3]',
  };
}

function cleanWeatherText(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .split(/[,·]/)
    .map((s) => s.trim())
    .filter((s) => s && !/\b(none|null|undefined|nan)\b/i.test(s))
    .join(' · ');
}

function TripDetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-64 rounded-2xl bg-[#E8E4DC]/70 sm:h-80" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-[#E8E4DC]/60" />
        ))}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="h-72 rounded-2xl bg-[#E8E4DC]/60" />
        <div className="h-72 rounded-2xl bg-[#E8E4DC]/60" />
      </div>
    </div>
  );
}

export default function TripDetailPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { formatMoney: formatTripINR } = useCurrency();

  const [trip, setTrip] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeDay, setActiveDay] = useState('all');

  // Trip Edit Mode
  const [editing, setEditing] = useState(searchParams.get('edit') === '1');
  const [confirmDeleteTrip, setConfirmDeleteTrip] = useState(false);
  const [confirmDeleteExpId, setConfirmDeleteExpId] = useState(null);
  const [tripForm, setTripForm] = useState(null);
  const [savingTrip, setSavingTrip] = useState(false);

  // Expense Add / Edit Mode
  const [expForm, setExpForm] = useState({
    category: 'Food',
    description: '',
    amount: '',
    expenseDate: toLocalISO(),
    paymentMethod: 'UPI',
  });
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [savingExpense, setSavingExpense] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setSuccess('');
    setActiveDay('all');
    setEditing(searchParams.get('edit') === '1');
    setEditingExpenseId(null);
    setConfirmDeleteTrip(false);
    setConfirmDeleteExpId(null);
    Promise.all([
      apiClient.get(`/trips/${tripId}`),
      apiClient.get(`/trips/${tripId}/expenses`),
      apiClient.get('/destinations').catch(() => ({ data: [] })),
    ])
      .then(([tRes, eRes, dRes]) => {
        if (!active) return;
        setTrip(tRes.data);
        setTripForm({
          title: tRes.data.title,
          startingLocation: tRes.data.startingLocation,
          startDate: tRes.data.startDate,
          endDate: tRes.data.endDate,
          numTravelers: tRes.data.numTravelers,
          plannedBudget: Number(tRes.data.plannedBudget),
          transportMode: tRes.data.transportMode || 'FLIGHT',
          status: tRes.data.status || 'PLANNED',
          notes: tRes.data.notes || '',
        });
        setExpenses(Array.isArray(eRes.data) ? eRes.data : []);
        setCatalog(Array.isArray(dRes.data) ? dRes.data : []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  const [sharing, setSharing] = useState(false);
  const [rainChance, setRainChance] = useState(null);
  const [showAddStop, setShowAddStop] = useState(false);
  const [stopForm, setStopForm] = useState({
    dayNumber: 1,
    timeSlot: 'Morning',
    activityTitle: '',
    locationName: '',
    activityDescription: '',
    estimatedCost: '',
  });
  const [savingStop, setSavingStop] = useState(false);
  const [editingStopId, setEditingStopId] = useState(null);
  const [busyStopId, setBusyStopId] = useState(null);
  const [originRoute, setOriginRoute] = useState(null);
  const [showOriginMap, setShowOriginMap] = useState(false);
  const [dayRoutes, setDayRoutes] = useState({});
  const [dayResolvedStops, setDayResolvedStops] = useState({});
  const [selectedStopByDay, setSelectedStopByDay] = useState({});
  const [selectedLegByDay, setSelectedLegByDay] = useState({});

  useEffect(() => {
    if (!trip?.startingLocation || !trip?.destinationName) {
      setOriginRoute(null);
      return;
    }
    if (trip.startingLocation.trim().toLowerCase() === trip.destinationName.trim().toLowerCase()) {
      setOriginRoute(null);
      return;
    }
    let active = true;
    fetchRoadRoute({
      city: trip.destinationName,
      country: trip.country || '',
      originCity: trip.startingLocation,
      stops: [],
      mode: 'drive',
    })
      .then((res) => {
        if (active && res?.origin_route) setOriginRoute(res.origin_route);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [trip?.id, trip?.startingLocation, trip?.destinationName, trip?.country]);

  useEffect(() => {
    const lat = Number(trip?.latitude);
    const lon = Number(trip?.longitude);
    if (!trip || !isValidCoord(lat, lon)) return;
    let active = true;
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=precipitation_probability_max&forecast_days=5&timezone=auto`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !Array.isArray(d?.daily?.precipitation_probability_max)) return;
        const maxProb = Math.max(...d.daily.precipitation_probability_max.filter((v) => typeof v === 'number'), 0);
        setRainChance(maxProb);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [trip?.id, trip?.latitude, trip?.longitude]);

  const hasRainRisk = rainChance != null && rainChance >= 50;
  const countdownLabel = trip ? getTripCountdownLabel(trip.startDate, trip.endDate, trip.status) : null;

  const handleShareTrip = async () => {
    setSharing(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await apiClient.get(`/trips/${tripId}/share`);
      const shareUrl = `${window.location.origin}${data.sharePath}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        setSuccess(`Shareable read-only link copied! Valid for ${data.expiresInDays || 30} days.`);
      } catch {
        setSuccess(`Shareable link ready: ${shareUrl}`);
      }
    } catch (err) {
      setError(err.message || 'Could not generate share link.');
    } finally {
      setSharing(false);
    }
  };

  const handleAddOrUpdateStop = async (e) => {
    e.preventDefault();
    if (!stopForm.activityTitle.trim()) return;
    setSavingStop(true);
    setError('');
    setSuccess('');
    const payload = {
      dayNumber: Math.max(1, Number(stopForm.dayNumber) || 1),
      timeSlot: stopForm.timeSlot,
      activityTitle: stopForm.activityTitle.trim(),
      locationName: stopForm.locationName.trim() || null,
      activityDescription: stopForm.activityDescription.trim() || null,
      estimatedCost: Number(stopForm.estimatedCost) || 0,
    };
    try {
      if (editingStopId) {
        const { data } = await apiClient.put(`/trips/${tripId}/itinerary/${editingStopId}`, payload);
        setTrip((prev) => ({
          ...prev,
          itinerary: (prev.itinerary || []).map((i) => (i.id === editingStopId ? data : i)),
        }));
        setSuccess('Stop updated.');
      } else {
        const { data } = await apiClient.post(`/trips/${tripId}/itinerary`, payload);
        setTrip((prev) => ({
          ...prev,
          itinerary: [...(prev.itinerary || []), data],
        }));
        setSuccess('New stop added to itinerary.');
      }
      setStopForm({ dayNumber: 1, timeSlot: 'Morning', activityTitle: '', locationName: '', activityDescription: '', estimatedCost: '' });
      setEditingStopId(null);
      setShowAddStop(false);
    } catch (err) {
      setError(err.message || 'Could not save itinerary stop.');
    } finally {
      setSavingStop(false);
    }
  };

  const handleDeleteStop = async (itemId) => {
    setBusyStopId(itemId);
    setError('');
    try {
      await apiClient.delete(`/trips/${tripId}/itinerary/${itemId}`);
      setTrip((prev) => ({
        ...prev,
        itinerary: (prev.itinerary || []).filter((i) => i.id !== itemId),
      }));
      setSuccess('Stop removed.');
    } catch (err) {
      setError(err.message || 'Could not delete stop.');
    } finally {
      setBusyStopId(null);
    }
  };

  const handleMoveStop = async (day, items, idx, dir) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= items.length) return;
    const nextOrder = [...items];
    const [moved] = nextOrder.splice(idx, 1);
    nextOrder.splice(swapIdx, 0, moved);
    setBusyStopId(moved.id);
    try {
      const { data } = await apiClient.put(`/trips/${tripId}/itinerary/reorder`, {
        dayNumber: day,
        orderedItemIds: nextOrder.map((x) => x.id),
      });
      setTrip((prev) => ({ ...prev, itinerary: data }));
    } catch (err) {
      setError(err.message || 'Could not reorder stops.');
    } finally {
      setBusyStopId(null);
    }
  };

  const handleOptimizeDay = async (day, items) => {
    const slotRank = (slot) => {
      const s = String(slot || '').toLowerCase();
      if (s.includes('morn') || s.includes('early') || s.includes('breakfast')) return 0;
      if (s.includes('noon') || s.includes('after') || s.includes('lunch')) return 1;
      if (s.includes('even') || s.includes('sunset') || s.includes('night') || s.includes('dinner')) return 2;
      return 1;
    };
    const sorted = [...items].sort((a, b) => slotRank(a.timeSlot) - slotRank(b.timeSlot));
    try {
      const { data } = await apiClient.put(`/trips/${tripId}/itinerary/reorder`, {
        dayNumber: day,
        orderedItemIds: sorted.map((x) => x.id),
      });
      setTrip((prev) => ({ ...prev, itinerary: data }));
      setSuccess(`Day ${day} ordered logically (Morning → Afternoon → Evening).`);
    } catch (err) {
      setError(err.message || 'Could not optimize day order.');
    }
  };

  const handleWeatherSwap = async (item) => {
    setBusyStopId(item.id);
    setError('');
    try {
      const { data } = await apiClient.put(`/trips/${tripId}/itinerary/${item.id}`, {
        dayNumber: item.dayNumber,
        timeSlot: item.timeSlot,
        activityTitle: `Indoor alternative: Museum / Local Café in ${trip.destinationName}`,
        locationName: `${trip.destinationName} City Center`,
        activityDescription: `Swapped automatically due to ${rainChance}% rain chance — explore local art museums, heritage interiors, or covered food markets.`,
        estimatedCost: Number(item.estimatedCost) || 0,
      });
      setTrip((prev) => ({
        ...prev,
        itinerary: (prev.itinerary || []).map((i) => (i.id === item.id ? data : i)),
      }));
      setSuccess(`Swapped "${item.activityTitle}" for a rain-safe indoor option.`);
    } catch (err) {
      setError(err.message || 'Could not swap stop.');
    } finally {
      setBusyStopId(null);
    }
  };

  const handleUpdateTrip = async (e) => {
    e.preventDefault();
    setSavingTrip(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await apiClient.put(`/trips/${tripId}`, {
        ...tripForm,
        numTravelers: Number(tripForm.numTravelers),
        plannedBudget: Number(tripForm.plannedBudget),
      });
      setTrip(data);
      setEditing(false);
      setSuccess('Trip details updated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingTrip(false);
    }
  };

  const handleDeleteTrip = async () => {
    try {
      await apiClient.delete(`/trips/${tripId}`);
      navigate('/profile');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmitExpense = async (e) => {
    e.preventDefault();
    if (!expForm.description.trim() || !expForm.amount) return;
    setSavingExpense(true);
    setError('');
    setSuccess('');
    const payload = {
      category: expForm.category,
      description: expForm.description.trim(),
      amount: Number(expForm.amount),
      currency: 'INR',
      expenseDate: expForm.expenseDate,
      paymentMethod: expForm.paymentMethod,
    };
    try {
      if (editingExpenseId) {
        const { data } = await apiClient.put(
          `/trips/${tripId}/expenses/${editingExpenseId}`,
          payload
        );
        setExpenses((prev) => prev.map((x) => (x.id === editingExpenseId ? data : x)));
        setEditingExpenseId(null);
        setSuccess('Expense updated.');
      } else {
        const { data } = await apiClient.post(`/trips/${tripId}/expenses`, payload);
        setExpenses((prev) => [data, ...prev]);
        setSuccess('Expense added to this trip.');
      }
      setExpForm({
        category: 'Food',
        description: '',
        amount: '',
        expenseDate: toLocalISO(),
        paymentMethod: 'UPI',
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingExpense(false);
    }
  };

  const startEditExpense = (x) => {
    setEditingExpenseId(x.id);
    setExpForm({
      category: x.category,
      description: x.description,
      amount: String(x.amount),
      expenseDate: x.expenseDate,
      paymentMethod: x.paymentMethod || 'UPI',
    });
  };

  const handleDeleteExpense = async (id) => {
    try {
      await apiClient.delete(`/trips/${tripId}/expenses/${id}`);
      setExpenses((prev) => prev.filter((x) => x.id !== id));
      if (editingExpenseId === id) {
        setEditingExpenseId(null);
        setExpForm({ category: 'Food', description: '', amount: '', expenseDate: toLocalISO(), paymentMethod: 'UPI' });
      }
      setSuccess('Expense removed.');
    } catch (err) {
      setError(err.message);
    }
  };

  const heroImageUrl = useMemo(() => {
    if (!trip || !catalog.length) return '';
    const match =
      catalog.find((d) => d.id === trip.destinationId) ||
      catalog.find((d) => d.name?.toLowerCase() === (trip.destinationName || '').toLowerCase());
    return match?.imageUrl || '';
  }, [trip, catalog]);

  // Group itinerary items by day sorted ascending
  const dayEntries = useMemo(() => {
    const grouped = (trip?.itinerary || []).reduce((acc, item) => {
      const k = Number(item.dayNumber) || 1;
      acc[k] = acc[k] || [];
      acc[k].push(item);
      return acc;
    }, {});
    return Object.entries(grouped)
      .map(([day, items]) => [Number(day), items])
      .sort(([a], [b]) => a - b);
  }, [trip?.itinerary]);

  const visibleDays = useMemo(
    () =>
      activeDay === 'all' ? dayEntries : dayEntries.filter(([d]) => d === Number(activeDay)),
    [activeDay, dayEntries]
  );

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, x) => sum + (Number(x.amount) || 0), 0),
    [expenses]
  );
  const plannedBudget = Number(trip?.plannedBudget) || 0;
  const remaining = plannedBudget - totalExpenses;
  const spentPct =
    plannedBudget > 0 ? Math.min(100, Math.round((totalExpenses / plannedBudget) * 100)) : 0;
  const perPerson =
    trip?.numTravelers > 0 ? Math.round(plannedBudget / Number(trip.numTravelers)) : plannedBudget;

  const expenseCategories = useMemo(() => {
    const map = new Map();
    expenses.forEach((e) => {
      const cat = e.category || 'Other';
      map.set(cat, (map.get(cat) || 0) + (Number(e.amount) || 0));
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const statusKey = String(trip?.status || 'PLANNED').toUpperCase();
  const statusStyle = TRIP_STATUS_STYLES[statusKey] || TRIP_STATUS_STYLES.PLANNED;
  const { label: transportLabel, Icon: TransportIcon } = getTransportMeta(trip?.transportMode);
  const tripDays = getTripDurationDays(trip?.startDate, trip?.endDate, trip?.itinerary);
  const weatherClean = cleanWeatherText(trip?.weatherSummary);

  const handleOpenInPlanner = () => {
    if (!trip) return;
    const params = new URLSearchParams({
      dest: trip.destinationName || '',
      days: String(tripDays || 4),
      auto: '0',
    });
    navigate(`/itinerary?${params.toString()}`);
  };

  return (
    <DashboardLayout>
      {error && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError('')}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {success && (
        <div className="mb-5 flex items-center justify-between gap-2 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] px-4 py-3 text-sm font-medium text-[#0D5C54]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {success}
          </span>
          <button
            type="button"
            onClick={() => setSuccess('')}
            className="text-xs font-semibold hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <TripDetailSkeleton />
      ) : !trip ? (
        <div className="card py-10 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EAF4F2] text-[#0D5C54]">
            <Compass className="h-6 w-6" />
          </span>
          <p className="mt-4 text-lg font-bold text-[#0F172A]">Trip not found</p>
          <p className="mt-1 text-sm text-[#57534E]">
            This saved itinerary may have been removed or is unavailable.
          </p>
          <Link to="/profile" className="btn-primary mt-6 h-10 px-6 text-xs">
            Back to My Trips &amp; Saved
          </Link>
        </div>
      ) : (
        <div className="min-w-0 space-y-4">
          {/* 1. Editorial Destination Hero Photo Banner */}
          <section className="relative overflow-hidden rounded-2xl border border-[#0B3A36]/15 bg-[#0B3A36] shadow-editorial">
            <div className="relative min-h-[210px] sm:min-h-[300px]">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <PlaceImage
                  src={heroImageUrl}
                  name={trip.destinationName}
                  country={trip.country || ''}
                  alt={`${trip.destinationName}${trip.country ? `, ${trip.country}` : ''}`}
                  aspectClass="h-full w-full"
                  compact
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F172A]/90 via-[#0F172A]/45 to-[#0F172A]/25"
              />

              {/* Content overlay */}
              <div className="relative z-10 flex min-h-[210px] flex-col justify-between p-3.5 sm:min-h-[300px] sm:p-5">
                {/* Top action bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    to="/profile"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/25"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Saved Trips
                  </Link>

                  <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                    <button
                      type="button"
                      disabled={sharing}
                      onClick={handleShareTrip}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/25"
                    >
                      <Share2 className="h-3.5 w-3.5" /> {sharing ? 'Sharing...' : 'Share'}
                    </button>

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/25"
                    >
                      <Printer className="h-3.5 w-3.5" /> PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditing((v) => !v)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#FAF9F6] active:scale-95"
                    >
                      {editing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                      {editing ? 'Close Edit' : 'Edit Trip'}
                    </button>

                    {confirmDeleteTrip ? (
                      <div className="flex items-center gap-1 rounded-full bg-white/95 p-1 shadow-sm">
                        <button
                          type="button"
                          onClick={handleDeleteTrip}
                          className="inline-flex h-7 items-center rounded-full bg-rose-600 px-3 text-[11px] font-semibold text-white hover:bg-rose-700"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTrip(false)}
                          className="inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold text-[#57534E] hover:text-[#0F172A]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTrip(true)}
                        aria-label="Delete trip"
                        title="Delete trip"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md transition hover:bg-rose-600/90 hover:border-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Bottom title + metadata pills */}
                <div className="mt-8 text-white">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold shadow-sm ${statusStyle.badge}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
                      {statusStyle.label}
                    </span>
                    {tripDays && (
                      <span className="rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                        {tripDays} day{tripDays > 1 ? 's' : ''} · {trip.itinerary?.length || 0} stop{(trip.itinerary?.length || 0) === 1 ? '' : 's'}
                      </span>
                    )}
                    {countdownLabel && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A]/50 bg-[#0D5C54]/90 px-3 py-1 text-[11px] font-semibold text-[#FEF3C7] backdrop-blur-md">
                        <Clock className="h-3 w-3" /> {countdownLabel}
                      </span>
                    )}
                  </div>

                  <h1 className="mt-3 font-editorial text-3xl leading-tight tracking-normal sm:text-5xl">
                    {trip.title}
                  </h1>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/90 sm:text-sm">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <MapPin className="h-4 w-4 text-[#86EFAC]" />
                      {trip.destinationName}
                      {trip.country ? `, ${trip.country}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-white/75" />
                      {formatTripDate(trip.startDate)} → {formatTripDate(trip.endDate, true)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-white/75" />
                      {trip.numTravelers} traveler{trip.numTravelers > 1 ? 's' : ''}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <TransportIcon className="h-4 w-4 text-white/75" />
                      {transportLabel} from {trip.startingLocation}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Modern Expandable Edit Trip Panel */}
          {editing && tripForm && (
            <form
              onSubmit={handleUpdateTrip}
              className="rounded-2xl border border-[#D2E7E3] bg-white p-4 shadow-card sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC]/80 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">Edit Trip Details</h2>
                  <p className="text-xs text-[#57534E]">
                    Update dates, travelers, budget, status, or personal notes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF9F6] text-[#57534E] hover:text-[#0F172A]"
                  aria-label="Close edit form"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Trip Title
                  </label>
                  <input
                    type="text"
                    value={tripForm.title}
                    onChange={(e) => setTripForm({ ...tripForm, title: e.target.value })}
                    className="input-field text-base sm:text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Starting City
                  </label>
                  <input
                    type="text"
                    value={tripForm.startingLocation}
                    onChange={(e) =>
                      setTripForm({ ...tripForm, startingLocation: e.target.value })
                    }
                    className="input-field text-base sm:text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Status
                  </label>
                  <select
                    value={tripForm.status}
                    onChange={(e) => setTripForm({ ...tripForm, status: e.target.value })}
                    className="input-field text-base sm:text-sm"
                  >
                    <option value="PLANNED">Planned</option>
                    <option value="ONGOING">Ongoing</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={tripForm.startDate}
                    onChange={(e) => setTripForm({ ...tripForm, startDate: e.target.value })}
                    className="input-field text-base sm:text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={tripForm.endDate}
                    onChange={(e) => setTripForm({ ...tripForm, endDate: e.target.value })}
                    className="input-field text-base sm:text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Travelers
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={tripForm.numTravelers}
                    onChange={(e) => setTripForm({ ...tripForm, numTravelers: e.target.value })}
                    className="input-field text-base sm:text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Planned Budget (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={tripForm.plannedBudget}
                    onChange={(e) => setTripForm({ ...tripForm, plannedBudget: e.target.value })}
                    className="input-field text-base sm:text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Transport Mode
                  </label>
                  <select
                    value={tripForm.transportMode}
                    onChange={(e) => setTripForm({ ...tripForm, transportMode: e.target.value })}
                    className="input-field text-base sm:text-sm"
                  >
                    <option value="FLIGHT">Flight</option>
                    <option value="TRAIN">Train</option>
                    <option value="CAR">Car</option>
                    <option value="BUS">Bus</option>
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="mb-1.5 block text-xs font-semibold text-[#57534E]">
                    Notes &amp; Overview
                  </label>
                  <textarea
                    rows={3}
                    value={tripForm.notes}
                    onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })}
                    className="input-field text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="btn-secondary h-10 px-5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTrip}
                  className="btn-primary h-10 px-6 text-xs"
                >
                  {savingTrip ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {savingTrip ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* 3. Editorial KPI Strip */}
          <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4 shadow-card sm:p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-[#EAF4F2] text-[#0D5C54]">
                <Wallet className="h-4 w-4" />
              </span>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Planned Budget
              </p>
              <p className="mt-0.5 text-xl font-bold text-[#0F172A] sm:text-2xl">
                {formatTripINR(plannedBudget)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#57534E]">
                {formatTripINR(perPerson)} / person
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4 shadow-card sm:p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-50 text-[#B45309]">
                <TrendingUp className="h-4 w-4" />
              </span>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Logged Expenses
              </p>
              <p className="mt-0.5 text-xl font-bold text-[#0F172A] sm:text-2xl">
                {formatTripINR(totalExpenses)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#57534E]">
                {expenses.length} recorded entr{expenses.length === 1 ? 'y' : 'ies'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4 shadow-card sm:p-5">
              <span
                className={`inline-flex h-9 w-9 items-center justify-center rounded-2xl ${
                  remaining >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                {remaining >= 0 ? 'Remaining' : 'Over Budget'}
              </p>
              <p
                className={`mt-0.5 text-xl font-bold sm:text-2xl ${
                  remaining >= 0 ? 'text-[#0D5C54]' : 'text-rose-600'
                }`}
              >
                {formatTripINR(Math.abs(remaining))}
              </p>
              <p className="mt-0.5 text-[11px] text-[#57534E]">
                {plannedBudget > 0 ? `${spentPct}% of budget used` : 'No budget limit set'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8E4DC] bg-white p-4 shadow-card sm:p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
                <CloudSun className="h-4 w-4" />
              </span>
              <p className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Weather Note
              </p>
              <p className="mt-1 line-clamp-2 text-xs font-semibold leading-relaxed text-[#0F172A] sm:text-[13px]">
                {weatherClean || 'Best season varies'}
              </p>
            </div>
          </section>

          {/* 4. Visual Budget Progress Bar */}
          {plannedBudget > 0 && (
            <section className="rounded-2xl border border-[#E8E4DC] bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-[#57534E]">
                  Budget Utilization
                </span>
                <span className="font-semibold text-[#0F172A]">
                  {formatTripINR(totalExpenses)} spent of {formatTripINR(plannedBudget)} ({spentPct}
                  %)
                </span>
              </div>
              <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#FAF9F6] ring-1 ring-[#E8E4DC]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    remaining >= 0 ? 'bg-[#0D5C54]' : 'bg-rose-500'
                  }`}
                  style={{ width: `${spentPct}%` }}
                />
              </div>
              {expenseCategories.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {expenseCategories.map(([cat, amt]) => {
                    const meta = EXPENSE_META[cat] || {
                      Icon: Wallet,
                      pill: 'bg-[#FAF9F6] text-[#57534E] border-[#E8E4DC]',
                    };
                    const CatIcon = meta.Icon;
                    return (
                      <span
                        key={cat}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.pill}`}
                      >
                        <CatIcon className="h-3 w-3" />
                        {cat}: {formatTripINR(amt)}
                      </span>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 5. Trip Notes / AI Overview */}
          {trip.notes && (
            <section className="rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2]/65 p-5 sm:p-6">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0D5C54]">
                <StickyNote className="h-3.5 w-3.5" /> Trip Summary &amp; Notes
              </p>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#0F172A]">
                {trip.notes}
              </p>
            </section>
          )}

          {/* 5b. Journey Distance & Google Maps Route (From -> To Destination) */}
          {trip.startingLocation &&
            trip.destinationName &&
            trip.startingLocation.trim().toLowerCase() !== trip.destinationName.trim().toLowerCase() && (
              <section className="overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-card print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#0F172A] sm:text-sm">
                      <span className="text-[#57534E]">From</span>
                      <span>{originRoute?.from || trip.startingLocation}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#0D5C54]" />
                      <span>{originRoute?.to || trip.destinationName}</span>
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#57534E]">
                      {originRoute ? (
                        <>
                          <strong className="text-[#0D5C54]">{formatDistance(originRoute.distance_km)}</strong>
                          {originRoute.duration_min ? (
                            <span>~{formatDuration(originRoute.duration_min)} drive</span>
                          ) : null}
                          {originRoute.source !== 'haversine_estimate' && originRoute.air_distance_km != null && (
                            <span>Straight-line: {formatDistance(originRoute.air_distance_km)}</span>
                          )}
                          <span className="rounded-full bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium ring-1 ring-[#E8E4DC]">
                            {getRouteSourceLabel(originRoute.source, originRoute.mode)}
                          </span>
                        </>
                      ) : (
                        <span>Open directions to see exact road distance &amp; travel time</span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowOriginMap((v) => !v)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-3 text-xs font-semibold text-[#0D5C54] hover:bg-[#D2E7E3]"
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      {showOriginMap ? 'Hide Map' : 'Preview Google Maps'}
                    </button>
                    <a
                      href={
                        originRoute?.google_maps_url ||
                        buildGoogleMapsDirectionsUrl(
                          trip.startingLocation,
                          isValidCoord(trip.latitude, trip.longitude)
                            ? { latitude: trip.latitude, longitude: trip.longitude }
                            : `${trip.destinationName}, ${trip.country || ''}`,
                          'drive'
                        )
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0D5C54] px-3 text-xs font-semibold text-white hover:bg-[#09423C]"
                    >
                      <Navigation className="h-3.5 w-3.5" /> Google Directions
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
                {showOriginMap && (
                  <div className="h-60 w-full border-t border-[#E8E4DC] sm:h-72">
                    <iframe
                      title={`Route from ${trip.startingLocation} to ${trip.destinationName}`}
                      src={buildGoogleMapsEmbedUrl({
                        from: originRoute
                          ? { latitude: originRoute.origin_lat, longitude: originRoute.origin_lon }
                          : trip.startingLocation,
                        to: originRoute
                          ? { latitude: originRoute.dest_lat, longitude: originRoute.dest_lon }
                          : isValidCoord(trip.latitude, trip.longitude)
                            ? { latitude: trip.latitude, longitude: trip.longitude }
                            : `${trip.destinationName}, ${trip.country || ''}`,
                        mode: 'drive',
                      })}
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                      className="h-full w-full border-0"
                      allowFullScreen
                    />
                  </div>
                )}
              </section>
            )}

          {/* 6. Modern Day-by-Day Itinerary */}
          <section className="min-w-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[#0F172A]">
                  <CalendarDays className="h-5 w-5 text-[#0D5C54]" />
                  Day-by-Day Itinerary
                </h2>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  {dayEntries.length} day{dayEntries.length === 1 ? '' : 's'} ·{' '}
                  {trip.itinerary?.length || 0} saved stop
                  {(trip.itinerary?.length || 0) === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setEditingStopId(null);
                    setStopForm({
                      dayNumber: activeDay === 'all' ? 1 : Number(activeDay),
                      timeSlot: 'Morning',
                      activityTitle: '',
                      locationName: '',
                      activityDescription: '',
                      estimatedCost: '',
                    });
                    setShowAddStop((v) => !v);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#EAF4F2] px-4 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3]"
                >
                  <Plus className="h-3.5 w-3.5" /> {showAddStop ? 'Cancel' : 'Add Stop'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenInPlanner}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white px-4 text-xs font-semibold text-[#0F172A] shadow-sm transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Re-plan in Trip Planner
                </button>
              </div>
            </div>

            {dayEntries.length > 1 && (
              <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveDay('all')}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    activeDay === 'all'
                      ? 'bg-[#0F172A] text-white shadow-sm'
                      : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40 hover:text-[#0D5C54]'
                  }`}
                >
                  All Days ({dayEntries.length})
                </button>
                {dayEntries.map(([day]) => (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setActiveDay(day)}
                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                      Number(activeDay) === day
                        ? 'bg-[#0D5C54] text-white shadow-sm'
                        : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40 hover:text-[#0D5C54]'
                    }`}
                  >
                    Day {day}
                  </button>
                ))}
              </div>
            )}

            {hasRainRisk && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900 print:hidden">
                <span className="flex items-center gap-2 font-medium">
                  <CloudRain className="h-4 w-4 shrink-0 text-sky-600" />
                  Live 5-day forecast shows up to <strong>{rainChance}%</strong> rain chance — tap &ldquo;Indoor Swap&rdquo; on outdoor stops to switch safely.
                </span>
              </div>
            )}

            {showAddStop && (
              <form onSubmit={handleAddOrUpdateStop} className="card grid gap-2.5 sm:grid-cols-4 print:hidden">
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={stopForm.dayNumber}
                  onChange={(e) => setStopForm((p) => ({ ...p, dayNumber: e.target.value }))}
                  placeholder="Day"
                  className="input-field"
                  required
                />
                <select
                  value={stopForm.timeSlot}
                  onChange={(e) => setStopForm((p) => ({ ...p, timeSlot: e.target.value }))}
                  className="input-field"
                >
                  <option value="Morning">Morning</option>
                  <option value="Afternoon">Afternoon</option>
                  <option value="Evening">Evening</option>
                </select>
                <input
                  type="text"
                  value={stopForm.activityTitle}
                  onChange={(e) => setStopForm((p) => ({ ...p, activityTitle: e.target.value }))}
                  placeholder="Activity title *"
                  className="input-field sm:col-span-2"
                  required
                />
                <input
                  type="text"
                  value={stopForm.locationName}
                  onChange={(e) => setStopForm((p) => ({ ...p, locationName: e.target.value }))}
                  placeholder="Place / landmark"
                  className="input-field sm:col-span-2"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={stopForm.estimatedCost}
                  onChange={(e) => setStopForm((p) => ({ ...p, estimatedCost: e.target.value }))}
                  placeholder="Est. cost (₹)"
                  className="input-field"
                />
                <button type="submit" disabled={savingStop} className="btn-primary h-9">
                  {savingStop ? 'Saving...' : editingStopId ? 'Update Stop' : 'Save Stop'}
                </button>
                <input
                  type="text"
                  value={stopForm.activityDescription}
                  onChange={(e) => setStopForm((p) => ({ ...p, activityDescription: e.target.value }))}
                  placeholder="Short description or notes (optional)"
                  className="input-field sm:col-span-4"
                />
              </form>
            )}

            {dayEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D3CDC2] bg-white px-6 py-10 text-center">
                <p className="text-sm font-bold text-[#0F172A]">No day-by-day stops saved yet</p>
                <p className="mx-auto mt-1 max-w-sm text-xs text-[#57534E]">
                  Open Trip Planner to generate curated stops and real routes for{' '}
                  {trip.destinationName}.
                </p>
                <button
                  type="button"
                  onClick={handleOpenInPlanner}
                  className="btn-primary mt-4 h-9 px-5 text-xs"
                >
                  Generate Itinerary
                </button>
              </div>
            ) : (
              <div
                className={`grid min-w-0 items-start gap-5 ${
                  visibleDays.length > 1 ? 'md:grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {visibleDays.map(([day, items]) => {
                  const daySubtotal = items.reduce(
                    (sum, x) => sum + (Number(x.estimatedCost) || 0),
                    0
                  );
                  const activeRoute = dayRoutes[day] || null;
                  const resolvedList = dayResolvedStops[day] || [];
                  const selectedStopIdx = selectedStopByDay[day] ?? null;
                  const selectedLegIdx = selectedLegByDay[day] ?? null;
                  return (
                    <article
                      key={day}
                      className="min-w-0 overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white p-4 shadow-card sm:p-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC]/80 pb-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-8 items-center rounded-full bg-[#0D5C54] px-3.5 text-xs font-bold tracking-wide text-white">
                            DAY {day}
                          </span>
                          <span className="text-xs font-medium text-[#57534E]">
                            {items.length} stop{items.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleOptimizeDay(day, items)}
                              className="inline-flex h-7 items-center gap-1 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-2.5 text-[11px] font-semibold text-[#0D5C54] hover:bg-[#D2E7E3] print:hidden"
                              title="Optimize Morning → Afternoon → Evening order"
                            >
                              <Shuffle className="h-3 w-3" /> Optimize
                            </button>
                          )}
                          {daySubtotal > 0 && (
                            <span className="rounded-full bg-[#FAF9F6] px-3 py-1 text-xs font-bold text-[#0F172A] ring-1 ring-[#E8E4DC]">
                              {formatTripINR(daySubtotal)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Generated Day-Wise Google Maps & Route Map (auto-geocodes saved stops) */}
                      <div className="print:hidden">
                        <DayRouteMap
                          items={items}
                          route={activeRoute}
                          dayNumber={day}
                          city={trip.destinationName}
                          country={trip.country || ''}
                          originCity={trip.startingLocation || ''}
                          originCoords={
                            originRoute
                              ? { latitude: originRoute.origin_lat, longitude: originRoute.origin_lon }
                              : null
                          }
                          selectedIndex={selectedStopIdx}
                          onSelectIndex={(idx) =>
                            setSelectedStopByDay((prev) => ({ ...prev, [day]: idx }))
                          }
                          selectedLegIndex={selectedLegIdx}
                          onSelectLegIndex={(legIdx) =>
                            setSelectedLegByDay((prev) => ({ ...prev, [day]: legIdx }))
                          }
                          onRouteResolved={(rt, stops) => {
                            if (rt) setDayRoutes((prev) => ({ ...prev, [day]: rt }));
                            if (Array.isArray(stops)) {
                              setDayResolvedStops((prev) => ({ ...prev, [day]: stops }));
                            }
                          }}
                          autoFetchMissing={true}
                        />
                      </div>

                      <ol className="relative mt-4">
                        {items.map((item, idx) => {
                          const slotMeta = getTimeSlotMeta(item.timeSlot);
                          const SlotIcon = slotMeta.Icon;
                          const isLast = idx === items.length - 1;
                          const resolvedStop = resolvedList[idx];
                          const stopLat = resolvedStop?.latitude ?? item.latitude;
                          const stopLon = resolvedStop?.longitude ?? item.longitude;
                          const leg = activeRoute?.legs?.[idx];
                          const isSelected = selectedStopIdx === idx;
                          const isLegSelected = selectedLegIdx === idx;
                          return (
                            <li key={item.id || idx} className="relative min-w-0">
                              <div
                                onClick={() => {
                                  setSelectedLegByDay((prev) => ({ ...prev, [day]: null }));
                                  setSelectedStopByDay((prev) => ({ ...prev, [day]: isSelected ? null : idx }));
                                }}
                                className={`relative z-10 flex min-w-0 cursor-pointer gap-3 rounded-2xl border p-3 transition sm:gap-3.5 sm:p-3.5 ${
                                  isSelected
                                    ? 'border-[#D97706] bg-[#FEF3C7]/30 ring-2 ring-[#D97706]/25'
                                    : 'border-[#E8E4DC]/80 bg-[#FAF9F6] hover:border-[#D2E7E3] hover:bg-white'
                                }`}
                              >
                                {/* Landmark thumbnail with step number */}
                                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-[#0B3A36] sm:h-20 sm:w-20">
                                  <PlaceImage
                                    name={item.locationName || item.activityTitle}
                                    country={`${trip.destinationName || ''} ${trip.country || ''}`.trim()}
                                    alt={item.locationName || item.activityTitle}
                                    aspectClass="h-full w-full"
                                    compact
                                  />
                                  <span className="absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#0D5C54] text-[11px] font-bold text-white shadow">
                                    {idx + 1}
                                  </span>
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${slotMeta.cls}`}
                                    >
                                      <SlotIcon className="h-3 w-3" />
                                      {item.timeSlot}
                                    </span>
                                    {item.estimatedCost != null && Number(item.estimatedCost) > 0 && (
                                      <span className="text-xs font-bold text-[#0F172A]">
                                        {formatTripINR(item.estimatedCost)}
                                      </span>
                                    )}
                                  </div>

                                  <p className="mt-1.5 break-words text-sm font-bold leading-snug text-[#0F172A]">
                                    {item.activityTitle}
                                  </p>
                                  {item.activityDescription && (
                                    <p className="mt-1 break-words text-xs leading-relaxed text-[#57534E]">
                                      {item.activityDescription}
                                    </p>
                                  )}

                                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedLegByDay((prev) => ({ ...prev, [day]: null }));
                                        setSelectedStopByDay((prev) => ({ ...prev, [day]: idx }));
                                      }}
                                      className={`inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition print:hidden ${
                                        isSelected
                                          ? 'border-[#D97706] bg-[#D97706] text-white'
                                          : 'border-[#D2E7E3] bg-[#EAF4F2] text-[#0D5C54] hover:bg-[#D2E7E3]'
                                      }`}
                                    >
                                      <Navigation className="h-3 w-3 shrink-0" />
                                      {isSelected ? 'Pinned' : 'Pin & Distance'}
                                    </button>
                                    {item.locationName && (
                                      <a
                                        href={buildGoogleMapsPlaceUrl(
                                          item.locationName,
                                          stopLat,
                                          stopLon,
                                          trip.destinationName || '',
                                          trip.country || ''
                                        )}
                                        onClick={(e) => e.stopPropagation()}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex min-h-[30px] max-w-full items-center gap-1.5 rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54] transition hover:bg-[#EAF4F2] active:scale-95"
                                      >
                                        <MapPin className="h-3 w-3 shrink-0" />
                                        <span className="truncate">{item.locationName}</span>
                                        <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                                      </a>
                                    )}
                                    {item.id && (
                                      <div
                                        className="ml-auto flex items-center gap-1 print:hidden"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {hasRainRisk && /park|beach|garden|lake|trek|hill|walk|fort|outdoor|sunset|view/i.test(`${item.activityTitle} ${item.activityDescription || ''}`) && (
                                          <button
                                            type="button"
                                            disabled={busyStopId === item.id}
                                            onClick={() => handleWeatherSwap(item)}
                                            className="inline-flex h-7 items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                                            title="Swap for indoor rain-safe activity"
                                          >
                                            <CloudRain className="h-3 w-3" /> Swap
                                          </button>
                                        )}
                                        {items.length > 1 && (
                                          <>
                                            <button
                                              type="button"
                                              disabled={idx === 0 || busyStopId === item.id}
                                              onClick={() => handleMoveStop(day, items, idx, -1)}
                                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0F172A] disabled:opacity-40"
                                              title="Move up"
                                            >
                                              <ArrowUp className="h-3 w-3" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={idx === items.length - 1 || busyStopId === item.id}
                                              onClick={() => handleMoveStop(day, items, idx, 1)}
                                              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0F172A] disabled:opacity-40"
                                              title="Move down"
                                            >
                                              <ArrowDown className="h-3 w-3" />
                                            </button>
                                          </>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingStopId(item.id);
                                            setStopForm({
                                              dayNumber: item.dayNumber || day,
                                              timeSlot: item.timeSlot || 'Morning',
                                              activityTitle: item.activityTitle || '',
                                              locationName: item.locationName || '',
                                              activityDescription: item.activityDescription || '',
                                              estimatedCost: item.estimatedCost ?? '',
                                            });
                                            setShowAddStop(true);
                                          }}
                                          className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0D5C54]"
                                          title="Edit stop"
                                        >
                                          <Pencil className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busyStopId === item.id}
                                          onClick={() => handleDeleteStop(item.id)}
                                          className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#78716C] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                                          title="Remove stop"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Clickable distance connector between stops */}
                              {!isLast && (
                                <div className="relative flex min-w-0 flex-wrap items-center gap-1.5 py-2 pl-10 sm:pl-12">
                                  <span
                                    aria-hidden="true"
                                    className="absolute bottom-0 left-[44px] top-0 w-0.5 bg-[#D2E7E3] sm:left-[54px]"
                                  />
                                  {leg ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedStopByDay((prev) => ({ ...prev, [day]: null }));
                                          setSelectedLegByDay((prev) => ({ ...prev, [day]: isLegSelected ? null : idx }));
                                        }}
                                        className={`relative z-10 inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-sm transition ${
                                          isLegSelected
                                            ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                            : 'border-[#D2E7E3] bg-white text-[#0D5C54] hover:border-[#0D5C54] hover:bg-[#EAF4F2]'
                                        }`}
                                      >
                                        <Navigation className="h-3 w-3 shrink-0" />
                                        <span className="truncate">
                                          {idx + 1}→{idx + 2}: {formatDistance(leg.distance_km)}
                                          {leg.duration_min ? ` · ~${formatDuration(leg.duration_min)}` : ' (est.)'}
                                        </span>
                                      </button>
                                      <a
                                        href={leg.google_maps_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="relative z-10 inline-flex items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-2 py-0.5 text-[11px] font-medium text-[#57534E] hover:border-[#0D5C54]/40 hover:text-[#0D5C54] print:hidden"
                                      >
                                        Directions <ExternalLink className="h-2.5 w-2.5" />
                                      </a>
                                    </>
                                  ) : (
                                    <span className="h-2" />
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* 7. Modern Trip Expenses Tracker */}
          <section className="rounded-2xl border border-[#E8E4DC] bg-white p-4 shadow-card sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC]/80 pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F172A]">
                  <Wallet className="h-5 w-5 text-[#0D5C54]" />
                  Trip Expenses
                  <span className="rounded-full bg-[#FAF9F6] px-2.5 py-0.5 text-xs font-semibold text-[#57534E] ring-1 ring-[#E8E4DC]">
                    {expenses.length}
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-[#57534E]">
                  Track actual spending against your {formatTripINR(plannedBudget)} planned budget.
                </p>
              </div>
              <span className="rounded-full bg-[#EAF4F2] px-3.5 py-1.5 text-xs font-bold text-[#0D5C54]">
                Total: {formatTripINR(totalExpenses)}
              </span>
            </div>

            <form
              onSubmit={handleSubmitExpense}
              className="mt-4 grid grid-cols-1 gap-3 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 sm:grid-cols-2 lg:grid-cols-12"
            >
              <select
                value={expForm.category}
                onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                aria-label="Expense category"
                className="input-field bg-white text-base sm:text-sm lg:col-span-2"
              >
                <option>Food</option>
                <option>Transport</option>
                <option>Accommodation</option>
                <option>Activities</option>
                <option>Shopping</option>
              </select>
              <input
                type="text"
                placeholder="What did you spend on?"
                value={expForm.description}
                onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                className="input-field bg-white text-base sm:text-sm lg:col-span-3"
                required
              />
              <input
                type="number"
                min="0.01"
                step="0.01"
                placeholder="Amount (₹)"
                value={expForm.amount}
                onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                className="input-field bg-white text-base sm:text-sm lg:col-span-2"
                required
              />
              <input
                type="date"
                value={expForm.expenseDate}
                onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })}
                aria-label="Expense date"
                className="input-field bg-white text-base sm:text-sm lg:col-span-2"
                required
              />
              <select
                value={expForm.paymentMethod}
                onChange={(e) => setExpForm({ ...expForm, paymentMethod: e.target.value })}
                aria-label="Payment method"
                className="input-field bg-white text-base sm:text-sm lg:col-span-1"
              >
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="CASH">Cash</option>
              </select>
              <div className="flex gap-1.5 sm:col-span-2 lg:col-span-2">
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="btn-primary h-11 flex-1 justify-center rounded-xl px-4 text-xs sm:h-10"
                >
                  {savingExpense ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : editingExpenseId ? (
                    <Save className="h-4 w-4" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  {editingExpenseId ? 'Update' : 'Add Expense'}
                </button>
                {editingExpenseId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExpenseId(null);
                      setExpForm({
                        category: 'Food',
                        description: '',
                        amount: '',
                        expenseDate: toLocalISO(),
                        paymentMethod: 'UPI',
                      });
                    }}
                    className="btn-secondary h-11 rounded-xl px-3 sm:h-10"
                    aria-label="Cancel editing expense"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>

            {expenses.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#D3CDC2] bg-[#FAF9F6] px-5 py-8 text-center">
                <p className="text-sm font-semibold text-[#0F172A]">No expenses logged yet</p>
                <p className="mt-1 text-xs text-[#57534E]">
                  Add meals, stays, or transport above to see your real-time remaining budget.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {expenses.map((x) => {
                  const meta = EXPENSE_META[x.category] || {
                    Icon: Wallet,
                    pill: 'bg-[#FAF9F6] text-[#57534E] border-[#E8E4DC]',
                  };
                  const CatIcon = meta.Icon;
                  return (
                    <li
                      key={x.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6]/60 px-4 py-3 transition hover:bg-white"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <span
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border ${meta.pill}`}
                        >
                          <CatIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#0F172A]">
                            {x.description}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#57534E]">
                            <span>{x.category}</span>
                            <span>·</span>
                            <span>{formatTripDate(x.expenseDate, true)}</span>
                            {x.paymentMethod && (
                              <>
                                <span>·</span>
                                <span className="font-semibold text-[#0D5C54]">
                                  {x.paymentMethod}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="mr-1 text-sm font-bold text-[#0F172A]">
                          {formatTripINR(x.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => startEditExpense(x)}
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54]"
                          title="Edit expense"
                          aria-label={`Edit ${x.description}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {confirmDeleteExpId === x.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteExpId(null);
                                handleDeleteExpense(x.id);
                              }}
                              className="inline-flex h-8 items-center rounded-full bg-rose-600 px-3 text-[11px] font-semibold text-white"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteExpId(null)}
                              className="inline-flex h-8 items-center rounded-full border border-[#E8E4DC] bg-white px-2.5 text-[11px] font-semibold text-[#57534E]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteExpId(x.id)}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete expense"
                            aria-label={`Delete ${x.description}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <TripToolsPanel trip={trip} expenses={expenses} hasRainRisk={hasRainRisk} />
        </div>
      )}
    </DashboardLayout>
  );
}
