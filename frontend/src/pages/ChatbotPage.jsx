import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Send,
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
  History,
  Trash2,
  Search,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Compass,
  Wallet,
  Utensils,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import MobileBottomNav from '../components/MobileBottomNav';
import StatusBanner from '../components/StatusBanner';
import ChatMarkdown from '../components/ChatMarkdown';
import ChatContextCard from '../components/ChatContextCard';
import aiClient from '../api/aiClient';
import { useAuth } from '../context/AuthContext';
import {
  createThread,
  deleteThread,
  deriveThreadTitle,
  groupThreadsByDate,
  loadThreads,
  upsertThread,
} from '../utils/chatHistory';

const STARTER_CARDS = [
  {
    icon: Compass,
    title: '5-day Kyoto itinerary',
    prompt: '5-day Kyoto guide with realistic INR budget, temples, and hotels',
  },
  {
    icon: LocateFixed,
    title: 'Best places near me',
    prompt: 'Best places to visit near me right now with weather and directions',
  },
  {
    icon: Wallet,
    title: 'Goa under ₹25,000',
    prompt: '3-day Goa trip for 2 friends under ₹25,000 with stays and beaches',
  },
  {
    icon: Utensils,
    title: 'Jaipur food & heritage',
    prompt: 'Best heritage sights, local food, weather & hotels in Jaipur for 3 days',
  },
];

const DEFAULT_FOLLOWUPS = [
  'Make it more budget-friendly',
  'Add local food spots',
  'Best route & travel tips',
  'Safety tips for travelers',
];

