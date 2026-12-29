import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Fast in-memory GET cache + in-flight request deduplication for public catalog endpoints
const CACHE_TTL_MS = {
  catalog: 5 * 60 * 1000,
  world: 10 * 60 * 1000,
};
const SESSION_CATALOG_KEY = 'voyageai_catalog_cache_v1';
const getCache = new Map();
const inflightGets = new Map();

function normalizeCacheKey(url, params) {
  const cleanUrl = String(url || '').trim();
  if (!params || typeof params !== 'object') return cleanUrl;
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${String(v).trim().toLowerCase()}`);
  return entries.length ? `${cleanUrl}?${entries.join('&')}` : cleanUrl;
}

function getCacheTtl(url, params) {
  const hasParams =
    params &&
    Object.values(params).some((v) => v !== undefined && v !== null && String(v).trim() !== '');
  if (url === '/destinations' && !hasParams) return CACHE_TTL_MS.catalog;
  if (url === '/destinations/categories' && !hasParams) return CACHE_TTL_MS.catalog;
  if (url === '/analytics/live' && !hasParams) return CACHE_TTL_MS.catalog;
  if (/^\/destinations\/\d+\/hotels$/.test(url)) return CACHE_TTL_MS.catalog;
  if (url === '/destinations/search-worldwide') return CACHE_TTL_MS.world;
  return 0;
}

export function clearApiCache(prefix = '') {
  if (!prefix) {
    getCache.clear();
  } else {
    for (const key of getCache.keys()) {
      if (key.startsWith(prefix)) getCache.delete(key);
    }
  }
  if (!prefix || prefix.startsWith('/destinations')) {
    try {
      window.sessionStorage.removeItem(SESSION_CATALOG_KEY);
    } catch {}
  }
}

function readSessionCatalog() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_CATALOG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.data) && Date.now() - parsed.ts < CACHE_TTL_MS.catalog) {
      return parsed;
    }
  } catch {}
  return null;
}

function writeSessionCatalog(data) {
  try {
    window.sessionStorage.setItem(SESSION_CATALOG_KEY, JSON.stringify({ data, ts: Date.now() }));
  } catch {}
}

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('voyageai_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => {
    const method = (response.config?.method || 'get').toLowerCase();
    const url = response.config?.url || '';
    if (
      method !== 'get' &&
      (url.includes('/destinations') || url.includes('/saved-destinations') || url.includes('/trips'))
    ) {
      clearApiCache('/destinations');
      clearApiCache('/analytics/live');
    }
    return response;
  },
  (error) => {
    if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
      return Promise.reject(error);
    }
    const validationErrors = error.response?.data?.validationErrors;
    const fieldDetails =
      validationErrors && typeof validationErrors === 'object'
        ? Object.entries(validationErrors)
            .map(([field, msg]) => `${field}: ${msg}`)
            .join(' · ')
        : '';
    const baseMessage =
      error.response?.data?.message ||
      error.response?.data?.error ||
      (error.code === 'ERR_NETWORK'
        ? 'Unable to reach the travel service right now. Please make sure the server is running and try again.'
        : error.message || 'Something went wrong. Please try again.');
    const message = fieldDetails ? `${baseMessage} (${fieldDetails})` : baseMessage;
    const err = new Error(message);
    err.status = error.response?.status;
    err.response = error.response;
    if (error.response?.status === 401 && error.config?.headers?.Authorization) {
      try {
        window.dispatchEvent(new CustomEvent('voyageai:unauthorized'));
      } catch {}
    }
    return Promise.reject(err);
  }
);

// Wrap apiClient.get with TTL caching + in-flight deduplication
const rawGet = apiClient.get.bind(apiClient);
apiClient.get = (url, config = {}) => {
  const ttl = getCacheTtl(url, config?.params);
  if (!ttl || config?.skipCache) {
    return rawGet(url, config);
  }

  const key = normalizeCacheKey(url, config?.params);
  const now = Date.now();

  const memHit = getCache.get(key);
  if (memHit && now - memHit.ts < ttl) {
    return Promise.resolve({
      data: memHit.data,
      status: 200,
      statusText: 'OK',
      headers: {},
      config: { url, ...config },
      cached: true,
    });
  }

  if (key === '/destinations') {
    const sess = readSessionCatalog();
    if (sess) {
      getCache.set(key, sess);
      return Promise.resolve({
        data: sess.data,
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { url, ...config },
        cached: true,
      });
    }
  }

  // Do not deduplicate requests carrying per-caller AbortSignal
  if (!config?.signal && inflightGets.has(key)) {
    return inflightGets.get(key);
  }

  const promise = rawGet(url, config)
    .then((res) => {
      if (getCache.size > 120) {
        const oldest = getCache.keys().next().value;
        if (oldest !== undefined) getCache.delete(oldest);
      }
      getCache.set(key, { data: res.data, ts: Date.now() });
      if (key === '/destinations' && Array.isArray(res.data)) {
        writeSessionCatalog(res.data);
      }
      return res;
    })
    .finally(() => {
      if (!config?.signal) inflightGets.delete(key);
    });

  if (!config?.signal) inflightGets.set(key, promise);
  return promise;
};

export { API_BASE_URL };
export default apiClient;
