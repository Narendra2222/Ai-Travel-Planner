import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  AlertCircle,
  Loader2,
  MapPin,
  CalendarPlus,
  MessageSquare,
  Sun,
  Wallet,
  Compass,
  History,
  Trash2,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import aiClient from '../api/aiClient';
import apiClient from '../api/apiClient';
import { useCurrency } from '../context/CurrencyContext';

const INTERESTS = ['Heritage', 'Beach', 'Mountain', 'Nature', 'Adventure', 'Culture'];

function friendlyMatchLabel(rec, budgetInr) {
  const pct = Math.round(Number(rec.suitability_percent) || 0);
  const est = Number(rec.estimated_total_cost_inr) || 0;
  if (budgetInr > 0 && est > 0 && est <= budgetInr) {
    return `${pct}% match · Great for your budget`;
  }
  if (pct >= 88) {
    return `${pct}% match · Top fit for your style`;
  }
  if (rec.best_season) {
    return `${pct}% match · Best in ${rec.best_season}`;
  }
  return `${pct}% match · Worth exploring`;
}

function formatFriendlyReason(rec) {
  const raw = String(rec.explanation || '').trim();
  const hasJargon = /\b(k-?means|random\s*forest|xgboost|xgb|rf\b|rmse|mae|r²|svd|collab|cluster|model)/i.test(raw);
  if (raw && !hasJargon) return raw;
  const parts = [];
  if (rec.category) parts.push(`Ideal for ${rec.category.toLowerCase()} lovers`);
  if (rec.best_season) parts.push(`most enjoyable during ${rec.best_season}`);
  if (rec.estimated_total_cost_inr) {
    parts.push(`around ₹${Number(rec.estimated_total_cost_inr).toLocaleString('en-IN')} total`);
  }
  return parts.length > 0 ? `${parts.join(', ')}.` : 'A well-rated getaway matched to your preferences.';
}