function HistoryList({
  threads,
  activeId,
  searchQuery,
  onSearch,
  onNew,
  onSelect,
  onDelete,
}) {
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        t.messages?.some((m) => m.content?.toLowerCase().includes(q))
    );
  }, [threads, searchQuery]);

  const groups = useMemo(() => groupThreadsByDate(filtered), [filtered]);

  return (
    <div className="flex h-full flex-col">
      <div className="p-4">
        <button
          type="button"
          onClick={onNew}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#0D5C54] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#09423C] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" /> New Chat
        </button>

        {threads.length > 2 && (
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#57534E]/60" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Search chats..."
              className="h-10 w-full rounded-full border border-[#E8E4DC] bg-[#FAF9F6] pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-[#57534E]/60 focus:border-[#0D5C54] focus:bg-white focus:outline-none"
            />
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4 no-scrollbar">
        {filtered.length === 0 ? (
          <div className="px-3 py-12 text-center">
            <MessageSquare className="mx-auto h-7 w-7 text-[#57534E]/40" />
            <p className="mt-2.5 text-sm font-medium text-[#57534E]">
              {searchQuery ? 'No matching chats' : 'Your chat history appears here'}
            </p>
          </div>
        ) : (
          Object.entries(groups).map(([label, list]) => {
            if (!list.length) return null;
            return (
              <div key={label} className="mb-4">
                <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#57534E]/75">
                  {label}
                </p>
                <ul className="space-y-1">
                  {list.map((t) => {
                    const active = t.id === activeId;
                    return (
                      <li key={t.id} className="group flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSelect(t)}
                          className={`flex min-h-[42px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13.5px] transition ${
                            active
                              ? 'bg-[#EAF4F2] font-semibold text-[#0D5C54]'
                              : 'font-medium text-[#0F172A] hover:bg-[#FAF9F6]'
                          }`}
                        >
                          <MessageSquare
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-[#0D5C54]' : 'text-[#57534E]/60'
                            }`}
                          />
                          <span className="truncate">{t.title}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(t.id)}
                          aria-label={`Delete ${t.title}`}
                          title="Delete chat"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#57534E]/60 opacity-100 transition hover:bg-rose-50 hover:text-rose-600 lg:opacity-0 lg:group-hover:opacity-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function ChatbotPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const userId = user?.id;
  const autoSent = useRef(false);
  const bottomRef = useRef(null);
  const recogRef = useRef(null);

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

  const [historyOpenDesktop, setHistoryOpenDesktop] = useState(true);
  const [historyDrawerMobile, setHistoryDrawerMobile] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  // Reload user-scoped history unconditionally when account changes (prevents cross-account leak)
  useEffect(() => {
    const loaded = loadThreads(userId);
    setThreads(loaded);
    setError('');
    setInput('');
    if (!autoParam && loaded.length > 0) {
      setActiveThreadId(loaded[0].id);
      setMessages(loaded[0].messages || []);
    } else if (!autoParam) {
      setActiveThreadId(null);
      setMessages([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      try {
        recogRef.current?.stop();
      } catch {}
    };
  }, []);

  const persistMessages = (threadId, title, nextMsgs) => {
    const targetId = threadId || createThread(title).id;
    const saved = upsertThread(userId, {
      id: targetId,
      title: title || deriveThreadTitle(nextMsgs.find((m) => m.role === 'user')?.content),
      messages: nextMsgs,
    });
    setThreads(saved);
    setActiveThreadId(targetId);
    return targetId;
  };

  const handleNewChat = () => {
    setActiveThreadId(null);
    setMessages([]);
    setInput('');
    setError('');
    setHistoryDrawerMobile(false);
  };

  const handleSelectThread = (thread) => {
    setActiveThreadId(thread.id);
    setMessages(thread.messages || []);
    setError('');
    setHistoryDrawerMobile(false);
  };

  const handleDeleteThread = (threadId) => {
    const next = deleteThread(userId, threadId);
    setThreads(next);
    if (activeThreadId === threadId) {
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
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, 1800),
      }));

  const sendMessageText = async (text, currentHistory, gpsOverride = null) => {
    const safeMessage = text.trim().slice(0, 1800);
    if (!safeMessage) return;
    const activeGps = gpsOverride || gps;
    const isFresh = currentHistory.length === 0;
    const threadTitle = isFresh
      ? deriveThreadTitle(safeMessage)
      : threads.find((t) => t.id === activeThreadId)?.title || deriveThreadTitle(safeMessage);

    const withUser = [...currentHistory, { role: 'user', content: safeMessage }];
    setMessages(withUser);
    const currentId = persistMessages(isFresh ? null : activeThreadId, threadTitle, withUser);

    setError('');
    setSending(true);
    try {
      const payload = {
        message: safeMessage,
        history: buildSafeHistory(currentHistory),
      };
      if (activeGps) {
        payload.latitude = activeGps.lat;
        payload.longitude = activeGps.lon;
      }
      if (destParam && isFresh) {
        payload.destination_hint = destParam.slice(0, 120);
      }
      const { data } = await aiClient.post('/api/ai/chat', payload, { timeout: 60000 });
      const withReply = [
        ...withUser,
        { role: 'assistant', content: data.reply, context: data.context || null },
      ];
      setMessages(withReply);
      persistMessages(currentId, threadTitle, withReply);
    } catch (err) {
      setError(err.message || 'Assistant could not respond right now. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const handleLocate = (autoAsk = false) => {
    setError('');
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
            [],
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
    if (!speechSupported) return;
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
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    await sendMessageText(trimmed, messages);
  };

  const handleQuickPrompt = async (promptText) => {
    if (sending) return;
    if (promptText.toLowerCase().includes('near me') && !gps) {
      handleLocate(true);
      return;
    }
    setInput('');
    await sendMessageText(promptText, messages);
  };

  const configured = aiStatus === null ? true : Boolean(aiStatus.configured);
  const activeThreadTitle =
    threads.find((t) => t.id === activeThreadId)?.title ||
    (destParam ? `Guide for ${destParam}` : 'New conversation');
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const followupChips = lastAssistant?.context?.suggested_followups || DEFAULT_FOLLOWUPS;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#FAF9F6] text-[#0F172A]">
      <Navbar />

      {/* Full-viewport spacious Ask AI workspace (no narrow box or footer stealing space) */}
      <div className="flex min-h-0 flex-1 overflow-hidden pb-[calc(78px+env(safe-area-inset-bottom))] lg:pb-0">
        {/* Desktop Collapsible Chat History Rail */}
        {historyOpenDesktop && (
          <aside className="hidden w-[300px] shrink-0 flex-col border-r border-[#E8E4DC] bg-white lg:flex xl:w-[320px]">
            <HistoryList
              threads={threads}
              activeId={activeThreadId}
              searchQuery={searchQuery}
              onSearch={setSearchQuery}
              onNew={handleNewChat}
              onSelect={handleSelectThread}
              onDelete={handleDeleteThread}
            />
          </aside>
        )}

        {/* Main Modern Chat Column */}
        <section className="flex min-w-0 flex-1 flex-col bg-[#FAF9F6]">
          {/* Sleek Chat Header */}
          <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E8E4DC] bg-white/90 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setHistoryOpenDesktop((v) => !v)}
                title={historyOpenDesktop ? 'Hide history' : 'Show history'}
                aria-label={historyOpenDesktop ? 'Hide chat history' : 'Show chat history'}
                className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E8E4DC] text-[#57534E] transition hover:text-[#0F172A] lg:inline-flex"
              >
                {historyOpenDesktop ? (
                  <PanelLeftClose className="h-[18px] w-[18px]" />
                ) : (
                  <PanelLeftOpen className="h-[18px] w-[18px]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setHistoryDrawerMobile(true)}
                aria-label="Open chat history"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3.5 text-xs font-semibold text-[#0F172A] active:scale-95 lg:hidden"
              >
                <History className="h-4 w-4 text-[#0D5C54]" />
                <span>History</span>
                {threads.length > 0 && (
                  <span className="rounded-full bg-[#EAF4F2] px-1.5 py-0.5 text-[10px] font-bold text-[#0D5C54]">
                    {threads.length}
                  </span>
                )}
              </button>

              <h1 className="truncate text-[15px] font-bold text-[#0F172A] sm:text-base">
                {activeThreadTitle}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {destParam && (
                <Link
                  to={`/itinerary?dest=${encodeURIComponent(destParam)}&category=${encodeURIComponent(categoryParam)}&auto=1`}
                  aria-label={`Plan ${destParam}`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#EAF4F2] px-3 text-xs font-semibold text-[#0D5C54] hover:bg-[#D2E7E3] sm:px-4"
                >
                  <CalendarDays className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">Plan {destParam}</span>
                </Link>
              )}
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="Start new chat"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-white px-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:text-[#0D5C54] active:scale-95 sm:px-4 sm:text-[13px]"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            </div>
          </div>

          {!configured && (
            <div className="mx-auto mt-3 w-full max-w-5xl px-4 sm:px-6 lg:px-8">
              <StatusBanner
                phase="Assistant Setup Needed"
                message="The travel assistant is not enabled yet. Once connected, you can chat freely about any destination."
              />
            </div>
          )}

          {error && (
            <div className="mx-auto mt-3 w-full max-w-5xl px-4 sm:px-6 lg:px-8">
              <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            </div>
          )}

          {/* Expansive Conversation Canvas */}
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 lg:py-8">
            <div className="mx-auto max-w-4xl space-y-7 xl:max-w-5xl">
              {messages.length === 0 && !sending ? (
                <div className="flex flex-col items-center justify-center py-8 text-center sm:py-16">
                  <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#0D5C54] text-white shadow-editorial">
                    <Sparkles className="h-8 w-8" />
                  </span>
                  <h2 className="mt-6 font-editorial text-5xl font-normal leading-tight tracking-normal text-[#0F172A] sm:text-6xl xl:text-7xl">
                    Where would you like to{' '}
                    <span className="italic text-[#0D5C54]">go?</span>
                  </h2>
                  <p className="mt-3 max-w-xl text-base leading-relaxed text-[#57534E] sm:text-lg">
                    Ask about any city, budget, local food, or tap the GPS icon for places near you—backed
                    by live weather, real hotels, photos, and Wikipedia.
                  </p>

                  <div className="mt-10 grid w-full max-w-3xl gap-3.5 sm:grid-cols-2">
                    {STARTER_CARDS.map(({ icon: Icon, title, prompt }) => (
                      <button
                        key={title}
                        type="button"
                        onClick={() => handleQuickPrompt(prompt)}
                        className="group flex items-start gap-3.5 rounded-3xl border border-[#E8E4DC] bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2]/40 hover:shadow-card active:scale-[0.98]"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EAF4F2] text-[#0D5C54]">
                          <Icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#0F172A] sm:text-[15px]">{title}</p>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#57534E] sm:text-[13px]">
                            {prompt}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={idx} className="flex justify-end">
                        <div className="max-w-[85%] rounded-3xl rounded-br-md bg-[#0D5C54] px-5 py-3 text-[15px] leading-relaxed text-white shadow-sm sm:max-w-[74%]">
                          {msg.content}
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={idx} className="flex items-start gap-3.5">
                      <span className="mt-0.5 hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm sm:flex">
                        <Sparkles className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="rounded-3xl rounded-tl-md border border-[#E8E4DC] bg-white px-5 py-4 text-[15px] shadow-sm sm:px-6 sm:py-5">
                          <ChatMarkdown content={msg.content} />
                        </div>

                        {msg.context && <ChatContextCard context={msg.context} />}

                        <div className="flex items-center gap-2 pl-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.content, idx)}
                            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[#57534E] transition hover:bg-white hover:text-[#0F172A]"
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
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex items-start gap-3.5">
                  <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm sm:flex">
                    <Sparkles className="h-5 w-5 animate-pulse" />
                  </span>
                  <div className="inline-flex items-center gap-2.5 rounded-full border border-[#E8E4DC] bg-white px-5 py-3 text-sm font-medium text-[#57534E] shadow-sm">
                    <Loader2 className="h-4 w-4 animate-spin text-[#0D5C54]" />
                    Checking live weather, places &amp; budgets...
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          </div>

          {/* Spacious Floating Composer Dock */}
          <div className="shrink-0 border-t border-[#E8E4DC]/80 bg-white/95 px-4 pb-4 pt-3 backdrop-blur-sm sm:px-8 sm:pb-5">
            <div className="mx-auto max-w-4xl space-y-2.5 xl:max-w-5xl">
              {messages.length > 0 && (
                <div className="flex flex-nowrap gap-2 overflow-x-auto pb-0.5 no-scrollbar">
                  {followupChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={sending}
                      onClick={() => handleQuickPrompt(chip)}
                      className="shrink-0 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-4 py-2 text-xs font-medium text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54] active:scale-95 disabled:opacity-50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {gps && (
                <div className="flex items-center gap-1.5 px-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF4F2] px-3 py-1 text-xs font-semibold text-[#0D5C54]">
                    <MapPin className="h-3.5 w-3.5" /> Live GPS attached
                    <button
                      type="button"
                      onClick={() => setGps(null)}
                      aria-label="Remove location"
                      className="ml-0.5 rounded-full hover:bg-[#D2E7E3]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </div>
              )}

              <form
                onSubmit={handleSend}
                className="flex min-h-[58px] items-center gap-2 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-2 pl-2.5 shadow-sm transition focus-within:border-[#0D5C54] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#EAF4F2]"
              >
                <button
                  type="button"
                  onClick={() => handleLocate(false)}
                  disabled={locating}
                  title="Attach my current location"
                  aria-label="Attach my current location"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                    gps
                      ? 'bg-[#EAF4F2] text-[#0D5C54]'
                      : 'text-[#57534E] hover:bg-white hover:text-[#0D5C54]'
                  }`}
                >
                  {locating ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <LocateFixed className="h-5 w-5" />
                  )}
                </button>

                {speechSupported && (
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    title={listening ? 'Stop listening' : 'Voice input'}
                    aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                      listening
                        ? 'bg-rose-100 text-rose-600'
                        : 'text-[#57534E] hover:bg-white hover:text-[#0D5C54]'
                    }`}
                  >
                    {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  </button>
                )}

                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask VoyageAI anything about your trip..."
                  className="min-w-0 flex-1 bg-transparent px-2 text-base text-[#0F172A] placeholder:text-[#57534E]/60 focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Send message"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm transition hover:bg-[#09423C] active:scale-95 disabled:opacity-40"
                >
                  <Send className="h-5 w-5" />
                </button>
              </form>
            </div>
          </div>
        </section>
      </div>

      {/* Mobile Slide-Over Chat History Drawer */}
      {historyDrawerMobile && (
        <div className="fixed inset-0 z-[70] flex lg:hidden" role="dialog" aria-modal="true" aria-label="Chat history">
          <div
            className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
            onClick={() => setHistoryDrawerMobile(false)}
          />
          <aside className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col border-r border-[#E8E4DC] bg-white shadow-2xl">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#E8E4DC] px-4">
              <span className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <History className="h-4 w-4 text-[#0D5C54]" /> Chat History
              </span>
              <button
                type="button"
                onClick={() => setHistoryDrawerMobile(false)}
                aria-label="Close chat history"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4DC] text-[#57534E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <HistoryList
                threads={threads}
                activeId={activeThreadId}
                searchQuery={searchQuery}
                onSearch={setSearchQuery}
                onNew={handleNewChat}
                onSelect={handleSelectThread}
                onDelete={handleDeleteThread}
              />
            </div>
          </aside>
        </div>
      )}

      <MobileBottomNav />
    </div>
  );
}
