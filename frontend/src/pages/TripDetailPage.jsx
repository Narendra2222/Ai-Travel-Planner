import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import apiClient from '../api/apiClient';

export default function TripDetailPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [trip, setTrip] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'UPI',
  });
  const [editingExpenseId, setEditingExpenseId] = useState(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([apiClient.get(`/trips/${tripId}`), apiClient.get(`/trips/${tripId}/expenses`)])
      .then(([tRes, eRes]) => {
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
        setExpenses(eRes.data);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [tripId]);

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
      setSuccess('Trip updated successfully.');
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
        const { data } = await apiClient.put(`/trips/${tripId}/expenses/${editingExpenseId}`, payload);
        setExpenses((prev) => prev.map((x) => (x.id === editingExpenseId ? data : x)));
        setEditingExpenseId(null);
        setSuccess('Expense updated.');
      } else {
        const { data } = await apiClient.post(`/trips/${tripId}/expenses`, payload);
        setExpenses((prev) => [data, ...prev]);
        setSuccess('Expense added.');
      }
      setExpForm({
        category: 'Food',
        description: '',
        amount: '',
        expenseDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'UPI',
      });
    } catch (err) {
      setError(err.message);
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
      setSuccess('Expense deleted.');
    } catch (err) {
      setError(err.message);
    }
  };

  // Group itinerary items by day
  const byDay = (trip?.itinerary || []).reduce((acc, item) => {
    acc[item.dayNumber] = acc[item.dayNumber] || [];
    acc[item.dayNumber].push(item);
    return acc;
  }, {});

  const totalExpenses = expenses.reduce((sum, x) => sum + Number(x.amount), 0);

  return (
    <DashboardLayout
      title={trip ? trip.title : 'Trip Details'}
      subtitle={trip ? `${trip.destinationName}, ${trip.country} · ${trip.startDate} → ${trip.endDate}` : 'Loading saved trip...'}
      actions={
        <div className="flex flex-wrap gap-2">
          <Link to="/profile" className="btn-secondary">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          {trip && (
            <>
              <button onClick={() => setEditing((v) => !v)} className="btn-secondary">
                {editing ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                {editing ? 'Cancel Edit' : 'Edit Trip'}
              </button>
              {confirmDeleteTrip ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDeleteTrip}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTrip(false)}
                    className="btn-secondary h-10 py-0 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteTrip(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" /> Delete Trip
                </button>
              )}
            </>
          )}
        </div>
      }
    >
      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-navy-700">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Opening saved trip...
        </div>
      ) : !trip ? (
        <div className="card text-center">
          <p className="font-semibold text-navy-900">Trip not found</p>
          <Link to="/profile" className="btn-primary mt-4">Return to Profile</Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Edit Form */}
          {editing && tripForm && (
            <form onSubmit={handleUpdateTrip} className="card space-y-4 border-2 border-navy-200">
              <h2 className="text-base font-bold text-navy-900">Update Trip Details</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Title</label>
                  <input type="text" value={tripForm.title} onChange={(e) => setTripForm({ ...tripForm, title: e.target.value })} className="input-field" required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Starting City</label>
                  <input type="text" value={tripForm.startingLocation} onChange={(e) => setTripForm({ ...tripForm, startingLocation: e.target.value })} className="input-field" required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Status</label>
                  <select value={tripForm.status} onChange={(e) => setTripForm({ ...tripForm, status: e.target.value })} className="input-field">
                    <option value="PLANNED">PLANNED</option>
                    <option value="ONGOING">ONGOING</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Start Date</label>
                  <input type="date" value={tripForm.startDate} onChange={(e) => setTripForm({ ...tripForm, startDate: e.target.value })} className="input-field" required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">End Date</label>
                  <input type="date" value={tripForm.endDate} onChange={(e) => setTripForm({ ...tripForm, endDate: e.target.value })} className="input-field" required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Travelers</label>
                  <input type="number" min="1" max="50" value={tripForm.numTravelers} onChange={(e) => setTripForm({ ...tripForm, numTravelers: e.target.value })} className="input-field" required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Planned Budget (₹)</label>
                  <input type="number" min="0" step="500" value={tripForm.plannedBudget} onChange={(e) => setTripForm({ ...tripForm, plannedBudget: e.target.value })} className="input-field" required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Transport Mode</label>
                  <select value={tripForm.transportMode} onChange={(e) => setTripForm({ ...tripForm, transportMode: e.target.value })} className="input-field">
                    <option value="FLIGHT">FLIGHT</option>
                    <option value="TRAIN">TRAIN</option>
                    <option value="CAR">CAR</option>
                    <option value="BUS">BUS</option>
                  </select>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Notes</label>
                  <textarea rows={2} value={tripForm.notes} onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })} className="input-field" />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditing(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={savingTrip} className="btn-primary">
                  <Save className="h-4 w-4" /> {savingTrip ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* Summary KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card">
              <span className="flex items-center gap-1 text-xs font-semibold uppercase text-slate-400">
                <MapPin className="h-3.5 w-3.5" /> Destination
              </span>
              <p className="mt-1 font-display text-xl font-bold text-navy-900">{trip.destinationName}</p>
              <span className="text-xs font-semibold text-teal-600">{trip.status}</span>
            </div>
            <div className="card">
              <span className="flex items-center gap-1 text-xs font-semibold uppercase text-slate-400">
                <Wallet className="h-3.5 w-3.5" /> Planned Budget
              </span>
              <p className="mt-1 font-display text-xl font-bold text-navy-900">
                ₹{Number(trip.plannedBudget).toLocaleString('en-IN')}
              </p>
              <span className="text-xs text-slate-500">Logged: ₹{totalExpenses.toLocaleString('en-IN')}</span>
            </div>
            <div className="card">
              <span className="flex items-center gap-1 text-xs font-semibold uppercase text-slate-400">
                <Users className="h-3.5 w-3.5" /> Travelers
              </span>
              <p className="mt-1 font-display text-xl font-bold text-navy-900">{trip.numTravelers}</p>
              <span className="text-xs text-slate-500">From {trip.startingLocation}</span>
            </div>
            <div className="card">
              <span className="flex items-center gap-1 text-xs font-semibold uppercase text-slate-400">
                <CloudSun className="h-3.5 w-3.5" /> Weather Note
              </span>
              <p className="mt-1 text-xs font-medium text-navy-900">
                {(typeof trip.weatherSummary === 'string'
                  ? trip.weatherSummary
                      .split(/[,·]/)
                      .map((s) => s.trim())
                      .filter((s) => s && !/\b(none|null|undefined|nan)\b/i.test(s))
                      .join(' · ')
                  : '') || 'Not recorded'}
              </p>
            </div>
          </div>

          {trip.notes && (
            <div className="card bg-navy-50/60 border-navy-100 text-sm text-navy-900">
              <strong className="block mb-1">Trip Notes</strong>
              {trip.notes}
            </div>
          )}

          {/* Day-by-Day Itinerary */}
          <div>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-navy-900">
              <CalendarDays className="h-5 w-5 text-navy-700" /> Saved Itinerary ({trip.itinerary?.length || 0} activities)
            </h2>
            {Object.keys(byDay).length === 0 ? (
              <div className="card text-sm text-slate-500">No itinerary activities attached to this trip.</div>
            ) : (
              <div className="grid min-w-0 items-start gap-4 md:grid-cols-2">
                {Object.entries(byDay).map(([day, items]) => (
                  <div key={day} className="card min-w-0 overflow-hidden p-4 sm:p-6">
                    <h3 className="text-base font-bold text-navy-900">Day {day}</h3>
                    <ul className="mt-3 space-y-2.5">
                      {items.map((item) => (
                        <li key={item.id} className="rounded-xl bg-slate-50 p-3">
                          <div className="flex justify-between text-xs font-semibold text-navy-700">
                            <span>{item.timeSlot}</span>
                            <span>₹{Number(item.estimatedCost).toLocaleString('en-IN')}</span>
                          </div>
                          <p className="mt-1 text-sm font-semibold text-navy-900">{item.activityTitle}</p>
                          <p className="text-xs text-slate-600">{item.activityDescription}</p>
                          {item.locationName && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                item.locationName.toLowerCase().includes((trip.destinationName || '').toLowerCase())
                                  ? `${item.locationName}, ${trip.country || ''}`
                                  : `${item.locationName}, ${trip.destinationName || ''}, ${trip.country || ''}`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-flex min-h-[32px] max-w-full items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-teal-700 border border-teal-100 hover:bg-teal-50 active:scale-95"
                            >
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              <span className="break-words text-left">{item.locationName}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Trip Expenses CRUD */}
          <div className="card space-y-4">
            <h2 className="text-lg font-bold text-navy-900">
              Trip Expenses (Total: ₹{totalExpenses.toLocaleString('en-IN')})
            </h2>
            <form onSubmit={handleSubmitExpense} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              <select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} className="input-field">
                <option>Food</option>
                <option>Transport</option>
                <option>Accommodation</option>
                <option>Activities</option>
                <option>Shopping</option>
              </select>
              <input type="text" placeholder="Description" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} className="input-field sm:col-span-2" required />
              <input type="number" min="1" placeholder="Amount (₹)" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="input-field" required />
              <input type="date" value={expForm.expenseDate} onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })} className="input-field" required />
              <div className="flex gap-1.5">
                <button type="submit" className="btn-primary flex-1 px-3">
                  {editingExpenseId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {editingExpenseId ? 'Update' : 'Add'}
                </button>
                {editingExpenseId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExpenseId(null);
                      setExpForm({ category: 'Food', description: '', amount: '', expenseDate: new Date().toISOString().slice(0, 10), paymentMethod: 'UPI' });
                    }}
                    className="btn-secondary px-2.5"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>

            {expenses.length === 0 ? (
              <p className="text-sm text-slate-500">No expenses logged for this trip yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {expenses.map((x) => (
                  <li key={x.id} className="flex items-center justify-between py-2.5">
                    <span>
                      <strong className="text-navy-900">{x.description}</strong>{' '}
                      <span className="text-xs text-slate-500">({x.category} · {x.expenseDate})</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <strong className="mr-1">₹{Number(x.amount).toLocaleString('en-IN')}</strong>
                      <button onClick={() => startEditExpense(x)} className="rounded-lg p-1.5 text-slate-500 hover:bg-navy-50 hover:text-navy-900" title="Edit expense">
                        <Pencil className="h-4 w-4" />
                      </button>
                      {confirmDeleteExpId === x.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteExpId(null);
                              handleDeleteExpense(x.id);
                            }}
                            className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteExpId(null)}
                            className="rounded-full border border-[#E8E4DC] px-2.5 py-1 text-[11px] font-semibold text-[#57534E]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => setConfirmDeleteExpId(x.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Delete expense">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
