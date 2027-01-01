import { useEffect, useMemo, useState } from 'react';
import { Users, CheckSquare, Square, Plus, Trash2, Utensils, Star, Leaf, RotateCcw, ArrowRight, Ticket, MapPin, ExternalLink } from 'lucide-react';
import TripBookingsPanel from './TripBookingsPanel';
import apiClient from '../api/apiClient';
import { useCurrency } from '../context/CurrencyContext';
import { buildGoogleMapsPlaceUrl } from '../utils/mapUtils';

function buildDefaultPacking(trip, hasRainRisk) {
  let days = 4;
  if (trip?.startDate && trip?.endDate) {
    const diff =
      (new Date(`${trip.endDate}T00:00:00`) - new Date(`${trip.startDate}T00:00:00`)) / 86400000;
    if (Number.isFinite(diff) && diff >= 0) {
      days = Math.max(1, Math.round(diff) + 1);
    }
  }
  const items = [
    { id: 'doc-1', text: 'ID proof / Passport & printed bookings', category: 'Essentials', checked: false },
    { id: 'doc-2', text: 'Phone charger, adapter & power bank', category: 'Tech', checked: false },
    { id: 'clo-1', text: `${Math.min(days + 1, 8)} comfortable outfits`, category: 'Clothing', checked: false },
    { id: 'clo-2', text: 'Walking shoes / comfortable sandals', category: 'Clothing', checked: false },
    { id: 'med-1', text: 'Personal medicines & small first-aid kit', category: 'Health', checked: false },
    { id: 'hyg-1', text: 'Toiletries, sunscreen & lip balm', category: 'Essentials', checked: false },
    { id: 'fin-1', text: 'UPI / Cards + small emergency cash', category: 'Essentials', checked: false },
  ];
  const dest = `${trip?.destinationName || ''} ${trip?.notes || ''} ${trip?.weatherSummary || ''}`.toLowerCase();
  if (hasRainRisk || /rain|monsoon|drizzle|shower/.test(dest)) {
    items.push({ id: 'wx-rain', text: 'Compact umbrella / rain jacket', category: 'Weather', checked: false });
  }
  if (/manali|shimla|ladakh|spiti|ooty|munnar|darjeeling|gangtok|swiss|alps|mountain|cold|snow/.test(dest)) {
    items.push({ id: 'wx-cold', text: 'Warm jacket / thermal layer & beanie', category: 'Weather', checked: false });
  }
  if (/goa|bali|maldives|andaman|beach|gokarna|santorini|island|kochi/.test(dest)) {
    items.push({ id: 'act-beach', text: 'Swimwear, flip-flops & sunglasses', category: 'Activities', checked: false });
  }
  if (/temple|shirdi|tirupati|varanasi|amritsar|khajuraho|kyoto|rome|cairo|istanbul/.test(dest)) {
    items.push({ id: 'act-modest', text: 'Modest attire / scarf for temples & heritage sites', category: 'Culture', checked: false });
  }
  return items;
}

function computeSettlements(expenses, travelers, payerMap) {
  if (!travelers.length || !expenses.length) return [];
  const total = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const fairShare = total / travelers.length;
  const paid = Object.fromEntries(travelers.map((t) => [t, 0]));
  for (const exp of expenses) {
    const payer = payerMap[exp.id] && paid[payerMap[exp.id]] !== undefined ? payerMap[exp.id] : travelers[0];
    paid[payer] += Number(exp.amount) || 0;
  }
  const debtors = [];
  const creditors = [];
  for (const name of travelers) {
    const diff = paid[name] - fairShare;
    if (diff < -1) debtors.push({ name, amt: -diff });
    else if (diff > 1) creditors.push({ name, amt: diff });
  }
  debtors.sort((a, b) => b.amt - a.amt);
  creditors.sort((a, b) => b.amt - a.amt);
  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const x = Math.min(debtors[i].amt, creditors[j].amt);
    transfers.push({ from: debtors[i].name, to: creditors[j].name, amount: Math.round(x) });
    debtors[i].amt -= x;
    creditors[j].amt -= x;
    if (debtors[i].amt < 1) i++;
    if (creditors[j].amt < 1) j++;
  }
  return transfers;
}

