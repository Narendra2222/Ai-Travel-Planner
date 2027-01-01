import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useInView,
} from 'framer-motion';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import {
  Search,
  Sparkles,
  ArrowRight,
  Star,
  MapPin,
  Sun,
  Sunset,
  Moon,
  CloudSun,
  Camera,
  MessageSquare,
  Wallet,
  CalendarDays,
  Users,
  BedDouble,
  Utensils,
  Car,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Shuffle,
  Globe2,
  Compass,
  Heart,
  CalendarPlus,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import MobileBottomNav from '../components/MobileBottomNav';
import PlaceImage from '../components/PlaceImage';
import { buildGoogleMapsPlaceUrl } from '../utils/mapUtils';
import DestinationMarquee from '../components/DestinationMarquee';
import TripPlannerModal from '../components/TripPlannerModal';
import AskAiDrawer from '../components/AskAiDrawer';
import apiClient from '../api/apiClient';
import { useAuth } from '../context/AuthContext';

// Cohesive smooth ease-out-quint curve across the entire Home page
const EASE = [0.22, 1, 0.36, 1];
const SLIDE_INTERVAL_MS = 5500;
const FILTER_PILLS = ['All Places', 'Culture', 'Heritage', 'Under ₹15k/day', 'Saved'];
const QUICK_HERO_PILLS = [
  { label: 'Near Me', type: 'route', value: '/destinations?nearby=1' },
  { label: 'Kyoto', type: 'search', value: 'Kyoto' },
  { label: 'Agra', type: 'search', value: 'Agra' },
  { label: 'Paris', type: 'search', value: 'Paris' },
  { label: 'Under ₹15k/day', type: 'filter', value: 'Under ₹15k/day' },
];

const PRIORITY_SPOTLIGHT_NAMES = [
  'Kyoto',
  'Santorini',
  'Paris',
  'Agra',
  'Maldives',
  'Swiss Alps',
  'Bali',
  'Rome',
  'Jaipur',
  'Dubai',
  'Udaipur',
  'Singapore',
  'Tokyo',
  'London',
  'Manali',
  'Kerala Backwaters',
  'Varanasi',
  'Hampi',
  'Darjeeling',
  'Andaman Islands',
];

const TIERS = [
  { id: 'budget', label: 'Budget', mult: 0.72 },
  { id: 'standard', label: 'Standard', mult: 1.0 },
  { id: 'luxury', label: 'Luxury', mult: 1.65 },
];

const BREAKDOWN_META = [
  { key: 'stays', label: 'Stays', ratio: 0.42, color: '#0D5C54', icon: BedDouble },
  { key: 'food', label: 'Food & Dining', ratio: 0.26, color: '#0F172A', icon: Utensils },
  { key: 'transit', label: 'Transit & Stops', ratio: 0.22, color: '#64748B', icon: Car },
  { key: 'buffer', label: '10% Buffer', ratio: 0.1, color: '#D97706', icon: ShieldCheck },
];

const HERO_STAGGER = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.04,
    },
  },
};

const HERO_ITEM = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.62, ease: EASE },
  },
};

function isValidPhotoUrl(url) {
  return typeof url === 'string' && /^https?:\/\/.+/i.test(url.trim()) && !/skirmish/i.test(url);
}

function formatINR(val) {
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function getDynamicPlanCopy(dest) {
  const cat = (dest?.category || '').toLowerCase();
  const days = Math.max(3, Math.min(7, Number(dest?.idealDurationDays) || 5));
  if (cat.includes('beach')) {
    return {
      title: `${dest?.name || 'Coastal'} Island Drift`,
      days,
      steps: [
        { color: '#0D5C54', text: 'Day 1 · Sunrise shore & seafood market' },
        { color: '#D97706', text: 'Day 2–3 · Boat coves & coral reefs' },
        { color: '#0F172A', text: `Day 4–${days} · Sunset cliffs & cafés` },
      ],
    };
  }
  if (cat.includes('heritage')) {
    return {
      title: `${dest?.name || 'Heritage'} Timeless Trail`,
      days,
      steps: [
        { color: '#0D5C54', text: 'Day 1 · Historic quarter & old bazaars' },
        { color: '#D97706', text: 'Day 2–3 · Iconic monuments at golden hour' },
        { color: '#0F172A', text: `Day 4–${days} · Artisan lanes & rooftop dining` },
      ],
    };
  }
  if (cat.includes('adventure')) {
    return {
      title: `${dest?.name || 'Scenic'} Ridge & Valley`,
      days,
      steps: [
        { color: '#0D5C54', text: 'Day 1 · Base camp town & viewpoint hike' },
        { color: '#D97706', text: 'Day 2–3 · Alpine pass & local guides' },
        { color: '#0F172A', text: `Day 4–${days} · Quiet lakes & recovery stay` },
      ],
    };
  }
  return {
    title: `${dest?.name || 'City'} Slow Escape`,
    days,
    steps: [
      { color: '#0D5C54', text: 'Day 1 · Old town & local market' },
      { color: '#D97706', text: 'Day 2–3 · Iconic sights & cafés' },
      { color: '#0F172A', text: `Day 4–${days} · Gardens & sunset stroll` },
    ],
  };
}

/**
 * Smoothly animated numeric value using Framer Motion's animate() helper.
 */
function AnimatedNumber({ value, formatter = (v) => Math.round(v), duration = 0.5, active = true }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    const target = Number(value) || 0;
    if (!active) return undefined;
    const controls = animate(prevRef.current, target, {
      duration,
      ease: EASE,
      onUpdate: (latest) => setDisplay(latest),
    });
    prevRef.current = target;
    return () => controls.stop();
  }, [value, duration, active]);

  return <>{formatter(display)}</>;
}

/**
 * Crossfade + subtle Ken Burns zoom (scale 1 -> 1.06) for the active hero photo.
 */
