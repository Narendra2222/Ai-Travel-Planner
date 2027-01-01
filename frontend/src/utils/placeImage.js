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

const GALLERY_CACHE_KEY = 'voyageai_place_gallery_v1';
const GALLERY_MAX_ENTRIES = 60;
const galleryMemCache = new Map();
const galleryInflight = new Map();
let galleryStorageLoaded = false;

const BAD_GALLERY_RE =
  /(\.svg(\?|$)|flag_of_|coat_of_arms|locator_map|location_map|blank_map|_map\.|map_of_|satellite|logo|icon|symbol|seal_of_|emblem|diagram|chart|graph|collage|montage|plaque|inscription|ticket|stamp|coin|banknote|poster|banner|signature|manuscript|certificate|screenshot|scan_|route_map|timetable)/i;

const NON_LANDMARK_TITLE_RE =
  /\b(airport|aerodrome|metro|subway|monorail|district|railway|rail\s+station|train\s+station|junction|bus\s+stand|bus\s+station|constituency|assembly|lok\s+sabha|vidhan\s+sabha|election|highway|expressway|municipality|municipal\s+corporation|tehsil|taluk|taluka|mandal|subdivision|cantonment|university|college|institute|iit|nit|iim|iiit|school|hospital|medical\s+college|police|high\s+court|list\s+of|demographics|economy\s+of|politics\s+of|history\s+of)\b/i;

function stripUtm(url) {
  if (!url || !url.includes('utm_')) return url;
  try {
    const u = new URL(url);
    [...u.searchParams.keys()].forEach((k) => {
      if (k.toLowerCase().startsWith('utm_')) u.searchParams.delete(k);
    });
    return u.toString();
  } catch {
    return url;
  }
}

function cleanCommonsTitle(rawTitle, fallback) {
  if (!rawTitle) return fallback;
  const stripped = String(rawTitle)
    .replace(/^File:/i, '')
    .replace(/\.(jpe?g|png|webp)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s*\([^)]{0,25}\)\s*$/g, '')
    .trim();
  return stripped.length >= 3 ? stripped.slice(0, 72) : fallback;
}

function loadGalleryStorage() {
  if (galleryStorageLoaded) return;
  galleryStorageLoaded = true;
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(GALLERY_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    Object.entries(parsed).forEach(([k, entry]) => {
      if (entry && typeof entry.ts === 'number' && now - entry.ts < HIT_TTL_MS) {
        galleryMemCache.set(k, entry);
      }
    });
  } catch {
    // ignore storage errors
  }
}

function saveGalleryStorage() {
  if (typeof window === 'undefined') return;
  try {
    while (galleryMemCache.size > GALLERY_MAX_ENTRIES) {
      const oldest = galleryMemCache.keys().next().value;
      if (oldest === undefined) break;
      galleryMemCache.delete(oldest);
    }
    const obj = {};
    galleryMemCache.forEach((v, k) => {
      obj[k] = v;
    });
    window.localStorage.setItem(GALLERY_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // ignore storage quota errors
  }
}

function isGoodGalleryUrl(url, mime = '') {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\/.+/i.test(trimmed)) return false;
  if (mime && !/^image\/(jpeg|jpg|webp|png)$/i.test(mime)) return false;
  if (BAD_GALLERY_RE.test(trimmed)) return false;
  if (!mime && !PHOTO_EXT_RE.test(trimmed)) return false;
  return true;
}

async function fetchCommonsGallery(queryText) {
  const url =
    'https://commons.wikimedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${queryText} filetype:bitmap`,
      gsrlimit: '12',
      prop: 'imageinfo',
      iiprop: 'url|size|mime',
      iiurlwidth: '1280',
      format: 'json',
      origin: '*',
    }).toString();

  const data = await fetchJsonWithTimeout(url, 8000);
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return [];

  return Object.values(pages)
    .sort((a, b) => (a.index || 99) - (b.index || 99))
    .map((p) => {
      const info = p?.imageinfo?.[0];
      if (!info) return null;
      const w = info.thumbwidth || info.width || 0;
      const h = info.thumbheight || info.height || 0;
      const src = stripUtm(info.thumburl || info.url || '');
      if (!isGoodGalleryUrl(src, info.mime || '') || w < 420 || h < 260) return null;
      // Avoid extreme ultra-tall/panoramic banners
      if (w / Math.max(1, h) > 2.8 || h / Math.max(1, w) > 2.1) return null;
      return {
        url: src,
        title: cleanCommonsTitle(p.title, queryText),
        source: 'Wikimedia Commons',
        width: w,
        height: h,
      };
    })
    .filter(Boolean);
}

