const CACHE_KEY = 'voyageai_place_img_cache_v3';
const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MISS_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 240;

const BAD_IMAGE_RE =
  /(\.svg(\?|$)|flag_of_|coat_of_arms|locator_map|location_map|blank_map|_map\.|map_of_|skirmish|dimos_|_aster\.|satellite|(?<![a-z])(logo|icon|symbol|seal_of|emblem|diagram|chart|graph|collage|montage|passport|passphoto|headshot|mugshot|selfie|id_photo|id_card|portrait_of|secretary|commissioner|collector|ias|ips|minister|governor|politician|mayor|mla|chairman|chairperson|director|trustee|ceo|signature|certificate|plaque|poster|banner|brochure)(?![a-z]))/i;

const PHOTO_EXT_RE = /\.(jpe?g|webp)(\?|$)/i;

// Non-scenic civic/transit/admin/education/generic Wikipedia page titles
const NON_LANDMARK_TITLE_RE =
  /\b(airport|aerodrome|metro|subway|monorail|district|railway|rail\s+station|train\s+station|junction|bus\s+stand|bus\s+station|constituency|assembly|lok\s+sabha|vidhan\s+sabha|election|highway|expressway|municipality|municipal\s+corporation|tehsil|taluk|taluka|mandal|subdivision|cantonment|university|college|institute|iit|nit|iim|iiit|school|hospital|medical\s+college|police|high\s+court|secretariat|collectorate|office|headquarters|list\s+of|demographics|economy\s+of|politics\s+of|history\s+of|commissioner|secretary|collector|minister|mla|mayor|governor|trustee|chairman|biography)\b/i;

// Reject Wikipedia pages whose Wikidata short description indicates a person, official, media item, or office
const PERSON_DESCRIPTION_RE =
  /\b(politician|officer|civil\s+servant|bureaucrat|secretary|commissioner|collector|magistrate|minister|governor|president|premier|senator|mayor|councillor|corporator|chairman|chairperson|director|executive|ceo|founder|trustee|official|diplomat|ambassador|judge|justice|lawyer|advocate|police|inspector|soldier|general|admiral|colonel|major|captain|commander|priest|pujari|bishop|archbishop|cardinal|pope|cleric|imam|swami|guru|saint|sage|monk|acharya|actor|actress|singer|musician|composer|dancer|filmmaker|author|writer|poet|journalist|editor|presenter|anchor|scientist|professor|academic|economist|engineer|doctor|physician|surgeon|cricketer|footballer|athlete|player|coach|olympian|businessman|businesswoman|entrepreneur|industrialist|billionaire|activist|leader|monarch|king|queen|prince|princess|emperor|empress|born\s+\d{4}|human|person|biography|indian\s+ias|indian\s+ips|government\s+agency|government\s+department|ministry|statutory\s+body|regulatory\s+body|public\s+sector|corporation|company|bank|airline|newspaper|magazine|television|tv\s+series|film|movie|song|album|novel|book|podcast|video\s+game|educational\s+institution|research\s+institute|university|college|hospital|electoral\s+constituency|assembly\s+constituency|political\s+party)\b/i;

