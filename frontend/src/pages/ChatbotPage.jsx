import { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Send,
  Sparkles,
  User,
  AlertCircle,
  MapPin,
  CalendarDays,
  RotateCcw,
  Copy,
  Check,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import StatusBanner from '../components/StatusBanner';
import ChatMarkdown from '../components/ChatMarkdown';
import aiClient from '../api/aiClient';
import { useAuth } from '../context/AuthContext';
import { readDraft, writeDraft, removeDraft } from '../hooks/usePersistedState';

const STARTER_PROMPTS = [
  '3-day Goa trip under ₹18,000',
  'Best time & places in Manali',
  'Must-try street food in Jaipur',
  'Smart packing list for a beach trip',
];

const FOLLOWUP_CHIPS = [
  'Make it more budget-friendly',
  'Add local food spots',
  'Best route & travel tips',
  'Safety tips for travelers',
];

export default function ChatbotPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const userId = user?.id;
  const autoSent = useRef(false);
  const bottomRef = useRef(null);

  const destParam = searchParams.get('dest') || '';
  const countryParam = searchParams.get('country') || '';
  const categoryParam = searchParams.get('category') || '';
  const autoParam = searchParams.get('auto') === '1';

  const briefPrompt = destParam
    ? `Give a clear, well-structured travel guide for ${destParam}${countryParam ? ', ' + countryParam : ''}${categoryParam ? ' (' + categoryParam + ')' : ''}: top highlights, best time to visit, must-try local food, and a quick budget table.`
    : '';

  const [aiStatus, setAiStatus] = useState(null);
  const [input, setInput] = useState(() =>
    autoParam ? '' : briefPrompt || readDraft('chat_input', userId, '')
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [messages, setMessages] = useState(() => readDraft('chat_messages', userId, []));

  useEffect(() => {
    writeDraft('chat_input', userId, input);
  }, [input, userId]);

  useEffect(() => {
    if (messages.length > 0) {
      writeDraft('chat_messages', userId, messages.slice(-40));
    }
  }, [messages, userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  const handleClearChat = () => {
    removeDraft('chat_messages', userId);
    removeDraft('chat_input', userId);
    setInput('');
    setMessages(
      aiStatus?.configured
        ? [
            {
              role: 'assistant',
              content:
                'Hi! I\'m **VoyageAI**, your travel assistant. Ask me about **itineraries**, **famous places**, **local food**, **budgets**, or **packing tips**.',
            },
          ]
        : []
    );
    setError('');
  };

  const handleCopy = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // Clipboard unavailable on non-HTTPS contexts
    }
  };

  const buildSafeHistory = (msgs) =>
    msgs
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content.trim().slice(0, 1800),
      }));

  const sendMessageText = async (text, currentHistory) => {
    const safeMessage = text.trim().slice(0, 1800);
    if (!safeMessage) return;
    setMessages((prev) => [...prev, { role: 'user', content: safeMessage }]);
    setError('');
    setSending(true);
    try {
      const { data } = await aiClient.post(
        '/api/ai/chat',
        {
          message: safeMessage,
          history: buildSafeHistory(currentHistory),
        },
        { timeout: 45000 }
      );
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    aiClient
      .get('/api/ai/status')
      .then(({ data }) => {
        setAiStatus(data);
        const welcome = data.configured
          ? 'Hi! I\'m **VoyageAI**, your travel assistant. Ask me about **itineraries**, **famous places**, **local food**, **budgets**, or **packing tips**.'
          : 'The travel assistant is not enabled yet. Once connected, you can chat freely about any destination.';
        setMessages((prev) => (prev.length > 0 ? prev : [{ role: 'assistant', content: welcome }]));

        if (data.configured && autoParam && briefPrompt && !autoSent.current) {
          autoSent.current = true;
          sendMessageText(briefPrompt, []);
        }
      })
      .catch(() => {
        setAiStatus(null);
        setMessages((prev) =>
          prev.length > 0
            ? prev
            : [
                {
                  role: 'assistant',
                  content: 'The travel assistant is temporarily unavailable. Please try again shortly.',
                },
              ]
        );
      });
  }, [autoParam, briefPrompt]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    const history = messages.filter((m) => m.role === 'user' || m.role === 'assistant');
    setInput('');
    await sendMessageText(trimmed, history);
  };

  const handleQuickPrompt = async (promptText) => {
    if (sending) return;
    const history = messages.filter((m) => m.role === 'user' || m.role === 'assistant');
    setInput('');
    await sendMessageText(promptText, history);
  };

  const configured = Boolean(aiStatus?.configured);
  const showStarters = messages.length <= 1 && !sending;

  return (
    <DashboardLayout
      title="Ask AI"
      subtitle="ChatGPT-style travel answers for routes, food, budgets, and daily plans"
      actions={
        messages.length > 1 && (
          <button type="button" onClick={handleClearChat} className="btn-secondary h-9 py-0">
            <RotateCcw className="h-4 w-4" /> New Chat
          </button>
        )
      }
    >
      {!configured && (
        <StatusBanner
          phase="Assistant Setup Needed"
          message="The travel assistant is not enabled yet. Once connected, you can chat freely about any destination."
        />
      )}

      {destParam && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-100 bg-white px-3.5 py-2.5 text-sm shadow-sm">
          <span className="flex items-center gap-2 font-medium text-navy-900">
            <MapPin className="h-4 w-4 shrink-0 text-teal-600" />
            <span>
              Guide for: <strong>{destParam}</strong>
              {countryParam && <span className="text-slate-500"> ({countryParam})</span>}
            </span>
          </span>
          <Link
            to={`/itinerary?dest=${encodeURIComponent(destParam)}&category=${encodeURIComponent(categoryParam)}&auto=1`}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-navy-50 px-2.5 py-1 text-xs font-semibold text-navy-800 hover:bg-navy-100"
          >
            <CalendarDays className="h-3.5 w-3.5" /> Plan Trip Here
          </Link>
        </div>
      )}

      {error && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="card flex h-[calc(100dvh-16rem)] min-h-[460px] max-h-[760px] flex-col overflow-hidden p-0">
        {/* Chat Stream */}
        <div className="flex-1 space-y-5 overflow-y-auto px-3.5 py-4 sm:px-6 sm:py-5">
          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            if (isUser) {
              return (
                <div key={idx} className="flex items-start justify-end gap-2.5">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-navy-900 px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm sm:max-w-[75%]">
                    {msg.content}
                  </div>
                  <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-900 text-white sm:flex">
                    <User className="h-4 w-4" />
                  </span>
                </div>
              );
            }
            return (
              <div key={idx} className="flex items-start gap-2.5 sm:gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-navy-900 text-white shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="rounded-2xl rounded-tl-sm border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 sm:px-4 sm:py-3">
                    <ChatMarkdown content={msg.content} />
                  </div>
                  {idx > 0 && (
                    <div className="flex items-center gap-2 pl-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.content, idx)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-400 transition hover:bg-slate-100 hover:text-navy-900"
                      >
                        {copiedIdx === idx ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="text-emerald-600">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {showStarters && configured && (
            <div className="grid gap-2 pt-2 sm:grid-cols-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleQuickPrompt(prompt)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs font-semibold text-navy-900 shadow-sm transition hover:border-teal-300 hover:bg-teal-50/50 active:scale-[0.98]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {sending && (
            <div className="flex items-start gap-2.5 sm:gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-navy-900 text-white shadow-sm">
                <Sparkles className="h-4 w-4 animate-pulse" />
              </span>
              <div className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
                <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500 [animation-delay:-0.2s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500 [animation-delay:-0.1s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500" />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Follow-up Suggestion Chips */}
        {messages.length > 1 && configured && (
          <div className="flex flex-nowrap gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50/60 px-3 py-2 no-scrollbar sm:px-4">
            {FOLLOWUP_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => handleQuickPrompt(chip)}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-teal-300 hover:text-navy-900 active:scale-95 disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleSend} className="border-t border-slate-100 bg-white p-2.5 sm:p-3.5">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 pl-3.5 pr-1.5 py-1.5 focus-within:border-navy-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-navy-100">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message VoyageAI..."
              className="min-w-0 flex-1 bg-transparent text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm transition hover:bg-navy-800 active:scale-95 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
