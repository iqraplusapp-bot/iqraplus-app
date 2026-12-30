import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Copy,
  Feather,
  Languages,
  Loader2,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useApp, type JournalEntryData } from '../contexts/AppContext';
import type { AyahData } from '../data/quranOffline';
import {
  defaultTafsirForLanguage,
  fetchAyahTafsirEdition,
  TAFSIR_EDITIONS,
  type TafsirEditionId,
} from '../lib/tafsirApi';
import { playWbwWordAudio, type WbwWord } from '../lib/quranWbw';
import {
  fetchAyahMorphology,
  fetchRootStats,
  formatArabicRootSpaced,
  formatFeatureValues,
  formatMorphFormTag,
  formatPosLabel,
  formatRoleLabel,
  parseAyahRefList,
  parseAyahRefToken,
  type AyahMorphologyBundle,
  type QuranRootStats,
} from '../lib/quranMorphology';
import { playArabicWithFallback } from '../lib/qariAudio';
import type { QariId } from '../lib/readerPrefs';

interface AiTafhimInsight {
  coreMessage: string;
  vocabulary: { arabicWord: string; transliteration: string; root: string; meaning: string }[];
  reflectionPrompt: string;
  dailyAction: string;
}

interface TafsirWordModalProps {
  open: boolean;
  surahNumber: number;
  surahName: string;
  ayah: AyahData | null;
  wbwWords: WbwWord[];
  initialTab?: 'tafsir' | 'words' | 'note';
  initialSelectedWordPos?: number | null;
  qariId: QariId;
  translationText?: string;
  initialEditionId?: TafsirEditionId;
  onNavigateAyah?: (surahNumber: number, ayahNumber: number) => void;
  onClose: () => void;
}

