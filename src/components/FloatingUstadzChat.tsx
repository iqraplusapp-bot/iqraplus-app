import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useApp, type UstadzSourceItem } from '../contexts/AppContext';
import { STRINGS } from '../lib/i18n';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  references?: string[];
  sources?: UstadzSourceItem[];
  ragStatus?: 'grounded' | 'insufficient_references';
}

const CHAT_KEY = 'iqraplus_ustadz_quickchat_v1';

const COPY = {
  id: {
    header: 'AI Ustadz',
    sub: 'Tanya jawab Islami cepat',
    placeholder: 'Tanya seputar ibadah, tajwid, doa...',
    openForum: 'Buka Forum',
    clear: 'Bersihkan',
    empty: 'Assalamu\'alaikum. Ada pertanyaan seputar Al-Qur\'an, fiqih ibadah, atau akhlak hari ini?',
    prompts: [
      'Niat puasa qadha Ramadhan',
      'Hukum bacaan Ikhfa',
      'Doa agar hati tenang',
    ],
    close: 'Tutup chat',
  },
  en: {
    header: 'AI Ustadz',
    sub: 'Quick Islamic Q&A',
    placeholder: 'Ask about prayer, tajwid, duas...',
    openForum: 'Open Forum',
    clear: 'Clear',
    empty: "Assalamu'alaikum. Have a question about the Qur'an, worship, or daily guidance?",
    prompts: [
      'How to make up missed fasts',
      'What is Ikhfa in Tajwid?',
      'Dua for peace of heart',
    ],
    close: 'Close chat',
  },
  ar: {
    header: 'أستاذ الذكاء',
    sub: 'أسئلة إسلامية سريعة',
    placeholder: 'اسأل عن الصلاة أو التجويد أو الأدعية...',
    openForum: 'فتح المنتدى',
    clear: 'مسح',
    empty: 'السلام عليكم، هل لديك سؤال حول القرآن أو العبادات أو الأدعية اليومية؟',
    prompts: [
      'نية قضاء صيام رمضان',
      'ما حكم الإخفاء في التجويد؟',
      'دعاء لطمأنينة القلب',
    ],
    close: 'إغلاق المحادثة',
  },
};