export default function TripToolsPanel({ trip, expenses = [], hasRainRisk = false }) {
  const { formatMoney } = useCurrency();
  const [tab, setTab] = useState('packing');

  // 1. Packing Checklist (persisted per trip)
  const packKey = `voyageai_pack_${trip?.id}`;
  const [checklist, setChecklist] = useState(() => {
    try {
      const saved = window.localStorage.getItem(packKey);
      if (saved) return JSON.parse(saved);
    } catch {}
    return buildDefaultPacking(trip, hasRainRisk);
  });
  const [newItem, setNewItem] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(packKey, JSON.stringify(checklist));
    } catch {}
  }, [packKey, checklist]);

  // 2. Group Expense Splitter (persisted per trip)
  const splitKey = `voyageai_split_${trip?.id}`;
  const [splitState, setSplitState] = useState(() => {
    try {
      const saved = window.localStorage.getItem(splitKey);
      if (saved) return JSON.parse(saved);
    } catch {}
    const count = Math.min(10, Math.max(1, Number(trip?.numTravelers) || 2));
    return {
      members: Array.from({ length: count }, (_, idx) => `Traveler ${idx + 1}`),
      payers: {},
    };
  });
  const [newMember, setNewMember] = useState('');

  useEffect(() => {
    try {
      window.localStorage.setItem(splitKey, JSON.stringify(splitState));
    } catch {}
  }, [splitKey, splitState]);

  const settlements = useMemo(
    () => computeSettlements(expenses, splitState.members, splitState.payers),
    [expenses, splitState]
  );

  // 3. Where to Eat (live DB restaurants)
  const [restaurants, setRestaurants] = useState([]);
  useEffect(() => {
    if (!trip?.destinationId) return;
    let active = true;
    apiClient
      .get(`/destinations/${trip.destinationId}/restaurants`)
      .then(({ data }) => {
        if (active) setRestaurants(Array.isArray(data) ? data : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [trip?.destinationId]);

  const checkedCount = checklist.filter((i) => i.checked).length;

  return (
    <section className="card space-y-3 print:hidden">
      <div className="flex flex-wrap gap-1.5 border-b border-[#E8E4DC]/80 pb-3">
        <button
          type="button"
          onClick={() => setTab('packing')}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
            tab === 'packing' ? 'bg-[#0D5C54] text-white' : 'border border-[#E8E4DC] bg-white text-[#57534E]'
          }`}
        >
          <CheckSquare className="h-3.5 w-3.5" /> Packing List ({checkedCount}/{checklist.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('split')}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
            tab === 'split' ? 'bg-[#0D5C54] text-white' : 'border border-[#E8E4DC] bg-white text-[#57534E]'
          }`}
        >
          <Users className="h-3.5 w-3.5" /> Expense Split
        </button>
        <button
          type="button"
          onClick={() => setTab('food')}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
            tab === 'food' ? 'bg-[#0D5C54] text-white' : 'border border-[#E8E4DC] bg-white text-[#57534E]'
          }`}
        >
          <Utensils className="h-3.5 w-3.5" /> Where to Eat ({restaurants.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('bookings')}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
            tab === 'bookings' ? 'bg-[#0D5C54] text-white' : 'border border-[#E8E4DC] bg-white text-[#57534E]'
          }`}
        >
          <Ticket className="h-3.5 w-3.5" /> Bookings
        </button>
      </div>

      {tab === 'packing' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#57534E]">
              Smart checklist tailored to {trip?.destinationName}
              {hasRainRisk ? ' (rain gear added from live forecast)' : ''}.
            </p>
            <button
              type="button"
              onClick={() => setChecklist(buildDefaultPacking(trip, hasRainRisk))}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#57534E] hover:text-[#0D5C54]"
            >
              <RotateCcw className="h-3 w-3" /> Reset list
            </button>
          </div>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {checklist.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() =>
                    setChecklist((prev) =>
                      prev.map((x) => (x.id === item.id ? { ...x, checked: !x.checked } : x))
                    )
                  }
                  className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs"
                >
                  {item.checked ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-[#0D5C54]" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-[#57534E]/60" />
                  )}
                  <span className={item.checked ? 'line-through text-[#57534E]' : 'text-[#0F172A]'}>
                    {item.text}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setChecklist((prev) => prev.filter((x) => x.id !== item.id))}
                  className="rounded p-1 text-[#78716C] hover:text-rose-600"
                  aria-label="Remove item"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newItem.trim()) return;
              setChecklist((prev) => [
                ...prev,
                { id: `custom-${Date.now()}`, text: newItem.trim(), category: 'Custom', checked: false },
              ]);
              setNewItem('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newItem}
              onChange={(e) => setNewItem(e.target.value)}
              placeholder="Add custom item (e.g. GoPro, hiking poles)..."
              className="input-field"
            />
            <button type="submit" className="btn-primary h-9 shrink-0 px-3.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        </div>
      )}

      {tab === 'split' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {splitState.members.map((m, idx) => (
              <span
                key={`${m}-${idx}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-2.5 py-1 text-xs font-semibold text-[#0D5C54]"
              >
                {m}
                {splitState.members.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSplitState((prev) => {
                        const removed = prev.members[idx];
                        const nextPayers = { ...prev.payers };
                        Object.keys(nextPayers).forEach((expId) => {
                          if (nextPayers[expId] === removed) delete nextPayers[expId];
                        });
                        return {
                          members: prev.members.filter((_, i) => i !== idx),
                          payers: nextPayers,
                        };
                      })
                    }
                    className="ml-0.5 text-[#0D5C54]/70 hover:text-rose-600"
                    aria-label={`Remove ${m}`}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = newMember.trim();
                if (!name || splitState.members.includes(name)) return;
                setSplitState((prev) => ({ ...prev, members: [...prev.members, name] }));
                setNewMember('');
              }}
              className="inline-flex items-center gap-1"
            >
              <input
                type="text"
                value={newMember}
                onChange={(e) => setNewMember(e.target.value)}
                placeholder="Add person"
                className="h-8 w-28 rounded-full border border-[#E8E4DC] bg-white px-2.5 text-xs focus:border-[#0D5C54] focus:outline-none"
              />
              <button type="submit" className="btn-secondary h-8 px-2.5 text-xs">
                + Add
              </button>
            </form>
          </div>

          {expenses.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E8E4DC] bg-[#FAF9F6] p-4 text-center text-xs text-[#57534E]">
              Log trip expenses above to split costs and see who owes whom.
            </p>
          ) : (
            <>
              <div className="space-y-1.5">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#0F172A]">{exp.description || exp.category}</span>
                      <span className="ml-1.5 text-[#57534E]">{formatMoney(exp.amount)}</span>
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#57534E]">
                      Paid by
                      <select
                        value={splitState.payers[exp.id] || splitState.members[0] || ''}
                        onChange={(e) =>
                          setSplitState((prev) => ({
                            ...prev,
                            payers: { ...prev.payers, [exp.id]: e.target.value },
                          }))
                        }
                        className="h-7 rounded-lg border border-[#E8E4DC] bg-white px-2 text-xs font-medium text-[#0F172A]"
                      >
                        {splitState.members.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#D2E7E3] bg-[#EAF4F2]/70 p-3">
                <p className="text-xs font-bold text-[#0D5C54]">Minimum Settlements</p>
                {settlements.length === 0 ? (
                  <p className="mt-1 text-xs text-[#0F172A]">Everyone is settled up!</p>
                ) : (
                  <ul className="mt-1.5 space-y-1">
                    {settlements.map((s, idx) => (
                      <li key={idx} className="flex items-center gap-1.5 text-xs font-medium text-[#0F172A]">
                        <span className="font-bold">{s.from}</span>
                        <ArrowRight className="h-3 w-3 text-[#0D5C54]" />
                        <span className="font-bold">{s.to}</span>
                        <span className="ml-auto font-bold text-[#0D5C54]">{formatMoney(s.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'food' && (
        restaurants.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E8E4DC] bg-[#FAF9F6] p-5 text-center text-xs text-[#57534E]">
            No curated dining spots in the catalog for {trip?.destinationName} yet — try asking Ask AI for food streets!
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {restaurants.map((r) => (
              <div key={r.id} className="rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#0F172A]">{r.name}</p>
                    <p className="text-xs text-[#57534E]">{r.cuisineType} · {r.priceLevel}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {r.vegetarianFriendly && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <Leaf className="h-3 w-3" /> Veg
                      </span>
                    )}
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                      <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" /> {Number(r.rating || 4.3).toFixed(1)}
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#0D5C54]">
                    Avg for two: {formatMoney(r.avgCostForTwo)}
                  </span>
                  <a
                    href={buildGoogleMapsPlaceUrl(r.name, null, null, trip?.destinationName || '', trip?.country || '')}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[#0D5C54] hover:underline"
                  >
                    <MapPin className="h-3 w-3" /> Maps <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'bookings' && <TripBookingsPanel tripId={trip?.id} embedded />}
    </section>
  );
}
