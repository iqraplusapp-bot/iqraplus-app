import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchSurahAyahs, fetchSurahTafsir } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import { formatAyahMarker, highlightTajwidWords } from '../lib/tajwid';
import { playArabicWithFallback } from '../lib/qariAudio';

interface AiTafhimInsight {
  coreMessage: string;
  vocabulary: { arabicWord: string; transliteration: string; root: string; meaning: string }[];
  reflectionPrompt: string;
  dailyAction: string;
}

const COPY = {
  id: {
    eyebrow: '04. Tafhim',
    title: 'Mushaf 30 Juz & Tafsir',
    subtitle: "Pahami makna ayat, tafsir ringkas, serta bedah kosakata dan akar kata Al-Qur'an.",
    list: 'Daftar Ayat',
    mushaf: 'Mushaf',
    focus: 'Fokus',
    tajwid: 'Tajwid',
    searchPlaceholder: 'Cari surah (nama/nomor)...',
    sourceOnline: 'Tersinkron',
    sourceCache: 'Tersimpan Offline',
    sourceOffline: 'Paket Offline',
    loadingSurah: 'Memuat surah…',
    juz: 'Juz',
    playAudioAria: 'Putar audio',
    bookmarkAria: 'Tandai ayat',
    addTahfidzTitle: 'Tambah ke antrean Tahfidz',
    tafsirBtn: 'Tafsir & Kata',
    closeAria: 'Tutup',
    tafsirHeading: 'Tafsir Ringkas',
    vocabHeading: 'Kosakata Kunci',
    analyzeBtn: 'Bedah Makna & Akar Kata (AI)',
    analyzing: (sec: number) => `Menganalisis ayat… (${sec} dtk)`,
    retry: 'Coba Ulangi',
    reflectionLabel: 'Pertanyaan Renungan:',
    actionLabel: 'Langkah Amal:',
    audioUnavailable: 'Audio belum tersedia offline.',
    aiFailed: 'Gagal memuat analisis kosakata.',
    aiNetworkError: 'Koneksi ke server AI Tafhim gagal.',
  },
  en: {
    eyebrow: '04. Tafhim',
    title: '30-Juz Mushaf & Tafsir',
    subtitle: "Explore ayah meanings, concise tafsir, key Arabic vocabulary, and word roots.",
    list: 'Ayah List',
    mushaf: 'Mushaf',
    focus: 'Focus',
    tajwid: 'Tajwid',
    searchPlaceholder: 'Search surah (name/number)...',
    sourceOnline: 'Synced',
    sourceCache: 'Cached Offline',
    sourceOffline: 'Offline Pack',
    loadingSurah: 'Loading surah…',
    juz: 'Juz',
    playAudioAria: 'Play audio',
    bookmarkAria: 'Bookmark ayah',
    addTahfidzTitle: 'Add to Tahfidz queue',
    tafsirBtn: 'Tafsir & Words',
    closeAria: 'Close',
    tafsirHeading: 'Concise Tafsir',
    vocabHeading: 'Key Vocabulary',
    analyzeBtn: 'Analyze Meaning & Roots (AI)',
    analyzing: (sec: number) => `Analyzing ayah… (${sec}s)`,
    retry: 'Retry',
    reflectionLabel: 'Reflection Prompt:',
    actionLabel: 'Daily Action:',
    audioUnavailable: 'Audio is not available offline yet.',
    aiFailed: 'Failed to load vocabulary analysis.',
    aiNetworkError: 'Could not reach the AI Tafhim server.',
  },
  ar: {
    eyebrow: '٠٤. التفهيم',
    title: 'المصحف (٣٠ جزءاً) والتفسير',
    subtitle: 'تعرّف على معاني الآيات والتفسير المختصر والمفردات المفتاحية وجذور الكلمات القرآنية.',
    list: 'قائمة الآيات',
    mushaf: 'المصحف',
    focus: 'تركيز',
    tajwid: 'التجويد',
    searchPlaceholder: 'ابحث عن سورة (الاسم/الرقم)...',
    sourceOnline: 'متزامن',
    sourceCache: 'محفوظ محلياً',
    sourceOffline: 'حزمة دون اتصال',
    loadingSurah: 'جارٍ تحميل السورة…',
    juz: 'الجزء',
    playAudioAria: 'تشغيل التلاوة',
    bookmarkAria: 'حفظ علامة',
    addTahfidzTitle: 'إضافة إلى قائمة التحفيظ',
    tafsirBtn: 'التفسير والكلمات',
    closeAria: 'إغلاق',
    tafsirHeading: 'تفسير مختصر',
    vocabHeading: 'المفردات المفتاحية',
    analyzeBtn: 'تحليل المعنى وجذور الكلمات (AI)',
    analyzing: (sec: number) => `جارٍ تحليل الآية… (${sec} ث)`,
    retry: 'إعادة المحاولة',
    reflectionLabel: 'سؤال للتدبر:',
    actionLabel: 'عمل مقترح:',
    audioUnavailable: 'الصوت غير متاح دون اتصال حالياً.',
    aiFailed: 'تعذّر تحميل تحليل المفردات.',
    aiNetworkError: 'تعذّر الاتصال بخادم التفهيم الذكي.',
  },
} as const;