export const TafsirWordModal: React.FC<TafsirWordModalProps> = ({
  open,
  surahNumber,
  surahName,
  ayah,
  wbwWords,
  initialTab = 'tafsir',
  initialSelectedWordPos = null,
  qariId,
  translationText,
  initialEditionId,
  onNavigateAyah,
  onClose,
}) => {
  const { language, saveJournal, addXp, showToast } = useApp();

  const [tab, setTab] = useState<'tafsir' | 'words' | 'note'>(initialTab);
  const [editionId, setEditionId] = useState<TafsirEditionId>(
    () => initialEditionId ?? defaultTafsirForLanguage(language)
  );
  const [tafsirParagraphs, setTafsirParagraphs] = useState<string[]>([]);
  const [tafsirAuthor, setTafsirAuthor] = useState('');
  const [tafsirRtl, setTafsirRtl] = useState(false);
  const [tafsirSource, setTafsirSource] = useState<'cache' | 'online' | 'unavailable'>('cache');
  const [tafsirLoading, setTafsirLoading] = useState(false);
  const [activeWordPos, setActiveWordPos] = useState<number | null>(initialSelectedWordPos);

  // Instant Structured Morphology (Quranpedia v2 + IndexedDB cache)
  const [morphology, setMorphology] = useState<AyahMorphologyBundle | null>(null);
  const [morphLoading, setMorphLoading] = useState(false);

  // Root concordance & diverse morphology forms (cached from /api/quran/root-stats)
  const [rootStats, setRootStats] = useState<QuranRootStats | null>(null);
  const [rootStatsLoading, setRootStatsLoading] = useState(false);
  const [showAllForms, setShowAllForms] = useState(false);

  // Optional AI Reflection (OpenRouter Free)
  const [aiInsight, setAiInsight] = useState<AiTafhimInsight | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);
  const [aiError, setAiError] = useState<string | null>(null);

  // Quick Tadabbur Note
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteMood, setNoteMood] = useState<JournalEntryData['mood']>('tenang');
  const [noteSaving, setNoteSaving] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    if (open) {
      setTab(initialTab);
      if (initialEditionId) {
        setEditionId(initialEditionId);
      }
      setActiveWordPos(initialSelectedWordPos);
      setAiInsight(null);
      setAiError(null);
      setAiLoading(false);
      setNoteTitle('');
      setNoteBody('');
    }
    return () => {
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
    };
  }, [open, ayah?.number, surahNumber, initialTab, initialSelectedWordPos, initialEditionId]);

  useEffect(() => {
    if (!open || !ayah) return;
    let active = true;
    setTafsirLoading(true);
    fetchAyahTafsirEdition(editionId, surahNumber, ayah.number)
      .then((res) => {
        if (!active) return;
        setTafsirParagraphs(res.paragraphs);
        setTafsirAuthor(res.author);
        setTafsirRtl(res.rtl);
        setTafsirSource(res.source);
      })
      .finally(() => {
        if (active) setTafsirLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, editionId, surahNumber, ayah?.number]);

  useEffect(() => {
    if (!open || !ayah) return;
    let active = true;
    setMorphology(null);
    setMorphLoading(true);
    fetchAyahMorphology(surahNumber, ayah.number)
      .then((res) => {
        if (!active) return;
        setMorphology(res);
      })
      .finally(() => {
        if (active) setMorphLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, surahNumber, ayah?.number]);

  const effectiveWordPos =
    activeWordPos ??
    wbwWords[0]?.position ??
    Object.keys(morphology?.words ?? {}).map(Number)[0] ??
    null;
  const activeRoot = effectiveWordPos ? morphology?.words?.[effectiveWordPos]?.root ?? null : null;

  useEffect(() => {
    if (!open || !activeRoot) {
      setRootStats(null);
      setRootStatsLoading(false);
      setShowAllForms(false);
      return;
    }
    let active = true;
    setRootStats(null);
    setShowAllForms(false);
    setRootStatsLoading(true);
    fetchRootStats(activeRoot)
      .then((res) => {
        if (!active) return;
        setRootStats(res);
      })
      .finally(() => {
        if (active) setRootStatsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, activeRoot]);

  useEffect(() => {
    if (!aiLoading) {
      setAiElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setAiElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [aiLoading]);

  if (!open || !ayah) return null;

  const displayTranslation = translationText || ayah.translation;

  const c =
    language === 'en'
      ? {
          tabTafsir: 'Tafsir',
          tabWords: 'Word by Word',
          tabNote: 'My Note',
          loadingTafsir: 'Loading tafsir…',
          noTafsir: 'This tafsir edition is unavailable offline right now. Try another edition or reconnect.',
          cacheBadge: 'Offline Cache',
          onlineBadge: 'Live Synced',
          copyTafsir: 'Copy Tafsir',
          copied: 'Copied to clipboard.',
          playAyah: 'Play Ayah',
          tapWordHint: 'Tap any word card to hear studio pronunciation.',
          analyzeBtn: 'AI Reflection & Daily Action (Optional)',
          analyzing: (sec: number) => `Generating reflection… (${sec}s)`,
          retry: 'Retry',
          reflectionLabel: 'Reflection Prompt:',
          actionLabel: 'Daily Action:',
          noteHeading: 'Save a personal Tadabbur note linked to this ayah',
          noteTitlePh: 'Short title (e.g. Lesson on gratitude)...',
          noteBodyPh: 'Write your reflection for this verse...',
          noteSave: 'Save to Tadabbur Journal',
          noteSaved: 'Reflection saved to Tadabbur journal.',
          noWbw: 'Word-by-word data is still loading or unavailable offline.',
          close: 'Close',
          wordPos: (p: number) => `Word #${p}`,
          rootLabel: 'Root',
          lemmaLabel: 'Lemma',
          segmentsLabel: 'Morphology Segments',
          morphLoading: 'Loading root & morphology…',
          gharibHeading: 'Classical Lexicon (Gharib al-Qur’an)',
          topicsHeading: 'Related Quran Topics',
          sourceInstant: 'Quranpedia · Instant',
          sourceCached: 'Quranpedia · Offline',
          rootStatsLoading: 'Counting occurrences across the Qur’an…',
          rootOccurrences: (occ: number, ayCount: number, forms: number) =>
            `Appears ${occ}× in ${ayCount} ayahs · ${forms} morphological forms`,
          morphFormsHeading: 'Morphological Forms from This Root',
          showMoreForms: (n: number) => `Show ${n} more forms`,
          showFewerForms: 'Show fewer',
          jumpHint: 'Click any ayah to open it',
        }
      : language === 'ar'
        ? {
            tabTafsir: 'التفسير',
            tabWords: 'كلمة بكلمة',
            tabNote: 'ملاحظتي',
            loadingTafsir: 'جارٍ تحميل التفسير…',
            noTafsir: 'هذا التفسير غير متاح دون اتصال حالياً. جرّب تفسيراً آخر.',
            cacheBadge: 'محفوظ محلياً',
            onlineBadge: 'مباشر',
            copyTafsir: 'نسخ التفسير',
            copied: 'تم النسخ.',
            playAyah: 'تشغيل الآية',
            tapWordHint: 'اضغط على أي كلمة لسماع نطقها وعرض جذرها وإعرابها.',
            analyzeBtn: 'ملخص وتدبر بالذكاء الاصطناعي (اختياري)',
            analyzing: (sec: number) => `جارٍ التحليل… (${sec} ث)`,
            retry: 'إعادة المحاولة',
            reflectionLabel: 'سؤال للتدبر:',
            actionLabel: 'عمل مقترح:',
            noteHeading: 'احفظ تأملك الشخصي المرتبط بهذه الآية',
            noteTitlePh: 'عنوان مختصر...',
            noteBodyPh: 'اكتب تدبرك لهذه الآية...',
            noteSave: 'حفظ في مفكرة التدبر',
            noteSaved: 'تم حفظ التأمل في مفكرة التدبر.',
            noWbw: 'بيانات كلمة بكلمة قيد التحميل أو غير متاحة دون اتصال.',
            close: 'إغلاق',
            wordPos: (p: number) => `كلمة #${p}`,
            rootLabel: 'الجذر',
            lemmaLabel: 'الأصل / المادة',
            segmentsLabel: 'تحليل المقاطع والصرف',
            morphLoading: 'جارٍ تحميل الجذر والصرف…',
            gharibHeading: 'معاجم غريب القرآن',
            topicsHeading: 'موضوعات الآية ذات الصلة',
            sourceInstant: 'قرآن بيديا · فوري',
            sourceCached: 'قرآن بيديا · محلي',
            rootStatsLoading: 'جارٍ حساب مواضع الجذر في القرآن…',
            rootOccurrences: (occ: number, ayCount: number, forms: number) =>
              `ورد ${occ} مرة في ${ayCount} آية · ${forms} صيغ صرفية`,
            morphFormsHeading: 'الصيغ والاشتقاقات من هذا الجذر',
            showMoreForms: (n: number) => `عرض ${n} صيغ إضافية`,
            showFewerForms: 'عرض أقل',
            jumpHint: 'اضغط على رقم الآية للانتقال إليها',
          }
        : {
            tabTafsir: 'Tafsir',
            tabWords: 'Per Kata',
            tabNote: 'Catatan',
            loadingTafsir: 'Memuat tafsir…',
            noTafsir: 'Edisi tafsir ini belum tersedia offline. Coba edisi lain atau sambungkan internet.',
            cacheBadge: 'Cache Offline',
            onlineBadge: 'Tersinkron',
            copyTafsir: 'Salin Tafsir',
            copied: 'Disalin ke clipboard.',
            playAyah: 'Putar Ayat',
            tapWordHint: 'Ketuk kata mana saja untuk audio, akar kata, lemma, dan bedah morfologi instan.',
            analyzeBtn: 'Renungan & Langkah Amal AI (Opsional)',
            analyzing: (sec: number) => `Menyusun renungan… (${sec} dtk)`,
            retry: 'Coba Ulangi',
            reflectionLabel: 'Pertanyaan Renungan:',
            actionLabel: 'Langkah Amal:',
            noteHeading: 'Simpan catatan Tadabbur pribadi untuk ayat ini',
            noteTitlePh: 'Judul singkat (mis. Pesan tentang syukur)...',
            noteBodyPh: 'Tuliskan renungan atau pelajaran dari ayat ini...',
            noteSave: 'Simpan ke Jurnal Tadabbur',
            noteSaved: 'Catatan tersimpan ke jurnal Tadabbur.',
            noWbw: 'Data per kata sedang dimuat atau belum tersedia offline.',
            close: 'Tutup',
            wordPos: (p: number) => `Kata #${p}`,
            rootLabel: 'Akar Kata',
            lemmaLabel: 'Lemma / Dasar',
            segmentsLabel: 'Bedah Segmen & Tata Bahasa',
            morphLoading: 'Memuat akar kata & morfologi…',
            gharibHeading: 'Kamus Klasik (Gharib al-Qur’an)',
            topicsHeading: 'Topik Ayat Terkait',
            sourceInstant: 'Quranpedia · Instan',
            sourceCached: 'Quranpedia · Offline',
            rootStatsLoading: 'Menghitung kemunculan di Al-Qur’an…',
            rootOccurrences: (occ: number, ayCount: number, forms: number) =>
              `Muncul ${occ}× dalam ${ayCount} ayat · ${forms} bentuk morfologi`,
            morphFormsHeading: 'Ragam Bentuk & Morfologi Akar Kata',
            showMoreForms: (n: number) => `Tampilkan ${n} bentuk lain`,
            showFewerForms: 'Ringkas',
            jumpHint: 'Klik nomor ayat untuk langsung menuju ayat',
          };

  const askAiTafhim = async () => {
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiLoading(true);
    setAiError(null);
    setAiInsight(null);
    try {
      const res = await fetch('/api/ai/tafhim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          arabic: ayah.arabic,
          translation: displayTranslation,
          surahName,
          ayahNumber: ayah.number,
          language,
        }),
      });
      const data = await res.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!res.ok) {
        setAiError(
          (data && typeof data.error === 'string' && data.error) ||
            (language === 'en'
              ? 'AI Tafhim timed out or failed to respond. Please retry.'
              : language === 'ar'
                ? 'انتهت مهلة التفهيم بالذكاء الاصطناعي أو تعذّر الرد. يرجى المحاولة مجدداً.'
                : 'AI Tafhim melebihi batas waktu atau gagal merespons. Silakan coba ulangi.')
        );
      } else if (data && typeof data === 'object') {
        setAiInsight(data as AiTafhimInsight);
      } else {
        setAiError(
          language === 'en'
            ? 'Received an invalid response from AI Tafhim.'
            : language === 'ar'
              ? 'تم استلام رد غير صالح من التفهيم.'
              : 'Respons AI Tafhim tidak valid.'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setAiError(
        language === 'en'
          ? 'Could not reach the AI Tafhim server.'
          : language === 'ar'
            ? 'تعذّر الاتصال بخادم التفهيم.'
            : 'Koneksi ke server AI Tafhim gagal.'
      );
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setAiLoading(false);
      }
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setNoteSaving(true);
    try {
      await saveJournal({
        surahNumber,
        surahName,
        ayahNumber: ayah.number,
        title: noteTitle.trim() || `QS. ${surahName} : ${ayah.number}`,
        mood: noteMood,
        reflection: noteBody.trim(),
      });
      await addXp(10);
      setNoteTitle('');
      setNoteBody('');
      showToast(c.noteSaved);
    } finally {
      setNoteSaving(false);
    }
  };

  const activeWord = wbwWords.find((w) => w.position === activeWordPos) ?? null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-end sm:p-0">
      <div className="w-full max-w-2xl h-full sm:max-h-screen bg-white dark:bg-[#131A17] sm:border-s border-[#DCE3DD] dark:border-[#24302A] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E3E9E4] dark:border-[#212C27] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-mono text-[#0F5132] dark:text-[#7BC49A] font-semibold">
              QS. {surahName} : {ayah.number}
            </p>
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
              {c.tabTafsir} &amp; {c.tabWords}
            </h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                playArabicWithFallback({
                  text: ayah.arabic,
                  preferredUrl: ayah.audioUrl,
                  surahNumber,
                  ayahNumber: ayah.number,
                  qariId,
                  audioRef,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{c.playAyah}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={c.close}
              className="p-2 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Ayah Preview */}
        <div className="px-5 py-4 bg-[#FAFBF9] dark:bg-[#0F1512] border-b border-[#E3E9E4] dark:border-[#212C27] space-y-2 shrink-0">
          <p dir="rtl" className="font-arabic text-2xl sm:text-3xl text-right leading-[2.15] text-[#17211C] dark:text-[#EEF2EE]">
            {ayah.arabic}
          </p>
          {displayTranslation && (
            <p className="text-xs sm:text-sm text-[#4F5E56] dark:text-[#B0BFB7] leading-relaxed">
              {displayTranslation}
            </p>
          )}
        </div>

        {/* Tab Bar */}
        <div className="px-5 py-2.5 border-b border-[#E3E9E4] dark:border-[#212C27] flex items-center gap-1.5 shrink-0">
          {[
            { id: 'tafsir' as const, label: c.tabTafsir, icon: BookOpen },
            { id: 'words' as const, label: c.tabWords, icon: Languages },
            { id: 'note' as const, label: c.tabNote, icon: Feather },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0F5132] text-white'
                    : 'text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'tafsir' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  aria-label="Tafsir edition"
                  value={editionId}
                  onChange={(e) => setEditionId(e.target.value as TafsirEditionId)}
                  className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]"
                >
                  <optgroup label="Bahasa Indonesia">
                    {TAFSIR_EDITIONS.filter((e) => e.lang === 'id').map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="English Classical">
                    {TAFSIR_EDITIONS.filter((e) => e.lang === 'en').map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="العربية — التفاسير">
                    {TAFSIR_EDITIONS.filter((e) => e.lang === 'ar').map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.label}
                      </option>
                    ))}
                  </optgroup>
                </select>

                <div className="flex items-center gap-2">
                  {tafsirSource !== 'unavailable' && !tafsirLoading && (
                    <span className="px-2 py-1 rounded-md bg-[#E8F1EC] dark:bg-[#173024] text-[10px] font-semibold text-[#0F5132] dark:text-[#8AD1A8]">
                      {tafsirSource === 'cache' ? c.cacheBadge : c.onlineBadge}
                    </span>
                  )}
                  {tafsirParagraphs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(tafsirParagraphs.join('\n\n'));
                        showToast(c.copied);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{c.copyTafsir}</span>
                    </button>
                  )}
                </div>
              </div>

              {tafsirAuthor && (
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{tafsirAuthor}</p>
              )}

              {tafsirLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#5E6E66]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{c.loadingTafsir}</span>
                </div>
              ) : tafsirParagraphs.length === 0 ? (
                <div className="rounded-xl bg-[#F4F7F4] dark:bg-[#19221E] p-4 text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  {c.noTafsir}
                </div>
              ) : (
                <div
                  dir={tafsirRtl ? 'rtl' : 'ltr'}
                  className={`space-y-3 text-sm leading-relaxed text-[#27342E] dark:text-[#D1DDD6] ${
                    tafsirRtl ? 'font-arabic text-lg leading-[2.1] text-right' : ''
                  }`}
                >
                  {tafsirParagraphs.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'words' && (() => {
            const effectivePos = activeWordPos ?? wbwWords[0]?.position ?? Object.keys(morphology?.words ?? {}).map(Number)[0] ?? null;
            const selectedWbw = effectivePos ? wbwWords.find((w) => w.position === effectivePos) ?? null : null;
            const selectedMorph = effectivePos ? morphology?.words?.[effectivePos] ?? null : null;
            const displayWordList =
              wbwWords.length > 0
                ? wbwWords
                : Object.values(morphology?.words ?? {}).map((mw) => ({
                    position: mw.position,
                    arabic: mw.text,
                    transliteration: mw.transliteration,
                    translation: mw.translationEn,
                    audioUrl: undefined,
                  }));

            return (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  <p>{c.tapWordHint}</p>
                  {morphLoading ? (
                    <span className="inline-flex items-center gap-1 text-[#0F5132] dark:text-[#7BC49A]">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>{c.morphLoading}</span>
                    </span>
                  ) : morphology && morphology.source !== 'unavailable' ? (
                    <span className="text-[11px] text-[#0F5132] dark:text-[#7BC49A]">
                      {morphology.source === 'cache' ? c.sourceCached : c.sourceInstant}
                    </span>
                  ) : null}
                </div>

                {/* Instant Word Morphology & Root Inspector */}
                {(selectedWbw || selectedMorph) && (
                  <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#F6FAF7] dark:bg-[#13211B] p-4 sm:p-5 space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <p className="text-[11px] font-mono text-[#0F5132] dark:text-[#8AD1A8]">
                          {c.wordPos(selectedWbw?.position ?? selectedMorph?.position ?? 1)}
                        </p>
                        <p className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                          {selectedWbw?.translation || selectedMorph?.translationEn || '—'}
                        </p>
                        {(selectedWbw?.transliteration || selectedMorph?.transliteration) && (
                          <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">
                            {selectedWbw?.transliteration || selectedMorph?.transliteration}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          playWbwWordAudio({
                            word: selectedWbw?.arabic || selectedMorph?.text || '',
                            audioUrl: selectedWbw?.audioUrl,
                            audioRef: wordAudioRef,
                          })
                        }
                        className="flex flex-col items-center gap-1 px-3.5 py-2 rounded-xl bg-white dark:bg-[#0D1210] border border-[#CFD8D1] dark:border-[#2C3A33] hover:border-[#0F5132]/50 shrink-0"
                      >
                        <span className="font-arabic text-3xl text-[#0F5132] dark:text-[#8AD1A8] leading-snug">
                          {selectedWbw?.arabic || selectedMorph?.text}
                        </span>
                        <Volume2 className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#8AD1A8]" />
                      </button>
                    </div>

                    {selectedMorph && (selectedMorph.root || selectedMorph.lemma) && (
                      <dl className="grid grid-cols-2 gap-4 pt-3 border-t border-[#E0E8E2] dark:border-[#21332B] text-xs">
                        <div>
                          <dt className="text-[#5E6E66] dark:text-[#8FA097]">{c.rootLabel}</dt>
                          <dd dir="rtl" className="font-arabic text-2xl text-[#0F5132] dark:text-[#8AD1A8] mt-0.5 text-start">
                            {selectedMorph.root ? formatArabicRootSpaced(selectedMorph.root) : '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[#5E6E66] dark:text-[#8FA097]">{c.lemmaLabel}</dt>
                          <dd dir="rtl" className="font-arabic text-2xl text-[#17211C] dark:text-[#EEF2EE] mt-0.5 text-start">
                            {selectedMorph.lemma || '—'}
                          </dd>
                        </div>
                      </dl>
                    )}

                    {selectedMorph && selectedMorph.segments.length > 0 && (
                      <div className="pt-3 border-t border-[#E0E8E2] dark:border-[#21332B] space-y-2">
                        <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                          {c.segmentsLabel}
                        </p>
                        <div className="divide-y divide-[#E4ECE6] dark:divide-[#21332B]">
                          {selectedMorph.segments.map((seg, i) => {
                            const feats = formatFeatureValues(seg.features, language);
                            return (
                              <div
                                key={i}
                                className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span dir="rtl" className="font-arabic text-2xl text-[#17211C] dark:text-[#EEF2EE] min-w-[2.5rem] text-center">
                                    {seg.text}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                                      {formatPosLabel(seg.partOfSpeech, seg.partOfSpeechAr, language)}
                                    </p>
                                    <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                                      {[formatRoleLabel(seg.role, language), ...feats].filter(Boolean).join(' · ')}
                                    </p>
                                  </div>
                                </div>
                                {language !== 'ar' && seg.partOfSpeechAr && (
                                  <span dir="rtl" className="font-arabic text-base text-[#0F5132] dark:text-[#8AD1A8]">
                                    {seg.partOfSpeechAr}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Qur'an Root Concordance & Diverse Morphological Forms */}
                    {selectedMorph?.root && (
                      <div className="pt-3 border-t border-[#E0E8E2] dark:border-[#21332B] space-y-2.5">
                        {rootStatsLoading ? (
                          <p className="inline-flex items-center gap-1.5 text-[11px] text-[#0F5132] dark:text-[#8AD1A8]">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{c.rootStatsLoading}</span>
                          </p>
                        ) : rootStats ? (
                          <>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <p className="text-xs font-semibold text-[#0F5132] dark:text-[#8AD1A8] tabular-nums">
                                {c.rootOccurrences(
                                  rootStats.totalOccurrences,
                                  rootStats.ayahCount,
                                  rootStats.formsCount
                                )}
                              </p>
                              {onNavigateAyah && (
                                <span className="text-[10px] text-[#5E6E66] dark:text-[#8FA097]">
                                  {c.jumpHint}
                                </span>
                              )}
                            </div>

                            {rootStats.forms.length > 0 && (
                              <div className="space-y-1.5">
                                <p className="text-[11px] font-medium text-[#5E6E66] dark:text-[#8FA097]">
                                  {c.morphFormsHeading}
                                </p>
                                <div className="divide-y divide-[#E4ECE6] dark:divide-[#21332B] rounded-xl border border-[#E0E8E2] dark:border-[#21332B] bg-white/80 dark:bg-[#0D1210]/70 px-3">
                                  {(showAllForms ? rootStats.forms : rootStats.forms.slice(0, 6)).map(
                                    (form, idx) => (
                                      <div
                                        key={`${form.lemma}-${form.pos}-${form.derivedTag ?? ''}-${idx}`}
                                        className="py-2 flex flex-col gap-1.5"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                              dir="rtl"
                                              className="font-arabic text-xl text-[#17211C] dark:text-[#EEF2EE] leading-snug shrink-0"
                                            >
                                              {form.lemma}
                                            </span>
                                            <span className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] truncate">
                                              {formatMorphFormTag(form.pos, form.derivedTag, language)}
                                            </span>
                                          </div>
                                          <span className="font-mono text-[11px] font-semibold text-[#0F5132] dark:text-[#8AD1A8] tabular-nums shrink-0">
                                            {form.count}×
                                          </span>
                                        </div>
                                        {form.sampleAyahs.length > 0 && (
                                          <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                                            {form.sampleAyahs.slice(0, 5).map((refKey) => {
                                              const parsed = parseAyahRefToken(refKey);
                                              if (!parsed) return null;
                                              return onNavigateAyah ? (
                                                <button
                                                  key={refKey}
                                                  type="button"
                                                  onClick={() => {
                                                    onNavigateAyah(parsed.surah, parsed.ayah);
                                                    onClose();
                                                  }}
                                                  className="font-mono text-[11px] tabular-nums text-[#0F5132] dark:text-[#8AD1A8] underline underline-offset-2 decoration-[#0F5132]/40 hover:decoration-[#0F5132] hover:text-[#0B3E26] dark:hover:text-[#B9E2CB] transition-colors cursor-pointer"
                                                >
                                                  {parsed.label}
                                                </button>
                                              ) : (
                                                <span
                                                  key={refKey}
                                                  className="font-mono text-[11px] tabular-nums text-[#5E6E66] dark:text-[#8FA097]"
                                                >
                                                  {parsed.label}
                                                </span>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    )
                                  )}
                                </div>

                                {rootStats.forms.length > 6 && (
                                  <button
                                    type="button"
                                    onClick={() => setShowAllForms((v) => !v)}
                                    className="text-[11px] font-semibold text-[#0F5132] dark:text-[#8AD1A8] hover:underline"
                                  >
                                    {showAllForms
                                      ? c.showFewerForms
                                      : c.showMoreForms(rootStats.forms.length - 6)}
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        ) : null}
                      </div>
                    )}
                  </div>
                )}

                {/* Clickable Word Grid */}
                {displayWordList.length === 0 ? (
                  <div className="rounded-xl bg-[#F4F7F4] dark:bg-[#19221E] p-4 text-xs text-[#5E6E66] dark:text-[#8FA097]">
                    {c.noWbw}
                  </div>
                ) : (
                  <div dir="rtl" className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {displayWordList.map((w) => {
                      const selected = effectivePos === w.position;
                      const wm = morphology?.words?.[w.position];
                      return (
                        <button
                          key={w.position}
                          type="button"
                          onClick={() => {
                            setActiveWordPos(w.position);
                            playWbwWordAudio({
                              word: w.arabic,
                              audioUrl: w.audioUrl,
                              audioRef: wordAudioRef,
                            });
                          }}
                          className={`rounded-xl border p-2.5 text-center space-y-0.5 transition-all active:scale-[0.98] ${
                            selected
                              ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024]'
                              : 'border-[#E3E9E4] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] hover:border-[#0F5132]/45'
                          }`}
                        >
                          <span className="block font-arabic text-2xl text-[#17211C] dark:text-[#EEF2EE] leading-[1.9]">
                            {w.arabic}
                          </span>
                          {w.transliteration && (
                            <span dir="ltr" className="block text-[10px] italic text-[#0F5132] dark:text-[#8AD1A8] truncate">
                              {w.transliteration}
                            </span>
                          )}
                          <span dir="ltr" className="block text-[11px] font-medium text-[#3F4D46] dark:text-[#C4D3CB] leading-snug">
                            {w.translation || '—'}
                          </span>
                          {wm?.root && (
                            <span className="block font-arabic text-sm text-[#A67C35] dark:text-[#DFC27D] pt-0.5">
                              {formatArabicRootSpaced(wm.root)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Classical Arabic Lexicon: Gharib al-Qur'an */}
                {morphology && morphology.gharibBooks.length > 0 && (
                  <div className="pt-4 border-t border-[#E3E9E4] dark:border-[#212C27] space-y-3">
                    <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                      {c.gharibHeading}
                    </p>
                    <div className="space-y-4">
                      {morphology.gharibBooks.map((book) => (
                        <div key={book.bookId || book.bookName} className="space-y-1.5">
                          <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                            <span dir="rtl" className="font-arabic text-base text-[#0F5132] dark:text-[#8AD1A8]">
                              {book.bookName}
                            </span>
                            {book.author ? ` · ${book.author}` : ''}
                          </p>
                          <div dir="rtl" className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823] rounded-xl border border-[#E3E9E4] dark:border-[#24302A] px-3.5 bg-[#FAFBF9] dark:bg-[#0F1512]">
                            {book.entries.map((entry, i) => (
                              <div key={i} className="py-2.5 text-right space-y-0.5">
                                <p className="font-arabic text-lg font-semibold text-[#0F5132] dark:text-[#8AD1A8]">
                                  {entry.word}
                                </p>
                                <p className="font-arabic text-base leading-[1.9] text-[#27342E] dark:text-[#D1DDD6]">
                                  {entry.meaning}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Related Topics from Quranpedia (Clickable Ayah References) */}
                {morphology && morphology.topics.length > 0 && (
                  <div className="pt-4 border-t border-[#E3E9E4] dark:border-[#212C27] space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                        {c.topicsHeading}
                      </p>
                      {onNavigateAyah && (
                        <span className="text-[10px] text-[#5E6E66] dark:text-[#8FA097]">
                          {c.jumpHint}
                        </span>
                      )}
                    </div>
                    <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823] text-xs">
                      {morphology.topics.map((t) => {
                        const links =
                          Array.isArray(t.ayahLinks) && t.ayahLinks.length > 0
                            ? t.ayahLinks
                            : parseAyahRefList(t.ayahs, 10);
                        return (
                          <div key={t.id || t.nameAr} className="py-2.5 flex flex-col gap-1.5">
                            <span dir="rtl" className="font-arabic text-lg text-[#0F5132] dark:text-[#8AD1A8] text-start">
                              {t.nameAr}
                              {t.parentNameAr ? ` · ${t.parentNameAr}` : ''}
                            </span>
                            {links.length > 0 && (
                              <div className="flex flex-wrap gap-x-2.5 gap-y-1">
                                {links.map((link) =>
                                  onNavigateAyah ? (
                                    <button
                                      key={`${t.id}-${link.label}`}
                                      type="button"
                                      onClick={() => {
                                        onNavigateAyah(link.surah, link.ayah);
                                        onClose();
                                      }}
                                      className="font-mono text-[11px] tabular-nums text-[#0F5132] dark:text-[#8AD1A8] underline underline-offset-2 decoration-[#0F5132]/40 hover:decoration-[#0F5132] hover:text-[#0B3E26] dark:hover:text-[#B9E2CB] transition-colors cursor-pointer"
                                    >
                                      {link.label}
                                    </button>
                                  ) : (
                                    <span
                                      key={`${t.id}-${link.label}`}
                                      className="font-mono text-[11px] tabular-nums text-[#5E6E66] dark:text-[#8FA097]"
                                    >
                                      {link.label}
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Optional Secondary AI Reflection */}
                <div className="pt-4 border-t border-[#E3E9E4] dark:border-[#212C27] space-y-3">
                  <button
                    type="button"
                    onClick={askAiTafhim}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-3.5 py-2 text-xs font-medium text-[#17211C] dark:text-[#EEF2EE] hover:border-[#0F5132]/50 disabled:opacity-50"
                  >
                    {aiLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F5132] dark:text-[#7BC49A]" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                    )}
                    <span>{aiLoading ? c.analyzing(aiElapsedSec) : c.analyzeBtn}</span>
                  </button>

                  {aiLoading && (
                    <div className="h-1.5 w-full rounded-full bg-[#DCE3DD] dark:bg-[#24302A] overflow-hidden">
                      <div
                        className="h-full bg-[#0F5132] dark:bg-[#7BC49A] transition-all duration-700"
                        style={{ width: `${Math.min(92, Math.max(10, (aiElapsedSec / 45) * 100))}%` }}
                      />
                    </div>
                  )}

                  {aiError && (
                    <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                      <span>{aiError}</span>
                      <button
                        type="button"
                        onClick={askAiTafhim}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 text-white px-2.5 py-1 font-semibold hover:bg-rose-700 shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{c.retry}</span>
                      </button>
                    </div>
                  )}

                  {aiInsight && (
                    <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] p-4 space-y-3 bg-[#FAFBF9] dark:bg-[#0F1512]">
                      <p className="text-sm text-[#17211C] dark:text-[#EEF2EE] leading-relaxed">
                        {aiInsight.coreMessage}
                      </p>
                      <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                        <strong>{c.reflectionLabel}</strong> {aiInsight.reflectionPrompt}
                      </p>
                      <p className="text-xs text-[#0F5132] dark:text-[#7BC49A]">
                        <strong>{c.actionLabel}</strong> {aiInsight.dailyAction}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {tab === 'note' && (
            <form onSubmit={handleSaveNote} className="space-y-4">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.noteHeading}</p>
              <input
                type="text"
                maxLength={140}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder={c.noteTitlePh}
                className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <div className="flex flex-wrap gap-1.5">
                {(['syukur', 'tenang', 'muhasabah', 'harapan', 'sabar'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setNoteMood(m)}
                    className={`px-3 py-1 text-xs font-medium rounded-lg border capitalize ${
                      noteMood === m
                        ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                        : 'border-[#DCE3DD] dark:border-[#24302A] text-[#5E6E66]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <textarea
                rows={5}
                required
                maxLength={2000}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder={c.noteBodyPh}
                className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm leading-relaxed"
              />
              <button
                type="submit"
                disabled={noteSaving}
                className="w-full py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] disabled:opacity-50"
              >
                {c.noteSave}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
