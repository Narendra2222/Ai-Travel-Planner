import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Sparkles,
  AlertCircle,
  MapPin,
  CalendarDays,
  Copy,
  Check,
  LocateFixed,
  Mic,
  MicOff,
  Loader2,
  X,
  Plus,
  Trash2,
  Search,
  MessageCircle,
  PanelLeftClose,
  Compass,
  Wallet,
  Utensils,
  ArrowDown,
  ArrowUp,
  AudioLines,
  Brain,
  Pin,
  PinOff,
  Square,
  SquarePen,
  BookOpen,
  ArrowUpRight,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import MobileBottomNav from '../components/MobileBottomNav';
import StatusBanner from '../components/StatusBanner';
import ChatMarkdown from '../components/ChatMarkdown';
import ChatContextCard from '../components/ChatContextCard';
import aiClient, { AI_BASE_URL } from '../api/aiClient';
import { useAuth } from '../context/AuthContext';
import {
  createThread,
  deleteThread,
  deleteThreadFromCloud,
  deriveThreadTitle,
  fetchCloudThreads,
  groupThreadsByDate,
  loadThreads,
  mergeThreads,
  saveThreads,
  syncThreadToCloud,
  togglePinThread,
  upsertThread,
} from '../utils/chatHistory';
import { buildContextualFollowups } from '../utils/chatFollowups';

const QUICK_ACTIONS = [
  {
    icon: LocateFixed,
    label: 'Places near me',
    prompt: 'Best places to visit near me right now with weather and directions',
    needsGps: true,
  },
  {
    icon: Compass,
    label: '5-day Kyoto guide',
    prompt: '5-day Kyoto guide with realistic INR budget, temples, and hotels',
  },
  {
    icon: Wallet,
    label: 'Goa under ₹25,000',
    prompt: '3-day Goa trip for 2 friends under ₹25,000 with stays and beaches',
  },
  {
    icon: Utensils,
    label: 'Jaipur food & heritage',
    prompt: 'Best heritage sights, local food, weather & hotels in Jaipur for 3 days',
  },
];

const WHISPER_PROMPTS = [
  { label: 'Plan a trip near me', prompt: 'Best places to visit near me right now with weather and directions', needsGps: true },
  { label: 'Goa under ₹25k', prompt: '3-day Goa trip for 2 friends under ₹25,000 with stays and beaches' },
  { label: '5-day Kyoto guide', prompt: '5-day Kyoto guide with realistic INR budget, temples, and hotels' },
];

