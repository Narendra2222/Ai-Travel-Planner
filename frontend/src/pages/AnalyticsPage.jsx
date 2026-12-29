import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { BarChart3, RefreshCw, AlertCircle, Loader2, TrendingUp } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import apiClient from '../api/apiClient';

const COLORS = ['#0D5C54', '#0F172A', '#D97706', '#64748B', '#CBD5E1'];

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLive = (forceFresh = false) => {
    setLoading(true);
    setError('');
    apiClient
      .get('/analytics/live', forceFresh ? { skipCache: true } : undefined)
      .then(({ data: res }) => setData(res))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLive(false);
  }, []);

  return (
    <DashboardLayout
      title="Travel Insights"
      subtitle="Live stats calculated in real time from your destinations, saved trips, and expenses"
      actions={
        <button onClick={() => loadLive(true)} disabled={loading} className="btn-primary h-9 py-0">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      }
    >
      {error && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="flex items-center justify-center py-10 text-[#0D5C54]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading live insights...
        </div>
      ) : !data ? (
        <div className="card text-center">
          <BarChart3 className="mx-auto h-10 w-10 text-[#A8A29E]" />
          <p className="mt-3 font-semibold text-[#0F172A]">Insights unavailable</p>
          <p className="mt-1 text-sm text-[#57534E]">
            Unable to load live travel insights right now. Please try refreshing shortly.
          </p>
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {/* Live KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[
              {
                label: 'Destinations',
                value: data.kpis.total_destinations,
                sub: `${data.kpis.domestic_destinations} domestic · ${data.kpis.international_destinations} global`,
              },
              {
                label: 'Saved Trips',
                value: data.kpis.total_trips,
                sub: `${data.kpis.saved_bookmarks} bookmarked places`,
              },
              {
                label: 'Typical Daily Cost',
                value: `₹${Number(data.kpis.median_daily_cost_inr).toLocaleString('en-IN')}`,
                sub: `Avg rating: ${data.kpis.avg_rating} / 5`,
              },
              {
                label: 'Logged Spending',
                value: `₹${Number(data.kpis.total_expenses_inr).toLocaleString('en-IN')}`,
                sub: `Avg trip budget: ₹${Number(data.kpis.avg_planned_budget_inr).toLocaleString('en-IN')}`,
              },
            ].map((k) => (
              <div key={k.label} className="card">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                  {k.label}
                </span>
                <p className="mt-2 font-display text-2xl font-bold text-[#0F172A]">{k.value}</p>
                <p className="mt-1 text-xs text-[#57534E]">{k.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Popularity by Category */}
            <div className="card">
              <h3 className="text-base font-bold text-[#0F172A]">Popularity by Travel Style</h3>
              <div className="mt-4 h-72 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.by_category}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DC" />
                    <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#57534E' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#57534E' }} />
                    <Tooltip contentStyle={{ borderRadius: '14px', border: '1px solid #E8E4DC', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="avg_popularity" name="Avg Popularity" fill="#0D5C54" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Best Seasons & Planned Trips */}
            <div className="card">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
                <TrendingUp className="h-4 w-4 text-teal-600" /> Best Months to Travel
              </h3>
              <div className="mt-4 h-72 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.seasonal_trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DC" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#57534E' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#57534E' }} />
                    <Tooltip contentStyle={{ borderRadius: '14px', border: '1px solid #E8E4DC', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      type="monotone"
                      dataKey="recommended_places"
                      name="Great Places to Visit"
                      stroke="#0D5C54"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="trips"
                      name="Planned Trips"
                      stroke="#D97706"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Budget Tiers */}
            <div className="card">
              <h3 className="text-base font-bold text-[#0F172A]">Destinations by Daily Budget</h3>
              <div className="mt-4 h-72 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    {(() => {
                      const nonEmptyTiers = (data.budget_tiers || []).filter((t) => t.count > 0);
                      return (
                        <Pie
                          data={nonEmptyTiers}
                          dataKey="count"
                          nameKey="tier"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={88}
                          paddingAngle={3}
                        >
                          {nonEmptyTiers.map((t, i) => (
                            <Cell key={t.tier} fill={COLORS[i % COLORS.length]} />
                          ))}
                        </Pie>
                      );
                    })()}
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Avg Daily Cost by Category */}
            <div className="card">
              <h3 className="text-base font-bold text-[#0F172A]">Average Daily Cost (₹) by Style</h3>
              <div className="mt-4 h-72 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.by_category}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8E4DC" />
                    <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#57534E' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#57534E' }} />
                    <Tooltip
                      formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`}
                      contentStyle={{ borderRadius: '14px', border: '1px solid #E8E4DC', fontSize: '12px' }}
                    />
                    <Bar dataKey="avg_daily_cost_inr" name="Avg Daily Cost (₹)" fill="#0F172A" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Live Top Destinations (Cards on mobile, Table on tablet/desktop) */}
          <div className="card">
            <h3 className="text-base font-bold text-[#0F172A]">Top Rated Destinations</h3>

            <ul className="mt-4 space-y-2.5 md:hidden">
              {data.top_destinations.map((d) => (
                <li
                  key={d.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#0F172A]">{d.name}</p>
                    <p className="mt-0.5 truncate text-xs text-[#57534E]">
                      {d.country} · {d.category} · {d.best_season}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-[#0F172A]">
                      ₹{Number(d.avg_daily_cost_inr).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[11px] font-semibold text-[#B45309]">★ {d.rating}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E8E4DC]/70 text-xs uppercase tracking-wider text-[#78716C]">
                    <th className="pb-2.5">Destination</th>
                    <th className="pb-2.5">Country</th>
                    <th className="pb-2.5">Style</th>
                    <th className="pb-2.5">Best Season</th>
                    <th className="pb-2.5 text-right">Rating</th>
                    <th className="pb-2.5 text-right">Daily Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E4DC]/70">
                  {data.top_destinations.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 font-semibold text-[#0F172A]">{d.name}</td>
                      <td className="py-2.5 text-[#57534E]">{d.country}</td>
                      <td className="py-2.5 text-[#57534E]">{d.category}</td>
                      <td className="py-2.5 text-[#57534E]">{d.best_season}</td>
                      <td className="py-2.5 text-right">{d.rating}</td>
                      <td className="py-2.5 text-right">
                        ₹{Number(d.avg_daily_cost_inr).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
