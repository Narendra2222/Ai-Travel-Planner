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
} from 'lucide-react';
import ChatMarkdown from './ChatMarkdown';
import aiClient from '../api/aiClient';

const DEFAULT_CHIPS = [
  'Best 5-day Kyoto plan under ₹80,000',
  'Top heritage stops in Agra',
  'Monsoon getaways across India',
  'Packing essentials for Europe',
];

export default function AskAiDrawer({
  open,
  onClose,
  initialPrompt = '',
  contextDestination = null,
}) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        "Hello! I'm **VoyageAI**. Ask me for day-by-day plans, local dishes, best travel months, or realistic rupee budgets.",
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const lastPromptSent = useRef('');
  const bottomRef = useRef(null);

  const sendMessage = async (text) => {
    const clean = String(text || '').trim().slice(0, 1800);
    if (!clean || sending) return;
    setError('');
    setInput('');
    const historySnapshot = messages
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content?.trim())
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 1800) }));

    setMessages((prev) => [...prev, { role: 'user', content: clean }]);
    setSending(true);
    try {
      const { data } = await aiClient.post(
        '/api/ai/chat',
        { message: clean, history: historySnapshot },
        { timeout: 45000 }
      );
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err) {
      setError(err.message || 'Assistant is temporarily unavailable. Please try again.');
    } finally {
      setSending(false);
    }
  };

  // Auto-send when opened from a specific card's Ask AI button or Planner modal
  useEffect(() => {
    if (!open) return;
    if (initialPrompt && initialPrompt !== lastPromptSent.current) {
      lastPromptSent.current = initialPrompt;
      sendMessage(initialPrompt);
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

  const chips = contextDestination?.name
    ? [
        `Best time to visit ${contextDestination.name}`,
        `Must-try food in ${contextDestination.name}`,
        `3-day budget tips for ${contextDestination.name}`,
        `Hidden gems near ${contextDestination.name}`,
      ]
    : DEFAULT_CHIPS;

  const handleReset = () => {
    lastPromptSent.current = '';
    setError('');
    setMessages([
      {
        role: 'assistant',
        content:
          "Started a fresh thread. Where are you thinking of going next?",
      },
    ]);
  };

  const handleCopy = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      // ignore if clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Ask VoyageAI"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#E8E4DC] bg-[#FAF9F6] shadow-2xl">
        {/* Header */}
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-[#E8E4DC] bg-white px-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF4F2] text-[#0D5C54]">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-editorial text-2xl leading-none text-[#0F172A]">Ask VoyageAI</h2>
              <p className="mt-0.5 text-[11px] font-medium text-[#57534E]">
                {contextDestination?.name
                  ? `Focused on ${contextDestination.name}`
                  : '24/7 Travel Companion'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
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

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.map((msg, idx) =>
            msg.role === 'user' ? (
              <div key={idx} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0D5C54] px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div key={idx} className="flex justify-start">
                <div className="group relative max-w-[92%] rounded-2xl rounded-tl-sm border border-[#E8E4DC] bg-white px-4 py-3 shadow-sm">
                  <ChatMarkdown content={msg.content} />
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.content, idx)}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#57534E] transition hover:text-[#0D5C54]"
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
            )
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E8E4DC] bg-white px-4 py-3 text-xs font-medium text-[#57534E]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D5C54]" />
                Thinking...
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
        <div className="shrink-0 border-t border-[#E8E4DC] bg-white px-5 pb-5 pt-3 pb-safe">
          <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(chip)}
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
            className="flex items-center gap-2 rounded-full border border-[#E8E4DC] bg-[#FAF9F6] p-1.5 pl-4 focus-within:border-[#0D5C54] focus-within:ring-2 focus-within:ring-[#EAF4F2]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about destinations, food, costs..."
              className="flex-1 bg-transparent text-sm text-[#0F172A] placeholder-[#57534E]/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0D5C54] text-white transition hover:bg-[#09423C] disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
