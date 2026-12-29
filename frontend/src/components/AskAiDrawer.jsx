import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  Send,
  Sparkles,
  RotateCcw,
  Copy,
  Check,
  AlertCircle,
  ArrowUpRight,
  Loader2,
  LocateFixed,
  History,
  Trash2,
  MessageSquare,
} from 'lucide-react';
import ChatMarkdown from './ChatMarkdown';
import ChatContextCard from './ChatContextCard';
import aiClient from '../api/aiClient';
import { useAuth } from '../context/AuthContext';
import {
  createThread,
  deleteThread,
  deriveThreadTitle,
  loadThreads,
  upsertThread,
} from '../utils/chatHistory';

const DEFAULT_CHIPS = [
  'Best 5-day Kyoto plan under ₹90,000',
  'Places to visit near me right now',
  'Top heritage stops in Agra',
  'Monsoon getaways across India',
];

export default function AskAiDrawer({
  open,
  onClose,
  initialPrompt = '',
  contextDestination = null,
}) {
  const { user } = useAuth();
  const userId = user?.id;
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      isGreeting: true,
      content:
        "Hello! I'm **TravelAI** with live weather, verified landmarks, real hotels, Wikipedia facts, and realistic INR budgets. Ask about any city or tap the GPS icon for places near you.",
    },
  ]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [threads, setThreads] = useState(() => loadThreads(userId));
  const [showHistory, setShowHistory] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [gps, setGps] = useState(null);
  const [locating, setLocating] = useState(false);
  const lastPromptSent = useRef('');
  const reqIdRef = useRef(0);
  const bottomRef = useRef(null);

  useEffect(() => {
    setThreads(loadThreads(userId));
    setActiveThreadId(null);
  }, [userId]);

  const sendMessage = async (text, gpsOverride = null, forceFresh = false) => {
    const clean = String(text || '').trim().slice(0, 1800);
    if (!clean) return;
    if (!forceFresh && sending) return;
    const reqId = ++reqIdRef.current;
    setError('');
    setInput('');
    const activeGps = gpsOverride || gps;
    const baseMsgs = forceFresh ? [] : messages;
    const historySnapshot = baseMsgs
      .filter((m) => !m.isGreeting && (m.role === 'user' || m.role === 'assistant') && m.content?.trim())
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 1800) }));

    const nextWithUser = [...baseMsgs, { role: 'user', content: clean }];
    setMessages(nextWithUser);
    setSending(true);
    try {
      const payload = { message: clean, history: historySnapshot };
      if (activeGps) {
        payload.latitude = activeGps.lat;
        payload.longitude = activeGps.lon;
      }
      if (contextDestination?.name) {
        payload.destination_hint = String(contextDestination.name).slice(0, 120);
      }
      const { data } = await aiClient.post('/api/ai/chat', payload, { timeout: 60000 });
      if (reqIdRef.current !== reqId) return;
      const finalMsgs = [
        ...nextWithUser,
        { role: 'assistant', content: data.reply, context: data.context || null },
      ];
      setMessages(finalMsgs);
      const firstUser = finalMsgs.find((m) => m.role === 'user')?.content;
      const tid = !forceFresh && activeThreadId ? activeThreadId : createThread(deriveThreadTitle(firstUser)).id;
      const saved = upsertThread(userId, {
        id: tid,
        title: deriveThreadTitle(firstUser),
        messages: finalMsgs.filter((m) => !m.isGreeting),
      });
      setThreads(saved);
      setActiveThreadId(tid);
    } catch (err) {
      if (reqIdRef.current === reqId) {
        setError(err.message || 'Assistant is temporarily unavailable. Please try again.');
      }
    } finally {
      if (reqIdRef.current === reqId) setSending(false);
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
          sendMessage('Best places to visit near me right now with weather and directions', nextGps, true);
        }
      },
      () => {
        setLocating(false);
        setError('Allow location permission in your browser to use Near Me.');
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  };

  // Auto-send when opened from a specific card's Ask AI button or Planner modal
  useEffect(() => {
    if (!open) {
      lastPromptSent.current = '';
      return;
    }
    if (initialPrompt && initialPrompt !== lastPromptSent.current) {
      lastPromptSent.current = initialPrompt;
      sendMessage(initialPrompt, null, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const chips =
    lastAssistant?.context?.suggested_followups ||
    (contextDestination?.name
      ? [
          `Best time to visit ${contextDestination.name}`,
          `Must-try food in ${contextDestination.name}`,
          `3-day budget tips for ${contextDestination.name}`,
          `Hotels & stays in ${contextDestination.name}`,
        ]
      : DEFAULT_CHIPS);

  const handleReset = () => {
    reqIdRef.current += 1;
    lastPromptSent.current = '';
    setSending(false);
    setActiveThreadId(null);
    setShowHistory(false);
    setError('');
    setMessages([
      {
        role: 'assistant',
        isGreeting: true,
        content: 'Started a fresh thread. Where are you thinking of going next?',
      },
    ]);
  };

  const handleCopy = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1600);
    } catch {}
  };

  const handleChip = (chip) => {
    if (chip.toLowerCase().includes('near me') && !gps) {
      handleLocate(true);
      return;
    }
    sendMessage(chip);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Ask TravelAI"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#E8E4DC] bg-[#FAF9F6] shadow-2xl">
        {/* Header */}
        <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-[#E8E4DC] bg-white px-6">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EAF4F2] text-[#0D5C54]">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-editorial text-[26px] font-normal leading-none tracking-normal text-[#0F172A]">
                Ask TravelAI
              </h2>
              <p className="mt-1 text-xs font-medium text-[#57534E]">
                {contextDestination?.name
                  ? `Focused on ${contextDestination.name}`
                  : 'Live Weather · Real Places · Budgets'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setThreads(loadThreads(userId));
                setShowHistory((v) => !v);
              }}
              title="Chat history"
              aria-label="Toggle chat history"
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
                showHistory
                  ? 'border-[#0D5C54] bg-[#EAF4F2] text-[#0D5C54]'
                  : 'border-[#E8E4DC] bg-white text-[#57534E] hover:text-[#0D5C54]'
              }`}
            >
              <History className="h-4 w-4" />
            </button>
            <Link
              to="/chatbot"
              onClick={onClose}
              title="Open full chat page"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] transition hover:text-[#0D5C54]"
            >
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={handleReset}
              title="Clear chat"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#57534E] transition hover:text-[#0F172A]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Ask AI drawer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E4DC] bg-white text-[#0F172A] transition hover:bg-[#FAF9F6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Messages OR Saved History Panel */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
          {showHistory ? (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#57534E]">
                Saved Conversations ({threads.length})
              </p>
              {threads.length === 0 ? (
                <p className="rounded-2xl border border-[#E8E4DC] bg-white p-6 text-center text-xs text-[#57534E]">
                  No past chats yet. Ask a question to save your first thread automatically.
                </p>
              ) : (
                threads.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-2 rounded-2xl border border-[#E8E4DC] bg-white p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveThreadId(t.id);
                        setMessages(t.messages || []);
                        setShowHistory(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-semibold text-[#0F172A] hover:text-[#0D5C54]"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#0D5C54]" />
                      <span className="truncate">{t.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = deleteThread(userId, t.id);
                        setThreads(next);
                        if (activeThreadId === t.id) setActiveThreadId(null);
                      }}
                      aria-label={`Delete ${t.title}`}
                      className="rounded-full p-1.5 text-[#57534E] hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
            messages.map((msg, idx) =>
            msg.role === 'user' ? (
              <div key={idx} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0D5C54] px-5 py-3 text-[15px] leading-relaxed text-white shadow-sm">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div key={idx} className="flex justify-start">
                <div className="w-full max-w-[96%] space-y-1.5">
                  <div className="rounded-2xl rounded-tl-sm border border-[#E8E4DC] bg-white px-5 py-4 text-[15px] shadow-sm">
                    <ChatMarkdown content={msg.content} />
                  </div>
                  {msg.context && <ChatContextCard context={msg.context} onNavigate={onClose} />}
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.content, idx)}
                      className="inline-flex items-center gap-1 pl-1 text-[11px] font-medium text-[#57534E] transition hover:text-[#0D5C54]"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="h-3 w-3 text-[#0D5C54]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Copy
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E8E4DC] bg-white px-4 py-3 text-xs font-medium text-[#57534E]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D5C54]" />
                Gathering live data &amp; crafting reply...
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Quick prompt chips + Input */}
        <div className="shrink-0 border-t border-[#E8E4DC] bg-white px-4 pb-5 pt-3 pb-safe sm:px-5">
          <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => handleChip(chip)}
                className="shrink-0 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] px-3 py-1.5 text-[11.5px] font-medium text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54] disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex min-h-[54px] items-center gap-2 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-1.5 pl-2 focus-within:border-[#0D5C54] focus-within:ring-2 focus-within:ring-[#EAF4F2]"
          >
            <button
              type="button"
              onClick={() => handleLocate(false)}
              disabled={locating}
              aria-label="Use my location"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${
                gps ? 'bg-[#EAF4F2] text-[#0D5C54]' : 'text-[#57534E] hover:text-[#0D5C54]'
              }`}
            >
              {locating ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <LocateFixed className="h-[18px] w-[18px]" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about destinations, food, costs..."
              className="min-w-0 flex-1 bg-transparent px-1.5 text-[15px] text-[#0F172A] placeholder-[#57534E]/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white transition hover:bg-[#09423C] disabled:opacity-40"
            >
              <Send className="h-[18px] w-[18px]" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