// Reject Wikimedia Commons files whose title, description, or categories show officers, portraits, meetings, or old scans
const BAD_COMMONS_META_RE =
  /\b(passport|passphoto|pass\s*photo|headshot|portrait|portraits\s+of|selfie|mugshot|id\s*photo|id\s*card|profile\s*photo|profile\s*picture|secretary|joint\s+secretary|principal\s+secretary|chief\s+secretary|under\s+secretary|officer|executive\s+officer|nodal\s+officer|ias|ips|ifs|commissioner|collector|tahsildar|magistrate|minister|chief\s+minister|prime\s+minister|union\s+minister|governor|lt\.\s*governor|vice\s+president|member\s+of\s+parliament|mla|politician|mayor|councillor|corporator|chairman|chairperson|vice\s+chairman|managing\s+director|director\s+general|ceo|cfo|cto|coo|trustee|board\s+member|spokesperson|ambassador|consul|dignitary|officials?|delegation|civil\s+servants?|bureaucrats?|living\s+people|people\s+by\s+occupation|men\s+of|women\s+of|meeting|press\s+conference|press\s+meet|media\s+briefing|briefing|seminar|workshop|symposium|conference|summit|webinar|inaugur\w*|felicitat\w*|oath|swearing[\s-]in|signing|mou|memorandum|handing\s+over|taking\s+charge|assumed\s+charge|addressing|addressed|inspecting|reviewing|speaking\s+at|interview|award\s+ceremony|receiving\s+award|convocation|garlanding|tribute|condolence|visit\s+of|visits\s+|visited\s+|hon'?ble|smt\.?\s+|prof\.\s+|mr\.\s+|mrs\.\s+|ms\.\s+|monochrome|black\s+and\s+white|b&w|sepia|vintage|archival|historical\s+photo|circa\s+1[89]\d{2}|engraving|lithograph|etching|postcard|watercolor|watercolour|oil\s+painting|painting\s+of|drawing\s+of|sketch\s+of|statue\s+bust|bust\s+of|caricature|cartoon|newspaper|clipping|notice|circular|tender|receipt|letter|manuscript|document|certificate|signature|stamp|coin|banknote|ticket|brochure|poster|banner|flyer|plaque|inscription|signboard|screenshot|scan\s+of|map\s+of|locator\s+map|location\s+map|coat\s+of\s+arms|flag\s+of|seal\s+of|emblem|logo|diagram|route\s+map|timetable|flowchart|graph|chart|collage|montage)\b/i;

// Extra caution for vertical/portrait-aspect photos that could be a person standing or posing
const VERTICAL_PERSON_CUE_RE =
  /\b(man|woman|boy|girl|person|people|human|face|smiling|standing|sitting|seated|wearing|uniform|suit|coat|tie|saree|sari|kurta|turban|glasses|shawl|priest|pujari|swami|guru|saint|monk|bishop|judge|advocate|police|soldier|actor|actress|singer|author|doctor|professor|student|staff|member|leader|candidate)\b/i;

const SCENIC_BOOST_RE =
  /\b(view|panorama|panoramic|skyline|aerial|temple|gopuram|shrine|fort|palace|mahal|haveli|beach|coast|sea|ocean|lake|river|ghat|waterfall|falls|mountain|hill|peak|valley|sunset|sunrise|dawn|dusk|night|evening|exterior|facade|architecture|courtyard|garden|park|bridge|monument|memorial|cathedral|church|mosque|gurdwara|monastery|stupa|pagoda|cave|heritage|unesco|landscape|street|bazaar|market|old\s+town|cityscape|waterfront|harbor|harbour|island|bay|cliff|forest|sanctuary|national\s+park)\b/i;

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

function stripHtml(val) {
  return String(val || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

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

/**
 * Computes a canonical identity key for an image URL so identical photos served at
 * different Wikimedia thumbnail widths (640px, 960px, 1200px, 1280px, original) or
 * with different query parameters always deduplicate to ONE unique image.
 */
export function canonicalImageKey(url) {
  if (typeof url !== 'string' || !url.trim()) return '';
  const cleaned = stripUtm(url.trim());
  try {
    const u = new URL(cleaned);
    let path = decodeURIComponent(u.pathname || '').toLowerCase();

    if (u.hostname.includes('wikimedia.org') || u.hostname.includes('wikipedia.org')) {
      const parts = path.split('/').filter(Boolean);
      const last = parts[parts.length - 1] || path;
      // Thumbnail segment: /thumb/a/ab/Amber_Fort.jpg/1280px-Amber_Fort.jpg
      if (parts.includes('thumb') && parts.length >= 2) {
        const parentName = parts[parts.length - 2];
        const fileBase = parentName.replace(/\.(jpe?g|png|webp)$/i, '');
        return `wm:${fileBase.replace(/[\s_-]+/g, '')}`;
      }
      const stripped = last
        .replace(/^\d+px-/, '')
        .replace(/\.(jpe?g|png|webp)$/i, '');
      return `wm:${stripped.replace(/[\s_-]+/g, '')}`;
    }

    if (u.hostname.includes('unsplash.com')) {
      return `unsplash:${path.replace(/\/+$/, '')}`;
    }
    if (u.hostname.includes('pexels.com')) {
      const m = path.match(/(\d{5,})/);
      return m ? `pexels:${m[1]}` : `pexels:${path}`;
    }

    return `${u.hostname.toLowerCase()}${path}`;
  } catch {
    return cleaned.split('?')[0].toLowerCase();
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

function isBadVerticalPortrait(w, h, metaText = '') {
  if (!w || !h) return false;
  const ratio = w / h;
  if (ratio < 0.72 || ratio > 2.65) return true;
  if (h > w * 1.05 && (w < 460 || VERTICAL_PERSON_CUE_RE.test(metaText))) {
    return true;
  }
  return false;
}

function extractPhotoYear(meta, timestamp) {
  const currentYear = new Date().getFullYear();
  const rawDate = stripHtml(meta?.DateTimeOriginal?.value || '');
  if (rawDate) {
    const match = rawDate.match(/\b(18\d{2}|19\d{2}|20\d{2})\b/);
    if (match) {
      const y = Number(match[1]);
      if (y >= 1850 && y <= currentYear + 1) return y;
    }
  }
  if (typeof timestamp === 'string') {
    const m = timestamp.match(/^(\d{4})-/);
    if (m) {
      const y = Number(m[1]);
      if (y >= 1995 && y <= currentYear + 1) return y;
    }
  }
  return null;
}

function scorePhoto({ year, width, height, text, hasCoords = false, isExactPlace = false }) {
  let score = 0;
  if (year) {
    if (year >= 2023) score += 45;
    else if (year >= 2020) score += 36;
    else if (year >= 2016) score += 26;
    else if (year >= 2010) score += 14;
    else if (year >= 2005) score -= 12;
    else score -= 45;
  }
  const ratio = width && height ? width / height : 1.33;
  if (ratio >= 1.2 && ratio <= 2.1) score += 20;
  else if (ratio >= 0.95) score += 12;
  else score -= 6;

  if (width >= 1000) score += 10;
  else if (width >= 720) score += 6;

  if (SCENIC_BOOST_RE.test(text || '')) score += 14;
  if (hasCoords) score += 8;
  if (isExactPlace) score += 12;
  return score;
}

async function fetchJsonWithTimeout(url, timeoutMs = 7500) {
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
      prop: 'pageimages|description',
      piprop: 'thumbnail',
      pithumbsize: '1200',
      redirects: '1',
      format: 'json',
      origin: '*',
    }).toString();

  const data = await fetchJsonWithTimeout(url);
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return null;
  for (const page of Object.values(pages)) {
    const desc = String(page?.description || '');
    if (PERSON_DESCRIPTION_RE.test(desc)) continue;
    const thumb = page?.thumbnail;
    if (
      thumb?.source &&
      isRealPhotoUrl(thumb.source) &&
      (thumb.width || 0) >= 320 &&
      !isBadVerticalPortrait(thumb.width, thumb.height, `${page.title || ''} ${desc}`)
    ) {
      return stripUtm(thumb.source);
    }
  }
  return null;
}

async function fetchFromRestSummary(candidate, rawPlaceName = '') {
  const slug = encodeURIComponent(candidate.replace(/\s+/g, '_'));
  const data = await fetchJsonWithTimeout(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`
  );
  if (!data || data.type === 'disambiguation') return null;

  const placeLower = String(rawPlaceName || candidate).trim().toLowerCase();
  const explicitNonLandmark = NON_LANDMARK_TITLE_RE.test(placeLower);
  const title = String(data.title || '');
  const desc = String(data.description || '');
  if (!explicitNonLandmark && NON_LANDMARK_TITLE_RE.test(title)) return null;
  if (PERSON_DESCRIPTION_RE.test(desc)) return null;

  const metaText = `${title} ${desc}`;
  const orig = data.originalimage;
  if (
    orig?.source &&
    isRealPhotoUrl(orig.source) &&
    (orig.width || 0) >= 420 &&
    (orig.width || 0) <= 2600 &&
    (orig.height || 0) <= 2600 &&
    !isBadVerticalPortrait(orig.width, orig.height, metaText)
  ) {
    return stripUtm(orig.source);
  }

  if (data.title && (data.thumbnail?.source || orig?.source)) {
    const hiRes = await fetchMediaWikiPageImageByTitle(data.title);
    if (hiRes) return hiRes;
  }

  if (
    data.thumbnail?.source &&
    isRealPhotoUrl(data.thumbnail.source) &&
    !isBadVerticalPortrait(data.thumbnail.width, data.thumbnail.height, metaText)
  ) {
    return stripUtm(data.thumbnail.source);
  }
  return null;
}

async function fetchFromMediaWikiSearch(candidate, rawPlaceName = '') {
  const url =
    'https://en.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '0',
      gsrlimit: '8',
      gsrsearch: candidate,
      prop: 'coordinates|pageimages|pageprops|description',
      colimit: 'max',
      piprop: 'thumbnail',
      pithumbsize: '1200',
      redirects: '1',
      format: 'json',
      origin: '*',
    }).toString();

  const data = await fetchJsonWithTimeout(url);
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return null;

  const placeLower = String(rawPlaceName || candidate).trim().toLowerCase();
  const explicitNonLandmark = NON_LANDMARK_TITLE_RE.test(placeLower);
  const ordered = Object.values(pages).sort((a, b) => (a.index || 99) - (b.index || 99));

  const ranked = [];
  for (const page of ordered) {
    if (page?.pageprops && 'disambiguation' in page.pageprops) continue;
    const title = String(page.title || '').trim();
    const desc = String(page.description || '').trim();
    const hasCoords = Array.isArray(page.coordinates) && page.coordinates.length > 0;
    const isExactPlace = title.toLowerCase() === placeLower;
    if (!explicitNonLandmark && NON_LANDMARK_TITLE_RE.test(title)) continue;
    if (PERSON_DESCRIPTION_RE.test(desc)) continue;
    if (!hasCoords && !isExactPlace) continue;

    const thumb = page?.thumbnail;
    if (!thumb?.source) continue;
    const src = stripUtm(thumb.source);
    if (!isRealPhotoUrl(src) || (thumb.width || 0) < 320) continue;
    if (isBadVerticalPortrait(thumb.width, thumb.height, `${title} ${desc}`)) continue;

    ranked.push({
      url: src,
      score:
        scorePhoto({
          year: null,
          width: thumb.width || 0,
          height: thumb.height || 0,
          text: `${title} ${desc}`,
          hasCoords,
          isExactPlace,
        }) - (page.index || 1) * 3,
    });
  }
  ranked.sort((a, b) => b.score - a.score);
  return ranked[0]?.url || null;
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
  return entry.url;
}

/**
 * Resolves a real, high-resolution, non-portrait landmark/city photo via Wikipedia REST Summary
 * and MediaWiki pageimages APIs (with coordinates, Wikidata description filtering, and caching).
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
      const restUrl = await fetchFromRestSummary(candidate, name);
      if (restUrl) {
        foundUrl = restUrl;
        break;
      }
    }

    if (!foundUrl) {
      for (const candidate of candidates) {
        const mwUrl = await fetchFromMediaWikiSearch(candidate, name);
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

const GALLERY_CACHE_KEY = 'voyageai_place_gallery_v2';
const GALLERY_MAX_ENTRIES = 60;
const galleryMemCache = new Map();
const galleryInflight = new Map();
let galleryStorageLoaded = false;

const BAD_GALLERY_RE =
  /(\.svg(\?|$)|flag_of_|coat_of_arms|locator_map|location_map|blank_map|_map\.|map_of_|satellite|(?<![a-z])(logo|icon|symbol|seal_of|emblem|diagram|chart|graph|collage|montage|plaque|inscription|ticket|stamp|coin|banknote|poster|banner|signature|manuscript|certificate|screenshot|scan|route_map|timetable|passport|passphoto|headshot|mugshot|selfie|id_photo|id_card|portrait_of|secretary|commissioner|collector|ias|ips|minister|governor|politician|chairman|chairperson|trustee|director|mla|ceo)(?![a-z]))/i;

function cleanCommonsTitle(rawTitle, fallback) {
  if (!rawTitle) return fallback;
  const stripped = String(rawTitle)
    .replace(/^File:/i, '')
    .replace(/\.(jpe?g|png|webp)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s*\([^)]{0,28}\)\s*$/g, '')
    .replace(/\b(IMG|DSC|DSCF|PXL|DCIM|SAM)\s*[-_]?\s*\d+\b/gi, '')
    .replace(/\s{2,}/g, ' ')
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

async function fetchCommonsGallery(queryText, rawPlaceName = '') {
  const url =
    'https://commons.wikimedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: `${queryText} filetype:bitmap`,
      gsrlimit: '20',
      prop: 'imageinfo',
      iiprop: 'url|size|mime|timestamp|extmetadata',
      iiextmetadatafilter: 'DateTimeOriginal|ImageDescription|Categories|ObjectName',
      iiurlwidth: '1280',
      format: 'json',
      origin: '*',
    }).toString();

  const data = await fetchJsonWithTimeout(url, 8500);
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return [];

  const explicitNonLandmark = NON_LANDMARK_TITLE_RE.test(String(rawPlaceName || queryText).toLowerCase());
  const candidates = [];

  for (const p of Object.values(pages)) {
    const info = p?.imageinfo?.[0];
    if (!info) continue;
    const w = info.thumbwidth || info.width || 0;
    const h = info.thumbheight || info.height || 0;
    const src = stripUtm(info.thumburl || info.url || '');
    if (!isGoodGalleryUrl(src, info.mime || '') || w < 440 || h < 280) continue;

    const meta = info.extmetadata || {};
    const titleRaw = String(p.title || '').replace(/^File:/i, '').replace(/[_]+/g, ' ');
    const objName = stripHtml(meta.ObjectName?.value || '');
    const descText = stripHtml(meta.ImageDescription?.value || '');
    const catsText = stripHtml(meta.Categories?.value || '').replace(/\|/g, ' ');
    const combinedText = `${titleRaw} ${objName} ${descText} ${catsText}`;

    // Drop officers, secretaries, passport photos, politicians, meetings, ceremonies, vintage scans
    if (BAD_COMMONS_META_RE.test(combinedText)) continue;
    if (!explicitNonLandmark && NON_LANDMARK_TITLE_RE.test(titleRaw)) continue;
    if (isBadVerticalPortrait(w, h, combinedText)) continue;

    const year = extractPhotoYear(meta, info.timestamp);
    candidates.push({
      url: src,
      title: cleanCommonsTitle(p.title, queryText),
      source: 'Wikimedia Commons',
      year,
      width: w,
      height: h,
      score: scorePhoto({
        year,
        width: w,
        height: h,
        text: `${titleRaw} ${descText} ${catsText}`,
      }),
    });
  }

  // Prefer modern photos (>=2008) whenever we have enough recent results
  const recent = candidates.filter((c) => !c.year || c.year >= 2008);
  const pool = recent.length >= 3 ? recent : candidates;
  pool.sort((a, b) => b.score - a.score || (b.year || 0) - (a.year || 0));
  return pool;
}

async function fetchWikiLandmarkGallery(queryText, rawPlaceName = '') {
  const url =
    'https://en.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrnamespace: '0',
      gsrlimit: '15',
      gsrsearch: queryText,
      prop: 'coordinates|pageimages|info|pageprops|description',
      colimit: 'max',
      inprop: 'url',
      piprop: 'thumbnail',
      pithumbsize: '1200',
      redirects: '1',
      format: 'json',
      origin: '*',
    }).toString();

  const data = await fetchJsonWithTimeout(url, 8500);
  const pages = data?.query?.pages;
  if (!pages || typeof pages !== 'object') return { photos: [], wikiUrl: null };

  const placeLower = String(rawPlaceName || queryText).trim().toLowerCase();
  const explicitNonLandmark = NON_LANDMARK_TITLE_RE.test(placeLower);
  const ordered = Object.values(pages).sort((a, b) => (a.index || 99) - (b.index || 99));
  let wikiUrl = null;
  const photos = [];

  for (const page of ordered) {
    if (page?.pageprops && 'disambiguation' in page.pageprops) continue;
    const title = String(page.title || '').trim();
    const desc = String(page.description || '').trim();
    const hasCoords = Array.isArray(page.coordinates) && page.coordinates.length > 0;
    const isExactPlace = title.toLowerCase() === placeLower;
    const isBlockedTitle = !explicitNonLandmark && NON_LANDMARK_TITLE_RE.test(title);
    const isPersonOrOffice = PERSON_DESCRIPTION_RE.test(desc);

    if (!wikiUrl && page?.fullurl && !isBlockedTitle && !isPersonOrOffice && (hasCoords || isExactPlace)) {
      wikiUrl = page.fullurl;
    }
    if (isBlockedTitle || isPersonOrOffice || (!hasCoords && !isExactPlace)) {
      continue;
    }

    const thumb = page?.thumbnail;
    if (!thumb?.source) continue;
    const src = stripUtm(thumb.source);
    const w = thumb.width || 0;
    const h = thumb.height || 0;
    if (!isGoodGalleryUrl(src) || w < 420 || h < 260) continue;
    if (isBadVerticalPortrait(w, h, `${title} ${desc}`)) continue;

    photos.push({
      url: src,
      title: title || queryText,
      source: 'Wikipedia',
      year: null,
      width: w,
      height: h,
      score:
        scorePhoto({
          year: null,
          width: w,
          height: h,
          text: `${title} ${desc}`,
          hasCoords,
          isExactPlace,
        }) - Math.min(20, (page.index || 1) * 2),
    });
  }

  photos.sort((a, b) => b.score - a.score);
  return { photos, wikiUrl };
}

/**
 * Fetches up to 8 unique, recent, high-resolution scenic reference photos for a destination
 * or landmark — strictly filtering out officers, secretaries, passport photos, portraits,
 * meetings, and duplicate thumbnails across Wikimedia Commons + Wikipedia.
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
    const seenKeys = new Set();
    const seenTitles = new Set();
    const push = (item) => {
      if (!item?.url) return;
      const cleanUrl = stripUtm(item.url);
      if (!isValidPlaceImageUrl(cleanUrl)) return;
      const imgKey = canonicalImageKey(cleanUrl);
      if (!imgKey || seenKeys.has(imgKey)) return;

      const normTitle = String(item.title || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
      const dimBucket =
        item.width && item.height ? `${Math.round(item.width / 80)}x${Math.round(item.height / 80)}` : '';
      const titleKey = normTitle && normTitle.length >= 6 && dimBucket ? `${normTitle}|${dimBucket}` : '';
      if (titleKey && seenTitles.has(titleKey)) return;

      seenKeys.add(imgKey);
      if (titleKey) seenTitles.add(titleKey);
      out.push({
        url: cleanUrl,
        title: item.title || cleanName,
        source: item.source || 'Gallery',
        year: item.year || null,
        width: item.width || 0,
        height: item.height || 0,
      });
    };

    if (initialUrl && isValidPlaceImageUrl(initialUrl)) {
      push({ url: initialUrl.trim(), title: cleanName, source: 'Featured' });
    }
    (basePhotos || []).forEach(push);
    return { photos: out.slice(0, 8), wikiUrl: wikiUrl || null };
  };

  const cached = galleryMemCache.get(key);
  if (
    cached &&
    Date.now() - cached.ts < HIT_TTL_MS &&
    Array.isArray(cached.photos) &&
    cached.photos.length > 0
  ) {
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
      fetchCommonsGallery(queryText, cleanName),
      fetchWikiLandmarkGallery(queryText, cleanName),
    ]);

    // Interleave newest Wikimedia Commons scenic photos with Wikipedia landmarks for maximum variety & recency
    const interleaved = [];
    const maxLen = Math.max(commonsPhotos.length, wikiRes.photos.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (commonsPhotos[i]) interleaved.push(commonsPhotos[i]);
      if (wikiRes.photos[i]) interleaved.push(wikiRes.photos[i]);
    }

    // Deduplicate before persisting so cached list always stores unique photos
    const uniqueForCache = [];
    const seen = new Set();
    for (const item of interleaved) {
      const k = canonicalImageKey(item.url);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      uniqueForCache.push({
        url: item.url,
        title: item.title,
        source: item.source,
        year: item.year || null,
        width: item.width || 0,
        height: item.height || 0,
      });
      if (uniqueForCache.length >= 12) break;
    }

    const payload = { photos: uniqueForCache, wikiUrl: wikiRes.wikiUrl, ts: Date.now() };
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