function getInitials(name, email) {
  const src = String(name || email || 'U').trim();
  const parts = src.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function ExpandedHistoryPanel({
  threads,
  activeId,
  filterMode,
  onChangeFilter,
  searchQuery,
  onSearch,
  searchInputRef,
  onCollapse,
  onNew,
  onSelect,
  onTogglePin,
  onDelete,
  user,
  initials,
}) {
  const pinnedCount = useMemo(() => threads.filter((t) => t.pinned).length, [threads]);

  const filtered = useMemo(() => {
    const base = filterMode === 'pinned' ? threads.filter((t) => t.pinned) : threads;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        t.messages?.some((m) => m.content?.toLowerCase().includes(q))
    );
  }, [threads, filterMode, searchQuery]);

  const groups = useMemo(() => groupThreadsByDate(filtered), [filtered]);

  const renderThreadRow = (t) => {
    const active = t.id === activeId;
    return (
      <li key={t.id} className="group flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => onSelect(t)}
          className={`flex min-h-[38px] min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[13px] transition ${
            active
              ? 'bg-[#EAF4F2] font-semibold text-[#0D5C54]'
              : 'font-medium text-[#0F172A] hover:bg-[#EAE6DE]/60'
          }`}
        >
          {t.pinned ? (
            <Pin className="h-3.5 w-3.5 shrink-0 text-[#0D5C54]" />
          ) : (
            <MessageCircle
              className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#0D5C54]' : 'text-[#57534E]/60'}`}
            />
          )}
          <span className="truncate">{t.title}</span>
        </button>
        <button
          type="button"
          onClick={() => onTogglePin(t.id)}
          aria-label={t.pinned ? `Unpin ${t.title}` : `Pin ${t.title}`}
          title={t.pinned ? 'Unpin chat' : 'Pin chat'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#57534E]/60 opacity-100 transition hover:bg-[#EAF4F2] hover:text-[#0D5C54] lg:opacity-0 lg:group-hover:opacity-100"
        >
          {t.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => onDelete(t.id)}
          aria-label={`Delete ${t.title}`}
          title="Delete chat"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#57534E]/60 opacity-100 transition hover:bg-rose-50 hover:text-rose-600 lg:opacity-0 lg:group-hover:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </li>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-3">
        <button
          type="button"
          onClick={onNew}
          className="flex h-9 flex-1 items-center gap-2 rounded-full border border-[#E8E4DC] bg-white px-3 text-[13px] font-semibold text-[#0F172A] shadow-sm transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54]"
        >
          <SquarePen className="h-4 w-4 text-[#0D5C54]" />
          New chat
        </button>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#57534E] transition hover:bg-[#EAE6DE]/70 hover:text-[#0F172A]"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#57534E]/60" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search chats..."
            className="h-[34px] w-full rounded-full border border-[#E8E4DC] bg-white py-1.5 pl-8 pr-3 text-[12.5px] text-[#0F172A] placeholder:text-[#57534E]/60 focus:border-[#0D5C54] focus:outline-none"
          />
        </div>

        <div className="mt-2 flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeFilter('all')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              filterMode === 'all'
                ? 'bg-[#0F172A] text-white'
                : 'text-[#57534E] hover:bg-[#EAE6DE]/70 hover:text-[#0F172A]'
            }`}
          >
            All ({threads.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeFilter('pinned')}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              filterMode === 'pinned'
                ? 'bg-[#0D5C54] text-white'
                : 'text-[#57534E] hover:bg-[#EAE6DE]/70 hover:text-[#0F172A]'
            }`}
          >
            <Pin className="h-3 w-3" /> Pinned ({pinnedCount})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 pb-3 no-scrollbar">
        {filtered.length === 0 ? (
          <div className="px-3 py-10 text-center">
            {filterMode === 'pinned' ? (
              <Pin className="mx-auto h-6 w-6 text-[#57534E]/35" />
            ) : (
              <MessageCircle className="mx-auto h-6 w-6 text-[#57534E]/35" />
            )}
            <p className="mt-2 text-xs font-medium text-[#57534E]">
              {searchQuery
                ? 'No matching chats'
                : filterMode === 'pinned'
                ? 'Pin favorite trips to find them fast'
                : 'Your chats appear here'}
            </p>
          </div>
        ) : filterMode === 'pinned' ? (
          <ul className="space-y-0.5">{filtered.map(renderThreadRow)}</ul>
        ) : (
          Object.entries(groups).map(([label, list]) => {
            if (!list.length) return null;
            return (
              <div key={label} className="mb-3.5">
                <p className="px-2.5 pb-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#57534E]/70">
                  {label}
                </p>
                <ul className="space-y-0.5">{list.map(renderThreadRow)}</ul>
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-[#E8E4DC] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/profile"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 transition hover:bg-[#EAE6DE]/60"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-[11px] font-bold text-white">
              {initials}
            </span>
            <span className="truncate text-[12.5px] font-semibold text-[#0F172A]">
              {user?.name || 'Traveler'}
            </span>
          </Link>
          <Link
            to="/dashboard"
            title="Saved Trips & Places"
            aria-label="Saved Trips and Places"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#57534E] transition hover:bg-[#EAE6DE]/70 hover:text-[#0D5C54]"
          >
            <BookOpen className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ChatbotPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const userId = user?.id;
  const initials = getInitials(user?.name, user?.email);

  const autoSent = useRef(false);
  const bottomRef = useRef(null);
  const recogRef = useRef(null);
  const searchInputRef = useRef(null);
  const plusMenuRef = useRef(null);
  const scrollAreaRef = useRef(null);
  const textareaRef = useRef(null);

  const destParam = searchParams.get('dest') || '';
  const countryParam = searchParams.get('country') || '';
  const categoryParam = searchParams.get('category') || '';
  const autoParam = searchParams.get('auto') === '1';

  const briefPrompt = destParam
    ? `Give a complete, accurate travel guide for ${destParam}${countryParam ? ', ' + countryParam : ''}${
        categoryParam ? ' (' + categoryParam + ')' : ''
      }: top highlights, live weather, where to stay, must-try food, and a realistic budget table in INR.`
    : '';

  const [aiStatus, setAiStatus] = useState(null);
  const [threads, setThreads] = useState(() => loadThreads(userId));
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState(() => (autoParam ? '' : briefPrompt));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [gps, setGps] = useState(null);
  const [locating, setLocating] = useState(false);
  const [listening, setListening] = useState(false);
  const [thinkMode, setThinkMode] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);

  // Slim icon rail by default (ChatGPT-style), expands on demand
  const [railExpanded, setRailExpanded] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all' | 'pinned'
  const [historyDrawerMobile, setHistoryDrawerMobile] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showJumpBottom, setShowJumpBottom] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const typingRafRef = useRef(null);
  const targetTextRef = useRef('');
  const shownLenRef = useRef(0);
  const typingBaseMsgsRef = useRef([]);
  const typingCtxRef = useRef(null);
  const typingLastPaintRef = useRef(0);
  const typingDoneResolveRef = useRef(null);
  const typingStreamEndedRef = useRef(false);
  const nearBottomRef = useRef(true);

  const handleCanvasScroll = () => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = distanceFromBottom < 140;
    setShowJumpBottom(distanceFromBottom > 240);
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [input]);

  // Close `+` popover on outside click / Esc
  useEffect(() => {
    if (!plusMenuOpen) return undefined;
    const onDocClick = (e) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target)) {
        setPlusMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setPlusMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [plusMenuOpen]);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const activeThreadIdRef = useRef(activeThreadId);
  const messagesRef = useRef(messages);
  const prevUserIdRef = useRef(userId);
  const streamAbortRef = useRef(null);
  const chatReqIdRef = useRef(0);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Load user-scoped history & merge cloud threads — start on clean centered empty state
  useEffect(() => {
    const userChanged = prevUserIdRef.current !== userId;
    prevUserIdRef.current = userId;
    const loaded = loadThreads(userId);
    setThreads(loaded);
    setError('');
    if (userChanged) {
      streamAbortRef.current?.abort();
      chatReqIdRef.current += 1;
      setInput('');
      setActiveThreadId(null);
      setMessages([]);
    }
    if (!userId) return;
    let active = true;
    fetchCloudThreads().then((cloud) => {
      if (!active || cloud.length === 0) return;
      const merged = mergeThreads(loadThreads(userId), cloud);
      saveThreads(userId, merged);
      setThreads(merged);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const stopTypingLoop = (keepPartial = false) => {
    if (typingRafRef.current) {
      cancelAnimationFrame(typingRafRef.current);
      typingRafRef.current = null;
    }
    if (keepPartial && shownLenRef.current > 0) {
      const partial = targetTextRef.current.slice(0, shownLenRef.current);
      setMessages([
        ...typingBaseMsgsRef.current,
        { role: 'assistant', content: partial, context: typingCtxRef.current || null },
      ]);
    }
    typingDoneResolveRef.current?.();
    typingDoneResolveRef.current = null;
    setIsTyping(false);
  };

  const advanceByWords = (text, startIdx, count) => {
    let idx = startIdx;
    const len = text.length;
    for (let w = 0; w < count && idx < len; w++) {
      // Advance over any leading whitespace first
      while (idx < len && /\s/.test(text[idx])) idx++;
      // Advance over the word characters
      while (idx < len && !/\s/.test(text[idx])) idx++;
      // Include trailing spaces/newlines belonging to this word step
      while (idx < len && /\s/.test(text[idx])) idx++;
    }
    return idx;
  };

  const countRemainingWords = (text, startIdx) => {
    if (startIdx >= text.length) return 0;
    const matches = text.slice(startIdx).match(/\S+/g);
    return matches ? matches.length : 0;
  };

  const startTypingLoop = (reqId) => {
    if (typingRafRef.current) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const tick = (now) => {
      if (chatReqIdRef.current !== reqId) {
        typingRafRef.current = null;
        typingDoneResolveRef.current?.();
        typingDoneResolveRef.current = null;
        setIsTyping(false);
        return;
      }

      const full = targetTextRef.current;
      const remainingChars = full.length - shownLenRef.current;

      if (remainingChars > 0) {
        const remainingWords = countRemainingWords(full, shownLenRef.current);
        // Slow, silky one-word-at-a-time pacing for a soft cascading fade-in
        const minGapMs = remainingWords > 260 ? 85 : 115;
        if (reduceMotion || now - typingLastPaintRef.current >= minGapMs) {
          typingLastPaintRef.current = now;
          if (reduceMotion) {
            shownLenRef.current = full.length;
          } else {
            shownLenRef.current = advanceByWords(full, shownLenRef.current, 1);
          }
          const nextSlice = full.slice(0, shownLenRef.current);
          setMessages([
            ...typingBaseMsgsRef.current,
            { role: 'assistant', content: nextSlice, context: null },
          ]);
          if (nearBottomRef.current && scrollAreaRef.current) {
            scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
          }
        }
      }

      if (shownLenRef.current < targetTextRef.current.length || !typingStreamEndedRef.current) {
        typingRafRef.current = requestAnimationFrame(tick);
      } else {
        typingRafRef.current = null;
        setIsTyping(false);
        typingDoneResolveRef.current?.();
        typingDoneResolveRef.current = null;
      }
    };

    setIsTyping(true);
    typingLastPaintRef.current = 0;
    typingRafRef.current = requestAnimationFrame(tick);
  };

  const waitForTypingFinish = (reqId) =>
    new Promise((resolve) => {
      if (
        chatReqIdRef.current !== reqId ||
        (shownLenRef.current >= targetTextRef.current.length && typingStreamEndedRef.current)
      ) {
        setIsTyping(false);
        resolve();
        return;
      }
      typingDoneResolveRef.current = resolve;
      startTypingLoop(reqId);
    });

  useEffect(() => {
    if ((messages.length > 0 || sending) && !isTyping && nearBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, sending, isTyping]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      chatReqIdRef.current += 1;
      stopTypingLoop(false);
      try {
        recogRef.current?.stop();
      } catch {}
    };
  }, []);

  const persistMessages = (threadId, title, nextMsgs, syncCloud = true) => {
    const targetId = threadId || createThread(title).id;
    const threadObj = {
      id: targetId,
      title: title || deriveThreadTitle(nextMsgs.find((m) => m.role === 'user')?.content),
      messages: nextMsgs,
    };
    const saved = upsertThread(userId, threadObj);
    setThreads(saved);
    setActiveThreadId(targetId);
    if (syncCloud && userId) syncThreadToCloud(threadObj);
    return targetId;
  };

  const handleStopStream = (keepPartial = true) => {
    streamAbortRef.current?.abort();
    chatReqIdRef.current += 1;
    stopTypingLoop(keepPartial);
    setSending(false);
  };

  const handleNewChat = () => {
    handleStopStream(false);
    setActiveThreadId(null);
    setMessages([]);
    setInput('');
    setError('');
    setPlusMenuOpen(false);
    setHistoryDrawerMobile(false);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleOpenRailSearch = () => {
    setHistoryFilter('all');
    setRailExpanded(true);
    setTimeout(() => searchInputRef.current?.focus(), 60);
  };

  const handleOpenRailPinned = () => {
    setHistoryFilter('pinned');
    setRailExpanded(true);
  };

  const handleOpenRailChats = () => {
    setHistoryFilter('all');
    setRailExpanded((v) => !v || historyFilter !== 'all');
  };

  const handleSelectThread = (thread) => {
    handleStopStream(false);
    setActiveThreadId(thread.id);
    setMessages(thread.messages || []);
    setError('');
    setHistoryDrawerMobile(false);
  };

  const handleTogglePin = (threadId) => {
    if (!threadId) return;
    setThreads(togglePinThread(userId, threadId));
  };

  const handleDeleteThread = (threadId) => {
    const next = deleteThread(userId, threadId);
    setThreads(next);
    if (userId) deleteThreadFromCloud(threadId);
    if (activeThreadId === threadId) {
      handleStopStream(false);
      setActiveThreadId(null);
      setMessages([]);
    }
  };

  const handleCopy = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {}
  };

  const buildSafeHistory = (msgs) =>
    msgs
      .filter(
        (m) =>
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string' &&
          m.content.trim()
      )
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, 1800),
      }));

  const sendMessageText = async (text, currentHistory, gpsOverride = null) => {
    const safeDisplay = text.trim().slice(0, 1800);
    if (!safeDisplay) return;
    const apiMessage = thinkMode
      ? `${safeDisplay}\n\n[Think deeply: provide a well-structured step-by-step travel plan comparing route options, ideal timings, realistic INR cost breakdown, hidden local tips, and practical cautions.]`.slice(0, 1800)
      : safeDisplay;

    const activeGps = gpsOverride || gps;
    const isFresh = currentHistory.length === 0;
    const threadTitle = isFresh
      ? deriveThreadTitle(safeDisplay)
      : threads.find((t) => t.id === activeThreadId)?.title || deriveThreadTitle(safeDisplay);

    streamAbortRef.current?.abort();
    stopTypingLoop(false);
    const controller = new AbortController();
    streamAbortRef.current = controller;
    const reqId = ++chatReqIdRef.current;

    const withUser = [...currentHistory, { role: 'user', content: safeDisplay }];
    typingBaseMsgsRef.current = withUser;
    targetTextRef.current = '';
    shownLenRef.current = 0;
    typingCtxRef.current = null;
    typingStreamEndedRef.current = false;
    nearBottomRef.current = true;

    setMessages(withUser);
    const currentId = persistMessages(isFresh ? null : activeThreadId, threadTitle, withUser, false);

    setError('');
    setSending(true);
    try {
      const payload = {
        message: apiMessage,
        history: buildSafeHistory(currentHistory),
      };
      if (activeGps) {
        payload.latitude = activeGps.lat;
        payload.longitude = activeGps.lon;
      }
      if (destParam && isFresh) {
        payload.destination_hint = destParam.slice(0, 120);
      }

      let streamedText = '';
      let streamedCtx = null;
      let streamedFollowups = [];
      let streamSucceeded = false;

      try {
        const res = await fetch(`${AI_BASE_URL}/api/ai/chat/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        if (res.ok && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let eventName = '';

          while (true) {
            const { value, done } = await reader.read();
            if (done || chatReqIdRef.current !== reqId) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                const raw = line.slice(5).trim();
                if (!raw) continue;
                try {
                  const data = JSON.parse(raw);
                  if (chatReqIdRef.current !== reqId) break;
                  if (eventName === 'context' && data.context) {
                    streamedCtx = data.context;
                    typingCtxRef.current = streamedCtx;
                  } else if (eventName === 'followups' && Array.isArray(data.suggested_followups)) {
                    streamedFollowups = data.suggested_followups;
                  } else if (eventName === 'delta' && typeof data.text === 'string') {
                    streamedText += data.text;
                    targetTextRef.current = streamedText;
                    startTypingLoop(reqId);
                  } else if (eventName === 'done') {
                    streamSucceeded = streamedText.trim().length > 0;
                  } else if (eventName === 'error') {
                    throw new Error(data.detail || 'Stream error');
                  }
                } catch (parseErr) {
                  if (eventName === 'error') throw parseErr;
                }
              }
            }
          }
          if (streamedText.trim().length > 0 && chatReqIdRef.current === reqId) {
            streamSucceeded = true;
          }
        }
      } catch (streamErr) {
        if (controller.signal.aborted || chatReqIdRef.current !== reqId) return;
        if (!streamErr) {
          /* noop */
        }
      }

      if (chatReqIdRef.current !== reqId) return;

      const stripFollowupTag = (txt) =>
        String(txt || '').replace(/\[\[FOLLOWUPS\s*:[^\]]*\]\]/gi, '').trim();

      if (streamSucceeded) {
        const cleanStreamed = stripFollowupTag(streamedText);
        targetTextRef.current = cleanStreamed;
        typingStreamEndedRef.current = true;
        await waitForTypingFinish(reqId);
        if (chatReqIdRef.current !== reqId) return;
        const finalMsgs = [
          ...withUser,
          {
            role: 'assistant',
            content: cleanStreamed,
            context: streamedCtx,
            suggested_followups: streamedFollowups,
          },
        ];
        setMessages(finalMsgs);
        persistMessages(currentId, threadTitle, finalMsgs, true);
      } else {
        stopTypingLoop(false);
        const { data } = await aiClient.post('/api/ai/chat', payload, {
          timeout: 60000,
          signal: controller.signal,
        });
        if (chatReqIdRef.current !== reqId) return;
        const replyText = stripFollowupTag(data.reply || '');
        const replyCtx = data.context || null;
        const replyFollowups = Array.isArray(data.suggested_followups)
          ? data.suggested_followups
          : [];
        targetTextRef.current = replyText;
        shownLenRef.current = 0;
        typingCtxRef.current = replyCtx;
        typingStreamEndedRef.current = true;
        startTypingLoop(reqId);
        await waitForTypingFinish(reqId);
        if (chatReqIdRef.current !== reqId) return;
        const withReply = [
          ...withUser,
          {
            role: 'assistant',
            content: replyText,
            context: replyCtx,
            suggested_followups: replyFollowups,
          },
        ];
        setMessages(withReply);
        persistMessages(currentId, threadTitle, withReply, true);
      }
    } catch (err) {
      if (controller.signal.aborted || chatReqIdRef.current !== reqId) return;
      stopTypingLoop(false);
      setError(err.message || 'Assistant could not respond right now. Please try again.');
    } finally {
      if (chatReqIdRef.current === reqId) {
        setIsTyping(false);
        setSending(false);
      }
    }
  };

  const handleLocate = (autoAsk = false) => {
    setError('');
    setPlusMenuOpen(false);
    if (!navigator.geolocation) {
      setError('Your browser does not support location access.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextGps = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        setGps(nextGps);
        setLocating(false);
        if (autoAsk) {
          sendMessageText(
            'Best places to visit near me right now with weather and directions',
            messagesRef.current,
            nextGps
          );
        }
      },
      (geoErr) => {
        setLocating(false);
        setError(
          geoErr.code === 1
            ? 'Location permission was denied. Allow location access in your browser settings.'
            : 'Could not detect your position right now.'
        );
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  };

  const handleToggleVoice = () => {
    if (!speechSupported) {
      setError('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    if (listening) {
      recogRef.current?.stop();
      setListening(false);
      return;
    }
    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recog = new SpeechRec();
      recog.lang = 'en-IN';
      recog.interimResults = false;
      recog.maxAlternatives = 1;
      recog.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript || '';
        if (spoken) setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
      };
      recog.onerror = () => setListening(false);
      recog.onend = () => setListening(false);
      recogRef.current = recog;
      recog.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  useEffect(() => {
    autoSent.current = false;
  }, [destParam, briefPrompt]);

  useEffect(() => {
    let active = true;
    aiClient
      .get('/api/ai/status')
      .then(({ data }) => {
        if (!active) return;
        setAiStatus(data);
        if (data.configured && autoParam && briefPrompt && !autoSent.current) {
          autoSent.current = true;
          sendMessageText(briefPrompt, []);
        }
      })
      .catch(() => {
        if (active) setAiStatus(null);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoParam, briefPrompt]);

  const handleSend = async (e) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    setPlusMenuOpen(false);
    await sendMessageText(trimmed, messages);
  };

  const handleQuickPrompt = async (promptText, needsGps = false) => {
    if (sending) return;
    setPlusMenuOpen(false);
    if ((needsGps || promptText.toLowerCase().includes('near me')) && !gps) {
      handleLocate(true);
      return;
    }
    setInput('');
    await sendMessageText(promptText, messages);
  };

  const configured = aiStatus === null ? true : Boolean(aiStatus.configured);
  const activeThread = threads.find((t) => t.id === activeThreadId) || null;
  const activeThreadTitle =
    activeThread?.title || (destParam ? `Guide for ${destParam}` : 'New chat');
  const isEmpty = messages.length === 0 && !sending;
  const followupTopics = useMemo(
    () => buildContextualFollowups({ messages, destHint: destParam }),
    [messages, destParam]
  );

  // Shared ChatGPT-style pill composer (used centered in empty state AND docked at bottom)
  const renderComposer = (placement = 'bottom') => (
    <div ref={plusMenuRef} className="relative w-full">
      {plusMenuOpen && (
        <div
          role="menu"
          className={`absolute left-0 z-30 w-64 rounded-2xl border border-[#E8E4DC] bg-white p-1.5 shadow-[0_12px_36px_rgba(15,23,42,0.12)] ${
            placement === 'center'
              ? 'bottom-full mb-2 lg:bottom-auto lg:top-full lg:mb-0 lg:mt-2'
              : 'bottom-full mb-2'
          }`}
        >
          <button
            type="button"
            onClick={() => handleLocate(false)}
            disabled={locating}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
          >
            {locating ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#0D5C54]" />
            ) : (
              <LocateFixed className="h-4 w-4 text-[#0D5C54]" />
            )}
            <span>{gps ? 'Update live GPS location' : 'Attach my current location'}</span>
          </button>

          <div className="my-1 border-t border-[#E8E4DC]/80" />

          {QUICK_ACTIONS.map(({ icon: Icon, label, prompt, needsGps }) => (
            <button
              key={label}
              type="button"
              onClick={() => handleQuickPrompt(prompt, needsGps)}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6] hover:text-[#0D5C54]"
            >
              <Icon className="h-4 w-4 text-[#57534E]" />
              <span>{label}</span>
            </button>
          ))}

          <div className="my-1 border-t border-[#E8E4DC]/80" />

          <Link
            to="/itinerary"
            onClick={() => setPlusMenuOpen(false)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#0F172A] transition hover:bg-[#FAF9F6] hover:text-[#0D5C54]"
          >
            <CalendarDays className="h-4 w-4 text-[#57534E]" />
            <span>Open Trip Planner</span>
          </Link>
        </div>
      )}

      {gps && (
        <div className="mb-2 flex items-center gap-1.5 px-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0D5C54]">
            <MapPin className="h-3 w-3" /> Live GPS attached
            <button
              type="button"
              onClick={() => setGps(null)}
              aria-label="Remove location"
              className="ml-0.5 rounded-full p-0.5 hover:bg-[#D2E7E3]"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="flex items-center gap-1.5 rounded-[28px] border border-[#E2DDD4] bg-white px-2 py-1.5 shadow-[0_4px_24px_rgba(15,23,42,0.06)] transition focus-within:border-[#0D5C54]/55 focus-within:shadow-[0_8px_30px_rgba(13,92,84,0.10)] sm:gap-2 sm:px-2.5 sm:py-2"
      >
        <button
          type="button"
          onClick={() => setPlusMenuOpen((v) => !v)}
          aria-label="Add location or quick prompt"
          aria-expanded={plusMenuOpen}
          title="Quick actions & GPS"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
            plusMenuOpen
              ? 'bg-[#EAF4F2] text-[#0D5C54]'
              : 'text-[#57534E] hover:bg-[#F5F3EE] hover:text-[#0F172A]'
          }`}
        >
          <Plus className={`h-5 w-5 transition-transform duration-150 ${plusMenuOpen ? 'rotate-45' : ''}`} />
        </button>

        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend(e);
            }
          }}
          placeholder="Ask TravelAI"
          className="max-h-36 min-w-0 flex-1 resize-none bg-transparent py-2 text-[15px] leading-snug text-[#0F172A] placeholder:text-[#57534E]/60 focus:outline-none"
        />

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => setThinkMode((v) => !v)}
            aria-pressed={thinkMode}
            title="Deep planning mode (compares routes, timings & budgets)"
            className={`inline-flex h-[34px] items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12.5px] font-medium transition active:scale-95 sm:px-3 ${
              thinkMode
                ? 'border border-[#0D5C54]/30 bg-[#EAF4F2] font-semibold text-[#0D5C54]'
                : 'border border-transparent text-[#57534E] hover:bg-[#F5F3EE] hover:text-[#0F172A]'
            }`}
          >
            <Brain className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Think</span>
          </button>

          <button
            type="button"
            onClick={handleToggleVoice}
            title={listening ? 'Stop listening' : 'Voice input'}
            aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
              listening
                ? 'bg-rose-100 text-rose-600'
                : 'text-[#57534E] hover:bg-[#F5F3EE] hover:text-[#0F172A]'
            }`}
          >
            {listening ? <MicOff className="h-[18px] w-[18px]" /> : <Mic className="h-[18px] w-[18px]" />}
          </button>

          {sending ? (
            <button
              type="button"
              onClick={handleStopStream}
              aria-label="Stop generating"
              title="Stop generating"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-white shadow-sm transition hover:bg-[#1E293B] active:scale-95"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : input.trim() ? (
            <button
              type="submit"
              aria-label="Send message"
              title="Send"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm transition hover:bg-[#09423C] active:scale-95"
            >
              <ArrowUp className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={speechSupported ? handleToggleVoice : () => textareaRef.current?.focus()}
              aria-label={speechSupported ? 'Speak to TravelAI' : 'Type a question'}
              title={speechSupported ? 'Voice mode' : 'Start typing'}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm transition hover:bg-[#09423C] active:scale-95 ${
                listening ? 'animate-pulse bg-rose-600 hover:bg-rose-700' : ''
              }`}
            >
              <AudioLines className="h-[18px] w-[18px]" />
            </button>
          )}
        </div>
      </form>
    </div>
  );

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#FAF9F6] text-[#0F172A]">
      <Navbar />

      <div className="flex min-h-0 flex-1 overflow-hidden pb-[calc(78px+env(safe-area-inset-bottom))] lg:pb-0">
        {/* Desktop Slim ChatGPT-Style Icon Rail (expands smoothly to full history panel) */}
        <aside
          aria-label="Ask AI navigation"
          className={`hidden shrink-0 flex-col border-r border-[#E8E4DC] bg-[#F5F3EE]/80 transition-[width] duration-200 lg:flex ${
            railExpanded ? 'w-[276px]' : 'w-[56px]'
          }`}
        >
          {railExpanded ? (
            <ExpandedHistoryPanel
              threads={threads}
              activeId={activeThreadId}
              filterMode={historyFilter}
              onChangeFilter={setHistoryFilter}
              searchQuery={searchQuery}
              onSearch={setSearchQuery}
              searchInputRef={searchInputRef}
              onCollapse={() => setRailExpanded(false)}
              onNew={handleNewChat}
              onSelect={handleSelectThread}
              onTogglePin={handleTogglePin}
              onDelete={handleDeleteThread}
              user={user}
              initials={initials}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-between py-3">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={handleNewChat}
                  title="New chat"
                  aria-label="New chat"
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95 ${
                    isEmpty && !railExpanded
                      ? 'bg-[#EAE6DE] text-[#0F172A]'
                      : 'text-[#57534E] hover:bg-[#EAE6DE]/70 hover:text-[#0F172A]'
                  }`}
                >
                  <SquarePen className="h-[18px] w-[18px]" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenRailSearch}
                  title="Search chats"
                  aria-label="Search chats"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#57534E] transition hover:bg-[#EAE6DE]/70 hover:text-[#0F172A] active:scale-95"
                >
                  <Search className="h-[18px] w-[18px]" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenRailPinned}
                  title="Pinned chats"
                  aria-label="Pinned chats"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#57534E] transition hover:bg-[#EAE6DE]/70 hover:text-[#0D5C54] active:scale-95"
                >
                  <Pin className="h-[18px] w-[18px]" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenRailChats}
                  title={`Recent chats (${threads.length})`}
                  aria-label="Recent chats"
                  className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#57534E] transition hover:bg-[#EAE6DE]/70 hover:text-[#0F172A] active:scale-95"
                >
                  <MessageCircle className="h-[18px] w-[18px]" />
                  {threads.length > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#0D5C54]" />
                  )}
                </button>

                <Link
                  to="/dashboard"
                  title="Saved trips & library"
                  aria-label="Saved trips and library"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#57534E] transition hover:bg-[#EAE6DE]/70 hover:text-[#0D5C54] active:scale-95"
                >
                  <BookOpen className="h-[18px] w-[18px]" />
                </Link>
              </div>

              <Link
                to="/profile"
                title={user?.name || 'Profile'}
                aria-label="Open profile"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0D5C54] text-[11px] font-bold text-white shadow-sm transition hover:bg-[#09423C]"
              >
                {initials}
              </Link>
            </div>
          )}
        </aside>

        {/* Main Serene Ask AI Canvas */}
        <section className="relative flex min-w-0 flex-1 flex-col bg-[#FAF9F6]">
          {/* Ultra-minimal top utility bar (only shows mobile history trigger & active thread actions) */}
          <div
            className={`flex shrink-0 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 ${
              isEmpty ? 'h-12' : 'h-11 border-b border-[#E8E4DC]/70 bg-[#FAF9F6]/90 backdrop-blur-md'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setHistoryDrawerMobile(true)}
                aria-label="Open chat history"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white px-2.5 text-xs font-semibold text-[#0F172A] shadow-sm active:scale-95 lg:hidden"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#0D5C54]" />
                <span>Chats</span>
                {threads.length > 0 && (
                  <span className="rounded-full bg-[#EAF4F2] px-1.5 py-0.5 text-[10px] font-bold text-[#0D5C54]">
                    {threads.length}
                  </span>
                )}
              </button>

              {!isEmpty && (
                <h1 className="truncate font-display text-[14.5px] font-semibold text-[#0F172A] sm:text-[15px]">
                  {activeThreadTitle}
                </h1>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {!isEmpty && activeThread && (
                <button
                  type="button"
                  onClick={() => handleTogglePin(activeThread.id)}
                  aria-label={activeThread.pinned ? 'Unpin chat' : 'Pin chat'}
                  title={activeThread.pinned ? 'Unpin chat' : 'Pin chat'}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition active:scale-95 ${
                    activeThread.pinned
                      ? 'border-[#0D5C54]/30 bg-[#EAF4F2] text-[#0D5C54]'
                      : 'border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0D5C54]'
                  }`}
                >
                  {activeThread.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                </button>
              )}

              {destParam && (
                <Link
                  to={`/itinerary?dest=${encodeURIComponent(destParam)}&category=${encodeURIComponent(categoryParam)}&auto=1`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#EAF4F2] px-3 text-xs font-semibold text-[#0D5C54] transition hover:bg-[#D2E7E3]"
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Plan {destParam}</span>
                </Link>
              )}

              <Link
                to="/itinerary"
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-[#57534E] transition hover:bg-[#EAE6DE]/70 hover:text-[#0F172A] ${
                  destParam ? 'hidden' : ''
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5 text-[#0D5C54]" />
                <span className="hidden sm:inline">Trip Planner</span>
              </Link>
            </div>
          </div>

          {!configured && (
            <div className="mx-auto mt-2 w-full max-w-3xl px-4 sm:px-6">
              <StatusBanner
                phase="Assistant Setup Needed"
                message="The travel assistant is not enabled yet. Once connected, you can chat freely about any destination."
              />
            </div>
          )}

          {error && (
            <div className="mx-auto mt-2 w-full max-w-3xl px-4 sm:px-6">
              <div className="flex items-start justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setError('')}
                  aria-label="Dismiss error"
                  className="rounded-full p-0.5 hover:bg-amber-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {isEmpty ? (
            /* Mobile: heading centered above, pill composer pinned at bottom above MobileBottomNav.
               Desktop (lg+): serene ChatGPT-style centered empty state with composer under heading. */
            <div className="flex flex-1 flex-col justify-between px-4 pb-3 pt-4 sm:px-6 lg:justify-center lg:pb-24">
              <div className="flex flex-1 flex-col items-center justify-center lg:flex-none">
                <h1 className="mb-4 text-center font-display text-[26px] font-semibold tracking-[-0.025em] text-[#0F172A] sm:text-[32px] lg:mb-7">
                  Where are we heading today?
                </h1>

                {/* Mobile/tablet quick whisper prompts neatly below heading */}
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-2 text-[13px] text-[#57534E] lg:hidden">
                  {thinkMode ? (
                    <span className="inline-flex items-center gap-1.5 text-center text-[#0D5C54]">
                      <Brain className="h-3.5 w-3.5 shrink-0" />
                      Deep planning mode on
                    </span>
                  ) : (
                    WHISPER_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => handleQuickPrompt(item.prompt, item.needsGps)}
                        className="rounded-full border border-[#E8E4DC] bg-white/80 px-3 py-1 transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54] active:scale-95"
                      >
                        {item.label}
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="mx-auto w-full max-w-[740px] shrink-0">
                {renderComposer('center')}

                {/* Desktop subtle whisper row right under the centered composer */}
                <div className="mt-5 hidden flex-wrap items-center gap-x-5 gap-y-2 px-3 text-[13px] text-[#57534E] lg:flex">
                  {thinkMode ? (
                    <span className="inline-flex items-center gap-1.5 text-[#0D5C54]">
                      <Brain className="h-3.5 w-3.5" />
                      Deep planning mode on — compares routes, timings &amp; INR budgets
                    </span>
                  ) : (
                    WHISPER_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => handleQuickPrompt(item.prompt, item.needsGps)}
                        className="transition hover:text-[#0D5C54] hover:underline hover:underline-offset-4"
                      >
                        {item.label}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Expanded Open Reading Canvas */}
              <div
                ref={scrollAreaRef}
                onScroll={handleCanvasScroll}
                className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 lg:px-8 lg:py-6"
              >
                <div className="mx-auto w-full max-w-[960px] space-y-6 xl:max-w-[1140px] 2xl:max-w-[1260px]">
                  {messages.map((msg, idx) => {
                    if (msg.role === 'user') {
                      return (
                        <div key={idx} className="flex justify-end">
                          <div className="max-w-[88%] whitespace-pre-wrap rounded-3xl rounded-br-md bg-[#EAE6DE] px-4 py-2.5 text-[14.5px] leading-relaxed text-[#0F172A] sm:max-w-[74%] sm:text-[15px]">
                            {msg.content}
                          </div>
                        </div>
                      );
                    }
                    const isActiveTypingMsg = isTyping && idx === messages.length - 1;
                    return (
                      <article key={idx} className="min-w-0">
                        <div className="mb-1.5 flex items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
                            <Sparkles className={`h-3.5 w-3.5 ${isActiveTypingMsg ? 'animate-pulse' : ''}`} />
                          </span>
                          <span className="font-display text-[13px] font-bold tracking-tight text-[#0F172A]">
                            TravelAI
                          </span>
                        </div>

                        <div className="min-w-0">
                          <ChatMarkdown content={msg.content} size="lg" typing={isActiveTypingMsg} />
                          {!isActiveTypingMsg && msg.context && <ChatContextCard context={msg.context} />}

                          {!isActiveTypingMsg && (
                            <div className="mt-2 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopy(msg.content, idx)}
                                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-[#57534E] transition hover:bg-[#EAE6DE]/70 hover:text-[#0F172A]"
                              >
                                {copiedIdx === idx ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-[#0D5C54]" />
                                    <span className="text-[#0D5C54]">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          {!isActiveTypingMsg &&
                            !sending &&
                            idx === messages.length - 1 &&
                            followupTopics.length > 0 && (
                              <div className="ai-block-fade mt-4 border-t border-[#E8E4DC]/80 pt-3.5">
                                <p className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#57534E]">
                                  <Compass className="h-3.5 w-3.5 text-[#0D5C54]" />
                                  Continue exploring
                                </p>
                                <div className="grid gap-1.5 sm:grid-cols-2">
                                  {followupTopics.map((topic) => (
                                    <button
                                      key={topic}
                                      type="button"
                                      onClick={() => handleQuickPrompt(topic)}
                                      className="group flex items-center justify-between gap-2 rounded-xl border border-[#E8E4DC] bg-white px-3.5 py-2.5 text-left text-[13.5px] font-medium text-[#0F172A] shadow-sm transition hover:border-[#0D5C54]/45 hover:bg-[#EAF4F2]/50 hover:text-[#0D5C54] active:scale-[0.99]"
                                    >
                                      <span className="min-w-0 leading-snug">{topic}</span>
                                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[#57534E]/70 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0D5C54]" />
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                        </div>
                      </article>
                    );
                  })}

                  {sending && !isTyping && (
                    <article className="min-w-0">
                      <div className="mb-2 flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
                          <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                        </span>
                        <span className="font-display text-[13px] font-bold text-[#0F172A]">
                          TravelAI
                        </span>
                      </div>
                      <div className="inline-flex items-center gap-2 text-[14.5px] font-medium text-[#57534E]">
                        <Loader2 className="h-4 w-4 animate-spin text-[#0D5C54]" />
                        {thinkMode
                          ? 'Thinking through routes, timings & budgets...'
                          : 'Checking live weather, places & budgets...'}
                      </div>
                    </article>
                  )}
                  <div ref={bottomRef} />
                </div>
              </div>

              {showJumpBottom && (
                <button
                  type="button"
                  onClick={() => {
                    nearBottomRef.current = true;
                    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                  }}
                  aria-label="Jump to latest message"
                  className="absolute bottom-[120px] left-1/2 z-20 inline-flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#0F172A] shadow-md transition hover:bg-[#EAF4F2] hover:text-[#0D5C54]"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              )}

              {/* Bottom Docked Pill Composer (clean, matches expanded reading width) */}
              <div className="shrink-0 bg-gradient-to-t from-[#FAF9F6] via-[#FAF9F6] to-[#FAF9F6]/0 px-4 pb-2.5 pt-1.5 sm:px-6 sm:pb-3 lg:px-8">
                <div className="mx-auto w-full max-w-[960px] space-y-1.5 xl:max-w-[1140px] 2xl:max-w-[1260px]">
                  {renderComposer('bottom')}

                  <p className="hidden text-center text-[10.5px] text-[#57534E]/75 sm:block">
                    TravelAI can make mistakes. Always verify live fares and timings.
                  </p>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Mobile Slide-Over Chat History Drawer */}
      {historyDrawerMobile && (
        <div
          className="fixed inset-0 z-[70] flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Chat history"
        >
          <div
            className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
            onClick={() => setHistoryDrawerMobile(false)}
          />
          <aside className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-r border-[#E8E4DC] bg-[#F5F3EE] shadow-2xl">
            <ExpandedHistoryPanel
              threads={threads}
              activeId={activeThreadId}
              filterMode={historyFilter}
              onChangeFilter={setHistoryFilter}
              searchQuery={searchQuery}
              onSearch={setSearchQuery}
              searchInputRef={searchInputRef}
              onCollapse={() => setHistoryDrawerMobile(false)}
              onNew={handleNewChat}
              onSelect={handleSelectThread}
              onTogglePin={handleTogglePin}
              onDelete={handleDeleteThread}
              user={user}
              initials={initials}
            />
          </aside>
        </div>
      )}

      <MobileBottomNav />
    </div>
  );
}
