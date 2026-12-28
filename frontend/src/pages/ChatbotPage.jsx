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
  LocateFixed,
  Mic,
  MicOff,
  Loader2,
  X,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import StatusBanner from '../components/StatusBanner';
import ChatMarkdown from '../components/ChatMarkdown';
import ChatContextCard from '../components/ChatContextCard';
import aiClient from '../api/aiClient';
import { useAuth } from '../context/AuthContext';
import { readDraft, writeDraft, removeDraft } from '../hooks/usePersistedState';

const STARTER_PROMPTS = [
  '3-day Goa trip under ₹20,000',
  'Best places to visit near me right now',
  '5-day Kyoto guide with realistic budget',
  'Best time, food & hotels in Jaipur',
];

const DEFAULT_FOLLOWUPS = [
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
  const [input, setInput] = useState(() =>
    autoParam ? '' : briefPrompt || readDraft('chat_input', userId, '')
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [messages, setMessages] = useState(() => readDraft('chat_messages', userId, []));
  const [gps, setGps] = useState(null);
  const [locating, setLocating] = useState(false);
  const [listening, setListening] = useState(false);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    writeDraft('chat_input', userId, input);
  }, [input, userId]);

  useEffect(() => {
    if (messages.length > 0) {
      writeDraft('chat_messages', userId, messages.slice(-30));
    }
  }, [messages, userId]);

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
                "Hi! I'm **VoyageAI** with live weather, real landmarks, real hotels, photos, Wikipedia links, and realistic INR budgets. Ask me about any city—or tap the **GPS icon** for places near you!",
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
    setMessages((prev) => [...prev, { role: 'user', content: safeMessage }]);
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
      if (destParam && currentHistory.length === 0) {
        payload.destination_hint = destParam;
      }
      const { data } = await aiClient.post('/api/ai/chat', payload, { timeout: 60000 });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.reply, context: data.context || null },
      ]);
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
          sendMessageText('Best places to visit near me right now with weather and directions', messages, nextGps);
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
    aiClient
      .get('/api/ai/status')
      .then(({ data }) => {
        setAiStatus(data);
        const welcome = data.configured
          ? "Hi! I'm **VoyageAI** with live weather, real landmarks, real hotels, photos, Wikipedia links, and realistic INR budgets. Ask me about any city—or tap the **GPS icon** for places near you!"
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (promptText.toLowerCase().includes('near me') && !gps) {
      handleLocate(true);
      return;
    }
    const history = messages.filter((m) => m.role === 'user' || m.role === 'assistant');
    setInput('');
    await sendMessageText(promptText, history);
  };

  const configured = Boolean(aiStatus?.configured);
  const showStarters = messages.length <= 1 && !sending;
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const followupChips = lastAssistant?.context?.suggested_followups || DEFAULT_FOLLOWUPS;

  return (
    <DashboardLayout
      title="Ask AI"
      subtitle="Live weather, real places, hotels, Wikipedia facts, photos, and realistic INR budgets in every reply."
      actions={
        messages.length > 1 && (
          <button type="button" onClick={handleClearChat} className="btn-secondary h-9 py-0 text-xs">
            <RotateCcw className="h-3.5 w-3.5" /> New Chat
          </button>
        )
      }
    >
      {!configured && aiStatus !== null && (
        <StatusBanner
          phase="Assistant Setup Needed"
          message="The travel assistant is not enabled yet. Once connected, you can chat freely about any destination."
        />
      )}

      {destParam && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8E4DC] bg-white px-4 py-2.5 text-sm shadow-sm">
          <span className="flex items-center gap-2 font-medium text-[#0F172A]">
            <MapPin className="h-4 w-4 shrink-0 text-[#0D5C54]" />
            <span>
              Guide for: <strong>{destParam}</strong>
              {countryParam && <span className="text-[#57534E]"> ({countryParam})</span>}
            </span>
          </span>
          <Link
            to={`/itinerary?dest=${encodeURIComponent(destParam)}&category=${encodeURIComponent(categoryParam)}&auto=1`}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[#EAF4F2] px-3 text-xs font-semibold text-[#0D5C54] hover:bg-[#D2E7E3]"
          >
            <CalendarDays className="h-3.5 w-3.5" /> Plan Trip Here
          </Link>
        </div>
      )}

      {error && (
        <div className="mb-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="card flex h-[calc(100dvh-16rem)] min-h-[460px] max-h-[780px] flex-col overflow-hidden p-0">
        {/* Chat Stream */}
        <div className="flex-1 space-y-5 overflow-y-auto px-3.5 py-4 sm:px-6 sm:py-5">
          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            if (isUser) {
              return (
                <div key={idx} className="flex items-start justify-end gap-2.5">
                  <div className="max-w-[86%] rounded-2xl rounded-tr-sm bg-[#0D5C54] px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm sm:max-w-[75%]">
                    {msg.content}
                  </div>
                  <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-white sm:flex">
                    <User className="h-4 w-4" />
                  </span>
                </div>
              );
            }
            return (
              <div key={idx} className="flex items-start gap-2.5 sm:gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="rounded-2xl rounded-tl-sm border border-[#E8E4DC] bg-[#FAF9F6] px-3.5 py-2.5 sm:px-4 sm:py-3">
                    <ChatMarkdown content={msg.content} />
                  </div>

                  {msg.context && <ChatContextCard context={msg.context} />}

                  {idx > 0 && (
                    <div className="flex items-center gap-2 pl-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.content, idx)}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-[#57534E] transition hover:bg-[#FAF9F6] hover:text-[#0F172A]"
                      >
                        {copiedIdx === idx ? (
                          <>
                            <Check className="h-3 w-3 text-[#0D5C54]" />
                            <span className="text-[#0D5C54]">Copied</span>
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
                  className="rounded-2xl border border-[#E8E4DC] bg-white px-4 py-3 text-left text-xs font-semibold text-[#0F172A] shadow-sm transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2]/60 active:scale-[0.98]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {sending && (
            <div className="flex items-start gap-2.5 sm:gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm">
                <Sparkles className="h-4 w-4 animate-pulse" />
              </span>
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E8E4DC] bg-[#FAF9F6] px-4 py-3 text-xs font-medium text-[#57534E]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D5C54]" />
                Gathering live weather, places, prices &amp; crafting reply...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Dynamic Contextual Follow-up Chips */}
        {messages.length > 1 && configured && (
          <div className="flex flex-nowrap gap-1.5 overflow-x-auto border-t border-[#E8E4DC]/70 bg-[#FAF9F6] px-3 py-2 no-scrollbar sm:px-4">
            {followupChips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => handleQuickPrompt(chip)}
                className="shrink-0 rounded-full border border-[#E8E4DC] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#0F172A] transition hover:border-[#0D5C54]/40 hover:bg-[#EAF4F2] hover:text-[#0D5C54] active:scale-95 disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {/* Composer with GPS + optional Voice + Send */}
        <form onSubmit={handleSend} className="border-t border-[#E8E4DC] bg-white p-2.5 sm:p-3.5">
          {gps && (
            <div className="mb-2 flex items-center gap-1.5 px-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF4F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#0D5C54]">
                <LocateFixed className="h-3 w-3" /> Using your live GPS location
                <button
                  type="button"
                  onClick={() => setGps(null)}
                  aria-label="Remove location"
                  className="ml-0.5 rounded-full hover:bg-[#D2E7E3]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-1.5 pl-2.5 focus-within:border-[#0D5C54] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#EAF4F2]">
            <button
              type="button"
              onClick={() => handleLocate(false)}
              disabled={locating}
              title="Attach my current location"
              aria-label="Attach my current location"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                gps
                  ? 'bg-[#EAF4F2] text-[#0D5C54]'
                  : 'text-[#57534E] hover:bg-white hover:text-[#0D5C54]'
              }`}
            >
              {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
            </button>

            {speechSupported && (
              <button
                type="button"
                onClick={handleToggleVoice}
                title={listening ? 'Stop listening' : 'Voice input'}
                aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                  listening
                    ? 'bg-rose-100 text-rose-600'
                    : 'text-[#57534E] hover:bg-white hover:text-[#0D5C54]'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about any city, budget, food, or near me..."
              className="min-w-0 flex-1 bg-transparent px-1.5 text-sm text-[#0F172A] placeholder:text-[#57534E]/60 focus:outline-none"
            />

            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-sm transition hover:bg-[#09423C] active:scale-95 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
