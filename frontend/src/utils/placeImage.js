const CACHE_KEY = 'voyageai_place_img_cache_v2';
const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MISS_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 240;

const BAD_IMAGE_RE =
  /(\.svg(\?|$)|flag_of_|coat_of_arms|locator_map|location_map|blank_map|_map\.|map_of_|skirmish|dimos_|_aster\.|satellite|logo|icon|symbol|seal_of_|emblem|diagram|chart|graph|collage|montage)/i;

const PHOTO_EXT_RE = /\.(jpe?g|webp)(\?|$)/i;

const memoryCache = new Map();
const inflightRequests = new Map();
let storageLoaded = false;

function loadStorageCache() {
  if (storageLoaded) return;
  storageLoaded = true;
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    Object.entries(parsed).forEach(([k, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      const ttl = entry.url ? HIT_TTL_MS : MISS_TTL_MS;
      if (typeof entry.ts === 'number' && now - entry.ts < ttl) {
        memoryCache.set(k, entry);
      }
    });
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function saveStorageCache() {
  if (typeof window === 'undefined') return;
  try {
    // Keep cache bounded (FIFO eviction by insertion order)
    while (memoryCache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey === undefined) break;
      memoryCache.delete(oldestKey);
    }
    const obj = {};
    memoryCache.forEach((value, key) => {
      obj[key] = value;
    });
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function isValidPlaceImageUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\/.+/i.test(trimmed)) return false;
  if (BAD_IMAGE_RE.test(trimmed)) return false;
  return true;
}

function isRealPhotoUrl(url) {
  return isValidPlaceImageUrl(url) && PHOTO_EXT_RE.test(url.trim());
}

function makeCacheKey(name, country = '', state = '') {
  return [name, state, country]
    .map((p) => String(p || '').trim().toLowerCase())
    .filter(Boolean)
    .join('|');
}

function buildSearchCandidates(name, country = '', state = '') {
  const cleanName = String(name || '').trim();
  const cleanState = String(state || '').trim();
  const cleanCountry = String(country || '').trim();
  if (!cleanName || cleanName.length < 2) return [];

  const list = [];
  const push = (val) => {
    const v = val.trim();
    if (v && !list.includes(v)) list.push(v);
  };

  if (cleanState && cleanState.toLowerCase() !== cleanName.toLowerCase()) {
    push(`${cleanName}, ${cleanState}`);
  }
  if (
    cleanCountry &&
    cleanCountry.toLowerCase() !== 'worldwide' &&
    cleanCountry.toLowerCase() !== cleanName.toLowerCase()
  ) {
    push(`${cleanName}, ${cleanCountry}`);
  }
  push(cleanName);
  return list;
}

async function fetchJsonWithTimeout(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMediaWikiPageImageByTitle(title) {
  const url =
    'https://en.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      titles: title,
      prop: 'pageimages',
      piprop: 'thumbnail',
      pithumbsize: '1200',
      redirects: '1',
      format: 'json',
      origin: '*',
    }).toString();

  const data = await fetchJsonWithTimeout(url);
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return null;
  const pageList = Object.values(pages);
  for (const page of pageList) {
    const thumb = page?.thumbnail;
    if (thumb?.source && isRealPhotoUrl(thumb.source) && (thumb.width || 0) >= 220) {
      return thumb.source;
    }
  }
  return null;
}

async function fetchFromRestSummary(candidate) {
  const slug = encodeURIComponent(candidate.replace(/\s+/g, '_'));
  const data = await fetchJsonWithTimeout(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`
  );
  if (!data || data.type === 'disambiguation') return null;

  // Prefer crisp high-res JPEG/WebP original image when reasonably sized
  const orig = data.originalimage;
  if (
    orig?.source &&
    isRealPhotoUrl(orig.source) &&
    (orig.width || 0) >= 400 &&
    (orig.width || 0) <= 2600 &&
    (orig.height || 0) <= 2600
  ) {
    return orig.source;
  }

  // Otherwise request a CDN-cached 1200px JPEG/WebP thumbnail for the exact resolved page title
  if (data.title && (data.thumbnail?.source || orig?.source)) {
    const hiRes = await fetchMediaWikiPageImageByTitle(data.title);
    if (hiRes) return hiRes;
  }

  if (data.thumbnail?.source && isRealPhotoUrl(data.thumbnail.source)) {
    return data.thumbnail.source;
  }
  return null;
}

async function fetchFromMediaWikiSearch(candidate) {
  const url =
    'https://en.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '0',
      gsrlimit: '5',
      gsrsearch: candidate,
      prop: 'pageimages|pageprops',
      piprop: 'thumbnail',
      pithumbsize: '1200',
      redirects: '1',
      format: 'json',
      origin: '*',
    }).toString();

  const data = await fetchJsonWithTimeout(url);
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return null;

  const ordered = Object.values(pages).sort((a, b) => (a.index || 99) - (b.index || 99));
  for (const page of ordered) {
    if (page?.pageprops && 'disambiguation' in page.pageprops) continue;
    const thumb = page?.thumbnail;
    if (thumb?.source && isRealPhotoUrl(thumb.source) && (thumb.width || 0) >= 220) {
      return thumb.source;
    }
  }
  return null;
}

export function getCachedPlaceImage(name, country = '', state = '') {
  loadStorageCache();
  const key = makeCacheKey(name, country, state);
  if (!key) return undefined;
  const entry = memoryCache.get(key);
  if (!entry) return undefined;
  const ttl = entry.url ? HIT_TTL_MS : MISS_TTL_MS;
  if (Date.now() - entry.ts >= ttl) {
    memoryCache.delete(key);
    return undefined;
  }
  return entry.url; // string or null
}

/**
 * Resolves a real, high-resolution landmark/city photo via Wikipedia REST Summary
 * and MediaWiki pageimages APIs (with state/country disambiguation and caching).
 */
export async function resolvePlaceImage(name, country = '', state = '') {
  loadStorageCache();
  const key = makeCacheKey(name, country, state);
  if (!key) return null;

  const cached = getCachedPlaceImage(name, country, state);
  if (cached !== undefined) return cached;

  if (inflightRequests.has(key)) {
    return inflightRequests.get(key);
  }

  const task = (async () => {
    const candidates = buildSearchCandidates(name, country, state);
    let foundUrl = null;

    for (const candidate of candidates) {
      const restUrl = await fetchFromRestSummary(candidate);
      if (restUrl) {
        foundUrl = restUrl;
        break;
      }
    }

    if (!foundUrl) {
      for (const candidate of candidates) {
        const mwUrl = await fetchFromMediaWikiSearch(candidate);
        if (mwUrl) {
          foundUrl = mwUrl;
          break;
        }
      }
    }

    memoryCache.set(key, { url: foundUrl, ts: Date.now() });
    saveStorageCache();
    return foundUrl;
  })().finally(() => {
    inflightRequests.delete(key);
  });

  inflightRequests.set(key, task);
  return task;
}
