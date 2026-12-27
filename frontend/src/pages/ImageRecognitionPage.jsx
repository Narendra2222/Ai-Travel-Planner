import { useEffect, useState } from 'react';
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
import StatusBanner from '../components/StatusBanner';
import aiClient from '../api/aiClient';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';
import { readDraft, writeDraft, removeDraft } from '../hooks/usePersistedState';

export default function ImageRecognitionPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id;
  const [dlStatus, setDlStatus] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState(() => readDraft('photo_filename', userId, ''));
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [prediction, setPrediction] = useState(() => readDraft('photo_prediction', userId, null));
  const [error, setError] = useState('');

  useEffect(() => {
    if (prediction) {
      writeDraft('photo_prediction', userId, prediction);
    }
  }, [prediction, userId]);

  useEffect(() => {
    if (fileName) {
      writeDraft('photo_filename', userId, fileName);
    }
  }, [fileName, userId]);

  const handleClearPhoto = () => {
    removeDraft('photo_prediction', userId);
    removeDraft('photo_filename', userId);
    setFile(null);
    setFileName('');
    setPreviewUrl('');
    setPrediction(null);
    setError('');
  };

  useEffect(() => {
    aiClient
      .get('/api/dl/status')
      .then(({ data }) => setDlStatus(data))
      .catch(() => setDlStatus(null));
    apiClient
      .get('/destinations')
      .then(({ data }) => setCatalog(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (!selected.type.startsWith('image/')) {
      setError('Please choose a valid image file (JPG, PNG, or WEBP).');
      return;
    }
    setFile(selected);
    setFileName(selected.name);
    setPreviewUrl(URL.createObjectURL(selected));
    setPrediction(null);
    setError('');
  };

  const handleAnalyze = async () => {
    if (!file) return;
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
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const enabled = Boolean(dlStatus?.enabled);

  // Match exact live MySQL catalog destination (all 56+ places) by city or detected landmark
  const findCatalogMatch = (nameOrPlace) => {
    const q = String(nameOrPlace || '').trim().toLowerCase();
    if (!q || catalog.length === 0) return null;
    return (
      catalog.find((d) => d.name.toLowerCase() === q) ||
      catalog.find((d) => q.includes(d.name.toLowerCase())) ||
      null
    );
  };

  // Resolve exact trip details from the recognized photo (never silently swap the detected city!)
  const resolvePhotoPlanDetails = (pred) => {
    if (!pred) return null;
    const catalogHit =
      findCatalogMatch(pred.detected_city) || findCatalogMatch(pred.detected_place);
    if (catalogHit) {
      return {
        dest: catalogHit.name,
        country: catalogHit.country,
        category: catalogHit.category || pred.predicted_class,
        days: Number(catalogHit.idealDurationDays) || pred.ideal_duration_days || 4,
        cost: Number(catalogHit.avgDailyCost) || pred.avg_daily_cost_inr || 3500,
        season: catalogHit.bestSeason || pred.best_season || '',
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
      subtitle="Upload any travel photo to recognize the scene and discover matching destinations"
      actions={
        prediction && (
          <button type="button" onClick={handleClearPhoto} className="btn-secondary h-9 py-0">
            <RotateCcw className="h-4 w-4" /> Clear
          </button>
        )
      }
    >
      <StatusBanner
        phase={enabled ? 'Photo Finder Ready' : 'Not Enabled Yet'}
        message={
          enabled
            ? `Active engine: ${dlStatus.engine_label}. Upload any photo of a beach, mountain, temple, palace, or nature spot.`
            : 'Photo Finder is temporarily unavailable right now. Please try again shortly.'
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card flex flex-col items-center justify-center border-2 border-dashed border-slate-200 text-center">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected travel upload preview"
              className="max-h-72 w-full rounded-xl object-cover"
            />
          ) : (
            <div className="py-10">
              <UploadCloud className="mx-auto h-12 w-12 text-navy-300" />
              <p className="mt-3 text-sm font-semibold text-navy-900">
                Upload a travel photograph
              </p>
              <p className="mt-1 text-xs text-slate-500">Supports JPG, PNG, and WEBP (max 10 MB)</p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <label className="btn-secondary cursor-pointer">
              <Camera className="h-4 w-4" />
              {file ? 'Change Photo' : 'Choose Photo'}
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>
            <button onClick={handleAnalyze} disabled={!file || loading} className="btn-primary">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? 'Analyzing...' : 'Identify Place'}
            </button>
          </div>
          {(file?.name || fileName) && (
            <p className="mt-2 text-xs text-slate-400">
              {file ? file.name : `Last analyzed: ${fileName}`}
            </p>
          )}
        </div>

        <div className="card space-y-4">
          <h2 className="text-lg font-bold text-navy-900">Discovery Results</h2>

          <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <span className={`font-semibold ${enabled ? 'text-emerald-600' : 'text-amber-600'}`}>
                {enabled ? 'Ready' : 'Not Available'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-slate-500">Travel Styles</span>
              <div className="flex flex-wrap gap-1">
                {(dlStatus?.supported_classes || ['Adventure', 'Beach', 'Culture', 'Heritage', 'Mountain', 'Nature']).map((c) => (
                  <span
                    key={c}
                    className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-navy-800"
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {prediction && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <p className="text-sm font-bold">
                    {prediction.detected_place
                      ? `${prediction.detected_place} — ${prediction.predicted_class}`
                      : prediction.predicted_class}{' '}
                    ({prediction.confidence_percent}%)
                  </p>
                  {prediction.description && (
                    <p className="mt-1 text-xs text-emerald-800">{prediction.description}</p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                {prediction.top_predictions.map((p) => (
                  <div key={p.label}>
                    <div className="flex justify-between text-xs font-medium text-slate-600">
                      <span>{p.label}</span>
                      <span>{p.confidence_percent}%</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-navy-900"
                        style={{ width: `${Math.min(100, p.confidence_percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {resolvedDetails?.dest && (
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full border border-navy-100 bg-navy-50 px-3 py-1 font-semibold text-navy-900">
                    <MapPin className="h-3.5 w-3.5 text-teal-600" />
                    {resolvedDetails.dest}{resolvedDetails.country ? `, ${resolvedDetails.country}` : ''}
                  </span>
                  {resolvedDetails.cost > 0 && (
                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700">
                      ~₹{Number(resolvedDetails.cost).toLocaleString('en-IN')}/day
                    </span>
                  )}
                  {resolvedDetails.days > 0 && (
                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700">
                      {resolvedDetails.days} days
                    </span>
                  )}
                  {resolvedDetails.season && (
                    <span className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700">
                      Best: {resolvedDetails.season}
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <button
                  onClick={() => handlePlanFromPhoto()}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 to-navy-800 px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:from-teal-500 hover:to-navy-700 active:scale-95"
                >
                  <CalendarPlus className="h-4 w-4" />
                  {resolvedDetails?.dest ? `Plan ${resolvedDetails.dest} Trip` : 'Plan Trip from This Photo'}
                </button>
                <button
                  onClick={() => {
                    const place =
                      resolvedDetails?.dest ||
                      prediction.detected_place ||
                      prediction.predicted_class;
                    navigate(
                      `/chatbot?dest=${encodeURIComponent(place)}&category=${encodeURIComponent(prediction.predicted_class)}&auto=1`
                    );
                  }}
                  className="btn-secondary min-h-[42px] justify-center"
                >
                  <MessageSquare className="h-4 w-4" />
                  Ask AI
                </button>
              </div>

              {prediction.related_destinations?.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Similar Destinations You&apos;ll Love
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm">
                    {prediction.related_destinations.map((d) => (
                      <li
                        key={d.name}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                      >
                        <button
                          onClick={() => navigate(`/destinations?q=${encodeURIComponent(d.name)}`)}
                          className="flex flex-1 items-center gap-1.5 text-left font-semibold text-navy-900 hover:text-navy-600"
                        >
                          <MapPin className="h-3.5 w-3.5 text-navy-600" /> {d.name}
                          <span className="text-xs font-normal text-slate-500">({d.country})</span>
                        </button>
                        <span className="hidden text-xs text-slate-600 sm:inline">
                          ₹{Number(d.avg_daily_cost_inr).toLocaleString('en-IN')}/day
                        </span>
                        <button
                          onClick={() => handlePlanFromPhoto(d)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-navy-900 px-3 py-1 text-xs font-semibold text-white transition hover:bg-navy-800 active:scale-95"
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
