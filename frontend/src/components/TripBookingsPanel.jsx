import { useCallback, useEffect, useState } from 'react';
import { Ticket, Plus, Trash2, CheckCircle2, AlertCircle, Loader2, Plane, TrainFront, Hotel, Bus, Car, Compass } from 'lucide-react';
import apiClient from '../api/apiClient';
import { useCurrency } from '../context/CurrencyContext';

const TYPES = ['FLIGHT', 'TRAIN', 'HOTEL', 'BUS', 'CAR', 'ACTIVITY'];
const STATUSES = ['CONFIRMED', 'PENDING', 'CANCELLED'];

function typeIcon(t) {
  switch (String(t || '').toUpperCase()) {
    case 'FLIGHT': return Plane;
    case 'TRAIN': return TrainFront;
    case 'HOTEL': return Hotel;
    case 'BUS': return Bus;
    case 'CAR': return Car;
    default: return Compass;
  }
}

const EMPTY = {
  bookingType: 'FLIGHT',
  providerName: '',
  referenceCode: '',
  checkInDate: '',
  checkOutDate: '',
  amount: '',
  status: 'CONFIRMED',
};

export default function TripBookingsPanel({ tripId, embedded = false }) {
  const { formatMoney } = useCurrency();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [confirmId, setConfirmId] = useState(null);

  const loadBookings = useCallback(() => {
    if (!tripId) return;
    setLoading(true);
    apiClient
      .get(`/trips/${tripId}/bookings`)
      .then(({ data }) => setBookings(Array.isArray(data) ? data : []))
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  }, [tripId]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setMsg('');
    if (!form.providerName.trim() || !form.referenceCode.trim()) {
      setError('Enter both provider name and PNR / booking reference.');
      return;
    }
    const amt = Number(form.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      setError('Enter a valid amount.');
      return;
    }
    setSaving(true);
    try {
      await apiClient.post(`/trips/${tripId}/bookings`, {
        bookingType: form.bookingType,
        providerName: form.providerName.trim(),
        referenceCode: form.referenceCode.trim(),
        checkInDate: form.checkInDate || null,
        checkOutDate: form.checkOutDate || null,
        amount: amt,
        currency: 'INR',
        status: form.status,
      });
      setForm(EMPTY);
      setShowForm(false);
      setMsg('Booking added to wallet.');
      loadBookings();
    } catch (err) {
      setError(err.message || 'Could not save booking.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      await apiClient.delete(`/trips/${tripId}/bookings/${id}`);
      setBookings((prev) => prev.filter((b) => b.id !== id));
      setConfirmId(null);
    } catch (err) {
      setError(err.message || 'Could not delete booking.');
    }
  };

  const totalBooked = bookings.reduce((s, b) => s + (Number(b.amount) || 0), 0);

  return (
    <div className={embedded ? 'space-y-3 print:hidden' : 'card space-y-3 print:hidden'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {!embedded && (
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F172A] sm:text-lg">
              <Ticket className="h-4 w-4 text-[#0D5C54]" /> Bookings &amp; PNR Wallet
            </h2>
          )}
          <p className="text-xs text-[#57534E]">
            Keep flight, train, hotel, and tour confirmation codes in one place.
            {totalBooked > 0 ? ` Total: ${formatMoney(totalBooked)}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="btn-soft-teal h-8 px-3 text-xs"
        >
          <Plus className="h-3.5 w-3.5" /> {showForm ? 'Cancel' : 'Add Booking'}
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#D2E7E3] bg-[#EAF4F2] px-3 py-2 text-xs font-medium text-[#0D5C54]">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSave} className="grid gap-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] p-3.5 sm:grid-cols-3">
          <select
            value={form.bookingType}
            onChange={(e) => setForm((p) => ({ ...p, bookingType: e.target.value }))}
            className="input-field"
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Provider (e.g. IndiGo, Taj)"
            value={form.providerName}
            onChange={(e) => setForm((p) => ({ ...p, providerName: e.target.value }))}
            className="input-field"
            required
          />
          <input
            type="text"
            placeholder="PNR / Ref Code"
            value={form.referenceCode}
            onChange={(e) => setForm((p) => ({ ...p, referenceCode: e.target.value }))}
            className="input-field uppercase"
            required
          />
          <input
            type="date"
            value={form.checkInDate}
            onChange={(e) => setForm((p) => ({ ...p, checkInDate: e.target.value }))}
            className="input-field"
            aria-label="Check-in or departure date"
          />
          <input
            type="date"
            value={form.checkOutDate}
            onChange={(e) => setForm((p) => ({ ...p, checkOutDate: e.target.value }))}
            className="input-field"
            aria-label="Check-out or return date"
          />
          <input
            type="number"
            min="0"
            step="any"
            placeholder="Amount (₹)"
            value={form.amount}
            onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
            className="input-field"
            required
          />
          <select
            value={form.status}
            onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            className="input-field"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <div className="flex items-center sm:col-span-2 sm:justify-end">
            <button type="submit" disabled={saving} className="btn-primary h-9 w-full sm:w-auto">
              {saving ? 'Saving...' : 'Save Booking'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center py-4 text-xs text-[#57534E]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0D5C54]" /> Loading bookings...
        </div>
      ) : bookings.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#E8E4DC] bg-[#FAF9F6] px-4 py-5 text-center text-xs text-[#57534E]">
          No bookings saved yet. Add your flight PNR, hotel reservation, or train ticket above.
        </p>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {bookings.map((b) => {
            const Icon = typeIcon(b.bookingType);
            return (
              <div key={b.id} className="flex flex-col justify-between gap-2 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6]/70 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF4F2] text-[#0D5C54]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#0F172A]">{b.providerName}</p>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0D5C54]">
                        {b.bookingType} · Ref: {b.referenceCode}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-[#D2E7E3] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0D5C54]">
                    {b.status}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-[#E8E4DC]/70 pt-2 text-xs">
                  <div className="text-[#57534E]">
                    <span className="font-bold text-[#0F172A]">{formatMoney(b.amount)}</span>
                    {b.checkInDate && <span> · {b.checkInDate}{b.checkOutDate ? ` → ${b.checkOutDate}` : ''}</span>}
                  </div>
                  {confirmId === b.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(b.id)}
                        className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className="rounded-full border border-[#E8E4DC] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#57534E]"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(b.id)}
                      className="rounded-lg p-1 text-[#78716C] hover:bg-rose-50 hover:text-rose-600"
                      title="Remove booking"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
