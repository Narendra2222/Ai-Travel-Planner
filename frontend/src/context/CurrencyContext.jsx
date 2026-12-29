import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'voyageai_currency_v1';
const FX_CACHE_KEY = 'voyageai_fx_rates_v1';
const FX_TTL_MS = 6 * 60 * 60 * 1000;

export const CURRENCIES = [
  { code: 'INR', symbol: '₹', label: 'INR (₹)' },
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)' },
];

const FALLBACK_RATES = {
  INR: 1,
  USD: 0.0119,
  EUR: 0.011,
  GBP: 0.0094,
  JPY: 1.82,
};

const CurrencyContext = createContext(null);

export function CurrencyProvider({ children }) {
  const [currency, setCurrencyState] = useState(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && CURRENCIES.some((c) => c.code === saved)) return saved;
    } catch {}
    return 'INR';
  });

  const [rates, setRates] = useState(() => {
    try {
      const raw = window.localStorage.getItem(FX_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.rates && Date.now() - parsed.ts < FX_TTL_MS) {
          return { ...FALLBACK_RATES, ...parsed.rates, INR: 1 };
        }
      }
    } catch {}
    return FALLBACK_RATES;
  });

  useEffect(() => {
    let active = true;
    try {
      const raw = window.localStorage.getItem(FX_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.rates && Date.now() - parsed.ts < FX_TTL_MS) return undefined;
      }
    } catch {}
    fetch('https://api.frankfurter.app/latest?from=INR&to=USD,EUR,GBP,JPY')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.rates) return;
        const merged = { ...FALLBACK_RATES, ...data.rates, INR: 1 };
        setRates(merged);
        try {
          window.localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ rates: merged, ts: Date.now() }));
        } catch {}
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setCurrency = useCallback((code) => {
    if (!CURRENCIES.some((c) => c.code === code)) return;
    setCurrencyState(code);
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {}
  }, []);

  const formatMoney = useCallback(
    (amountInInr, overrideCode) => {
      const code = overrideCode || currency;
      const meta = CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
      const rate = rates[code] || 1;
      const converted = (Number(amountInInr) || 0) * rate;
      const rounded = code === 'INR' || code === 'JPY' ? Math.round(converted) : Math.round(converted * 100) / 100;
      return `${meta.symbol}${rounded.toLocaleString(code === 'INR' ? 'en-IN' : 'en-US', {
        maximumFractionDigits: code === 'INR' || code === 'JPY' ? 0 : 2,
      })}`;
    },
    [currency, rates]
  );

  const value = useMemo(
    () => ({ currency, setCurrency, rates, formatMoney, currencies: CURRENCIES }),
    [currency, setCurrency, rates, formatMoney]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    return {
      currency: 'INR',
      setCurrency: () => {},
      rates: FALLBACK_RATES,
      currencies: CURRENCIES,
      formatMoney: (val) => `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`,
    };
  }
  return ctx;
}