function HeroSpotlightMedia({ dest, onError }) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0B3A36]">
      <AnimatePresence mode="sync" initial={false}>
        {dest && isValidPhotoUrl(dest.imageUrl) ? (
          <motion.img
            key={dest.id}
            src={dest.imageUrl}
            alt={`${dest.name}, ${dest.country}`}
            onError={() => onError?.(dest.id)}
            initial={{ opacity: 0, scale: 1.0 }}
            animate={{ opacity: 1, scale: 1.06 }}
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: 0.75, ease: EASE },
              scale: { duration: SLIDE_INTERVAL_MS / 1000 + 0.8, ease: 'linear' },
            }}
            className="absolute inset-0 h-full w-full object-cover will-change-transform"
          />
        ) : (
          <motion.div
            key="empty-hero"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#0D5C54] to-[#0B3A36] text-white/60"
          >
            <MapPin className="h-10 w-10" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Home-only Destination Card with layout motion, hover lift (-6px),
 * image zoom, and spring pop animation on the Heart save button.
 */
function HomeDestinationCard({ destination, isSaved, onToggleSave, onAskAi, onPlanTrip }) {
  const budgetLabel =
    destination.avgBudgetLabel ||
    (destination.avgDailyCost != null
      ? `₹${Number(destination.avgDailyCost).toLocaleString('en-IN')}`
      : '—');
  const seasonLabel = destination.bestSeason || destination.season || 'Year-round';

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2, ease: EASE } }}
      whileHover={{ y: -6 }}
      transition={{ duration: 0.38, ease: EASE, layout: { duration: 0.36, ease: EASE } }}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8E4DC] bg-white shadow-card transition-shadow duration-300 hover:border-[#D3CDC2] hover:shadow-card-hover will-change-transform"
    >
      <div
        onClick={() => onPlanTrip?.(destination)}
        className="relative aspect-[4/3] w-full cursor-pointer overflow-hidden bg-[#0B3A36]"
      >
        <PlaceImage
          src={destination.imageUrl}
          name={destination.name}
          country={destination.country}
          alt={`${destination.name}${destination.country ? `, ${destination.country}` : ''}`}
          imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
          enableGallery
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0F172A]/75 via-[#0F172A]/25 to-transparent"
        />

        <span className="absolute left-3.5 top-3.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#0F172A] shadow-sm backdrop-blur-md">
          {destination.category || 'Getaway'}
        </span>

        {/* Playful spring pop Heart save button */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.8 }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave?.(destination);
          }}
          aria-label={isSaved ? `Remove ${destination.name} from saved` : `Save ${destination.name}`}
          className={`absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow-sm backdrop-blur-md transition-colors hover:bg-white ${
            isSaved ? 'text-rose-500' : 'text-[#0F172A] hover:text-rose-500'
          }`}
        >
          <motion.span
            key={String(isSaved)}
            initial={false}
            animate={{ scale: isSaved ? [0.7, 1.35, 1] : 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 16 }}
            className="flex items-center justify-center"
          >
            <Heart className={`h-4 w-4 ${isSaved ? 'fill-rose-500' : ''}`} />
          </motion.span>
        </motion.button>

        <span className="absolute bottom-3.5 left-3.5 rounded-full border border-white/25 bg-[#0F172A]/50 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
          {seasonLabel}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div
          onClick={() => onPlanTrip?.(destination)}
          className="flex cursor-pointer items-start justify-between gap-2"
        >
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-bold tracking-tight text-[#0F172A] transition-colors group-hover:text-[#0D5C54]">
              {destination.name}
            </h3>
            <div className="mt-0.5 flex items-center gap-2 text-xs text-[#57534E]">
              <span className="flex min-w-0 items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#57534E]/80" />
                <span className="truncate">{destination.country}</span>
              </span>
              <span aria-hidden="true" className="text-[#D3CDC2]">·</span>
              <a
                href={buildGoogleMapsPlaceUrl(destination.name, destination.latitude, destination.longitude, '', destination.country || '')}
                onClick={(e) => e.stopPropagation()}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#0D5C54] hover:underline"
              >
                Maps
              </a>
            </div>
          </div>

          {destination.rating != null && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#D97706]/20 bg-[#FEF3C7]/70 px-2.5 py-0.5 text-xs font-semibold text-[#B45309]">
              <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
              {Number(destination.rating).toFixed(1)}
            </span>
          )}
        </div>

        <p className="mt-3 line-clamp-2 text-[13.5px] leading-relaxed text-[#57534E]">
          {destination.description}
        </p>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-2 border-t border-[#E8E4DC]/80 pt-4">
            <div className="min-w-0">
              <span className="text-[15px] font-bold text-[#0F172A]">{budgetLabel}</span>
              {!destination.avgBudgetLabel && destination.avgDailyCost != null && (
                <span className="ml-1 text-xs font-medium text-[#57534E]">/ day</span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onAskAi?.(destination);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
              >
                <Sparkles className="h-3 w-3 text-[#0D5C54]" />
                Ask AI
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onPlanTrip?.(destination);
                }}
                className="inline-flex h-9 items-center gap-1 rounded-full bg-[#0F172A] px-3.5 text-xs font-semibold text-white transition hover:bg-[#0D5C54]"
              >
                <CalendarPlus className="h-3 w-3" />
                Plan
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

function LiveStatsStrip({ catalog }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 'some' });

  const stats = useMemo(() => {
    const total = catalog.length;
    const countries = new Set(catalog.map((d) => (d.country || '').trim()).filter(Boolean)).size;
    const costs = catalog.map((d) => Number(d.avgDailyCost)).filter((n) => Number.isFinite(n) && n > 0);
    const minCost = costs.length ? Math.min(...costs) : 0;
    const ratings = catalog.map((d) => Number(d.rating)).filter((n) => Number.isFinite(n) && n > 0);
    const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
    return { total, countries, minCost, avgRating };
  }, [catalog]);

  if (!catalog.length) return null;

  const items = [
    {
      icon: Globe2,
      raw: stats.total,
      format: (v) => Math.round(v),
      label: 'Curated destinations',
      accent: 'text-[#0D5C54] bg-[#EAF4F2]',
    },
    {
      icon: Compass,
      raw: stats.countries,
      format: (v) => Math.round(v),
      label: 'Countries covered',
      accent: 'text-[#0F172A] bg-[#FAF9F6] ring-1 ring-[#E8E4DC]',
    },
    {
      icon: Wallet,
      raw: stats.minCost,
      format: (v) => (v > 0 ? formatINR(v) : '—'),
      label: 'Lowest daily budget',
      accent: 'text-[#0D5C54] bg-[#EAF4F2]',
    },
    {
      icon: Star,
      raw: stats.avgRating,
      format: (v) => (v > 0 ? `${v.toFixed(1)}/5` : '—'),
      label: 'Average destination rating',
      accent: 'text-[#B45309] bg-[#FEF3C7]/70',
    },
  ];

  return (
    <section
      ref={ref}
      aria-label="Catalog highlights"
      className="mx-auto w-full max-w-[1320px] px-4 pt-5 sm:px-5 lg:px-6"
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4">
        {items.map(({ icon: Icon, raw, format, label, accent }, idx) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.55, delay: idx * 0.07, ease: EASE }}
            whileHover={{ y: -2 }}
            className="flex items-center gap-3 rounded-2xl border border-[#E8E4DC] bg-white p-3.5 shadow-sm transition-shadow hover:shadow-card sm:p-4 will-change-transform"
          >
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${accent}`}>
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="font-editorial text-2xl leading-none text-[#0F172A] sm:text-[26px]">
                <AnimatedNumber value={raw} formatter={format} duration={1.05} active={inView} />
              </p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-[#57534E]">
                {label}
              </p>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  // Live catalog & saved state
  const [catalog, setCatalog] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Dynamic rotating Hero Spotlight state
  const [slideIdx, setSlideIdx] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [brokenIds, setBrokenIds] = useState(() => new Set());
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const timerRef = useRef(null);

  // Hero search & Explore controls
  const [heroQuery, setHeroQuery] = useState('');
  const [maxDailyBudget, setMaxDailyBudget] = useState('');
  const [activeFilter, setActiveFilter] = useState('All Places');
  const [sortBy, setSortBy] = useState('rating');

  // Interactive Budget Estimator state
  const [estCityId, setEstCityId] = useState('');
  const [estTier, setEstTier] = useState('standard');
  const [estDays, setEstDays] = useState(5);
  const [estTravelers, setEstTravelers] = useState(2);

  // Modal & Slide-over drawer states
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [plannerDest, setPlannerDest] = useState(null);
  const [plannerDays, setPlannerDays] = useState(5);

  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiContextDest, setAiContextDest] = useState(null);

  const loadCatalog = useCallback(() => {
    setLoading(true);
    apiClient
      .get('/destinations')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : [];
        setCatalog(list);
        if (list.length > 0) {
          setEstCityId((prev) => prev || String(list[0].id));
        }
      })
      .catch(() => setCatalog([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const onVisibility = () => setTabHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    const timer = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => clearTimeout(timer);
  }, [location.hash]);

  const loadSaved = useCallback(() => {
    if (!isAuthenticated) {
      setSavedItems([]);
      return;
    }
    apiClient
      .get('/saved-destinations')
      .then(({ data }) => setSavedItems(Array.isArray(data) ? data : []))
      .catch(() => setSavedItems([]));
  }, [isAuthenticated]);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  const savedIds = useMemo(
    () => new Set(savedItems.map((s) => s.destination?.id).filter(Boolean)),
    [savedItems]
  );

  // Unique verified photo list for Hero & Marquee
  const uniquePhotoDestinations = useMemo(() => {
    const seenUrls = new Set();
    const out = [];
    const addIfUnique = (d) => {
      if (!d || brokenIds.has(d.id) || !isValidPhotoUrl(d.imageUrl)) return false;
      const key = d.imageUrl.trim();
      if (seenUrls.has(key)) return false;
      seenUrls.add(key);
      out.push(d);
      return true;
    };

    PRIORITY_SPOTLIGHT_NAMES.forEach((name) => {
      const match = catalog.find((d) => d.name?.toLowerCase() === name.toLowerCase());
      addIfUnique(match);
    });

    const byRating = [...catalog].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    byRating.forEach(addIfUnique);
    return out;
  }, [catalog, brokenIds]);

  const spotlightList = useMemo(() => uniquePhotoDestinations.slice(0, 10), [uniquePhotoDestinations]);
  const marqueeList = useMemo(() => uniquePhotoDestinations.slice(0, 16), [uniquePhotoDestinations]);

  const safeSlideIdx = spotlightList.length ? slideIdx % spotlightList.length : 0;
  const heroPrimary = spotlightList[safeSlideIdx] || catalog[0] || null;
  const heroSecondary =
    spotlightList.length > 1
      ? spotlightList[(safeSlideIdx + 1) % spotlightList.length]
      : null;

  const isAutoPaused = userPaused || hoverPaused || tabHidden || spotlightList.length < 2;

  const goToSlide = useCallback(
    (nextIdx) => {
      if (!spotlightList.length) return;
      const len = spotlightList.length;
      setSlideIdx(((nextIdx % len) + len) % len);
    },
    [spotlightList.length]
  );

  const handleHeroImageError = useCallback((failedId) => {
    setBrokenIds((prev) => {
      if (prev.has(failedId)) return prev;
      const next = new Set(prev);
      next.add(failedId);
      return next;
    });
  }, []);

  useEffect(() => {
    if (isAutoPaused) return undefined;
    const len = spotlightList.length;
    timerRef.current = window.setInterval(() => {
      setSlideIdx((cur) => (cur + 1) % len);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timerRef.current);
  }, [isAutoPaused, spotlightList.length]);

  useEffect(() => {
    if (spotlightList.length < 2) return;
    [1, 2].forEach((offset) => {
      const next = spotlightList[(safeSlideIdx + offset) % spotlightList.length];
      if (next && isValidPhotoUrl(next.imageUrl)) {
        const img = new Image();
        img.src = next.imageUrl;
      }
    });
  }, [spotlightList, safeSlideIdx]);

  const dynamicPlan = useMemo(() => getDynamicPlanCopy(heroPrimary), [heroPrimary]);

  // Filtered & sorted Explore grid
  const filteredDestinations = useMemo(() => {
    const q = heroQuery.trim().toLowerCase();
    const maxBudgetNum = Number(maxDailyBudget) || 0;

    const list = catalog.filter((d) => {
      if (q) {
        const hay = `${d.name || ''} ${d.country || ''} ${d.category || ''} ${d.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (maxBudgetNum > 0 && Number(d.avgDailyCost) > maxBudgetNum) {
        return false;
      }
      if (activeFilter === 'Culture') {
        return (d.category || '').toLowerCase() === 'culture';
      }
      if (activeFilter === 'Heritage') {
        return (d.category || '').toLowerCase() === 'heritage';
      }
      if (activeFilter === 'Under ₹15k/day') {
        return Number(d.avgDailyCost) > 0 && Number(d.avgDailyCost) <= 15000;
      }
      if (activeFilter === 'Saved') {
        return savedIds.has(d.id);
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (shuffleSeed > 0) {
        const aScore = ((Number(a.id) * 2654435761 + shuffleSeed * 1013904223) >>> 0) % 1000;
        const bScore = ((Number(b.id) * 2654435761 + shuffleSeed * 1013904223) >>> 0) % 1000;
        const aValid = isValidPhotoUrl(a.imageUrl) ? 0 : 10000;
        const bValid = isValidPhotoUrl(b.imageUrl) ? 0 : 10000;
        return aValid + aScore - (bValid + bScore);
      }
      if (sortBy === 'cost_asc') return (Number(a.avgDailyCost) || 999999) - (Number(b.avgDailyCost) || 999999);
      if (sortBy === 'cost_desc') return (Number(b.avgDailyCost) || 0) - (Number(a.avgDailyCost) || 0);
      return (Number(b.rating) || 0) - (Number(a.rating) || 0);
    });
  }, [catalog, heroQuery, maxDailyBudget, activeFilter, sortBy, savedIds, shuffleSeed]);

  const displayedCards = filteredDestinations.slice(0, 9);

  // Interactive Budget Estimator
  const estimatorCity = useMemo(
    () => catalog.find((d) => String(d.id) === String(estCityId)) || catalog[0] || null,
    [catalog, estCityId]
  );

  const estimatorData = useMemo(() => {
    const baseDaily = Number(estimatorCity?.avgDailyCost) || 8500;
    const tierObj = TIERS.find((t) => t.id === estTier) || TIERS[1];
    const subtotal = baseDaily * tierObj.mult * estDays * estTravelers;
    const grandTotal = Math.round(subtotal / 100) * 100;
    const perPerson = Math.round(grandTotal / Math.max(1, estTravelers));
    const segments = BREAKDOWN_META.map((meta) => ({
      ...meta,
      value: Math.round(grandTotal * meta.ratio),
    }));
    return { grandTotal, perPerson, segments };
  }, [estimatorCity, estTier, estDays, estTravelers]);

  const scrollToExplore = () => {
    document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleHeroSearch = (e) => {
    e.preventDefault();
    setShuffleSeed(0);
    setActiveFilter('All Places');
    scrollToExplore();
  };

  const handleQuickPill = (pill) => {
    if (pill.type === 'route') {
      navigate(pill.value);
      return;
    }
    setShuffleSeed(0);
    if (pill.type === 'search') {
      setHeroQuery(pill.value);
      setActiveFilter('All Places');
      setMaxDailyBudget('');
    } else {
      setHeroQuery('');
      setActiveFilter(pill.value);
    }
    scrollToExplore();
  };

  const handleToggleSave = async (dest) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    const already = savedIds.has(dest.id);
    try {
      if (already) {
        await apiClient.delete(`/saved-destinations/${dest.id}`);
        setSavedItems((prev) => prev.filter((item) => item.destination?.id !== dest.id));
      } else {
        const { data } = await apiClient.post(`/saved-destinations/${dest.id}`, {});
        setSavedItems((prev) => [data, ...prev]);
      }
    } catch {
      // ignore gracefully
    }
  };

  const openPlanner = (dest = null, days = 5) => {
    setPlannerDest(dest || heroPrimary || catalog[0] || null);
    setPlannerDays(days || dest?.idealDurationDays || 5);
    setPlannerOpen(true);
  };

  const openAskAi = (prompt = '', dest = null) => {
    setAiContextDest(dest);
    setAiPrompt(prompt);
    setAiOpen(true);
  };

  const openAskAiForDest = (dest) => {
    const prompt = `Give a concise, editorial-style travel guide for ${dest.name}, ${dest.country} (${dest.category || 'getaway'}): top 3 highlights, best time to visit, must-try local food, and a realistic budget breakdown per day in INR.`;
    openAskAi(prompt, dest);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col overflow-x-clip bg-[#FAF9F6] text-[#0F172A]">
        <Navbar onOpenAskAi={() => openAskAi('', null)} />

        {/* ================================================================
            1. EDITORIAL SPLIT HERO (Staggered Choreography + Ambient Aura)
        ================================================================ */}
        <section className="relative overflow-hidden bg-[#FAF9F6]">
          {/* Subtle 20s slow-drifting teal/amber ambient aura (GPU transform only) */}
          <motion.div
            aria-hidden="true"
            initial={{ x: '-2%', y: '-1%', scale: 1 }}
            animate={{ x: '3%', y: '2%', scale: 1.07 }}
            transition={{ duration: 20, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
            className="pointer-events-none absolute -inset-16 will-change-transform"
            style={{
              backgroundImage:
                'radial-gradient(circle at 14% 22%, rgba(13, 92, 84, 0.11) 0%, transparent 45%), radial-gradient(circle at 86% 18%, rgba(217, 119, 6, 0.09) 0%, transparent 42%)',
            }}
          />

          <div className="relative mx-auto max-w-[1320px] px-4 pb-6 pt-5 sm:px-5 sm:pb-10 sm:pt-7 lg:px-6 lg:pb-12 lg:pt-8">
            <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
              {/* Left column staggered entrance */}
              <motion.div
                variants={HERO_STAGGER}
                initial="hidden"
                animate="visible"
                className="min-w-0 lg:col-span-6"
              >
                <motion.div variants={HERO_ITEM} className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#D2E7E3] bg-[#EAF4F2] px-3.5 py-1.5 text-xs font-semibold text-[#0D5C54]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Your personal travel companion
                  </span>

                  <AnimatePresence mode="wait">
                    {heroPrimary && (
                      <motion.span
                        key={`badge-${heroPrimary.id}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.32, ease: EASE }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white/90 px-3 py-1.5 text-[11.5px] font-medium text-[#57534E] shadow-sm backdrop-blur-sm"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#0D5C54]" />
                        Now featuring{' '}
                        <strong className="font-semibold text-[#0F172A]">{heroPrimary.name}</strong>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>

                <motion.h1
                  variants={HERO_ITEM}
                  className="mt-3 font-editorial text-[32px] font-normal leading-[1.03] tracking-normal text-[#0F172A] sm:mt-4 sm:text-[54px] lg:text-[60px]"
                >
                  Plan every trip{' '}
                  <span className="block italic text-[#0D5C54]">without the stress.</span>
                </motion.h1>

                <motion.p
                  variants={HERO_ITEM}
                  className="mt-3 max-w-lg text-[14.5px] leading-relaxed text-[#57534E] sm:text-[15.5px]"
                >
                  Curated destinations with real photography, honest rupee budgets, live weather, and
                  calm day-by-day plans—updated automatically as you explore.
                </motion.p>

                {/* Elevated search bar with smooth focus elevation */}
                <motion.form
                  variants={HERO_ITEM}
                  onSubmit={handleHeroSearch}
                  className="mt-5 flex w-full max-w-xl min-w-0 flex-col gap-1.5 rounded-2xl border border-[#E8E4DC] bg-white p-1.5 shadow-editorial transition-all duration-300 focus-within:border-[#0D5C54]/50 focus-within:shadow-[0_4px_14px_rgba(13,92,84,0.12),0_18px_45px_-20px_rgba(15,23,42,0.18)] focus-within:ring-4 focus-within:ring-[#EAF4F2] sm:flex-row sm:items-center"
                >
                  <div className="flex flex-1 items-center gap-2.5 px-3">
                    <Search className="h-4 w-4 shrink-0 text-[#57534E]" />
                    <input
                      type="text"
                      value={heroQuery}
                      onChange={(e) => setHeroQuery(e.target.value)}
                      placeholder="Search city or country..."
                      className="w-full bg-transparent py-2.5 text-base text-[#0F172A] placeholder-[#57534E]/60 focus:outline-none sm:text-sm"
                    />
                  </div>

                  <div className="hidden h-7 w-px bg-[#E8E4DC] sm:block" aria-hidden="true" />

                  <select
                    value={maxDailyBudget}
                    onChange={(e) => setMaxDailyBudget(e.target.value)}
                    aria-label="Maximum daily budget"
                    className="h-11 rounded-xl bg-[#FAF9F6] px-3 text-base font-semibold text-[#0F172A] focus:outline-none sm:h-10 sm:bg-transparent sm:text-xs"
                  >
                    <option value="">Any budget (₹)</option>
                    <option value="5000">Up to ₹5k / day</option>
                    <option value="10000">Up to ₹10k / day</option>
                    <option value="15000">Up to ₹15k / day</option>
                    <option value="25000">Up to ₹25k / day</option>
                  </select>

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    className="group/exp inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D5C54] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#09423C]"
                  >
                    Explore
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/exp:translate-x-0.5" />
                  </motion.button>
                </motion.form>

                {/* Quick chips */}
                <motion.div
                  variants={HERO_ITEM}
                  className="mt-4 flex w-full max-w-full min-w-0 flex-nowrap items-center gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible"
                >
                  <span className="shrink-0 text-xs font-medium text-[#57534E]">Popular:</span>
                  {QUICK_HERO_PILLS.map((pill) => (
                    <motion.button
                      key={pill.label}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.95 }}
                      transition={{ duration: 0.18, ease: EASE }}
                      onClick={() => handleQuickPill(pill)}
                      className="shrink-0 rounded-full border border-[#E8E4DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                    >
                      {pill.label}
                    </motion.button>
                  ))}
                </motion.div>
              </motion.div>

              {/* Right column: Auto-Rotating Photographic Bento Collage */}
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.72, delay: 0.12, ease: EASE }}
                className="relative min-w-0 lg:col-span-6"
                onMouseEnter={() => setHoverPaused(true)}
                onMouseLeave={() => setHoverPaused(false)}
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-start">
                  {/* Tall aspect-[4/5] auto-rotating spotlight card */}
                  <div className="flex min-w-0 flex-col gap-2.5 sm:col-span-7">
                    <div className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#E8E4DC] bg-[#0B3A36] text-left shadow-editorial transition-shadow duration-500 hover:shadow-card-hover sm:aspect-[4/5]">
                      <button
                        type="button"
                        onClick={() => openPlanner(heroPrimary, dynamicPlan.days)}
                        className="block h-full w-full text-left"
                        aria-label={heroPrimary ? `Plan trip to ${heroPrimary.name}` : 'Plan a trip'}
                      >
                        <HeroSpotlightMedia dest={heroPrimary} onError={handleHeroImageError} />
                      </button>

                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/30 to-transparent" />

                      {/* Top frosted badges */}
                      <div className="pointer-events-none absolute left-3.5 right-3.5 top-3.5 flex items-center justify-between gap-2">
                        {heroPrimary?.rating != null ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-[#0F172A] shadow-sm backdrop-blur-md">
                            <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                            {Number(heroPrimary.rating).toFixed(1)}
                          </span>
                        ) : (
                          <span />
                        )}

                        {heroPrimary?.category && (
                          <span className="rounded-full border border-white/30 bg-[#0F172A]/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                            {heroPrimary.category}
                          </span>
                        )}
                      </div>

                      {/* Slide-fade caption synced to active slide */}
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={heroPrimary ? `cap-${heroPrimary.id}` : 'cap-empty'}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.36, ease: EASE }}
                          className="pointer-events-none absolute bottom-11 left-4 right-4 text-white"
                        >
                          {heroPrimary ? (
                            <>
                              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/80">
                                {heroPrimary.bestSeason || 'Top Pick'}
                              </p>
                              <p className="mt-0.5 font-editorial text-3xl leading-tight sm:text-4xl">
                                {heroPrimary.name}
                              </p>
                              <p className="flex items-center gap-1 text-xs text-white/90">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">{heroPrimary.country}</span>
                                {heroPrimary.avgDailyCost != null && (
                                  <span className="ml-auto shrink-0 font-semibold text-[#BFE2DC]">
                                    {formatINR(heroPrimary.avgDailyCost)}/day
                                  </span>
                                )}
                              </p>
                            </>
                          ) : (
                            <p className="text-xs font-medium text-white/80">
                              {loading ? 'Loading live destinations...' : 'Explore curated getaways'}
                            </p>
                          )}
                        </motion.div>
                      </AnimatePresence>

                      {/* Smoothly synced progress bar indicators */}
                      {spotlightList.length > 1 && (
                        <div className="absolute bottom-3.5 left-4 right-4 flex items-center gap-1.5">
                          {spotlightList.map((slide, idx) => {
                            const isActive = idx === safeSlideIdx;
                            return (
                              <button
                                key={slide.id}
                                type="button"
                                onClick={() => goToSlide(idx)}
                                aria-label={`Show ${slide.name}`}
                                className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/30 backdrop-blur-sm transition hover:bg-white/50"
                              >
                                {isActive && (
                                  <span
                                    key={`fill-${slide.id}-${safeSlideIdx}`}
                                    className="animate-progress-fill block h-full w-full rounded-full bg-white"
                                    style={{
                                      animationPlayState: isAutoPaused ? 'paused' : 'running',
                                    }}
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Minimal playback controls beneath hero photo */}
                    {spotlightList.length > 1 && (
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11px] font-medium text-[#57534E]">
                          <span className="font-semibold text-[#0F172A]">
                            {String(safeSlideIdx + 1).padStart(2, '0')}
                          </span>{' '}
                          / {String(spotlightList.length).padStart(2, '0')} ·{' '}
                          {isAutoPaused ? 'Paused' : 'Auto-changing'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.9 }}
                            onClick={() => goToSlide(safeSlideIdx - 1)}
                            aria-label="Previous destination"
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54]"
                          >
                            <ChevronLeft className="h-4 w-4" />
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.9 }}
                            onClick={() => setUserPaused((p) => !p)}
                            aria-label={userPaused ? 'Play auto rotation' : 'Pause auto rotation'}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54]"
                          >
                            {userPaused ? (
                              <Play className="h-3.5 w-3.5 fill-current" />
                            ) : (
                              <Pause className="h-3.5 w-3.5" />
                            )}
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.9 }}
                            onClick={() => goToSlide(safeSlideIdx + 1)}
                            aria-label="Next destination"
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54]"
                          >
                            <ChevronRight className="h-4 w-4" />
                          </motion.button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right stack: UP NEXT card (mobile compact + desktop photo) + SAMPLE N-DAY PLAN card */}
                  <div className="flex min-w-0 flex-col gap-4 sm:col-span-5">
                    {heroSecondary && (
                      <button
                        type="button"
                        onClick={() => goToSlide(safeSlideIdx + 1)}
                        className="flex w-full items-center gap-3 rounded-2xl border border-[#E8E4DC] bg-white p-2.5 pr-4 text-left shadow-sm transition active:scale-[0.98] sm:hidden"
                      >
                        <div className="h-12 w-14 shrink-0 overflow-hidden rounded-xl bg-[#0B3A36]">
                          <PlaceImage
                            src={heroSecondary.imageUrl}
                            name={heroSecondary.name}
                            country={heroSecondary.country}
                            aspectClass="h-full w-full"
                            compact
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0D5C54]">
                            Up next
                          </p>
                          <p className="truncate text-sm font-bold text-[#0F172A]">
                            {heroSecondary.name}
                          </p>
                          <p className="truncate text-[11px] text-[#57534E]">
                            {heroSecondary.country}
                            {heroSecondary.avgDailyCost != null
                              ? ` · ${formatINR(heroSecondary.avgDailyCost)}/d`
                              : ''}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#0D5C54]" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        heroSecondary ? goToSlide(safeSlideIdx + 1) : openPlanner(null, 4)
                      }
                      className="group relative hidden aspect-[4/3] w-full overflow-hidden rounded-2xl border border-[#E8E4DC] bg-[#0B3A36] text-left shadow-card transition-shadow duration-300 hover:shadow-card-hover sm:block"
                    >
                      <AnimatePresence mode="sync" initial={false}>
                        {heroSecondary && isValidPhotoUrl(heroSecondary.imageUrl) ? (
                          <motion.img
                            key={`sec-${heroSecondary.id}`}
                            src={heroSecondary.imageUrl}
                            alt={heroSecondary.name}
                            onError={() => handleHeroImageError(heroSecondary.id)}
                            initial={{ opacity: 0, scale: 1.04 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.55, ease: EASE }}
                            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 will-change-transform"
                          />
                        ) : (
                          <motion.div
                            key="sec-empty"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 flex items-center justify-center text-white/60"
                          >
                            <MapPin className="h-8 w-8" />
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/25 to-transparent" />
                      <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0D5C54] backdrop-blur-md">
                        Up next
                      </span>

                      <AnimatePresence mode="wait">
                        <motion.div
                          key={heroSecondary ? `seccap-${heroSecondary.id}` : 'seccap-empty'}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.32, ease: EASE }}
                          className="absolute bottom-3 left-3 right-3 text-white"
                        >
                          {heroSecondary ? (
                            <>
                              <p className="font-editorial text-2xl leading-none">
                                {heroSecondary.name}
                              </p>
                              <p className="mt-1 flex items-center justify-between text-[11px] text-white/85">
                                <span>{heroSecondary.country}</span>
                                {heroSecondary.avgDailyCost != null && (
                                  <span className="font-semibold text-[#BFE2DC]">
                                    {formatINR(heroSecondary.avgDailyCost)}/d
                                  </span>
                                )}
                              </p>
                            </>
                          ) : (
                            <p className="text-[11px] text-white/80">
                              {loading ? 'Loading...' : 'More destinations'}
                            </p>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </button>

                    {/* Floating synced Sample Plan card */}
                    <motion.div
                      animate={{ y: [0, -5, 0] }}
                      transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
                      className="rounded-2xl border border-[#E8E4DC] bg-white p-4 shadow-editorial sm:p-5 will-change-transform"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="whitespace-nowrap rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0D5C54]">
                          Sample {dynamicPlan.days}-Day Plan
                        </span>
                        <CalendarDays className="h-4 w-4 shrink-0 text-[#0D5C54]" />
                      </div>

                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`plan-${heroPrimary?.id || 'default'}`}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.34, ease: EASE }}
                        >
                          <h3 className="mt-2.5 truncate text-sm font-bold text-[#0F172A]">
                            {dynamicPlan.title}
                          </h3>
                          <ul className="mt-2.5 space-y-1.5 text-[11.5px] text-[#57534E]">
                            {dynamicPlan.steps.map((step) => (
                              <li key={step.text} className="flex items-center gap-2">
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: step.color }}
                                />
                                <span className="truncate">{step.text}</span>
                              </li>
                            ))}
                          </ul>
                        </motion.div>
                      </AnimatePresence>

                      <button
                        type="button"
                        onClick={() => openPlanner(heroPrimary, dynamicPlan.days)}
                        className="group/plan mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#0D5C54]"
                      >
                        Customize this trip
                        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/plan:translate-x-1" />
                      </button>
                    </motion.div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ================================================================
            1B. LIVE ROTATING MARQUEE & ANIMATED STATS
        ================================================================ */}
        <DestinationMarquee
          destinations={marqueeList}
          totalCount={catalog.length}
          onPick={(dest) => openPlanner(dest, dest.idealDurationDays || 5)}
        />

        <LiveStatsStrip catalog={catalog} />

        {/* ================================================================
            2. DESTINATION CARDS (layoutId Filter Pills + AnimatePresence Grid)
        ================================================================ */}
        <section id="explore" className="scroll-mt-16 py-8 sm:py-10 lg:py-12">
          <div className="mx-auto max-w-[1320px] px-4 sm:px-5 lg:px-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.6, ease: EASE }}
              className="flex flex-wrap items-end justify-between gap-4"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D5C54]">
                  Curated Collection
                </p>
                <h2 className="mt-1.5 font-editorial text-4xl leading-tight text-[#0F172A] sm:text-5xl">
                  Explore <span className="italic text-[#0D5C54]">unforgettable</span> places
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setShuffleSeed((s) => s + 1)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white px-3.5 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                >
                  <Shuffle className="h-3.5 w-3.5 text-[#0D5C54]" />
                  Shuffle places
                </motion.button>

                <label htmlFor="sort-select" className="ml-1 text-xs font-medium text-[#57534E]">
                  Sort
                </label>
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(e) => {
                    setShuffleSeed(0);
                    setSortBy(e.target.value);
                  }}
                  className="h-9 rounded-full border border-[#E8E4DC] bg-white px-3.5 text-xs font-semibold text-[#0F172A] focus:border-[#0D5C54] focus:outline-none"
                >
                  <option value="rating">Top Rated</option>
                  <option value="cost_asc">Cost: Low to High</option>
                  <option value="cost_desc">Cost: High to Low</option>
                </select>
              </div>
            </motion.div>

            {/* Sliding active filter pill (layoutId="activeHomeFilter") */}
            <div className="mt-6 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap sm:overflow-visible">
              {FILTER_PILLS.map((pill) => {
                const active = activeFilter === pill;
                return (
                  <button
                    key={pill}
                    type="button"
                    onClick={() => {
                      setShuffleSeed(0);
                      setActiveFilter(pill);
                    }}
                    className={`relative shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-white'
                        : 'border border-[#E8E4DC] bg-white text-[#57534E] hover:border-[#0D5C54]/40 hover:text-[#0F172A]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="activeHomeFilter"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[#0F172A] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">
                      {pill}
                      {pill === 'Saved' && savedIds.size > 0 ? ` (${savedIds.size})` : ''}
                    </span>
                  </button>
                );
              })}

              {(heroQuery || maxDailyBudget || shuffleSeed > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setHeroQuery('');
                    setMaxDailyBudget('');
                    setShuffleSeed(0);
                  }}
                  className="shrink-0 rounded-full bg-[#EAF4F2] px-3.5 py-2 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3]"
                >
                  Reset view ×
                </button>
              )}
            </div>

            {/* Responsive 3-column grid with AnimatePresence + layout */}
            {loading ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="h-[340px] animate-pulse rounded-2xl border border-[#E8E4DC] bg-white/70"
                  />
                ))}
              </div>
            ) : displayedCards.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: EASE }}
                className="mt-5 rounded-2xl border border-[#E8E4DC] bg-white p-8 text-center"
              >
                <p className="font-editorial text-3xl text-[#0F172A]">No matches found</p>
                <p className="mt-2 text-sm text-[#57534E]">
                  Try clearing your search or switch to All Places to browse all {catalog.length}{' '}
                  destinations.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setHeroQuery('');
                      setMaxDailyBudget('');
                      setShuffleSeed(0);
                      setActiveFilter('All Places');
                    }}
                    className="btn-primary"
                  >
                    Reset Filters
                  </button>
                  {heroQuery.trim() && (
                    <Link
                      to={`/destinations?q=${encodeURIComponent(heroQuery.trim())}`}
                      className="btn-secondary"
                    >
                      Search worldwide <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                layout
                className="mt-5 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"
              >
                <AnimatePresence mode="popLayout">
                  {displayedCards.map((dest) => (
                    <HomeDestinationCard
                      key={dest.id}
                      destination={dest}
                      isSaved={savedIds.has(dest.id)}
                      onToggleSave={handleToggleSave}
                      onAskAi={openAskAiForDest}
                      onPlanTrip={(d) => openPlanner(d, d.idealDurationDays || 5)}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            )}

            {catalog.length > displayedCards.length && (
              <div className="mt-6 text-center">
                <Link to="/destinations" className="group btn-secondary px-5 py-2 text-[13px]">
                  Browse all {catalog.length} destinations
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* ================================================================
            3. UNIFIED 12-COL BENTO GRID (Scroll-Triggered Stagger Reveals)
        ================================================================ */}
        <section id="features" className="scroll-mt-16 py-8 sm:py-10 lg:py-12">
          <div className="mx-auto max-w-[1320px] px-4 sm:px-5 lg:px-6">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.62, ease: EASE }}
              className="max-w-2xl"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0D5C54]">
                Thoughtfully Designed
              </p>
              <h2 className="mt-1 font-editorial text-3xl leading-tight text-[#0F172A] sm:text-4xl lg:text-[44px]">
                Everything you need, <span className="italic text-[#0D5C54]">nothing noisy.</span>
              </h2>
            </motion.div>

            <div className="mt-6 grid gap-4 lg:grid-cols-12">
              {/* Large 7-col card */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.62, delay: 0.06, ease: EASE }}
                whileHover={{ y: -3 }}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#E8E4DC] bg-white p-5 shadow-card transition-shadow hover:shadow-card-hover sm:p-6 lg:col-span-7 will-change-transform"
              >
                <div>
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4F2] text-[#0D5C54]">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 font-editorial text-3xl text-[#0F172A] sm:text-[34px]">
                    Day-by-Day Smart Plans
                  </h3>
                  <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#57534E]">
                    Build unhurried schedules with real landmarks, mapped driving legs, and realistic
                    hotel suggestions tailored to your group size.
                  </p>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 transition hover:-translate-y-0.5 hover:border-[#0D5C54]/30">
                    <Sun className="h-4 w-4 text-[#D97706]" />
                    <p className="mt-2 text-xs font-bold text-[#0F172A]">Morning</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#57534E]">
                      Temples &amp; heritage quarters before the crowds
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 transition hover:-translate-y-0.5 hover:border-[#0D5C54]/30">
                    <Sunset className="h-4 w-4 text-[#0D5C54]" />
                    <p className="mt-2 text-xs font-bold text-[#0F172A]">Afternoon</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#57534E]">
                      Neighborhood lunches, museums &amp; artisan lanes
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 transition hover:-translate-y-0.5 hover:border-[#0D5C54]/30">
                    <Moon className="h-4 w-4 text-[#0F172A]" />
                    <p className="mt-2 text-xs font-bold text-[#0F172A]">Evening</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#57534E]">
                      Scenic overlooks, night markets &amp; relaxed dinners
                    </p>
                  </div>
                </div>
              </motion.div>

              {/* Dark 5-col Live Rupee Budgeting card with viewport-triggered bar fills */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.62, delay: 0.14, ease: EASE }}
                whileHover={{ y: -4 }}
                className="flex min-w-0 flex-col justify-between rounded-2xl bg-[#0F172A] p-6 text-white shadow-editorial sm:p-8 lg:col-span-5 will-change-transform"
              >
                <div>
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-[#99D1C9]">
                    <Wallet className="h-5 w-5" />
                  </span>
                  <h3 className="mt-5 font-editorial text-3xl text-white sm:text-[34px]">
                    Live Rupee Budgeting
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#D3CDC2]">
                    See exactly how stays, meals, transit, and a safety buffer add up before you book
                    a single ticket.
                  </p>
                </div>

                <div className="mt-7">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-medium text-[#D3CDC2]">Typical trip split</span>
                    <span className="text-sm font-bold text-white">100% transparent</span>
                  </div>
                  <div className="mt-3 flex h-3 w-full gap-1 overflow-hidden rounded-full bg-white/10 p-0.5">
                    {[
                      { w: 'w-[42%]', bg: 'bg-[#16766C]', title: 'Stays 42%', d: 0.08 },
                      { w: 'w-[26%]', bg: 'bg-[#99D1C9]', title: 'Food 26%', d: 0.18 },
                      { w: 'w-[22%]', bg: 'bg-[#A8A29E]', title: 'Transit 22%', d: 0.28 },
                      { w: 'w-[10%]', bg: 'bg-[#D97706]', title: 'Buffer 10%', d: 0.38 },
                    ].map((seg) => (
                      <motion.span
                        key={seg.title}
                        title={seg.title}
                        initial={{ scaleX: 0 }}
                        whileInView={{ scaleX: 1 }}
                        viewport={{ once: true, amount: 'some' }}
                        transition={{ duration: 0.72, delay: seg.d, ease: EASE }}
                        className={`h-full origin-left rounded-full ${seg.w} ${seg.bg}`}
                      />
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#D3CDC2]">
                    <span>● Stays 42%</span>
                    <span>● Food 26%</span>
                    <span>● Transit 22%</span>
                    <span>● Buffer 10%</span>
                  </div>

                  <a
                    href="#budget"
                    className="group mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#99D1C9] transition hover:text-white"
                  >
                    Try the budget calculator
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
                  </a>
                </div>
              </motion.div>

              {/* Bottom 3 balanced cards */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.58, delay: 0.08, ease: EASE }}
                whileHover={{ y: -5 }}
                className="lg:col-span-4"
              >
                <Link
                  to="/maps-weather"
                  className="group block h-full rounded-2xl border border-[#E8E4DC] bg-white p-6 shadow-card transition-shadow hover:shadow-card-hover"
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FAF9F6] text-[#D97706] ring-1 ring-[#E8E4DC] transition-transform duration-300 group-hover:scale-105">
                    <CloudSun className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-[#0F172A] group-hover:text-[#0D5C54]">
                    Weather &amp; Seasons
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                    Match every getaway to its ideal travel window with 5-day forecasts and mapped
                    distances.
                  </p>
                </Link>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.58, delay: 0.16, ease: EASE }}
                whileHover={{ y: -5 }}
                className="lg:col-span-4"
              >
                <Link
                  to="/image-recognition"
                  className="group block h-full rounded-2xl border border-[#E8E4DC] bg-white p-6 shadow-card transition-shadow hover:shadow-card-hover"
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FAF9F6] text-[#0F172A] ring-1 ring-[#E8E4DC] transition-transform duration-300 group-hover:scale-105">
                    <Camera className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-[#0F172A] group-hover:text-[#0D5C54]">
                    Photo Place Finder
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                    Drop in any travel snapshot to recognize the scene, estimate trip details, and
                    start a plan immediately.
                  </p>
                </Link>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 'some' }}
                transition={{ duration: 0.58, delay: 0.24, ease: EASE }}
                whileHover={{ y: -5 }}
                className="lg:col-span-4"
              >
                <button
                  type="button"
                  onClick={() => openAskAi('', null)}
                  className="group block h-full w-full rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2] p-6 text-left shadow-card transition-shadow hover:shadow-card-hover"
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0D5C54] text-white transition-transform duration-300 group-hover:scale-105">
                    <MessageSquare className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-lg font-bold text-[#0F172A]">24/7 Travel Assistant</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                    Instant guidance on street food, packing checklists, transit passes, and local
                    etiquette.
                  </p>
                </button>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ================================================================
            4. INTERACTIVE BUDGET ESTIMATOR (layoutId Tier + Animated ₹ Numbers)
        ================================================================ */}
        <section id="budget" className="scroll-mt-16 py-8 sm:py-10 lg:py-12">
          <div className="mx-auto max-w-[1320px] px-4 sm:px-5 lg:px-6">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.62, ease: EASE }}
              className="rounded-2xl border border-[#E8E4DC] bg-white p-5 shadow-editorial sm:p-6 lg:p-7"
            >
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E8E4DC]/80 pb-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0D5C54]">
                    Interactive Estimator
                  </p>
                  <h2 className="mt-1 font-editorial text-3xl leading-tight text-[#0F172A] sm:text-4xl lg:text-[44px]">
                    Plan your <span className="italic text-[#0D5C54]">rupee budget</span>
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                  <AnimatePresence mode="wait">
                    {estimatorCity && isValidPhotoUrl(estimatorCity.imageUrl) && (
                      <motion.div
                        key={`est-pill-${estimatorCity.id}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.28, ease: EASE }}
                        className="flex items-center gap-2.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] py-1 pl-1 pr-3.5"
                      >
                        <img
                          src={estimatorCity.imageUrl}
                          alt={estimatorCity.name}
                          className="h-8 w-8 rounded-full object-cover"
                        />
                        <span className="text-xs font-semibold text-[#0F172A]">
                          {estimatorCity.name},{' '}
                          <span className="font-normal text-[#57534E]">
                            {estimatorCity.country}
                          </span>
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <Link to="/budget" className="group btn-secondary text-xs">
                    Full Expense Tracker
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>

              <div className="mt-5 grid items-center gap-6 lg:grid-cols-12">
                {/* Left Controls */}
                <div className="min-w-0 space-y-4 lg:col-span-5">
                  <div>
                    <label
                      htmlFor="est-city"
                      className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]"
                    >
                      Destination
                    </label>
                    <select
                      id="est-city"
                      value={estCityId}
                      onChange={(e) => setEstCityId(e.target.value)}
                      className="input-field font-medium"
                    >
                      {catalog.length === 0 ? (
                        <option value="">Loading destinations...</option>
                      ) : (
                        catalog.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}, {d.country} — {formatINR(d.avgDailyCost)}/day
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* Gliding segmented toggle (layoutId="homeBudgetTier") */}
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                      Travel Style
                    </span>
                    <div className="grid grid-cols-3 gap-1 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-1">
                      {TIERS.map((tier) => {
                        const active = estTier === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => setEstTier(tier.id)}
                            className={`relative rounded-full py-2 text-xs font-semibold transition-colors ${
                              active ? 'text-white' : 'text-[#57534E] hover:text-[#0F172A]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="homeBudgetTier"
                                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                                className="absolute inset-0 rounded-full bg-[#0D5C54] shadow-sm"
                              />
                            )}
                            <span className="relative z-10">{tier.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Days slider */}
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                      <span className="inline-flex items-center gap-1.5 text-[#57534E]">
                        <CalendarDays className="h-3.5 w-3.5" /> Duration
                      </span>
                      <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[#0D5C54]">
                        {estDays} {estDays === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={14}
                      value={estDays}
                      onChange={(e) => setEstDays(Number(e.target.value))}
                      className="editorial-range"
                    />
                  </div>

                  {/* Travelers slider */}
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                      <span className="inline-flex items-center gap-1.5 text-[#57534E]">
                        <Users className="h-3.5 w-3.5" /> Travelers
                      </span>
                      <span className="rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[#0D5C54]">
                        {estTravelers} {estTravelers === 1 ? 'person' : 'people'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={estTravelers}
                      onChange={(e) => setEstTravelers(Number(e.target.value))}
                      className="editorial-range"
                    />
                  </div>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => openPlanner(estimatorCity, estDays)}
                    className="group btn-primary w-full py-3"
                  >
                    Plan {estimatorCity?.name || 'this trip'} with this budget
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </motion.button>
                </div>

                {/* Right: 4 Animated Breakdown Stat Tiles + Doughnut */}
                <div className="grid min-w-0 items-center gap-6 md:grid-cols-12 lg:col-span-7">
                  <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-3.5 md:col-span-6">
                    {estimatorData.segments.map((seg) => {
                      const Icon = seg.icon;
                      return (
                        <div
                          key={seg.key}
                          className="rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#0D5C54]/30"
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: seg.color }}
                            />
                            <Icon className="h-4 w-4 text-[#57534E]" />
                          </div>
                          <p className="mt-3 text-xs font-medium text-[#57534E]">{seg.label}</p>
                          <p className="mt-0.5 text-lg font-bold text-[#0F172A]">
                            <AnimatedNumber value={seg.value} formatter={formatINR} duration={0.45} />
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Animated Recharts Doughnut */}
                  <div className="relative mx-auto h-64 w-64 md:col-span-6">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={estimatorData.segments}
                          dataKey="value"
                          nameKey="label"
                          innerRadius={78}
                          outerRadius={106}
                          paddingAngle={3}
                          stroke="none"
                          isAnimationActive
                          animationDuration={520}
                          animationEasing="ease-out"
                        >
                          {estimatorData.segments.map((seg) => (
                            <Cell key={seg.key} fill={seg.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(v) => formatINR(v)}
                          contentStyle={{
                            borderRadius: '14px',
                            border: '1px solid #E8E4DC',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>

                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#57534E]">
                        Estimated Total
                      </span>
                      <span className="mt-0.5 font-editorial text-3xl text-[#0F172A]">
                        <AnimatedNumber
                          value={estimatorData.grandTotal}
                          formatter={formatINR}
                          duration={0.48}
                        />
                      </span>
                      <span className="mt-0.5 text-[11px] font-semibold text-[#0D5C54]">
                        <AnimatedNumber
                          value={estimatorData.perPerson}
                          formatter={formatINR}
                          duration={0.48}
                        />{' '}
                        / person
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ================================================================
            5. FINAL DEEP FOREST-TEAL CTA BANNER (Slow Shimmer + Magnetic Arrow)
        ================================================================ */}
        <section className="mx-auto w-full max-w-[1320px] px-4 pb-8 pt-2 sm:px-5 sm:pb-10 lg:px-6">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.65, ease: EASE }}
            className="relative overflow-hidden rounded-2xl bg-[#0B3A36] px-6 py-10 text-center text-white shadow-editorial sm:px-10 sm:py-12"
          >
            {/* Subtle 18s drifting radial light shimmer */}
            <motion.div
              aria-hidden="true"
              initial={{ x: '-3%', y: '1%', scale: 1 }}
              animate={{ x: '4%', y: '-2%', scale: 1.08 }}
              transition={{ duration: 18, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
              className="pointer-events-none absolute -inset-16 opacity-45 will-change-transform"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 20% 80%, #16766C 0%, transparent 48%), radial-gradient(circle at 82% 20%, rgba(217,119,6,0.4) 0%, transparent 42%)',
              }}
            />

            <div className="relative mx-auto max-w-2xl">
              <h2 className="font-editorial text-4xl font-normal leading-tight sm:text-6xl">
                Where will you <span className="italic text-[#BFE2DC]">go next?</span>
              </h2>
              <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#E0EFEA] sm:text-base">
                Save favorite destinations, tune every budget in rupees, and keep calm day-by-day
                plans ready for departure.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ duration: 0.2, ease: EASE }}
                  onClick={() => openPlanner(null, 5)}
                  className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-[#0B3A36] shadow-sm transition-colors hover:bg-[#FAF9F6]"
                >
                  Start a New Trip
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </motion.button>
                <motion.div
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ duration: 0.2, ease: EASE }}
                >
                  <Link
                    to={isAuthenticated ? '/dashboard' : '/register'}
                    className="inline-flex h-12 items-center gap-2 rounded-full border border-white/30 bg-white/10 px-7 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
                  >
                    {isAuthenticated ? 'Open My Dashboard' : 'Create Free Account'}
                  </Link>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </section>

        <div className="pb-20 lg:pb-0">
          <Footer />
        </div>
        <MobileBottomNav />

        {/* Interactive Overlays */}
        <TripPlannerModal
          open={plannerOpen}
          onClose={() => setPlannerOpen(false)}
          destination={plannerDest}
          catalog={catalog}
          initialDays={plannerDays}
          onAskAiTips={(prompt, dest) => openAskAi(prompt, dest)}
          onTripSaved={() => loadSaved()}
        />

        <AskAiDrawer
          open={aiOpen}
          onClose={() => setAiOpen(false)}
          initialPrompt={aiPrompt}
          contextDestination={aiContextDest}
        />
      </div>
    </MotionConfig>
  );
}
