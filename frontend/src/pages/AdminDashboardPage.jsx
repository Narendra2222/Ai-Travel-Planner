import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Map,
  Hotel,
  CalendarDays,
  Wallet,
  Heart,
  ArrowRight,
  AlertCircle,
  Plus,
  Search,
  CheckCircle2,
  Loader2,
  Pencil,
  Trash2,
  Save,
  X,
  Sparkles,
  ImagePlus,
  ShieldCheck,
  Wand2,
  Link2Off,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import PlaceImage from '../components/PlaceImage';
import apiClient from '../api/apiClient';

const EMPTY_DEST = {
  name: '',
  stateOrRegion: '',
  country: 'India',
  category: 'Heritage',
  bestSeason: 'Oct-Mar',
  climateType: 'Moderate',
  description: '',
  avgDailyCost: 3500,
  idealDurationDays: 3,
  latitude: '',
  longitude: '',
  rating: 4.6,
  popularityScore: 80,
  domestic: true,
  imageUrl: '',
  tags: '',
};

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [destinations, setDestinations] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState(EMPTY_DEST);
  const [saving, setSaving] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickAdding, setQuickAdding] = useState(false);
  const [fillingPhotos, setFillingPhotos] = useState(false);
  const [fetchingPhotoId, setFetchingPhotoId] = useState(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthReport, setHealthReport] = useState(null);
  const [healthFilter, setHealthFilter] = useState('all');
  const [strippingUtmId, setStrippingUtmId] = useState(null);

  const handleRunHealthCheck = async () => {
    setHealthLoading(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await apiClient.get('/admin/catalog-health', { timeout: 60000 });
      setHealthReport(data);
      setHealthFilter('all');
      if (data.issuesCount === 0) {
        setSuccess(`Catalog healthy! All ${data.totalScanned} destinations passed every check.`);
      }
    } catch (err) {
      setError(err.message || 'Could not complete catalog health scan.');
    } finally {
      setHealthLoading(false);
    }
  };

  const handleStripUtm = async (item) => {
    setStrippingUtmId(item.id);
    setError('');
    setSuccess('');
    try {
      await apiClient.post(`/admin/destinations/${item.id}/strip-utm`);
      setSuccess(`Cleaned tracking parameters from "${item.name}".`);
      setHealthReport((prev) => {
        if (!prev) return prev;
        const nextItems = prev.items
          .map((row) =>
            row.id === item.id
              ? { ...row, issues: row.issues.filter((i) => i.code !== 'UTM_PARAMS') }
              : row
          )
          .filter((row) => row.issues.length > 0);
        return {
          ...prev,
          items: nextItems,
          issuesCount: nextItems.length,
          healthyCount: prev.totalScanned - nextItems.length,
          counts: {
            ...prev.counts,
            lowResOrUtm: Math.max(0, (prev.counts?.lowResOrUtm || 0) - 1),
          },
        };
      });
      loadAll();
    } catch (err) {
      setError(err.message || 'Failed to clean URL.');
    } finally {
      setStrippingUtmId(null);
    }
  };

  const handleFillMissingPhotos = async () => {
    setFillingPhotos(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await apiClient.post('/admin/destinations/fill-images', null, { timeout: 120000 });
      if (data.checked === 0) {
        setSuccess('All destinations already have photos!');
      } else {
        setSuccess(
          `Updated ${data.updated} of ${data.checked} missing destination photo(s)` +
            (data.skipped > 0 ? ` (${data.skipped} skipped — no match found).` : ' — live across your website!')
        );
      }
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setFillingPhotos(false);
    }
  };

  const handleFetchSinglePhoto = async (dest) => {
    setFetchingPhotoId(dest.id);
    setError('');
    setSuccess('');
    try {
      const { data } = await apiClient.post(`/admin/destinations/${dest.id}/fetch-image`);
      setSuccess(`Updated photo for "${data.name}"!`);
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setFetchingPhotoId(null);
    }
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!quickName.trim()) return;
    setQuickAdding(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await apiClient.post(
        '/admin/destinations/quick-add',
        { query: quickName.trim() },
        { timeout: 60000 }
      );
      setSuccess(
        `Added "${data.name}, ${data.country}" (${data.category}, ₹${Number(data.avgDailyCost).toLocaleString('en-IN')}/day, ${data.bestSeason})` +
          (data.imageUrl ? ' with a real photo' : '') +
          ' — live across your entire site!'
      );
      setQuickName('');
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setQuickAdding(false);
    }
  };

  const loadAll = () => {
    apiClient.get('/admin/overview').then(({ data }) => setStats(data)).catch((err) => setError(err.message));
    apiClient.get('/destinations').then(({ data }) => setDestinations(data)).catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAutoFillGps = async () => {
    if (!form.name.trim()) {
      setError('Enter a destination name first to look up GPS coordinates.');
      return;
    }
    setGeoLoading(true);
    setError('');
    try {
      const q = `${form.name.trim()} ${form.country.trim()}`.trim();
      const { data } = await apiClient.get('/destinations/search-worldwide', { params: { q } });
      if (data && data.length > 0) {
        const hit = data[0];
        setForm((prev) => ({
          ...prev,
          latitude: Number(hit.latitude).toFixed(6),
          longitude: Number(hit.longitude).toFixed(6),
          country: hit.country || prev.country,
          domestic: (hit.country || prev.country).toLowerCase() === 'india',
        }));
        setSuccess(`Found GPS coordinates (${Number(hit.latitude).toFixed(4)}, ${Number(hit.longitude).toFixed(4)}).`);
      } else {
        setError('No matching place found. Try a more specific city or country name.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setGeoLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanName = form.name.trim();
    const cleanCountry = form.country.trim();
    const cleanSeason = form.bestSeason.trim();
    const cleanDesc = form.description.trim();
    const lat = Number(form.latitude);
    const lon = Number(form.longitude);
    const cost = Number(form.avgDailyCost);
    const days = Number(form.idealDurationDays);
    const cleanImage = form.imageUrl.trim();

    if (!cleanName || !cleanCountry || !cleanSeason || !cleanDesc) {
      setError('Please fill in Name, Country, Best Season, and Description.');
      return;
    }
    if (!Number.isFinite(cost) || cost < 0) {
      setError('Average daily cost must be ₹0 or greater.');
      return;
    }
    if (!Number.isFinite(days) || days < 1 || days > 60) {
      setError('Ideal days must be between 1 and 60.');
      return;
    }
    if (form.latitude === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      setError('Latitude must be a number between -90 and 90 (try clicking Auto-fill GPS).');
      return;
    }
    if (form.longitude === '' || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setError('Longitude must be a number between -180 and 180 (try clicking Auto-fill GPS).');
      return;
    }
    if (cleanImage) {
      if (!/^https?:\/\/.+/i.test(cleanImage)) {
        setError('Image URL must start with http:// or https:// — or leave it blank to auto-fetch a real photo.');
        return;
      }
      if (cleanImage.length > 500) {
        setError('Image URL is too long (max 500 characters). Leave blank to auto-fetch a shorter photo URL.');
        return;
      }
    }

    setSaving(true);
    const payload = {
      ...form,
      name: cleanName,
      country: cleanCountry,
      bestSeason: cleanSeason,
      description: cleanDesc,
      imageUrl: cleanImage || null,
      avgDailyCost: cost,
      idealDurationDays: Math.round(days),
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lon.toFixed(6)),
      rating: Number(form.rating) || 4.5,
      popularityScore: Number(form.popularityScore) || 75,
    };
    try {
      if (editingId) {
        const { data } = await apiClient.put(`/admin/destinations/${editingId}`, payload);
        setSuccess(`Updated "${data.name}, ${data.country}".`);
        setEditingId(null);
      } else {
        const { data } = await apiClient.post('/admin/destinations', payload);
        setSuccess(
          `Added "${data.name}, ${data.country}"` +
            (data.imageUrl ? ' with a real photo!' : '!')
        );
      }
      setForm(EMPTY_DEST);
      loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (d) => {
    setEditingId(d.id);
    setForm({
      name: d.name || '',
      stateOrRegion: d.stateOrRegion || '',
      country: d.country || '',
      category: d.category || 'Heritage',
      bestSeason: d.bestSeason || 'Oct-Mar',
      climateType: d.climateType || 'Moderate',
      description: d.description || '',
      avgDailyCost: d.avgDailyCost ?? 3500,
      idealDurationDays: d.idealDurationDays ?? 3,
      latitude: String(d.latitude ?? ''),
      longitude: String(d.longitude ?? ''),
      rating: d.rating ?? 4.5,
      popularityScore: d.popularityScore ?? 80,
      domestic: Boolean(d.domestic),
      imageUrl: d.imageUrl || '',
      tags: d.tags || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (d) => {
    setError('');
    setSuccess('');
    try {
      await apiClient.delete(`/admin/destinations/${d.id}`);
      setSuccess(`Deleted "${d.name}".`);
      if (editingId === d.id) {
        setEditingId(null);
        setForm(EMPTY_DEST);
      }
      setConfirmDeleteId(null);
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const cards = [
    { label: 'Registered Users', key: 'users', icon: Users },
    { label: 'Destinations', key: 'destinations', icon: Map },
    { label: 'Hotels', key: 'hotels', icon: Hotel },
    { label: 'Planned Trips', key: 'trips', icon: CalendarDays },
    { label: 'Logged Expenses', key: 'expenses', icon: Wallet },
    { label: 'Saved Bookmarks', key: 'savedDestinations', icon: Heart },
  ];

  return (
    <DashboardLayout
      title="Admin Overview"
      subtitle="Manage destinations and monitor platform activity"
      actions={
        <Link to="/analytics" className="btn-primary h-9 py-0">
          Travel Insights <ArrowRight className="h-4 w-4" />
        </Link>
      }
    >
      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {cards.map(({ label, key, icon: Icon }) => (
          <div key={key} className="card">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#57534E] sm:text-sm">{label}</span>
              <Icon className="h-4 w-4 shrink-0 text-[#0D5C54] sm:h-5 sm:w-5" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#0F172A] sm:mt-3 sm:text-3xl">
              {stats ? stats[key] : '—'}
            </p>
            <p className="mt-1 hidden text-xs text-[#57534E] sm:block">Live catalog count</p>
          </div>
        ))}
      </div>

      {/* 1-Click Dynamic Quick Add */}
      <form
        onSubmit={handleQuickAdd}
        className="card mt-6 border-2 border-teal-200 bg-gradient-to-r from-teal-50/60 to-[#FAF9F6]/60"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
              <Sparkles className="h-4 w-4 shrink-0 text-teal-600" /> Quick Add Any Destination
            </h2>
            <p className="text-xs text-[#57534E]">
              Type any city — GPS, travel details, daily cost, and a real photo fill in automatically.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:w-96 sm:flex-row">
            <input
              type="text"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="e.g., Tokyo, London, Nainital..."
              className="input-field bg-white"
              required
            />
            <button
              type="submit"
              disabled={quickAdding}
              className="btn-primary w-full shrink-0 justify-center px-5 sm:w-auto"
            >
              {quickAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {quickAdding ? 'Adding...' : 'Quick Add'}
            </button>
          </div>
        </div>
      </form>

      {/* Catalog Health Scanner */}
      <section className="card mt-4 space-y-3 sm:mt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-[#0F172A]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#0D5C54]" /> Catalog Health Scanner
            </h2>
            <p className="text-xs text-[#57534E]">
              Detects broken/404 images, low-res or UTM URLs, missing GPS, duplicates, short descriptions, and missing states.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunHealthCheck}
            disabled={healthLoading}
            className="btn-soft-teal shrink-0"
          >
            {healthLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {healthLoading ? 'Scanning...' : healthReport ? 'Re-scan Health' : 'Run Health Check'}
          </button>
        </div>

        {healthReport && (
          <div className="space-y-3 border-t border-[#E8E4DC]/80 pt-3">
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
              <span className="rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-2.5 py-1 text-[#0F172A]">
                Scanned: {healthReport.totalScanned}
              </span>
              <span className="rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-2.5 py-1 text-[#0D5C54]">
                Healthy: {healthReport.healthyCount}
              </span>
              <span
                className={`rounded-full border px-2.5 py-1 ${
                  healthReport.issuesCount > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-[#D2E7E3] bg-[#EAF4F2] text-[#0D5C54]'
                }`}
              >
                Flagged: {healthReport.issuesCount}
              </span>
              {healthReport.counts?.brokenImages > 0 && (
                <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700">
                  Broken Img: {healthReport.counts.brokenImages}
                </span>
              )}
              {healthReport.counts?.missingCoords > 0 && (
                <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700">
                  GPS: {healthReport.counts.missingCoords}
                </span>
              )}
              {healthReport.counts?.duplicates > 0 && (
                <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700">
                  Duplicates: {healthReport.counts.duplicates}
                </span>
              )}
              {healthReport.counts?.lowDetail > 0 && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800">
                  Short Desc: {healthReport.counts.lowDetail}
                </span>
              )}
              {healthReport.counts?.missingState > 0 && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800">
                  Missing State: {healthReport.counts.missingState}
                </span>
              )}
              {healthReport.counts?.lowResOrUtm > 0 && (
                <span className="rounded-full border border-[#E8E4DC] bg-white px-2.5 py-1 text-[#57534E]">
                  Low-Res/UTM: {healthReport.counts.lowResOrUtm}
                </span>
              )}
            </div>

            {healthReport.issuesCount === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#D2E7E3] bg-[#EAF4F2]/70 px-3.5 py-2.5 text-sm text-[#0D5C54]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Every destination passed image reachability, GPS, duplicate, and metadata checks.</span>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'high', 'medium', 'low'].map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setHealthFilter(sev)}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize transition ${
                        healthFilter === sev
                          ? 'bg-[#0F172A] text-white'
                          : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40'
                      }`}
                    >
                      {sev === 'all' ? 'All Issues' : sev}
                    </button>
                  ))}
                </div>

                <ul className="divide-y divide-[#E8E4DC]/70 rounded-xl border border-[#E8E4DC] bg-[#FAF9F6]/60">
                  {healthReport.items
                    .filter((item) => healthFilter === 'all' || item.severity === healthFilter)
                    .map((item) => {
                      const destObj = destinations.find((d) => d.id === item.id);
                      const hasImgIssue = item.issues.some((i) =>
                        ['MISSING_IMAGE', 'BROKEN_IMAGE', 'LOW_RES_IMAGE'].includes(i.code)
                      );
                      const hasUtm = item.issues.some((i) => i.code === 'UTM_PARAMS');
                      return (
                        <li
                          key={item.id}
                          className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-start gap-2.5">
                            <div className="h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-[#E8E4DC] bg-white">
                              <PlaceImage
                                src={item.imageUrl}
                                name={item.name}
                                country={item.country}
                                aspectClass="h-full w-full"
                                compact
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-[#0F172A]">
                                  {item.name}
                                </span>
                                <span className="text-xs text-[#57534E]">· {item.country}</span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                                    item.severity === 'high'
                                      ? 'bg-rose-100 text-rose-700'
                                      : item.severity === 'medium'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-[#E8E4DC] text-[#57534E]'
                                  }`}
                                >
                                  {item.severity}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {item.issues.map((iss) => (
                                  <span
                                    key={`${item.id}-${iss.code}`}
                                    className="rounded-md border border-[#E8E4DC] bg-white px-2 py-0.5 text-[11px] text-[#57534E]"
                                  >
                                    {iss.label}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            {hasUtm && (
                              <button
                                type="button"
                                disabled={strippingUtmId === item.id}
                                onClick={() => handleStripUtm(item)}
                                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-2.5 text-[11px] font-semibold text-[#0F172A] hover:border-[#0D5C54]"
                              >
                                {strippingUtmId === item.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Link2Off className="h-3.5 w-3.5" />
                                )}
                                Strip UTM
                              </button>
                            )}
                            {hasImgIssue && destObj && (
                              <button
                                type="button"
                                disabled={fetchingPhotoId === item.id}
                                onClick={() => handleFetchSinglePhoto(destObj)}
                                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#EAF4F2] px-2.5 text-[11px] font-semibold text-[#0D5C54] hover:bg-[#D2E7E3]"
                              >
                                {fetchingPhotoId === item.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Wand2 className="h-3.5 w-3.5" />
                                )}
                                Fix Photo
                              </button>
                            )}
                            {destObj && (
                              <button
                                type="button"
                                onClick={() => handleEdit(destObj)}
                                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-2.5 text-[11px] font-semibold text-[#0F172A] hover:border-[#0D5C54]"
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                </ul>
              </>
            )}
          </div>
        )}
      </section>

      {/* Add / Edit Destination Form */}
      <form onSubmit={handleSubmit} className="card mt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">
              {editingId ? `Update Destination (#${editingId})` : 'Add New Destination'}
            </h2>
            <p className="text-xs text-[#57534E]">
              Enter a name and click Auto-fill GPS to fetch coordinates automatically.
            </p>
          </div>
          <div className="flex gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm(EMPTY_DEST);
                }}
                className="btn-secondary"
              >
                <X className="h-4 w-4" /> Cancel Edit
              </button>
            )}
            <button type="button" onClick={handleAutoFillGps} disabled={geoLoading} className="btn-secondary">
              {geoLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Auto-fill GPS
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Destination Name *</label>
            <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g., Tokyo" className="input-field" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">State / Region</label>
            <input type="text" value={form.stateOrRegion} onChange={(e) => setForm({ ...form, stateOrRegion: e.target.value })} className="input-field" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Country *</label>
            <input type="text" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value, domestic: e.target.value.toLowerCase() === 'india' })} className="input-field" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Category *</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input-field">
              <option>Heritage</option>
              <option>Beach</option>
              <option>Mountain</option>
              <option>Nature</option>
              <option>Adventure</option>
              <option>Culture</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Best Season *</label>
            <input type="text" value={form.bestSeason} onChange={(e) => setForm({ ...form, bestSeason: e.target.value })} className="input-field" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Avg Daily Cost (₹) *</label>
            <input type="number" min="0" step="any" value={form.avgDailyCost} onChange={(e) => setForm({ ...form, avgDailyCost: e.target.value })} className="input-field" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Latitude *</label>
            <input type="number" step="any" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} className="input-field" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Longitude *</label>
            <input type="number" step="any" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} className="input-field" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Ideal Days *</label>
            <input type="number" min="1" max="60" value={form.idealDurationDays} onChange={(e) => setForm({ ...form, idealDurationDays: e.target.value })} className="input-field" required />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Description *</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input-field" required />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">
              {editingId
                ? 'Image URL (optional — leave blank to keep current photo)'
                : 'Image URL (optional — leave blank to auto-fetch a real photo)'}
            </label>
            <input type="url" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://... (max 500 chars)" className="input-field" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#57534E]">Tags (comma-separated)</label>
            <input type="text" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} className="input-field" />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary w-full justify-center px-6 sm:w-auto">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {saving ? 'Saving...' : editingId ? 'Update Destination' : 'Add Destination'}
          </button>
        </div>
      </form>

      {/* Manage All Destinations (Cards on Mobile, Table on Desktop) */}
      <div className="card mt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">
              Manage Destinations ({destinations.length})
            </h2>
            <p className="text-xs text-[#57534E]">
              {destinations.filter((d) => !d.imageUrl).length > 0
                ? `${destinations.filter((d) => !d.imageUrl).length} place(s) missing photos.`
                : 'Every destination has a photo attached.'}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Filter catalog..."
              aria-label="Filter destination catalog"
              className="input-field h-9 min-h-[36px] py-0 text-xs sm:w-52"
            />
            <button
              type="button"
              onClick={handleFillMissingPhotos}
              disabled={fillingPhotos}
              className="btn-secondary w-full justify-center whitespace-nowrap sm:w-auto"
            >
              {fillingPhotos ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              {fillingPhotos ? 'Finding Photos...' : 'Fill Missing Photos'}
            </button>
          </div>
        </div>

        {/* Mobile card list */}
        <ul className="mt-4 space-y-3 md:hidden">
          {destinations
            .filter((d) =>
              `${d.name || ''} ${d.country || ''} ${d.category || ''}`
                .toLowerCase()
                .includes(catalogSearch.trim().toLowerCase())
            )
            .map((d) => (
            <li key={d.id} className="rounded-xl border border-[#E8E4DC]/70 bg-[#FAF9F6] p-3">
              <div className="flex items-center gap-3">
                <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-[#E8E4DC]">
                  <PlaceImage
                    src={d.imageUrl}
                    name={d.name}
                    country={d.country}
                    aspectClass="h-full w-full"
                    compact
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-[#0F172A]">{d.name}</p>
                  <p className="truncate text-xs text-[#57534E]">
                    {d.country} · {d.category}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#0F172A]">
                    ₹{Number(d.avgDailyCost).toLocaleString('en-IN')} / day
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleFetchSinglePhoto(d)}
                  disabled={fetchingPhotoId === d.id}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-teal-200 bg-white px-2 text-xs font-semibold text-teal-700 active:scale-95"
                >
                  {fetchingPhotoId === d.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  Photo
                </button>
                <button
                  type="button"
                  onClick={() => handleEdit(d)}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#E8E4DC] bg-white px-2 text-xs font-semibold text-[#0F172A] active:scale-95"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                {confirmDeleteId === d.id ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(d)}
                    className="inline-flex min-h-[36px] items-center justify-center rounded-lg bg-rose-600 px-2 text-xs font-semibold text-white active:scale-95"
                  >
                    Confirm
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(d.id)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-rose-200 bg-white px-2 text-xs font-semibold text-rose-600 active:scale-95"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>

        {/* Desktop table */}
        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E8E4DC]/70 text-xs uppercase tracking-wider text-[#78716C]">
                <th className="pb-2.5">Photo</th>
                <th className="pb-2.5">Name</th>
                <th className="pb-2.5">Country</th>
                <th className="pb-2.5">Category</th>
                <th className="pb-2.5 text-right">Daily Cost</th>
                <th className="pb-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E4DC]/70">
              {destinations
                .filter((d) =>
                  `${d.name || ''} ${d.country || ''} ${d.category || ''}`
                    .toLowerCase()
                    .includes(catalogSearch.trim().toLowerCase())
                )
                .map((d) => (
                <tr key={d.id}>
                  <td className="py-2 pr-3">
                    <div className="h-9 w-14 overflow-hidden rounded-lg border border-[#E8E4DC]">
                      <PlaceImage
                        src={d.imageUrl}
                        name={d.name}
                        country={d.country}
                        aspectClass="h-full w-full"
                        compact
                      />
                    </div>
                  </td>
                  <td className="py-2.5 font-semibold text-[#0F172A]">{d.name}</td>
                  <td className="py-2.5 text-[#57534E]">{d.country}</td>
                  <td className="py-2.5 text-[#57534E]">{d.category}</td>
                  <td className="py-2.5 text-right">₹{Number(d.avgDailyCost).toLocaleString('en-IN')}</td>
                  <td className="py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleFetchSinglePhoto(d)}
                        disabled={fetchingPhotoId === d.id}
                        className="rounded-lg p-1.5 text-[#57534E] hover:bg-teal-50 hover:text-teal-700"
                        title="Auto-fetch real photo"
                      >
                        {fetchingPhotoId === d.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ImagePlus className="h-4 w-4" />
                        )}
                      </button>
                      <button onClick={() => handleEdit(d)} className="rounded-lg p-1.5 text-[#57534E] hover:bg-[#F4F2ED] hover:text-[#0F172A]" title="Edit destination">
                        <Pencil className="h-4 w-4" />
                      </button>
                      {confirmDeleteId === d.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            className="rounded-full bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-full border border-[#E8E4DC] px-2 py-1 text-[11px] font-semibold text-[#57534E]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => setConfirmDeleteId(d.id)} className="rounded-lg p-1.5 text-[#78716C] hover:bg-rose-50 hover:text-rose-600" title="Delete destination">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}