export const TafhimView: React.FC = () => {
  const {
    activeSurah,
    setActiveSurah,
    language,
    bookmarks,
    toggleBookmark,
    saveLastRead,
    addTahfidzItem,
    showToast,
  } = useApp();

  const c = COPY[language];

  const [searchQuery, setSearchQuery] = useState('');
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [tafsirMap, setTafsirMap] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState<'offline' | 'cache' | 'online'>('offline');
  const [mode, setMode] = useState<'list' | 'mushaf' | 'focus'>('list');
  const [showTajwid, setShowTajwid] = useState(true);
  const [fontScale, setFontScale] = useState(2); // 1=small, 2=med, 3=large

  // Detail/Tafsir modal
  const [selectedAyah, setSelectedAyah] = useState<AyahData | null>(null);
  const [aiInsight, setAiInsight] = useState<AiTafhimInsight | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);
  const [aiError, setAiError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const surahMeta = SURAHS.find((s) => s.number === activeSurah) ?? SURAHS[0];

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([fetchSurahAyahs(activeSurah), fetchSurahTafsir(activeSurah)]).then(([aRes, tMap]) => {
      if (!active) return;
      setAyahs(aRes.ayahs);
      setDataSource(aRes.source);
      setTafsirMap(tMap);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [activeSurah]);

  useEffect(() => {
    if (!aiLoading) {
      setAiElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setAiElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [aiLoading]);

  const filteredSurahs = SURAHS.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.meaningId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.arabicName.includes(searchQuery.trim()) ||
      String(s.number) === searchQuery.trim()
  );

  const arabicSizeClass = fontScale === 1 ? 'text-2xl' : fontScale === 3 ? 'text-4xl' : 'text-3xl';

  const askAiTafhim = async (ayah: AyahData) => {
    setAiLoading(true);
    setAiError(null);
    setAiInsight(null);
    try {
      const res = await fetch('/api/ai/tafhim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          arabic: ayah.arabic,
          translation: ayah.translation,
          surahName: surahMeta.name,
          ayahNumber: ayah.number,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || c.aiFailed);
      } else {
        setAiInsight(data);
      }
    } catch {
      setAiError(c.aiNetworkError);
    } finally {
      setAiLoading(false);
    }
  };

  const playAyah = (a: AyahData) => {
    playArabicWithFallback({
      text: a.arabic,
      preferredUrl: a.audioUrl,
      surahNumber: surahMeta.number,
      ayahNumber: a.number,
      audioRef,
      onError: () => showToast(c.audioUnavailable),
    });
  };

  const sourceLabel =
    dataSource === 'online' ? c.sourceOnline : dataSource === 'cache' ? c.sourceCache : c.sourceOffline;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">{c.eyebrow}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            {c.title}
          </h1>
          <p className="mt-1 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">{c.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
            {(['list', 'mushaf', 'focus'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  mode === m
                    ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm'
                    : 'text-[#4F5E56] dark:text-[#9FB0A7]'
                }`}
              >
                {m === 'list' ? c.list : m === 'mushaf' ? c.mushaf : c.focus}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#4F5E56] dark:text-[#9FB0A7] px-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showTajwid}
              onChange={(e) => setShowTajwid(e.target.checked)}
              className="accent-[#0F5132]"
            />
            <span>{c.tajwid}</span>
          </label>
          <div className="inline-flex items-center rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] overflow-hidden text-xs">
            <button
              onClick={() => setFontScale((f) => Math.max(1, f - 1))}
              className="px-2.5 py-1.5 hover:bg-black/5 dark:hover:bg-white/5"
            >
              A-
            </button>
            <button
              onClick={() => setFontScale((f) => Math.min(3, f + 1))}
              className="px-2.5 py-1.5 border-s border-[#CFD8D1] dark:border-[#2C3A33] hover:bg-black/5 dark:hover:bg-white/5"
            >
              A+
            </button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Surah List Sidebar */}
        {mode !== 'focus' && (
          <aside className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-4 space-y-3 lg:sticky lg:top-20 max-h-[70vh] flex flex-col">
            <div className="relative">
              <Search className="w-4 h-4 text-[#5E6E66] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={c.searchPlaceholder}
                className="w-full rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0D1210] ps-9 pe-3 py-2 text-sm"
              />
            </div>

            <div className="overflow-y-auto flex-1 divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
              {filteredSurahs.map((s) => (
                <button
                  key={s.number}
                  onClick={() => setActiveSurah(s.number)}
                  className={`w-full py-2.5 px-2 flex items-center justify-between text-start transition-colors rounded-lg ${
                    s.number === activeSurah
                      ? 'bg-[#E8F1EC] dark:bg-[#173024]'
                      : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs tabular-nums text-[#5E6E66] dark:text-[#8FA097] w-6 shrink-0">
                      {s.number}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] truncate">
                        {s.name}
                      </p>
                      <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] truncate">
                        {s.meaningId} · {s.ayahCount}
                      </p>
                    </div>
                  </div>
                  <span className="font-arabic text-lg text-[#0F5132] dark:text-[#7BC49A] shrink-0">
                    {s.arabicName}
                  </span>
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Main Reading Stage */}
        <div
          className={
            mode === 'focus'
              ? 'lg:col-span-12 max-w-4xl mx-auto w-full space-y-5'
              : 'lg:col-span-8 xl:col-span-9 space-y-5'
          }
        >
          {/* Surah Banner */}
          <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                {surahMeta.number} · {surahMeta.revelationType} · {c.juz} {surahMeta.startJuz} ·{' '}
                {sourceLabel}
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {surahMeta.name} — {surahMeta.meaningId}
              </h2>
            </div>
            <span className="font-arabic text-4xl text-[#0F5132] dark:text-[#7BC49A]">
              {surahMeta.arabicName}
            </span>
          </div>

          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#5E6E66]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{c.loadingSurah}</span>
            </div>
          ) : mode === 'mushaf' ? (
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FFFEFA] dark:bg-[#131A17] p-8 sm:p-10">
              <p
                dir="rtl"
                className={`font-arabic ${arabicSizeClass} text-right leading-[2.6] text-[#17211C] dark:text-[#EEF2EE]`}
              >
                {ayahs.map((a) => (
                  <span
                    key={a.number}
                    onClick={() => {
                      setSelectedAyah(a);
                      setAiInsight(null);
                      setAiError(null);
                    }}
                    className="cursor-pointer hover:bg-[#0F5132]/10 rounded px-1"
                  >
                    {showTajwid
                      ? highlightTajwidWords(a.arabic).map((s, idx) => (
                          <span key={idx} className={s.rule === 'normal' ? '' : `tajwid-${s.rule}`}>
                            {s.text}{' '}
                          </span>
                        ))
                      : `${a.arabic} `}
                    <span className="text-[#A67C35] dark:text-[#DFC27D] text-2xl mx-1 select-none">
                      {formatAyahMarker(a.number)}
                    </span>
                  </span>
                ))}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] rounded-2xl px-6">
              {ayahs.map((a) => {
                const isBookmarked = bookmarks.some(
                  (b) => b.id === `bm_${surahMeta.number}_${a.number}`
                );
                return (
                  <article key={a.number} className="py-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs tabular-nums text-[#5E6E66] dark:text-[#8FA097]">
                        {surahMeta.number}:{a.number}{' '}
                        <span className="font-arabic text-sm text-[#A67C35] dark:text-[#DFC27D] ms-1">
                          {formatAyahMarker(a.number)}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => playAyah(a)}
                          aria-label={c.playAudioAria}
                          className="p-2 rounded-lg text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleBookmark(surahMeta.number, surahMeta.name, a.number)}
                          aria-label={c.bookmarkAria}
                          className="p-2 rounded-lg text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          {isBookmarked ? (
                            <BookmarkCheck className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A]" />
                          ) : (
                            <Bookmark className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          onClick={() => addTahfidzItem(surahMeta.number, surahMeta.name, a.number)}
                          title={c.addTahfidzTitle}
                          className="p-2 rounded-lg text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            saveLastRead(surahMeta.number, a.number);
                            setSelectedAyah(a);
                            setAiInsight(null);
                            setAiError(null);
                          }}
                          className="ms-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#0F5132]/8 whitespace-nowrap shrink-0"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>{c.tafsirBtn}</span>
                        </button>
                      </div>
                    </div>

                    <p
                      dir="rtl"
                      className={`font-arabic ${arabicSizeClass} text-right leading-[2.3] text-[#17211C] dark:text-[#EEF2EE]`}
                    >
                      {showTajwid
                        ? highlightTajwidWords(a.arabic).map((s, idx) => (
                            <span key={idx} className={s.rule === 'normal' ? '' : `tajwid-${s.rule}`}>
                              {s.text}{' '}
                            </span>
                          ))
                        : `${a.arabic} `}
                      <span className="text-[#A67C35] dark:text-[#DFC27D] text-2xl mx-1 select-none">
                        {formatAyahMarker(a.number)}
                      </span>
                    </p>

                    <div className="space-y-1">
                      <p className="text-sm italic text-[#0F5132] dark:text-[#8AD1A8]">{a.latin}</p>
                      <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF] leading-relaxed">
                        {a.translation}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Tafsir & Vocabulary Modal */}
      {selectedAyah && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#131A17] border border-[#DCE3DD] dark:border-[#24302A] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                QS. {surahMeta.name} : {selectedAyah.number}
              </h3>
              <button
                onClick={() => setSelectedAyah(null)}
                aria-label={c.closeAria}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p
              dir="rtl"
              className="font-arabic text-3xl text-right leading-[2.2] text-[#17211C] dark:text-[#EEF2EE]"
            >
              {selectedAyah.arabic}
            </p>
            <p className="text-sm text-[#4F5E56] dark:text-[#B0BFB7]">{selectedAyah.translation}</p>

            {(tafsirMap[selectedAyah.number] || selectedAyah.tafsir) && (
              <div className="rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                  {c.tafsirHeading}
                </p>
                <p className="text-sm text-[#314038] dark:text-[#C4D3CB] leading-relaxed whitespace-pre-line">
                  {(tafsirMap[selectedAyah.number] || selectedAyah.tafsir || '').slice(0, 900)}
                </p>
              </div>
            )}

            {selectedAyah.vocab && selectedAyah.vocab.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  {c.vocabHeading}
                </p>
                <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A]">
                  {selectedAyah.vocab.map((v, i) => (
                    <div key={i} className="py-2 flex items-center justify-between gap-4 text-sm">
                      <span className="font-arabic text-2xl text-[#0F5132] dark:text-[#7BC49A]">
                        {v.word}
                      </span>
                      <span className="text-xs font-mono text-[#5E6E66]">{v.root}</span>
                      <span className="text-end text-[#314038] dark:text-[#C4D3CB] flex-1">
                        {v.meaning}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 space-y-3">
              <button
                onClick={() => askAiTafhim(selectedAyah)}
                disabled={aiLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B3E26] disabled:opacity-50"
              >
                {aiLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{aiLoading ? c.analyzing(aiElapsedSec) : c.analyzeBtn}</span>
              </button>

              {aiLoading && (
                <div className="h-1.5 w-full rounded-full bg-[#DCE3DD] dark:bg-[#24302A] overflow-hidden">
                  <div
                    className="h-full bg-[#0F5132] dark:bg-[#7BC49A] transition-all duration-700"
                    style={{ width: `${Math.min(92, Math.max(12, (aiElapsedSec / 30) * 100))}%` }}
                  />
                </div>
              )}

              {aiError && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <span>{aiError}</span>
                  <button
                    type="button"
                    onClick={() => askAiTafhim(selectedAyah)}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 text-white px-2.5 py-1 font-semibold hover:bg-rose-700 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{c.retry}</span>
                  </button>
                </div>
              )}

              {aiInsight && (
                <div className="rounded-xl border border-[#DCE3DD] dark:border-[#24302A] p-4 space-y-3">
                  <p className="text-sm text-[#17211C] dark:text-[#EEF2EE] leading-relaxed">
                    {aiInsight.coreMessage}
                  </p>
                  {aiInsight.vocabulary.length > 0 && (
                    <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
                      {aiInsight.vocabulary.map((v, i) => (
                        <div key={i} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <span className="font-arabic text-xl text-[#0F5132] dark:text-[#7BC49A]">
                            {v.arabicWord}
                          </span>
                          <span className="text-[#5E6E66]">
                            {v.transliteration} ({v.root})
                          </span>
                          <span className="text-end text-[#17211C] dark:text-[#EEF2EE] flex-1">
                            {v.meaning}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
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
        </div>
      )}
    </div>
  );
};
