import { useEffect, useState } from 'react';
import { Save, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import apiClient from '../api/apiClient';

const INTEREST_OPTIONS = [
  'Heritage',
  'Beach',
  'Mountain',
  'Nature',
  'Adventure',
  'Food & Culinary',
  'Culture',
  'Wildlife',
  'Wellness',
  'Nightlife',
];

const DEFAULT_PREFS = {
  startingLocation: '',
  regionPreference: 'BOTH',
  budgetAmount: 35000,
  numTravelers: 2,
  tripDurationDays: 5,
  transportPreference: 'FLIGHT',
  accommodationPreference: 'MID_RANGE',
  preferredSeason: 'Oct-Mar',
  interests: ['Heritage', 'Nature'],
};

export default function TravelPreferencesPage() {
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiClient
      .get('/preferences')
      .then((res) => {
        if (!active) return;
        if (res.status === 200 && res.data) {
          const d = res.data;
          setPrefs({
            startingLocation: d.startingLocation || '',
            regionPreference: d.regionPreference || 'BOTH',
            budgetAmount: Number(d.budgetAmount) || 35000,
            numTravelers: d.numTravelers || 2,
            tripDurationDays: d.tripDurationDays || 5,
            transportPreference: d.transportPreference || 'FLIGHT',
            accommodationPreference: d.accommodationPreference || 'MID_RANGE',
            preferredSeason: d.preferredSeason || 'Oct-Mar',
            interests: d.travelInterests
              ? d.travelInterests.split(',').map((s) => s.trim()).filter(Boolean)
              : [],
          });
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleInterest = (interest) => {
    setPrefs((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : [...prev.interests, interest],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      await apiClient.put('/preferences', {
        startingLocation: prefs.startingLocation,
        regionPreference: prefs.regionPreference,
        budgetAmount: prefs.budgetAmount,
        numTravelers: prefs.numTravelers,
        tripDurationDays: prefs.tripDurationDays,
        travelInterests: prefs.interests.join(','),
        transportPreference: prefs.transportPreference,
        accommodationPreference: prefs.accommodationPreference,
        preferredSeason: prefs.preferredSeason,
      });
      setSavedNotice('Your travel preferences have been saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="Settings"
      subtitle="Save your starting city, typical budget, and favorite travel styles."
    >
      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="mb-6 flex items-center gap-2 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] px-4 py-3 text-sm text-[#0D5C54]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {savedNotice}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10 text-[#0D5C54]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading saved preferences...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card space-y-6">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3F3A36]">
                Starting Location
              </label>
              <input
                type="text"
                value={prefs.startingLocation}
                onChange={(e) => setPrefs({ ...prefs, startingLocation: e.target.value })}
                placeholder="e.g., Bengaluru, Mumbai, Delhi"
                className="input-field"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3F3A36]">
                Destination Region Preference
              </label>
              <select
                value={prefs.regionPreference}
                onChange={(e) => setPrefs({ ...prefs, regionPreference: e.target.value })}
                className="input-field"
              >
                <option value="DOMESTIC">Domestic (India)</option>
                <option value="INTERNATIONAL">International</option>
                <option value="BOTH">India & International</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3F3A36]">
                Total Budget (INR):{' '}
                <span className="font-bold text-[#0F172A]">
                  ₹{Number(prefs.budgetAmount).toLocaleString('en-IN')}
                </span>
              </label>
              <input
                type="range"
                min="5000"
                max="300000"
                step="5000"
                value={prefs.budgetAmount}
                onChange={(e) => setPrefs({ ...prefs, budgetAmount: Number(e.target.value) })}
                className="editorial-range"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#3F3A36]">Travelers</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={prefs.numTravelers}
                  onChange={(e) => setPrefs({ ...prefs, numTravelers: Number(e.target.value) })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#3F3A36]">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={prefs.tripDurationDays}
                  onChange={(e) => setPrefs({ ...prefs, tripDurationDays: Number(e.target.value) })}
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3F3A36]">
                Preferred Transportation
              </label>
              <select
                value={prefs.transportPreference}
                onChange={(e) => setPrefs({ ...prefs, transportPreference: e.target.value })}
                className="input-field"
              >
                <option value="FLIGHT">Flight</option>
                <option value="TRAIN">Train</option>
                <option value="CAR">Road Trip / Car</option>
                <option value="BUS">Bus</option>
                <option value="FLEXIBLE">Flexible</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3F3A36]">
                Accommodation Preference
              </label>
              <select
                value={prefs.accommodationPreference}
                onChange={(e) => setPrefs({ ...prefs, accommodationPreference: e.target.value })}
                className="input-field"
              >
                <option value="BUDGET">Budget / Hostel</option>
                <option value="MID_RANGE">Mid-Range Hotel</option>
                <option value="BOUTIQUE">Boutique Stay / Homestay</option>
                <option value="LUXURY">Luxury Resort</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3F3A36]">
                Preferred Season
              </label>
              <select
                value={prefs.preferredSeason}
                onChange={(e) => setPrefs({ ...prefs, preferredSeason: e.target.value })}
                className="input-field"
              >
                <option value="Oct-Mar">Winter (Oct–Mar)</option>
                <option value="Mar-Jun">Summer (Mar–Jun)</option>
                <option value="Jul-Sep">Monsoon (Jul–Sep)</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>
          </div>

          <div>
            <span className="mb-2 block text-sm font-medium text-[#3F3A36]">Travel Interests</span>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((interest) => {
                const active = prefs.interests.includes(interest);
                return (
                  <button
                    key={interest}
                    type="button"
                    onClick={() => toggleInterest(interest)}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'bg-[#0F172A] text-white shadow-sm'
                        : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40'
                    }`}
                  >
                    {interest}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary px-6 py-3">
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      )}
    </DashboardLayout>
  );
}