export default function RecommendationsPage() {
  const navigate = useNavigate();
  const { formatMoney } = useCurrency();
  const [results, setResults] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [validationMsg, setValidationMsg] = useState('');

  const loadHistory = () => {
    apiClient
      .get('/recommendations/history')
      .then(({ data }) => {
        if (Array.isArray(data)) setHistory(data);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const [form, setForm] = useState({
    budget_inr: 50000,
    num_travelers: 2,
    duration_days: 5,
    region_preference: 'BOTH',
    interests: ['Heritage', 'Beach'],
    transport_mode: 'FLIGHT',
    accommodation_tier: 'MID_RANGE',
    season: 'Winter',
    top_n: 6,
  });

  // Prefill user preferences quietly if saved
  useEffect(() => {
    apiClient
      .get('/preferences')
      .then((res) => {
        if (res.status === 200 && res.data) {
          const p = res.data;
          const matchedInterests = p.travelInterests
            ? p.travelInterests
                .split(',')
                .map((s) => s.trim())
                .filter((x) => INTERESTS.includes(x))
            : [];
          setForm((prev) => ({
            ...prev,
            budget_inr: Number(p.budgetAmount) || prev.budget_inr,
            num_travelers: p.numTravelers || prev.num_travelers,
            duration_days: p.tripDurationDays || prev.duration_days,
            region_preference: p.regionPreference || prev.region_preference,
            transport_mode: p.transportPreference || prev.transport_mode,
            accommodation_tier: p.accommodationPreference || prev.accommodation_tier,
            interests: matchedInterests.length > 0 ? matchedInterests : prev.interests,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const toggleInterest = (interest) => {
    setValidationMsg('');
    setForm((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : [...prev.interests, interest],
    }));
  };

  const handlePredict = async (e) => {
    e.preventDefault();
    setError('');
    setValidationMsg('');

    if (!Number.isFinite(form.budget_inr) || form.budget_inr < 5000) {
      setValidationMsg('Please enter a total budget of at least ₹5,000.');
      return;
    }
    if (form.num_travelers < 1 || form.num_travelers > 20) {
      setValidationMsg('Travelers should be between 1 and 20.');
      return;
    }
    if (form.duration_days < 1 || form.duration_days > 30) {
      setValidationMsg('Trip duration should be between 1 and 30 days.');
      return;
    }
    if (form.interests.length === 0) {
      setValidationMsg('Choose at least one travel style so we can match destinations to you.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await aiClient.post('/api/ml/recommend', form);
      setResults(data);
      const top = (data?.recommendations || []).slice(0, 6);
      if (top.length > 0) {
        apiClient
          .post('/recommendations/history', {
            picks: top.map((r, idx) => ({
              destinationName: r.destination,
              suitabilityScore: Math.min(1, Math.max(0, (Number(r.suitability_percent) || 85) / 100)),
              rankPosition: r.rank || idx + 1,
              explanation: formatFriendlyReason(r).slice(0, 480),
              modelName: 'SmartPicks-Hybrid',
            })),
          })
          .then(() => loadHistory())
          .catch(() => {});
      }
    } catch (err) {
      setError(err.message || 'Unable to find recommendations right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const recs = results?.recommendations || [];

  return (
    <DashboardLayout
      title="Smart Picks"
      subtitle="Tell us your budget, dates, and travel style to discover destinations picked for you."
    >
      {error && (
        <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {validationMsg && (
        <div className="mb-6 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{validationMsg}</span>
        </div>
      )}

      {/* Clean, friendly preferences form */}
      <form onSubmit={handlePredict} className="card mb-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="sp-budget" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Total Budget (₹)
            </label>
            <input
              id="sp-budget"
              type="number"
              min="5000"
              step="any"
              value={form.budget_inr}
              onChange={(e) => setForm({ ...form, budget_inr: Number(e.target.value) })}
              className="input-field font-medium"
            />
          </div>
          <div>
            <label htmlFor="sp-travelers" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Travelers
            </label>
            <input
              id="sp-travelers"
              type="number"
              min="1"
              max="20"
              value={form.num_travelers}
              onChange={(e) => setForm({ ...form, num_travelers: Number(e.target.value) })}
              className="input-field font-medium"
            />
          </div>
          <div>
            <label htmlFor="sp-days" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Days
            </label>
            <input
              id="sp-days"
              type="number"
              min="1"
              max="30"
              value={form.duration_days}
              onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })}
              className="input-field font-medium"
            />
          </div>
          <div>
            <label htmlFor="sp-region" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Region
            </label>
            <select
              id="sp-region"
              value={form.region_preference}
              onChange={(e) => setForm({ ...form, region_preference: e.target.value })}
              className="input-field font-medium"
            >
              <option value="BOTH">India &amp; International</option>
              <option value="DOMESTIC">Within India</option>
              <option value="INTERNATIONAL">International</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E8E4DC]/80 pt-5">
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Pick your styles
            </span>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((cat) => {
                const active = form.interests.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleInterest(cat)}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition active:scale-95 ${
                      active
                        ? 'bg-[#0F172A] text-white shadow-sm'
                        : 'border border-[#E8E4DC] bg-[#FAF9F6] text-[#57534E] hover:border-[#0D5C54]/40 hover:text-[#0F172A]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary px-6 py-3">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Finding matches...' : 'Find My Matches'}
          </button>
        </div>
      </form>

      {/* Loading / Empty / Results */}
      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-60 animate-pulse rounded-2xl border border-[#E8E4DC] bg-white/70" />
          ))}
        </div>
      ) : !results ? (
        <div className="card flex flex-col items-center justify-center py-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EAF4F2] text-[#0D5C54]">
            <Compass className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-[#0F172A]">Ready to find your next getaway?</h2>
          <p className="mt-1.5 max-w-md text-sm text-[#57534E]">
            Adjust your budget, travelers, days, and favorite styles above, then tap{' '}
            <strong className="text-[#0F172A]">Find My Matches</strong> for tailored suggestions.
          </p>
        </div>
      ) : recs.length === 0 ? (
        <div className="card py-8 text-center">
          <p className="text-base font-bold text-[#0F172A]">No matches found for those filters</p>
          <p className="mt-1 text-sm text-[#57534E]">
            Try increasing your budget slightly or switching region to India &amp; International.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#0F172A]">
              Top {recs.length} picks for you
            </h2>
            <p className="text-xs text-[#57534E]">
              Sorted by budget fit, season, and your selected travel styles
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {recs.map((rec) => {
              const estTotal = Number(rec.estimated_total_cost_inr) || 0;
              const matchTag = friendlyMatchLabel(rec, form.budget_inr);
              return (
                <article
                  key={rec.destination}
                  className="flex flex-col rounded-2xl border border-[#E8E4DC] bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-[#D3CDC2] hover:shadow-card-hover"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF4F2] px-3 py-1 text-[11px] font-semibold text-[#0D5C54]">
                      <Sparkles className="h-3 w-3" />
                      {matchTag}
                    </span>
                    <span className="text-xs font-semibold text-[#57534E]">#{rec.rank}</span>
                  </div>

                  <div className="mt-3.5">
                    <h3 className="text-xl font-bold text-[#0F172A]">{rec.destination}</h3>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#57534E]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{rec.country}</span>
                      {rec.category && <span>· {rec.category}</span>}
                    </p>
                  </div>

                  <p className="mt-3 flex-1 text-sm leading-relaxed text-[#57534E]">
                    {formatFriendlyReason(rec)}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FAF9F6] px-3.5 py-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                      <Wallet className="h-3.5 w-3.5 text-[#0D5C54]" />
                      {estTotal > 0 ? `Est. ${formatMoney(estTotal)}` : 'Flexible budget'}
                    </span>
                    {rec.best_season && (
                      <span className="inline-flex items-center gap-1 text-[#57534E]">
                        <Sun className="h-3.5 w-3.5 text-[#D97706]" />
                        {rec.best_season}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-[#E8E4DC]/80 pt-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/chatbot?dest=${encodeURIComponent(rec.destination)}&country=${encodeURIComponent(
                            rec.country || ''
                          )}&category=${encodeURIComponent(rec.category || '')}&auto=1`
                        )
                      }
                      className="btn-secondary h-9 flex-1 px-3 py-0 text-xs"
                    >
                      <MessageSquare className="h-3.5 w-3.5 text-[#0D5C54]" />
                      Ask AI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const daily =
                          form.duration_days > 0 && form.num_travelers > 0 && estTotal > 0
                            ? Math.round(estTotal / (form.duration_days * form.num_travelers))
                            : 3500;
                        const params = new URLSearchParams({
                          dest: rec.destination,
                          category: rec.category || '',
                          days: String(form.duration_days),
                          cost: String(daily),
                          season: rec.best_season || '',
                          auto: '1',
                        });
                        navigate(`/itinerary?${params.toString()}`);
                      }}
                      className="btn-dark h-9 flex-1 px-3 py-0 text-xs"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      Plan Trip
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {history.length > 0 && (
        <section className="card mt-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E8E4DC]/80 pb-3">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F172A]">
              <History className="h-4 w-4 text-[#0D5C54]" /> Saved Pick History
            </h2>
            <span className="text-xs text-[#57534E]">{history.length} saved</span>
          </div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {history.slice(0, 9).map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0F172A]">{h.destinationName}</p>
                  <p className="truncate text-xs text-[#57534E]">
                    {h.country} · {Math.round(Number(h.suitabilityScore || 0) * 100)}% match · {formatMoney(h.avgDailyCost)}/day
                  </p>
                </div>
                <button
                  type="button"
                  title="Remove saved pick"
                  onClick={() =>
                    apiClient
                      .delete(`/recommendations/history/${h.id}`)
                      .then(() => setHistory((prev) => prev.filter((x) => x.id !== h.id)))
                      .catch(() => {})
                  }
                  className="rounded-lg p-1.5 text-[#78716C] hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </DashboardLayout>
  );
}