async function fetchWikiLandmarkGallery(queryText, rawPlaceName = '') {
  const url =
    'https://en.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '0',
      gsrlimit: '12',
      gsrsearch: queryText,
      prop: 'coordinates|pageimages|info|pageprops',
      colimit: 'max',
      inprop: 'url',
      piprop: 'thumbnail',
      pithumbsize: '1200',
      redirects: '1',
      format: 'json',
      origin: '*',
    }).toString();

  const data = await fetchJsonWithTimeout(url, 8000);
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return { photos: [], wikiUrl: null };

  const placeLower = String(rawPlaceName || queryText).trim().toLowerCase();
  const explicitNonLandmarkMatch = placeLower.match(NON_LANDMARK_TITLE_RE);
  const ordered = Object.values(pages).sort((a, b) => (a.index || 99) - (b.index || 99));
  let wikiUrl = null;
  const photos = [];
  for (const page of ordered) {
    if (page?.pageprops && 'disambiguation' in page.pageprops) continue;
    const title = String(page.title || '').trim();
    const hasCoords = Array.isArray(page.coordinates) && page.coordinates.length > 0;
    const isExactPlace = title.toLowerCase() === placeLower;
    const isBlockedTitle = !explicitNonLandmarkMatch && NON_LANDMARK_TITLE_RE.test(title);
    if (!wikiUrl && page?.fullurl && !isBlockedTitle && (hasCoords || isExactPlace)) {
      wikiUrl = page.fullurl;
    }
    if (isBlockedTitle || (!hasCoords && !isExactPlace)) {
      continue;
    }
    const thumb = page?.thumbnail;
    if (!thumb?.source) continue;
    const src = stripUtm(thumb.source);
    const w = thumb.width || 0;
    const h = thumb.height || 0;
    if (!isGoodGalleryUrl(src) || w < 380 || h < 240) continue;
    photos.push({
      url: src,
      title: title || queryText,
      source: 'Wikipedia',
      width: w,
      height: h,
    });
  }
  return { photos, wikiUrl };
}

/**
 * Fetches up to 8 real, high-resolution reference photos for a destination or landmark
 * (Wikimedia Commons + Wikipedia related landmarks, cached 7 days).
 */
export async function fetchPlaceGallery(name, country = '', state = '', initialUrl = null) {
  loadGalleryStorage();
  const cleanName = String(name || '').trim();
  const cleanCountry = String(country || '').trim();
  const cleanState = String(state || '').trim();
  if (!cleanName) return { photos: [], wikiUrl: null };

  const key = makeCacheKey(cleanName, cleanCountry, cleanState);
  const buildResult = (basePhotos, wikiUrl) => {
    const out = [];
    const seen = new Set();
    const push = (item) => {
      if (!item?.url) return;
      const norm = stripUtm(item.url).split('?')[0].toLowerCase();
      if (seen.has(norm)) return;
      seen.add(norm);
      out.push({ ...item, url: stripUtm(item.url) });
    };
    if (initialUrl && isValidPlaceImageUrl(initialUrl)) {
      push({ url: initialUrl.trim(), title: cleanName, source: 'Featured' });
    }
    (basePhotos || []).forEach(push);
    return { photos: out.slice(0, 8), wikiUrl: wikiUrl || null };
  };

  const cached = galleryMemCache.get(key);
  if (cached && Date.now() - cached.ts < HIT_TTL_MS && Array.isArray(cached.photos) && cached.photos.length > 0) {
    return buildResult(cached.photos, cached.wikiUrl);
  }

  if (galleryInflight.has(key)) {
    const shared = await galleryInflight.get(key);
    return buildResult(shared.photos, shared.wikiUrl);
  }

  const queryParts = [cleanName];
  if (cleanState && !cleanName.toLowerCase().includes(cleanState.toLowerCase())) {
    queryParts.push(cleanState);
  } else if (
    cleanCountry &&
    cleanCountry.toLowerCase() !== 'worldwide' &&
    !cleanName.toLowerCase().includes(cleanCountry.toLowerCase())
  ) {
    queryParts.push(cleanCountry);
  }
  const queryText = queryParts.join(' ');

  const task = (async () => {
    const [commonsPhotos, wikiRes] = await Promise.all([
      fetchCommonsGallery(queryText),
      fetchWikiLandmarkGallery(queryText, cleanName),
    ]);
    // Interleave Wikipedia main landmark photos first, then Wikimedia Commons angles/scenes
    const combined = [...wikiRes.photos.slice(0, 3), ...commonsPhotos, ...wikiRes.photos.slice(3)];
    const payload = { photos: combined.slice(0, 10), wikiUrl: wikiRes.wikiUrl, ts: Date.now() };
    if (payload.photos.length >= 2) {
      galleryMemCache.set(key, payload);
      saveGalleryStorage();
    }
    return payload;
  })().finally(() => {
    galleryInflight.delete(key);
  });

  galleryInflight.set(key, task);
  const finalPayload = await task;
  return buildResult(finalPayload.photos, finalPayload.wikiUrl);
}
