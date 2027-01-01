import { useEffect, useState } from 'react';
import { X, Utensils, Star, MessageSquarePlus, Leaf, Trash2, Loader2, AlertCircle, MapPin, ExternalLink } from 'lucide-react';
import apiClient from '../api/apiClient';
import aiClient from '../api/aiClient';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { buildGoogleMapsPlaceUrl } from '../utils/mapUtils';

/**
 * Slide-over / modal showing real database Restaurants ("Where to Eat")
 * and Community Traveler Reviews for any catalog destination.
 */
export default function DestinationInfoModal({ open, onClose, destination, initialTab = 'food' }) {
  const { isAuthenticated, user } = useAuth();
  const { formatMoney } = useCurrency();
  const [tab, setTab] = useState(initialTab);
  const [restaurants, setRestaurants] = useState([]);
  const [reviewData, setReviewData] = useState({ totalReviews: 0, averageRating: 0, reviews: [] });
  const [sentimentData, setSentimentData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ rating: 5, title: '', comment: '', visitedSeason: 'Oct-Mar' });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setError('');
    setSavedMsg('');
  }, [open, initialTab, destination?.id]);

  useEffect(() => {
    if (!open || !destination?.id) {
      setRestaurants([]);
      setReviewData({ totalReviews: 0, averageRating: 0, reviews: [] });
      setSentimentData(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    setRestaurants([]);
    setReviewData({ totalReviews: 0, averageRating: 0, reviews: [] });
    setSentimentData(null);
    Promise.all([
      apiClient.get(`/destinations/${destination.id}/restaurants`).then((r) => r.data).catch(() => []),
      apiClient.get(`/destinations/${destination.id}/reviews`).then((r) => r.data).catch(() => ({ totalReviews: 0, averageRating: 0, reviews: [] })),
    ])
      .then(([rests, revs]) => {
        if (!active) return;
        setRestaurants(Array.isArray(rests) ? rests : []);
        setReviewData({
          totalReviews: revs?.totalReviews ?? 0,
          averageRating: revs?.averageRating ?? 0,
          reviews: Array.isArray(revs?.reviews) ? revs.reviews : [],
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, destination?.id]);

  // Run lightweight travel-domain sentiment analysis across loaded reviews
  useEffect(() => {
    const reviews = reviewData?.reviews || [];
    if (!open || reviews.length === 0) {
      setSentimentData(null);
      return undefined;
    }
    let active = true;
    const validReviews = reviews
      .slice(0, 100)
      .map((rev) => ({
        id: rev.id,
        text: [rev.title, rev.comment].filter(Boolean).join('. ').trim().slice(0, 2500),
        rating: rev.rating,
      }))
      .filter((r) => r.text.length > 0);
    if (validReviews.length === 0) {
      setSentimentData(null);
      return undefined;
    }
    const payload = { reviews: validReviews };
    aiClient
      .post('/api/nlp/sentiment', payload, { timeout: 8000 })
      .then(({ data }) => {
        if (active) setSentimentData(data || null);
      })
      .catch(() => {
        if (active) setSentimentData(null);
      });
    return () => {
      active = false;
    };
  }, [open, reviewData?.reviews]);

  if (!open || !destination) return null;

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    if (!form.comment.trim()) {
      setError('Please write a short comment.');
      return;
    }
    setSaving(true);
    try {
      await apiClient.post(`/destinations/${destination.id}/reviews`, {
        rating: Number(form.rating),
        title: form.title.trim() || undefined,
        comment: form.comment.trim(),
        visitedSeason: form.visitedSeason,
      });
      const { data } = await apiClient.get(`/destinations/${destination.id}/reviews`);
      setReviewData({
        totalReviews: data?.totalReviews ?? 0,
        averageRating: data?.averageRating ?? 0,
        reviews: Array.isArray(data?.reviews) ? data.reviews : [],
      });
      setForm({ rating: 5, title: '', comment: '', visitedSeason: 'Oct-Mar' });
      setSavedMsg('Your review has been saved!');
    } catch (err) {
      setError(err.message || 'Could not save review.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    setError('');
    try {
      await apiClient.delete(`/destinations/${destination.id}/reviews/${reviewId}`);
      const { data } = await apiClient.get(`/destinations/${destination.id}/reviews`);
      setReviewData({
        totalReviews: data?.totalReviews ?? 0,
        averageRating: data?.averageRating ?? 0,
        reviews: Array.isArray(data?.reviews) ? data.reviews : [],
      });
    } catch (err) {
      setError(err.message || 'Could not delete review.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-3 backdrop-blur-sm sm:p-5">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-editorial">
        <div className="flex items-center justify-between border-b border-[#E8E4DC] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate font-display text-lg font-bold text-[#0F172A]">
              {destination.name}
            </h2>
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-[#57534E]">
              <span>{destination.country} · Local dining &amp; traveler reviews</span>
              <a
                href={buildGoogleMapsPlaceUrl(destination.name, destination.latitude, destination.longitude, '', destination.country || '')}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 font-semibold text-[#0D5C54] hover:underline"
              >
                <MapPin className="h-3 w-3" /> Google Maps <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4DC] text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 border-b border-[#E8E4DC]/80 bg-[#FAF9F6] px-4 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => setTab('food')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
              tab === 'food' ? 'bg-[#0D5C54] text-white' : 'bg-white text-[#57534E] border border-[#E8E4DC]'
            }`}
          >
            <Utensils className="h-3.5 w-3.5" /> Where to Eat ({restaurants.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reviews')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
              tab === 'reviews' ? 'bg-[#0D5C54] text-white' : 'bg-white text-[#57534E] border border-[#E8E4DC]'
            }`}
          >
            <Star className="h-3.5 w-3.5" /> Reviews ({reviewData.totalReviews})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {error && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" /> {error}
            </div>
          )}
          {savedMsg && (
            <div className="mb-3 rounded-xl border border-[#D2E7E3] bg-[#EAF4F2] px-3 py-2 text-xs font-medium text-[#0D5C54]">
              {savedMsg}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-10 text-sm text-[#57534E]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0D5C54]" /> Loading details...
            </div>
          ) : tab === 'food' ? (
            restaurants.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E8E4DC] bg-[#FAF9F6] p-8 text-center">
                <Utensils className="mx-auto h-7 w-7 text-[#57534E]/50" />
                <p className="mt-2 text-sm font-semibold text-[#0F172A]">No curated restaurants yet</p>
                <p className="mt-1 text-xs text-[#57534E]">Ask AI for the best local food streets and cafés in {destination.name}.</p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {restaurants.map((r) => (
                  <li key={r.id} className="rounded-xl border border-[#E8E4DC] bg-[#FAF9F6]/60 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold text-[#0F172A]">{r.name}</p>
                        <p className="text-xs text-[#57534E]">
                          {r.cuisineType} · {r.priceLevel}
                          {r.address ? ` · ${r.address}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {r.vegetarianFriendly && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                            <Leaf className="h-3 w-3" /> Veg
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#D97706]/25 bg-[#FEF3C7]/70 px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                          <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" /> {Number(r.rating || 4.3).toFixed(1)}
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0D5C54]">
                        Avg for two: {formatMoney(r.avgCostForTwo)}
                      </span>
                      <a
                        href={buildGoogleMapsPlaceUrl(r.name, null, null, destination.name, destination.country || '')}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-[#D2E7E3] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54] hover:bg-[#EAF4F2]"
                      >
                        <MapPin className="h-3 w-3" /> Maps <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="space-y-4">
              {reviewData.totalReviews > 0 && (
                <div className="space-y-2.5 rounded-xl border border-[#D2E7E3] bg-[#EAF4F2]/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-display text-2xl font-bold text-[#0D5C54]">
                        {Number(reviewData.averageRating).toFixed(1)}
                      </span>
                      <div className="text-xs text-[#0F172A]">
                        <p className="font-semibold">Community Rating</p>
                        <p className="text-[#57534E]">
                          Based on {reviewData.totalReviews} traveler review{reviewData.totalReviews === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    {sentimentData?.summary && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          sentimentData.summary.overall_label === 'Positive'
                            ? 'bg-emerald-100 text-emerald-800'
                            : sentimentData.summary.overall_label === 'Negative'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {sentimentData.summary.overall_label} tone
                      </span>
                    )}
                  </div>

                  {sentimentData?.summary && (
                    <div className="space-y-2 border-t border-[#D2E7E3]/80 pt-2">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-stone-200">
                        {sentimentData.summary.positive_percent > 0 && (
                          <div
                            className="bg-[#0D5C54]"
                            style={{ width: `${sentimentData.summary.positive_percent}%` }}
                          />
                        )}
                        {sentimentData.summary.neutral_percent > 0 && (
                          <div
                            className="bg-stone-400"
                            style={{ width: `${sentimentData.summary.neutral_percent}%` }}
                          />
                        )}
                        {sentimentData.summary.negative_percent > 0 && (
                          <div
                            className="bg-rose-500"
                            style={{ width: `${sentimentData.summary.negative_percent}%` }}
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[#57534E]">
                        <span className="text-[#0D5C54]">
                          {sentimentData.summary.positive_percent}% Positive
                        </span>
                        <span>{sentimentData.summary.neutral_percent}% Neutral</span>
                        {sentimentData.summary.negative_percent > 0 && (
                          <span className="text-rose-600">
                            {sentimentData.summary.negative_percent}% Negative
                          </span>
                        )}
                      </div>
                      {(sentimentData.summary.top_pros?.length > 0 ||
                        sentimentData.summary.top_cons?.length > 0) && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(sentimentData.summary.top_pros || []).slice(0, 3).map((pro) => (
                            <span
                              key={`pro-${pro}`}
                              className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200"
                            >
                              + {pro}
                            </span>
                          ))}
                          {(sentimentData.summary.top_cons || []).slice(0, 3).map((con) => (
                            <span
                              key={`con-${con}`}
                              className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200"
                            >
                              − {con}
                            </span>
                          ))}
                        </div>
                      )}
                      {sentimentData.summary.aspects?.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {sentimentData.summary.aspects.slice(0, 5).map((asp) => (
                            <span
                              key={asp.aspect}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                asp.sentiment === 'Positive'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : asp.sentiment === 'Negative'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-white text-[#57534E]'
                              }`}
                            >
                              {asp.aspect}: {asp.sentiment}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {isAuthenticated ? (
                <form onSubmit={handleSubmitReview} className="space-y-2.5 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                    <MessageSquarePlus className="h-3.5 w-3.5 text-[#0D5C54]" /> Share your experience
                  </p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <select
                      value={form.rating}
                      onChange={(e) => setForm((p) => ({ ...p, rating: e.target.value }))}
                      className="input-field"
                    >
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>{n} Star{n > 1 ? 's' : ''}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder="Short headline (optional)"
                      className="input-field sm:col-span-2"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={form.comment}
                    onChange={(e) => setForm((p) => ({ ...p, comment: e.target.value }))}
                    placeholder={`What did you love or wish you knew about ${destination.name}?`}
                    className="input-field"
                    required
                  />
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={form.visitedSeason}
                      onChange={(e) => setForm((p) => ({ ...p, visitedSeason: e.target.value }))}
                      placeholder="Season visited (e.g. Oct-Mar)"
                      className="input-field max-w-[190px]"
                    />
                    <button type="submit" disabled={saving} className="btn-primary h-9 px-4">
                      {saving ? 'Saving...' : 'Post Review'}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="rounded-xl border border-[#E8E4DC] bg-[#FAF9F6] px-3 py-2 text-xs text-[#57534E]">
                  Sign in to post your own review for {destination.name}.
                </p>
              )}

              {reviewData.reviews.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#57534E]">No community reviews yet. Be the first to review {destination.name}!</p>
              ) : (
                <ul className="space-y-2.5">
                  {reviewData.reviews.map((rev) => {
                    const canDelete = user && (user.id === rev.userId || String(user.role || '').toUpperCase().includes('ADMIN'));
                    const sent = (sentimentData?.results || []).find((s) => String(s.id) === String(rev.id));
                    return (
                      <li key={rev.id} className="rounded-xl border border-[#E8E4DC] bg-white p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-[#0F172A]">{rev.authorName}</span>
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                                <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" /> {rev.rating}
                              </span>
                              {sent && (
                                <span
                                  title={`Confidence ${Math.round((sent.confidence || 0) * 100)}%`}
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    sent.label === 'Positive'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : sent.label === 'Negative'
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-stone-100 text-stone-600'
                                  }`}
                                >
                                  {sent.label}
                                </span>
                              )}
                              {rev.visitedSeason && (
                                <span className="text-[11px] text-[#57534E]">· {rev.visitedSeason}</span>
                              )}
                            </div>
                            {rev.title && <p className="mt-1 text-sm font-semibold text-[#0F172A]">{rev.title}</p>}
                          </div>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteReview(rev.id)}
                              className="rounded-lg p-1 text-[#78716C] hover:bg-rose-50 hover:text-rose-600"
                              title="Delete review"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">{rev.comment}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
