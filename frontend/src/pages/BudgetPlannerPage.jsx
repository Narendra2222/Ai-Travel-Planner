import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Wallet, RotateCcw, Plus, Trash2, Pencil, Save, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { readDraft, writeDraft } from '../hooks/usePersistedState';
import { toLocalISO } from '../utils/dateUtils';

const COLORS = ['#0D5C54', '#0F172A', '#D97706', '#64748B', '#CBD5E1'];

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

  const draftOwnerRef = useRef(userId);
  useEffect(() => {
    if (draftOwnerRef.current !== userId) {
      draftOwnerRef.current = userId;
      const saved = readDraft('budget_form', userId, null);
      setForm(saved ? { ...DEFAULTS, ...saved } : DEFAULTS);
      return;
    }
    writeDraft('budget_form', userId, form);
  }, [form, userId]);

  const [trips, setTrips] = useState([]);
  const [tripId, setTripId] = useState('');
  const [expenses, setExpenses] = useState([]);
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [newExp, setNewExp] = useState({
    category: 'Food',
    description: '',
    amount: '',
    expenseDate: toLocalISO(),
  });
  const [expMsg, setExpMsg] = useState('');
  const [expErr, setExpErr] = useState('');

  useEffect(() => {
    if (!isAuthenticated) {
      setTrips([]);
      setTripId('');
      setExpenses([]);
      setEditingExpenseId(null);
      setConfirmDeleteId(null);
      return;
    }
    let active = true;
    apiClient
      .get('/trips')
      .then(({ data }) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        setTrips(list);
        setTripId((prev) => (prev && list.some((t) => String(t.id) === prev) ? prev : list[0] ? String(list[0].id) : ''));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    setEditingExpenseId(null);
    setConfirmDeleteId(null);
    if (!isAuthenticated || !tripId) {
      setExpenses([]);
      return;
    }
    let active = true;
    apiClient
      .get(`/trips/${tripId}/expenses`)
      .then(({ data }) => {
        if (active) setExpenses(Array.isArray(data) ? data : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, tripId]);

  const update = (key) => (e) => {
    const raw = Number(e.target.value);
    const val = Number.isFinite(raw) ? Math.max(0, raw) : 0;
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const breakdown = useMemo(() => {
    const travelers = Math.max(1, Number(form.travelers) || 1);
    const days = Math.max(1, Number(form.days) || 1);
    const nights = Math.max(1, days - 1);
    const transportTotal = form.transport * travelers;
    const stayTotal = form.hotelPerNight * nights;
    const foodTotal = form.foodPerPersonDay * travelers * days;
    const activityTotal = form.activitiesPerPersonDay * travelers * days;
    const subtotal = transportTotal + stayTotal + foodTotal + activityTotal;
    const bufferTotal = Math.round((subtotal * form.bufferPercent) / 100);
    const grandTotal = subtotal + bufferTotal;
    const perPerson = Math.round(grandTotal / travelers);

    return {
      nights,
      days,
      travelers,
      subtotal,
      bufferTotal,
      grandTotal,
      perPerson,
      chartData: [
        { name: 'Transport', value: transportTotal },
        { name: 'Stays', value: stayTotal },
        { name: 'Food & Dining', value: foodTotal },
        { name: 'Activities', value: activityTotal },
        { name: 'Buffer', value: bufferTotal },
      ].filter((item) => item.value > 0),
    };
  }, [form]);

  const handleSubmitExpense = async (e) => {
    e.preventDefault();
    setExpMsg('');
    setExpErr('');
    if (!tripId) {
      setExpErr('Select a trip before adding an expense.');
      return;
    }
    if (!newExp.description.trim()) {
      setExpErr('Please add a short description.');
      return;
    }
    const amt = Number(newExp.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setExpErr('Please enter an amount greater than ₹0.');
      return;
    }
    const payload = {
      category: newExp.category,
      description: newExp.description.trim(),
      amount: amt,
      currency: 'INR',
      expenseDate: newExp.expenseDate,
      paymentMethod: 'UPI',
    };
    try {
      if (editingExpenseId) {
        const { data } = await apiClient.put(`/trips/${tripId}/expenses/${editingExpenseId}`, payload);
        setExpenses((prev) => prev.map((x) => (x.id === editingExpenseId ? data : x)));
        setEditingExpenseId(null);
        setExpMsg('Expense updated.');
      } else {
        const { data } = await apiClient.post(`/trips/${tripId}/expenses`, payload);
        setExpenses((prev) => [data, ...prev]);
        setExpMsg('Expense added.');
      }
      setNewExp({
        category: 'Food',
        description: '',
        amount: '',
        expenseDate: toLocalISO(),
      });
    } catch (err) {
      setExpErr(err.message || 'Could not save this expense. Please try again.');
    }
  };

  const handleEditExpense = (x) => {
    setConfirmDeleteId(null);
    setEditingExpenseId(x.id);
    setNewExp({
      category: x.category,
      description: x.description,
      amount: String(x.amount),
      expenseDate: x.expenseDate,
    });
  };

  const handleDeleteExpense = async (expenseId) => {
    setExpErr('');
    setExpMsg('');
    try {
      await apiClient.delete(`/trips/${tripId}/expenses/${expenseId}`);
      setExpenses((prev) => prev.filter((x) => x.id !== expenseId));
      if (editingExpenseId === expenseId) {
        setEditingExpenseId(null);
        setNewExp({ category: 'Food', description: '', amount: '', expenseDate: toLocalISO() });
      }
      setConfirmDeleteId(null);
      setExpMsg('Expense removed.');
    } catch (err) {
      setExpErr(err.message || 'Could not delete expense.');
    }
  };

  const loggedTotal = expenses.reduce((sum, x) => sum + (Number(x.amount) || 0), 0);

  return (
    <DashboardLayout
      title="Budget & Expenses"
      subtitle="Estimate trip costs in rupees and log real spending for every journey."
      actions={
        <button type="button" onClick={() => setForm(DEFAULTS)} className="btn-secondary h-9 py-0 text-xs">
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="card min-w-0 space-y-5 lg:col-span-6">
          <h2 className="text-lg font-bold text-[#0F172A]">Trip Cost Estimator</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="b-travelers" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Travelers
              </label>
              <input id="b-travelers" type="number" min="1" max="50" value={form.travelers} onChange={update('travelers')} className="input-field" />
            </div>
            <div>
              <label htmlFor="b-days" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Trip Days
              </label>
              <input id="b-days" type="number" min="1" max="90" value={form.days} onChange={update('days')} className="input-field" />
            </div>
            <div>
              <label htmlFor="b-transport" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Transport / Person (₹)
              </label>
              <input id="b-transport" type="number" min="0" step="500" value={form.transport} onChange={update('transport')} className="input-field" />
            </div>
            <div>
              <label htmlFor="b-hotel" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Stay / Night (₹)
              </label>
              <input id="b-hotel" type="number" min="0" step="500" value={form.hotelPerNight} onChange={update('hotelPerNight')} className="input-field" />
            </div>
            <div>
              <label htmlFor="b-food" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Food / Person / Day (₹)
              </label>
              <input id="b-food" type="number" min="0" step="100" value={form.foodPerPersonDay} onChange={update('foodPerPersonDay')} className="input-field" />
            </div>
            <div>
              <label htmlFor="b-act" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Activities / Person / Day (₹)
              </label>
              <input id="b-act" type="number" min="0" step="100" value={form.activitiesPerPersonDay} onChange={update('activitiesPerPersonDay')} className="input-field" />
            </div>
          </div>

          <div className="pt-1">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold">
              <label htmlFor="b-buffer" className="uppercase tracking-wider text-[#57534E]">
                Safety Buffer
              </label>
              <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[#0D5C54]">
                {form.bufferPercent}%
              </span>
            </div>
            <input
              id="b-buffer"
              type="range"
              min="0"
              max="30"
              value={form.bufferPercent}
              onChange={update('bufferPercent')}
              className="editorial-range"
            />
          </div>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-[#0B3A36] p-6 text-white shadow-editorial">
              <div className="flex items-center justify-between text-[#BFE2DC]">
                <span className="text-xs font-semibold uppercase tracking-wider">Estimated Total</span>
                <Wallet className="h-4 w-4" />
              </div>
              <p className="mt-2 font-editorial text-4xl font-normal text-white">
                ₹{breakdown.grandTotal.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-[#E0EFEA]">
                {breakdown.days} days · {breakdown.nights} night(s) · {breakdown.travelers} traveler(s)
              </p>
            </div>
            <div className="card">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Cost Per Traveler
              </span>
              <p className="mt-2 font-editorial text-4xl font-normal text-[#0F172A]">
                ₹{breakdown.perPerson.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                Includes ₹{breakdown.bufferTotal.toLocaleString('en-IN')} buffer
              </p>
            </div>
          </div>

          <div className="card min-w-0">
            <h3 className="text-base font-bold text-[#0F172A]">Cost Breakdown</h3>
            {breakdown.chartData.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-[#57534E]">
                Enter values above to preview your cost chart.
              </div>
            ) : (
              <div className="mt-3 h-64 w-full min-w-0 sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={breakdown.chartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {breakdown.chartData.map((entry, idx) => (
                        <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => `₹${Number(value).toLocaleString('en-IN')}`}
                      contentStyle={{
                        borderRadius: '14px',
                        border: '1px solid #E8E4DC',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Trip Expenses Tracker */}
      <div className="card mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Trip Expenses</h2>
            <p className="text-xs text-[#57534E]">Log meals, tickets, stays, and shopping against any saved trip.</p>
          </div>
          {isAuthenticated && trips.length > 0 && (
            <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="input-field w-full sm:w-auto">
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {!isAuthenticated ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAF9F6] p-5">
            <p className="text-sm text-[#57534E]">
              Sign in to log, update, and track expenses against your saved trips.
            </p>
            <Link to="/login" className="btn-primary h-9 px-4 py-0 text-xs">
              Sign In
            </Link>
          </div>
        ) : trips.length === 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAF9F6] p-5">
            <p className="text-sm text-[#57534E]">
              Save your first trip in Trip Planner to start tracking real spending.
            </p>
            <Link to="/itinerary" className="btn-primary h-9 px-4 py-0 text-xs">
              Plan your first trip →
            </Link>
          </div>
        ) : (
          <>
            {expErr && (
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{expErr}</span>
              </div>
            )}
            {expMsg && (
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] px-4 py-2.5 text-xs font-medium text-[#0D5C54]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{expMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmitExpense} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-6">
              <select
                value={newExp.category}
                onChange={(e) => setNewExp({ ...newExp, category: e.target.value })}
                className="input-field"
              >
                <option>Food</option>
                <option>Transport</option>
                <option>Accommodation</option>
                <option>Activities</option>
                <option>Shopping</option>
              </select>
              <input
                type="text"
                placeholder="Description"
                value={newExp.description}
                onChange={(e) => setNewExp({ ...newExp, description: e.target.value })}
                className="input-field sm:col-span-2"
                required
              />
              <input
                type="number"
                min="0.01"
                step="0.01"
                placeholder="Amount (₹)"
                value={newExp.amount}
                onChange={(e) => setNewExp({ ...newExp, amount: e.target.value })}
                className="input-field"
                required
              />
              <input
                type="date"
                value={newExp.expenseDate}
                onChange={(e) => setNewExp({ ...newExp, expenseDate: e.target.value })}
                className="input-field"
                required
              />
              <div className="flex gap-1.5">
                <button type="submit" className="btn-primary flex-1 px-3">
                  {editingExpenseId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {editingExpenseId ? 'Save' : 'Add'}
                </button>
                {editingExpenseId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingExpenseId(null);
                      setNewExp({
                        category: 'Food',
                        description: '',
                        amount: '',
                        expenseDate: toLocalISO(),
                      });
                    }}
                    className="btn-secondary px-2.5"
                    aria-label="Cancel edit"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </form>

            <div className="mt-5 flex justify-between border-t border-[#E8E4DC]/80 pt-4 text-sm font-semibold text-[#0F172A]">
              <span>Logged Expenses ({expenses.length})</span>
              <span>Total: ₹{loggedTotal.toLocaleString('en-IN')}</span>
            </div>

            {expenses.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-[#FAF9F6] px-4 py-4 text-center text-xs text-[#57534E]">
                No expenses logged for this trip yet.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-[#E8E4DC]/70 text-sm">
                {expenses.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span className="min-w-0">
                      <strong className="text-[#0F172A]">{x.description}</strong>{' '}
                      <span className="text-xs text-[#57534E]">
                        ({x.category} · {x.expenseDate})
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <strong className="mr-1 text-[#0F172A]">
                        ₹{Number(x.amount).toLocaleString('en-IN')}
                      </strong>
                      {confirmDeleteId === x.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(x.id)}
                            className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-full border border-[#E8E4DC] px-2.5 py-1 text-[11px] font-semibold text-[#57534E]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleEditExpense(x)}
                            className="rounded-full p-1.5 text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#0F172A]"
                            title="Edit expense"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(x.id)}
                            className="rounded-full p-1.5 text-[#57534E] hover:bg-rose-50 hover:text-rose-600"
                            title="Delete expense"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