export const FloatingUstadzChat: React.FC = () => {
  const { language, view, setView } = useApp();
  const t = STRINGS[language];
  const c = COPY[language];

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [lastQuestion, setLastQuestion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(CHAT_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-20)));
    } catch {
      // ignore storage errors
    }
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  // Hide floating trigger when already on the full AI Ustadz forum page
  if (view === 'ustadz') return null;

  const sendMessage = async (raw?: string) => {
    const q = (raw ?? input).trim();
    if (!q || loading) return;

    setLastQuestion(q);
    if (!raw || messages[messages.length - 1]?.role !== 'user' || messages[messages.length - 1]?.text !== q) {
      const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: q };
      setMessages((prev) => [...prev, userMsg]);
    }
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/ustadz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          topic: 'Tanya Cepat',
          language,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Gagal memuat jawaban.');

      const safeSources: UstadzSourceItem[] = Array.isArray(data.sources)
        ? data.sources
            .filter(
              (s: unknown): s is UstadzSourceItem =>
                Boolean(s && typeof (s as UstadzSourceItem).citation === 'string' && typeof (s as UstadzSourceItem).title === 'string')
            )
            .map((s: UstadzSourceItem) => ({
              provider: s.provider,
              title: s.title,
              citation: s.citation,
              url: s.url && /^https:\/\//i.test(s.url) ? s.url : undefined,
            }))
        : [];

      const reply: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: typeof data.answer === 'string' ? data.answer : '',
        references: Array.isArray(data.references) ? data.references : [],
        sources: safeSources,
        ragStatus:
          data.ragStatus === 'grounded' || data.ragStatus === 'insufficient_references'
            ? data.ragStatus
            : undefined,
      };
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Quick Chat Drawer / Popover */}
      {open && (
        <div
          role="dialog"
          aria-label={t.askUstadzTooltip}
          className="fixed bottom-32 lg:bottom-20 end-4 lg:end-6 z-40 w-[calc(100vw-2rem)] max-w-sm rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] shadow-2xl flex flex-col max-h-[68vh] overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="px-4 py-3 bg-[#0F5132] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight truncate">{c.header}</p>
                <p className="text-[11px] text-white/80 leading-tight truncate">{c.sub}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => {
                  setOpen(false);
                  setView('ustadz');
                }}
                title={c.openForum}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-medium transition-colors"
              >
                <span className="hidden sm:inline">{c.openForum}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              {messages.length > 0 && (
                <button
                  onClick={() => setMessages([])}
                  aria-label={c.clear}
                  title={c.clear}
                  className="p-1.5 rounded-lg hover:bg-white/15"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => setOpen(false)}
                aria-label={c.close}
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F9F7] dark:bg-[#0F1512]">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-xs text-[#4F5E56] dark:text-[#A8B8AF] leading-relaxed bg-white dark:bg-[#161F1B] border border-[#E3E9E4] dark:border-[#212C27] rounded-2xl p-3">
                  {c.empty}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {c.prompts.map((p) => (
                    <button
                      key={p}
                      onClick={() => sendMessage(p)}
                      className="rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#161F1B] px-2.5 py-1.5 text-[11px] font-medium text-[#0F5132] dark:text-[#7BC49A] hover:border-[#0F5132] transition-colors"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-[#0F5132] text-white'
                      : 'bg-white dark:bg-[#161F1B] border border-[#E3E9E4] dark:border-[#212C27] text-[#17211C] dark:text-[#EEF2EE]'
                  }`}
                >
                  <p>{m.text}</p>
                  {m.sources && m.sources.length > 0 ? (
                    <div className="mt-2 pt-2 border-t border-[#ECEFEC] dark:border-[#24302A] space-y-1">
                      {m.sources.slice(0, 3).map((src, i) => {
                        const safeUrl = src.url && /^https:\/\//i.test(src.url) ? src.url : undefined;
                        return safeUrl ? (
                          <a
                            key={i}
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-1 text-[11px] text-[#0F5132] dark:text-[#7BC49A] hover:underline"
                          >
                            <span className="truncate">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <p key={i} className="text-[11px] text-[#0F5132] dark:text-[#7BC49A] truncate">
                            • {src.title}
                          </p>
                        );
                      })}
                    </div>
                  ) : (
                    m.references && m.references.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-[#ECEFEC] dark:border-[#24302A] text-[11px] text-[#0F5132] dark:text-[#7BC49A] space-y-0.5">
                        {m.references.slice(0, 2).map((r, i) => (
                          <p key={i}>• {r}</p>
                        ))}
                      </div>
                    )
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl bg-white dark:bg-[#161F1B] border border-[#E3E9E4] dark:border-[#212C27] px-3.5 py-2 text-xs text-[#5E6E66] tabular-nums">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F5132] dark:text-[#7BC49A]" />
                  <span>
                    {language === 'ar'
                      ? `جارٍ البحث… (${elapsedSec} ث)`
                      : language === 'en'
                        ? `Searching sources… (${elapsedSec}s)`
                        : `Mencari rujukan… (${elapsedSec} dtk)`}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2">
                <span className="truncate">{error}</span>
                {lastQuestion && (
                  <button
                    type="button"
                    onClick={() => sendMessage(lastQuestion)}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-600 text-white px-2 py-1 font-semibold shrink-0 hover:bg-rose-700"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{language === 'ar' ? 'إعادة' : language === 'en' ? 'Retry' : 'Ulangi'}</span>
                  </button>
                )}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-2.5 border-t border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={c.placeholder}
              className="flex-1 min-w-0 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Kirim"
              className="w-9 h-9 rounded-xl bg-[#0F5132] text-white flex items-center justify-center hover:bg-[#0B3E26] disabled:opacity-40 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Trigger with Persistent Tooltip Label on All Pages */}
      <div className="fixed bottom-[4.5rem] lg:bottom-6 end-4 lg:end-6 z-40 group flex items-center gap-2">
        {!open && (
          <button
            onClick={() => setOpen(true)}
            className="rounded-xl bg-[#17211C] dark:bg-[#E8F1EC] text-white dark:text-[#0F5132] px-3 py-1.5 text-xs font-semibold shadow-lg whitespace-nowrap transition-transform group-hover:scale-105"
          >
            {t.askUstadzTooltip}
          </button>
        )}
        <button
          onClick={() => setOpen((prev) => !prev)}
          aria-label={t.askUstadzTooltip}
          title={t.askUstadzTooltip}
          className="w-12 h-12 rounded-2xl bg-[#0F5132] text-white shadow-xl hover:bg-[#0B3E26] active:scale-95 flex items-center justify-center transition-all ring-4 ring-white/70 dark:ring-[#0D1210]/80"
        >
          {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
        </button>
      </div>
    </>
  );
};
