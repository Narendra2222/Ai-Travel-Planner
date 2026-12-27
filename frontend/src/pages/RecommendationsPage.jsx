import { useEffect, useState } from 'react';
import {
  Sparkles,
  Layers,
  GitBranch,
  Users,
  TrendingUp,
  AlertCircle,
  Loader2,
  MapPin,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import StatusBanner from '../components/StatusBanner';
import aiClient from '../api/aiClient';
import apiClient from '../api/apiClient';

const INTERESTS = ['Heritage', 'Beach', 'Mountain', 'Nature', 'Adventure', 'Culture'];

export default function RecommendationsPage() {
  const [metrics, setMetrics] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

  // Load model metrics + prefill user preferences from MySQL if saved
  useEffect(() => {
    aiClient
      .get('/api/ml/metrics')
      .then(({ data }) => setMetrics(data))
      .catch((err) => setError(err.message));

    apiClient
      .get('/preferences')
      .then((res) => {
        if (res.status === 200 && res.data) {
          const p = res.data;
          setForm((prev) => ({
            ...prev,
            budget_inr: Number(p.budgetAmount) || prev.budget_inr,
            num_travelers: p.numTravelers || prev.num_travelers,
            duration_days: p.tripDurationDays || prev.duration_days,
            region_preference: p.regionPreference || prev.region_preference,
            transport_mode: p.transportPreference || prev.transport_mode,
            accommodation_tier: p.accommodationPreference || prev.accommodation_tier,
            interests: p.travelInterests
              ? p.travelInterests.split(',').map((s) => s.trim()).filter((x) => INTERESTS.includes(x))
              : prev.interests,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const toggleInterest = (interest) => {
    setForm((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : [...prev.interests, interest],
    }));
  };

  const handlePredict = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { data } = await aiClient.post('/api/ml/recommend', form);
      setResults(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout
      title="Smart Picks"
      subtitle="Personalized destinations ranked for your budget, interests, and travel style"
    >
      <StatusBanner
        phase="Smart Matching"
        message="Recommendations adapt to your budget, travelers, duration, and interests — with transparent match scores and explanations."
      />

      {error && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Real Model Evaluation Metrics */}
      {metrics && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card">
            <div className="flex items-center gap-2 text-navy-900">
              <Layers className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-wider">K-Means</span>
            </div>
            <p className="mt-2 font-display text-2xl font-extrabold text-navy-900">
              k = {metrics.kmeans.optimal_k}
            </p>
            <p className="text-xs text-slate-500">
              Silhouette: <strong>{metrics.kmeans.silhouette_score}</strong>
            </p>
          </div>

          <div className="card">
            <div className="flex items-center gap-2 text-navy-900">
              <GitBranch className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Random Forest</span>
            </div>
            <p className="mt-2 font-display text-2xl font-extrabold text-navy-900">
              RMSE {metrics.random_forest.rmse}
            </p>
            <p className="text-xs text-slate-500">
              MAE: <strong>{metrics.random_forest.mae}</strong> · R²: <strong>{metrics.random_forest.r2}</strong>
            </p>
          </div>

          {metrics.xgboost && (
            <div className="card">
              <div className="flex items-center gap-2 text-navy-900">
                <TrendingUp className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-wider">XGBoost</span>
              </div>
              <p className="mt-2 font-display text-2xl font-extrabold text-navy-900">
                RMSE {metrics.xgboost.rmse}
              </p>
              <p className="text-xs text-slate-500">
                MAE: <strong>{metrics.xgboost.mae}</strong> · R²: <strong>{metrics.xgboost.r2}</strong>
              </p>
            </div>
          )}

          <div className="card">
            <div className="flex items-center gap-2 text-navy-900">
              <Users className="h-4 w-4" />
              <span className="text-xs font-bold uppercase tracking-wider">Collab. Filtering</span>
            </div>
            <p className="mt-2 font-display text-2xl font-extrabold text-navy-900">
              RMSE {metrics.collaborative_filtering.test_rmse}
            </p>
            <p className="text-xs text-slate-500">
              {metrics.collaborative_filtering.users} users · Sparsity{' '}
              <strong>{(metrics.collaborative_filtering.matrix_sparsity * 100).toFixed(1)}%</strong>
            </p>
          </div>
        </div>
      )}

      {/* Input form */}
      <form onSubmit={handlePredict} className="card mb-6 space-y-4">
        <h2 className="text-base font-bold text-navy-900">Generate Personalized Rankings</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Budget (₹)</label>
            <input
              type="number"
              min="5000"
              step="5000"
              value={form.budget_inr}
              onChange={(e) => setForm({ ...form, budget_inr: Number(e.target.value) })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Travelers</label>
            <input
              type="number"
              min="1"
              max="20"
              value={form.num_travelers}
              onChange={(e) => setForm({ ...form, num_travelers: Number(e.target.value) })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Days</label>
            <input
              type="number"
              min="1"
              max="30"
              value={form.duration_days}
              onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Region</label>
            <select
              value={form.region_preference}
              onChange={(e) => setForm({ ...form, region_preference: e.target.value })}
              className="input-field"
            >
              <option value="BOTH">India & International</option>
              <option value="DOMESTIC">Domestic (India)</option>
              <option value="INTERNATIONAL">International</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((cat) => {
              const active = form.interests.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleInterest(cat)}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-navy-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-navy-200'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <button type="submit" disabled={loading} className="btn-primary px-6">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Scoring...' : 'Get ML Recommendations'}
          </button>
        </div>
      </form>

      {/* Ranked output */}
      {results && (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Ranked by: <strong>{results.models_used.join(' · ')}</strong>
          </p>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {results.recommendations.map((rec) => (
              <div key={rec.destination} className="card-interactive flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-teal-600">
                      Rank #{rec.rank} · {rec.category}
                    </span>
                    <h3 className="mt-0.5 text-lg font-bold text-navy-900">{rec.destination}</h3>
                    <p className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3 w-3" /> {rec.country} · {rec.best_season}
                    </p>
                  </div>
                  <div className="rounded-xl bg-navy-900 px-3 py-1.5 text-center text-white">
                    <span className="block font-display text-lg font-extrabold leading-none">
                      {rec.suitability_percent}%
                    </span>
                    <span className="text-[10px] uppercase text-navy-200">Match</span>
                  </div>
                </div>

                <span className="mt-3 inline-block w-fit rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-semibold text-navy-800">
                  Cluster: {rec.cluster_label}
                </span>

                <p className="mt-3 flex-1 text-xs leading-relaxed text-slate-600">
                  {rec.explanation}
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-[11px]">
                  <div>
                    <span className="block text-slate-400">RF Rating</span>
                    <strong className="text-navy-900">{rec.rf_predicted_rating}/5</strong>
                  </div>
                  <div>
                    <span className="block text-slate-400">XGB Rating</span>
                    <strong className="text-navy-900">
                      {rec.xgb_predicted_rating != null ? `${rec.xgb_predicted_rating}/5` : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-slate-400">Est. Total</span>
                    <strong className="text-navy-900">
                      ₹{Number(rec.estimated_total_cost_inr).toLocaleString('en-IN')}
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
