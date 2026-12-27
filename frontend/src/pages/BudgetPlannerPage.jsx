import { useEffect, useMemo, useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Wallet, RotateCcw, Plus, Trash2, Pencil, Save, X } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { readDraft, writeDraft } from '../hooks/usePersistedState';

const COLORS = ['#0f1f3a', '#25477e', '#0d9488', '#38bdf8', '#f59e0b'];

const DEFAULTS = {
  travelers: 2,
  days: 5,
  transport: 8000,
  hotelPerNight: 3500,
  foodPerPersonDay: 800,
  activitiesPerPersonDay: 600,
  bufferPercent: 10,
};

export default function BudgetPlannerPage() {
  const { isAuthenticated, user } = useAuth();
  const userId = user?.id;
  const [form, setForm] = useState(() => {
    const saved = readDraft('budget_form', userId, null);
    return saved ? { ...DEFAULTS, ...saved } : DEFAULTS;
  });

  useEffect(() => {
    writeDraft('budget_form', userId, form);
  }, [form, userId]);

  const [trips, setTrips] = useState([]);
  const [tripId, setTripId] = useState('');
  const [expenses, setExpenses] = useState([]);
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [newExp, setNewExp] = useState({
    category: 'Food',
    description: '',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
  });
  const [expMsg, setExpMsg] = useState('');

  useEffect(() => {
    if (!isAuthenticated) return;
    apiClient
      .get('/trips')
      .then(({ data }) => {
        setTrips(data);
        if (data.length > 0) setTripId(String(data[0].id));
      })
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !tripId) {
      setExpenses([]);
      return;
    }
    apiClient
      .get(`/trips/${tripId}/expenses`)
      .then(({ data }) => setExpenses(data))
      .catch(() => {});
  }, [isAuthenticated, tripId]);

  const update = (key) => (e) => {
    const val = Math.max(0, Number(e.target.value) || 0);
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const breakdown = useMemo(() => {
    const nights = Math.max(1, form.days - 1);
    const transportTotal = form.transport * form.travelers;
    const stayTotal = form.hotelPerNight * nights;
    const foodTotal = form.foodPerPersonDay * form.travelers * form.days;
    const activityTotal = form.activitiesPerPersonDay * form.travelers * form.days;
    const subtotal = transportTotal + stayTotal + foodTotal + activityTotal;
    const bufferTotal = Math.round((subtotal * form.bufferPercent) / 100);
    const grandTotal = subtotal + bufferTotal;
    const perPerson = form.travelers > 0 ? Math.round(grandTotal / form.travelers) : 0;

    return {
      nights,
      subtotal,
      bufferTotal,
      grandTotal,
      perPerson,
      chartData: [
        { name: 'Transport', value: transportTotal },
        { name: 'Accommodation', value: stayTotal },
        { name: 'Food & Dining', value: foodTotal },
        { name: 'Activities', value: activityTotal },
        { name: 'Contingency', value: bufferTotal },
      ].filter((item) => item.value > 0),
    };
  }, [form]);

  const handleSubmitExpense = async (e) => {
    e.preventDefault();
    if (!tripId || !newExp.description.trim() || !newExp.amount) return;
    setExpMsg('');
    const payload = {
      category: newExp.category,
      description: newExp.description.trim(),
      amount: Number(newExp.amount),
      currency: 'INR',
      expenseDate: newExp.expenseDate,
      paymentMethod: 'UPI',
    };
    try {
      if (editingExpenseId) {
        const { data } = await apiClient.put(`/trips/${tripId}/expenses/${editingExpenseId}`, payload);
        setExpenses((prev) => prev.map((x) => (x.id === editingExpenseId ? data : x)));
        setEditingExpenseId(null);
        setExpMsg('Expense updated in MySQL.');
      } else {
        const { data } = await apiClient.post(`/trips/${tripId}/expenses`, payload);
        setExpenses((prev) => [data, ...prev]);
        setExpMsg('Expense saved to MySQL.');
      }
      setNewExp({ category: 'Food', description: '', amount: '', expenseDate: new Date().toISOString().slice(0, 10) });
    } catch (err) {
      setExpMsg(err.message);
    }
  };

  const handleEditExpense = (x) => {
    setEditingExpenseId(x.id);
    setNewExp({
      category: x.category,
      description: x.description,
      amount: String(x.amount),
      expenseDate: x.expenseDate,
    });
  };

  const handleDeleteExpense = async (expenseId) => {
    if (!window.confirm('Delete this expense?')) return;
    try {
      await apiClient.delete(`/trips/${tripId}/expenses/${expenseId}`);
      setExpenses((prev) => prev.filter((x) => x.id !== expenseId));
    } catch (err) {
      setExpMsg(err.message);
    }
  };

  const loggedTotal = expenses.reduce((sum, x) => sum + Number(x.amount), 0);

  return (
    <DashboardLayout
      title="Budget & Expenses"
      subtitle="Estimate your trip cost and track real spending for every trip"
      actions={
        <button onClick={() => setForm(DEFAULTS)} className="btn-secondary">
          <RotateCcw className="h-4 w-4" /> Reset
        </button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="card space-y-5 lg:col-span-6">
          <h2 className="text-lg font-bold text-navy-900">Trip Cost Parameters</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Travelers</label>
              <input type="number" min="1" value={form.travelers} onChange={update('travelers')} className="input-field" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Trip Days</label>
              <input type="number" min="1" value={form.days} onChange={update('days')} className="input-field" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Round-Trip Transport / Person (₹)</label>
              <input type="number" min="0" step="500" value={form.transport} onChange={update('transport')} className="input-field" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Hotel / Night (Total Room, ₹)</label>
              <input type="number" min="0" step="500" value={form.hotelPerNight} onChange={update('hotelPerNight')} className="input-field" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Food / Person / Day (₹)</label>
              <input type="number" min="0" step="100" value={form.foodPerPersonDay} onChange={update('foodPerPersonDay')} className="input-field" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Activities / Person / Day (₹)</label>
              <input type="number" min="0" step="100" value={form.activitiesPerPersonDay} onChange={update('activitiesPerPersonDay')} className="input-field" />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Emergency Buffer: <span className="font-bold text-navy-900">{form.bufferPercent}%</span>
            </label>
            <input type="range" min="0" max="30" value={form.bufferPercent} onChange={update('bufferPercent')} className="w-full accent-navy-900" />
          </div>
        </div>

        <div className="space-y-6 lg:col-span-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-navy-900 p-6 text-white shadow-card">
              <div className="flex items-center justify-between text-navy-200">
                <span className="text-xs font-semibold uppercase tracking-wider">Estimated Total</span>
                <Wallet className="h-4 w-4" />
              </div>
              <p className="mt-2 font-display text-3xl font-extrabold">
                ₹{breakdown.grandTotal.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-navy-200">
                {form.days} days · {breakdown.nights} night(s) · {form.travelers} traveler(s)
              </p>
            </div>
            <div className="card">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Cost Per Traveler</span>
              <p className="mt-2 font-display text-3xl font-extrabold text-navy-900">
                ₹{breakdown.perPerson.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Includes ₹{breakdown.bufferTotal.toLocaleString('en-IN')} buffer
              </p>
            </div>
          </div>

          <div className="card">
            <h3 className="text-base font-bold text-navy-900">Cost Breakdown</h3>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={breakdown.chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={85} paddingAngle={3}>
                    {breakdown.chartData.map((entry, idx) => (
                      <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => `₹${Number(value).toLocaleString('en-IN')}`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Live MySQL Expense Tracker */}
      <div className="card mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-navy-900">Trip Expenses</h2>
          {isAuthenticated && trips.length > 0 && (
            <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="input-field w-auto">
              {trips.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </select>
          )}
        </div>

        {!isAuthenticated ? (
          <p className="mt-2 text-sm text-slate-500">Sign in to log, update, and delete expenses against your saved trips.</p>
        ) : trips.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Save a trip in the Itinerary Planner first to start logging expenses.</p>
        ) : (
          <>
            <form onSubmit={handleSubmitExpense} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-6">
              <select value={newExp.category} onChange={(e) => setNewExp({ ...newExp, category: e.target.value })} className="input-field">
                <option>Food</option>
                <option>Transport</option>
                <option>Accommodation</option>
                <option>Activities</option>
                <option>Shopping</option>
              </select>
              <input type="text" placeholder="Description" value={newExp.description} onChange={(e) => setNewExp({ ...newExp, description: e.target.value })} className="input-field sm:col-span-2" required />
              <input type="number" min="1" placeholder="Amount (₹)" value={newExp.amount} onChange={(e) => setNewExp({ ...newExp, amount: e.target.value })} className="input-field" required />
              <input type="date" value={newExp.expenseDate} onChange={(e) => setNewExp({ ...newExp, expenseDate: e.target.value })} className="input-field" required />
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
                      setNewExp({ category: 'Food', description: '', amount: '', expenseDate: new Date().toISOString().slice(0, 10) });
                    }}
                    className="btn-secondary px-2.5"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>
            {expMsg && <p className="mt-2 text-xs text-emerald-700">{expMsg}</p>}
            <div className="mt-4 flex justify-between text-sm font-semibold text-navy-900">
              <span>Logged Expenses ({expenses.length})</span>
              <span>Total: ₹{loggedTotal.toLocaleString('en-IN')}</span>
            </div>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {expenses.map((x) => (
                <li key={x.id} className="flex items-center justify-between py-2">
                  <span>
                    <strong className="text-navy-900">{x.description}</strong>{' '}
                    <span className="text-xs text-slate-500">({x.category} · {x.expenseDate})</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <strong className="mr-1">₹{Number(x.amount).toLocaleString('en-IN')}</strong>
                    <button onClick={() => handleEditExpense(x)} className="rounded-lg p-1.5 text-slate-500 hover:bg-navy-50 hover:text-navy-900" title="Edit expense">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleDeleteExpense(x.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Delete expense">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
