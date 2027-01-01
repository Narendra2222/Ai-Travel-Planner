import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  Camera,
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  Sparkles,
  CalendarPlus,
  MessageSquare,
  RotateCcw,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import aiClient from '../api/aiClient';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { readDraft, writeDraft, removeDraft } from '../hooks/usePersistedState';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export default function ImageRecognitionPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id;

  const [catalog, setCatalog] = useState([]);
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState(() => readDraft('photo_filename', userId, ''));
  const [previewUrl, setPreviewUrl] = useState('');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [prediction, setPrediction] = useState(() => readDraft('photo_prediction', userId, null));
  const [error, setError] = useState('');

  const draftOwnerRef = useRef(userId);
  useEffect(() => {
    if (draftOwnerRef.current !== userId) {
      draftOwnerRef.current = userId;
      setPrediction(readDraft('photo_prediction', userId, null));
      setFileName(readDraft('photo_filename', userId, ''));
      return;
    }
    if (prediction) writeDraft('photo_prediction', userId, prediction);
  }, [prediction, userId]);

  useEffect(() => {
    if (draftOwnerRef.current === userId && fileName) writeDraft('photo_filename', userId, fileName);
  }, [fileName, userId]);

  useEffect(() => {
    apiClient
      .get('/destinations')
      .then(({ data }) => setCatalog(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const validateAndSelect = (selected) => {
    if (!selected) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!selected.type || !allowed.includes(selected.type.toLowerCase())) {
      setError('Please choose a valid JPG, PNG, or WEBP photo.');
      return;
    }
    if (selected.size > MAX_FILE_BYTES) {
      setError('This photo is larger than 10 MB. Please choose a smaller image and try again.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setFileName(selected.name);
    setPreviewUrl(URL.createObjectURL(selected));
    setPrediction(null);
    setError('');
  };

  const handleFileChange = (e) => {
    validateAndSelect(e.target.files?.[0]);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    validateAndSelect(e.dataTransfer?.files?.[0]);
  };

  const handleClearPhoto = () => {
    removeDraft('photo_prediction', userId);
    removeDraft('photo_filename', userId);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setFileName('');
    setPreviewUrl('');
    setPrediction(null);
    setError('');
  };

  const handleAnalyze = async () => {
    if (!file) {
      setError('Upload a photo first to discover matching destinations.');
      return;
    }
    setLoading(true);
    setError('');
    setPrediction(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await aiClient.post('/api/dl/predict', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPrediction(data);
    } catch (err) {
      setError(err.message || 'We could not analyze that photo right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const findCatalogMatch = (nameOrPlace) => {
    const q = String(nameOrPlace || '').trim().toLowerCase();
    if (!q || catalog.length === 0) return null;
    return (
      catalog.find((d) => String(d?.name || '').toLowerCase() === q) ||
      catalog.find((d) => d?.name && q.includes(String(d.name).toLowerCase())) ||
      null
    );
  };

  const resolvePhotoPlanDetails = (pred) => {
    if (!pred) return null;
    const hit = findCatalogMatch(pred.detected_city) || findCatalogMatch(pred.detected_place);
    if (hit) {
      return {
        dest: hit.name,
        country: hit.country,
        category: hit.category || pred.predicted_class,
        days: Number(hit.idealDurationDays) || pred.ideal_duration_days || 4,
        cost: Number(hit.avgDailyCost) || pred.avg_daily_cost_inr || 3500,
        season: hit.bestSeason || pred.best_season || '',
      };
    }
    if (pred.detected_city) {
      return {
        dest: pred.detected_city,
        country: pred.detected_country || '',
        category: pred.predicted_class,
        days: Number(pred.ideal_duration_days) || 3,
        cost: Number(pred.avg_daily_cost_inr) || 4000,
        season: pred.best_season || '',
      };
    }
    const fallback = pred.related_destinations?.[0];
    if (fallback) {
      return {
        dest: fallback.name,
        country: fallback.country || '',
        category: fallback.category || pred.predicted_class,
        days: Number(fallback.ideal_duration_days) || 4,
        cost: Number(fallback.avg_daily_cost_inr) || 3500,
        season: fallback.best_season || '',
      };
    }
    return {
      dest: '',
      country: '',
      category: pred.predicted_class || '',
      days: Number(pred.ideal_duration_days) || 4,
      cost: Number(pred.avg_daily_cost_inr) || 3500,
      season: pred.best_season || '',
    };
  };

  const navigateWithDetails = (details) => {
    if (!details) return;
    const params = new URLSearchParams();
    if (details.dest) params.set('dest', details.dest);
    if (details.category) params.set('category', details.category);
    if (details.days) params.set('days', String(details.days));
    if (details.cost) params.set('cost', String(Math.round(details.cost)));
    if (details.season) params.set('season', details.season);
    params.set('auto', '1');
    navigate(`/itinerary?${params.toString()}`);
  };

  const handlePlanFromPhoto = (relatedDest) => {
    if (!prediction) return;
    if (relatedDest) {
      const catHit = findCatalogMatch(relatedDest.name);
      navigateWithDetails({
        dest: catHit?.name || relatedDest.name,
        category: catHit?.category || relatedDest.category || prediction.predicted_class,
        days: Number(catHit?.idealDurationDays) || Number(relatedDest.ideal_duration_days) || 4,
        cost: Number(catHit?.avgDailyCost) || Number(relatedDest.avg_daily_cost_inr) || 3500,
        season: catHit?.bestSeason || relatedDest.best_season || '',
      });
      return;
    }
    navigateWithDetails(resolvePhotoPlanDetails(prediction));
  };

  const resolvedDetails = prediction ? resolvePhotoPlanDetails(prediction) : null;

  return (
    <DashboardLayout
      title="Photo Finder"
      subtitle="Upload a travel photo to discover matching destinations."
      actions={
        (prediction || previewUrl) && (
          <button type="button" onClick={handleClearPhoto} className="btn-secondary h-9 py-0 text-xs">
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
        )
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Drag-and-drop upload card */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`card flex flex-col items-center justify-center border-2 border-dashed text-center transition ${
            dragging
              ? 'border-[#0D5C54] bg-[#EAF4F2]/60'
              : 'border-[#E8E4DC] bg-white hover:border-[#0D5C54]/50'
          }`}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected travel upload preview"
              className="max-h-80 w-full rounded-2xl object-cover"
            />
          ) : (
            <div className="py-8">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF4F2] text-[#0D5C54]">
                <UploadCloud className="h-7 w-7" />
              </span>
              <p className="mt-4 text-sm font-semibold text-[#0F172A]">
                Drag and drop a travel photo here
              </p>
              <p className="mt-1 text-xs text-[#57534E]">
                Supports JPG, PNG, and WEBP (max 10 MB)
              </p>
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <label className="btn-secondary cursor-pointer">
              <Camera className="h-4 w-4" />
              {file ? 'Change Photo' : 'Choose Photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!file || loading}
              className="btn-primary"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? 'Finding matches...' : 'Discover Matches'}
            </button>
          </div>

          {(file?.name || fileName) && (
            <p className="mt-3 text-xs text-[#57534E]">
              {file ? file.name : `Last uploaded: ${fileName}`}
            </p>
          )}
        </div>

        {/* Discovery Results card */}
        <div className="card space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Matching Destinations</h2>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Works with beaches, mountains, temples, cities, palaces, and scenic spots.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center rounded-2xl bg-[#FAF9F6] py-8 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#0D5C54]" />
              <p className="mt-3 text-sm font-semibold text-[#0F172A]">Looking at your photo...</p>
              <p className="mt-0.5 text-xs text-[#57534E]">This usually takes a few seconds.</p>
            </div>
          ) : !prediction ? (
            <div className="rounded-2xl border border-[#E8E4DC]/80 bg-[#FAF9F6] p-5 sm:p-6 text-center">
              <Camera className="mx-auto h-8 w-8 text-[#0D5C54]/60" />
              <p className="mt-3 text-sm font-semibold text-[#0F172A]">No photo analyzed yet</p>
              <p className="mt-1 text-xs text-[#57534E]">
                Choose or drop a travel photo on the left and tap{' '}
                <strong className="text-[#0F172A]">Discover Matches</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] p-4 text-[#0F172A]">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0D5C54]" />
                <div>
                  <p className="text-sm font-bold">
                    {prediction.detected_place
                      ? `${prediction.detected_place} — ${prediction.predicted_class}`
                      : prediction.predicted_class}{' '}
                    ({prediction.confidence_percent}% match)
                  </p>
                  {prediction.description && (
                    <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
                      {prediction.description}
                    </p>
                  )}
                </div>
              </div>

              {prediction.top_predictions?.length > 0 && (
                <div className="space-y-2.5">
                  {prediction.top_predictions.map((p) => (
                    <div key={p.label}>
                      <div className="flex justify-between text-xs font-medium text-[#57534E]">
                        <span>{p.label}</span>
                        <span className="font-semibold text-[#0F172A]">{p.confidence_percent}%</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#E8E4DC]/60">
                        <div
                          className="h-full rounded-full bg-[#0D5C54] transition-all"
                          style={{ width: `${Math.min(100, p.confidence_percent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {resolvedDetails?.dest && (
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-3 py-1 font-semibold text-[#0D5C54]">
                    <MapPin className="h-3.5 w-3.5" />
                    {resolvedDetails.dest}
                    {resolvedDetails.country ? `, ${resolvedDetails.country}` : ''}
                  </span>
                  {resolvedDetails.cost > 0 && (
                    <span className="rounded-full border border-[#E8E4DC] bg-white px-3 py-1 font-semibold text-[#0F172A]">
                      ~₹{Number(resolvedDetails.cost).toLocaleString('en-IN')}/day
                    </span>
                  )}
                  {resolvedDetails.days > 0 && (
                    <span className="rounded-full border border-[#E8E4DC] bg-white px-3 py-1 font-semibold text-[#0F172A]">
                      {resolvedDetails.days} days
                    </span>
                  )}
                  {resolvedDetails.season && (
                    <span className="rounded-full border border-[#E8E4DC] bg-white px-3 py-1 font-semibold text-[#0F172A]">
                      Best: {resolvedDetails.season}
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => handlePlanFromPhoto()}
                  className="btn-primary flex-1 py-2.5"
                >
                  <CalendarPlus className="h-4 w-4" />
                  {resolvedDetails?.dest ? `Plan ${resolvedDetails.dest} Trip` : 'Plan This Trip'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const place =
                      resolvedDetails?.dest ||
                      prediction.detected_place ||
                      prediction.predicted_class;
                    navigate(
                      `/chatbot?dest=${encodeURIComponent(place)}&category=${encodeURIComponent(
                        prediction.predicted_class
                      )}&auto=1`
                    );
                  }}
                  className="btn-secondary justify-center"
                >
                  <MessageSquare className="h-4 w-4 text-[#0D5C54]" />
                  Ask AI
                </button>
              </div>

              {prediction.related_destinations?.length > 0 && (
                <div className="border-t border-[#E8E4DC]/80 pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                    Similar Destinations
                  </h3>
                  <ul className="mt-2.5 space-y-2 text-sm">
                    {prediction.related_destinations.map((d) => (
                      <li
                        key={d.name}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-[#FAF9F6] px-3.5 py-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => navigate(`/destinations?q=${encodeURIComponent(d.name)}`)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-semibold text-[#0F172A] hover:text-[#0D5C54]"
                        >
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0D5C54]" />
                          <span className="truncate">{d.name}</span>
                          <span className="hidden text-xs font-normal text-[#57534E] sm:inline">
                            ({d.country})
                          </span>
                        </button>
                        <span className="hidden shrink-0 text-xs text-[#57534E] sm:inline">
                          ₹{Number(d.avg_daily_cost_inr).toLocaleString('en-IN')}/day
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePlanFromPhoto(d)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#0F172A] px-3 text-xs font-semibold text-white transition hover:bg-[#0D5C54]"
                        >
                          <CalendarPlus className="h-3 w-3" /> Plan
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
