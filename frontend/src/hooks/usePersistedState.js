import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Safely persists small JSON UI drafts in localStorage (scoped by userId when signed in)
 * using debounced writes (180ms) so typing feels instant with zero main-thread jank.
 * Never store passwords, tokens, or large raw images here.
 */
const pendingWrites = new Map();
const writeTimers = new Map();
let flushRegistered = false;

function flushKey(fullKey) {
  const timer = writeTimers.get(fullKey);
  if (timer) {
    window.clearTimeout(timer);
    writeTimers.delete(fullKey);
  }
  if (!pendingWrites.has(fullKey)) return;
  const value = pendingWrites.get(fullKey);
  pendingWrites.delete(fullKey);
  try {
    if (value === undefined || value === null) {
      window.localStorage.removeItem(fullKey);
    } else {
      window.localStorage.setItem(fullKey, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota or private-mode errors cleanly
  }
}

function flushAllPending() {
  for (const fullKey of Array.from(pendingWrites.keys())) {
    flushKey(fullKey);
  }
}

function ensureFlushListener() {
  if (flushRegistered || typeof window === 'undefined') return;
  flushRegistered = true;
  window.addEventListener('pagehide', flushAllPending);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAllPending();
  });
}

export function buildDraftKey(name, userId) {
  const scope = userId != null ? `u${userId}` : 'guest';
  return `voyageai:draft:${scope}:${name}`;
}

export function readDraft(name, userId, fallback) {
  try {
    const key = buildDraftKey(name, userId);
    if (pendingWrites.has(key)) {
      const pending = pendingWrites.get(key);
      return pending === undefined || pending === null ? fallback : pending;
    }
    const raw = window.localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeDraft(name, userId, value, delayMs = 180) {
  if (typeof window === 'undefined') return;
  ensureFlushListener();
  const key = buildDraftKey(name, userId);
  pendingWrites.set(key, value);
  const existing = writeTimers.get(key);
  if (existing) window.clearTimeout(existing);
  const timer = window.setTimeout(() => flushKey(key), delayMs);
  writeTimers.set(key, timer);
}

export function removeDraft(name, userId) {
  const key = buildDraftKey(name, userId);
  const timer = writeTimers.get(key);
  if (timer) {
    window.clearTimeout(timer);
    writeTimers.delete(key);
  }
  pendingWrites.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function usePersistedState(name, initialValue, userId) {
  const key = buildDraftKey(name, userId);
  const loadedKeyRef = useRef(key);

  const [state, setState] = useState(() => readDraft(name, userId, typeof initialValue === 'function' ? initialValue() : initialValue));

  // Reload scoped draft if user signs in / switches account without overwriting the new user's key
  useEffect(() => {
    if (loadedKeyRef.current === key) return;
    loadedKeyRef.current = key;
    const next = readDraft(name, userId, undefined);
    if (next !== undefined) {
      setState(next);
      return;
    }
    setState(typeof initialValue === 'function' ? initialValue() : initialValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (loadedKeyRef.current !== key) return;
    writeDraft(name, userId, state);
  }, [key, name, userId, state]);

  const clear = useCallback(() => {
    removeDraft(name, userId);
    setState(typeof initialValue === 'function' ? initialValue() : initialValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, userId]);

  return [state, setState, clear];
}
