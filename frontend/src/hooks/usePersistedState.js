import { useCallback, useEffect, useState } from 'react';

/**
 * Safely persists small JSON UI drafts in localStorage (scoped by userId when signed in)
 * so switching tabs or refreshing the page keeps entered places, plans, searches, and chats.
 * Never store passwords, tokens, or large raw images here.
 */
export function buildDraftKey(name, userId) {
  const scope = userId != null ? `u${userId}` : 'guest';
  return `voyageai:draft:${scope}:${name}`;
}

export function readDraft(name, userId, fallback) {
  try {
    const raw = window.localStorage.getItem(buildDraftKey(name, userId));
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeDraft(name, userId, value) {
  try {
    const key = buildDraftKey(name, userId);
    if (value === undefined || value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota or private-mode errors cleanly
  }
}

export function removeDraft(name, userId) {
  try {
    window.localStorage.removeItem(buildDraftKey(name, userId));
  } catch {
    // Ignore storage errors
  }
}

export function usePersistedState(name, initialValue, userId) {
  const key = buildDraftKey(name, userId);

  const [state, setState] = useState(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw != null) return JSON.parse(raw);
    } catch {
      // Ignore parse/storage errors
    }
    return typeof initialValue === 'function' ? initialValue() : initialValue;
  });

  // Reload scoped draft if user signs in / switches account
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw != null) {
        setState(JSON.parse(raw));
        return;
      }
    } catch {
      // Ignore parse/storage errors
    }
    setState(typeof initialValue === 'function' ? initialValue() : initialValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    try {
      if (state === undefined || state === null) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, JSON.stringify(state));
      }
    } catch {
      // Ignore storage quota or private-mode errors cleanly
    }
  }, [key, state]);

  const clear = useCallback(() => {
    removeDraft(name, userId);
    setState(typeof initialValue === 'function' ? initialValue() : initialValue);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, userId]);

  return [state, setState, clear];
}
