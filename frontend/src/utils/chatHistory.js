const MAX_THREADS = 30;
const MAX_MESSAGES_PER_THREAD = 40;

function storageKey(userId) {
  return `voyageai_chat_threads_${userId || 'guest'}`;
}

function legacyKey(userId) {
  return `voyageai_draft_${userId || 'guest'}_chat_messages`;
}

export function createThread(title = 'New conversation', messages = []) {
  const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    title,
    pinned: false,
    updatedAt: new Date().toISOString(),
    messages,
  };
}

export function deriveThreadTitle(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'New conversation';
  return clean.length > 44 ? `${clean.slice(0, 44).trim()}…` : clean;
}

export function loadThreads(userId) {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    // One-time graceful migration from older single-thread draft
    const legacyRaw = localStorage.getItem(legacyKey(userId));
    if (legacyRaw) {
      const legacyMsgs = JSON.parse(legacyRaw);
      if (Array.isArray(legacyMsgs) && legacyMsgs.length > 1) {
        const firstUser = legacyMsgs.find((m) => m.role === 'user');
        const migrated = [
          createThread(deriveThreadTitle(firstUser?.content || 'Previous chat'), legacyMsgs),
        ];
        saveThreads(userId, migrated);
        return migrated;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveThreads(userId, threads) {
  try {
    const trimmed = (threads || [])
      .slice(0, MAX_THREADS)
      .map((t) => ({
        ...t,
        messages: Array.isArray(t.messages) ? t.messages.slice(-MAX_MESSAGES_PER_THREAD) : [],
      }));
    localStorage.setItem(storageKey(userId), JSON.stringify(trimmed));
  } catch {
    // Fallback if localStorage quota exceeded: strip heavy context objects from oldest threads
    try {
      const light = (threads || []).slice(0, 15).map((t, idx) => ({
        ...t,
        messages: (t.messages || []).slice(-20).map((m) =>
          idx > 2 ? { role: m.role, content: m.content } : m
        ),
      }));
      localStorage.setItem(storageKey(userId), JSON.stringify(light));
    } catch {
      // ignore gracefully
    }
  }
}

export function upsertThread(userId, thread) {
  const all = loadThreads(userId);
  const prev = all.find((t) => t.id === thread.id);
  const existing = all.filter((t) => t.id !== thread.id);
  const merged = {
    ...prev,
    ...thread,
    pinned: typeof thread.pinned === 'boolean' ? thread.pinned : Boolean(prev?.pinned),
    updatedAt: new Date().toISOString(),
  };
  const next = [merged, ...existing];
  saveThreads(userId, next);
  return next;
}

export function togglePinThread(userId, threadId) {
  const next = loadThreads(userId).map((t) =>
    t.id === threadId ? { ...t, pinned: !t.pinned } : t
  );
  saveThreads(userId, next);
  return next;
}

export function deleteThread(userId, threadId) {
  const next = loadThreads(userId).filter((t) => t.id !== threadId);
  saveThreads(userId, next);
  return next;
}

import apiClient from '../api/apiClient';
import { toLocalISO } from './dateUtils';

export async function fetchCloudThreads() {
  try {
    const { data } = await apiClient.get('/chat/threads');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function syncThreadToCloud(thread) {
  if (!thread?.id || !Array.isArray(thread.messages) || thread.messages.length === 0) return;
  apiClient
    .put(`/chat/threads/${encodeURIComponent(thread.id)}`, {
      title: String(thread.title || 'New conversation').slice(0, 120),
      messages: thread.messages.slice(-40),
    })
    .catch(() => {});
}

export function deleteThreadFromCloud(threadId) {
  if (!threadId) return;
  apiClient.delete(`/chat/threads/${encodeURIComponent(threadId)}`).catch(() => {});
}

export function mergeThreads(localList, cloudList) {
  const byId = new Map();
  const localPinned = new Map();
  for (const t of localList || []) {
    if (t?.id && t.pinned) localPinned.set(t.id, true);
  }
  for (const t of [...(localList || []), ...(cloudList || [])]) {
    if (!t?.id) continue;
    const prev = byId.get(t.id);
    if (!prev || new Date(t.updatedAt || 0) >= new Date(prev.updatedAt || 0)) {
      byId.set(t.id, {
        ...t,
        pinned: typeof t.pinned === 'boolean' ? t.pinned : Boolean(localPinned.get(t.id) || prev?.pinned),
      });
    }
  }
  return [...byId.values()]
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .slice(0, MAX_THREADS);
}

export function groupThreadsByDate(threads) {
  const now = new Date();
  const todayStr = toLocalISO(now);
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestStr = toLocalISO(yest);

  const groups = { Today: [], Yesterday: [], Earlier: [] };
  (threads || []).forEach((t) => {
    const d = t.updatedAt ? toLocalISO(new Date(t.updatedAt)) : '';
    if (d === todayStr) groups.Today.push(t);
    else if (d === yestStr) groups.Yesterday.push(t);
    else groups.Earlier.push(t);
  });
  return groups;
}
