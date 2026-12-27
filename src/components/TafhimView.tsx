import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, Volume2, BookOpen, Plus, Loader2, Search, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchSurahAyahs, fetchSurahTafsir } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import { formatAyahMarker, highlightTajwidWords } from '../lib/tajwid';

interface AiTafhimInsight {
  coreMessage: string;
  vocabulary: { arabicWord: string; transliteration: string; root: string; meaning: string }[];
  reflectionPrompt: string;
  dailyAction: string;
}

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

  const [searchQuery, setSearchQuery] = useState('');
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [tafsirMap, setTafsirMap] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState<'offline' | 'cache' | 'online'>('offline');
  const [mode, setMode] = useState<'list' | 'mushaf' | 'focus'>('list');
  const [showTajwid, setShowTajwid] = useState(true);
  const [fontScale, setFontScale] = useState(2); // 1=small, 2=med, 3=large

  // Detail/Tafsir modal/drawer
  const [selectedAyah, setSelectedAyah] = useState<AyahData | null>(null);
  const [aiInsight, setAiInsight] = useState<AiTafhimInsight | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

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

  const filteredSurahs = SURAHS.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.meaningId.toLowerCase().includes(searchQuery.toLowerCase()) ||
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
        setAiError(data.error || 'Gagal memuat analisis kosakata.');
      } else {
        setAiInsight(data);
      }
    } catch {
      setAiError('Koneksi ke server AI Tafhim gagal.');
    } finally {
      setAiLoading(false);
    }
  };

  const playAyah = (a: AyahData) => {
    if (a.audioUrl) {
      new Audio(a.audioUrl).play().catch(() => showToast('Audio belum tersedia offline.'));
    } else if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(a.arabic);
      u.lang = 'ar-SA';
      u.rate = 0.78;
      window.speechSynthesis.speak(u);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">04. Tafhim</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            Mushaf 30 Juz &amp; Tafsir
          </h1>
          <p className="mt-1 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
            Pahami makna ayat, tafsir ringkas, serta bedah kosakata dan akar kata Al-Qur&apos;an.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
            {(['list', 'mushaf', 'focus'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  mode === m ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
                }`}
              >
                {m === 'list' ? 'Daftar Ayat' : m === 'mushaf' ? 'Mushaf' : 'Fokus'}
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#4F5E56] dark:text-[#9FB0A7] px-2 cursor-pointer">
            <input type="checkbox" checked={showTajwid} onChange={(e) => setShowTajwid(e.target.checked)} className="accent-[#0F5132]" />
            <span>Tajwid</span>
          </label>
          <div className="inline-flex items-center rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] overflow-hidden text-xs">
            <button onClick={() => setFontScale((f) => Math.max(1, f - 1))} className="px-2.5 py-1.5 hover:bg-black/5 dark:hover:bg-white/5">A-</button>
            <button onClick={() => setFontScale((f) => Math.min(3, f + 1))} className="px-2.5 py-1.5 border-l border-[#CFD8D1] dark:border-[#2C3A33] hover:bg-black/5 dark:hover:bg-white/5">A+</button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Surah List Sidebar */}
        {mode !== 'focus' && (
          <aside className="lg:col-span-4 xl:col-span-3 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-4 space-y-3 lg:sticky lg:top-20 max-h-[70vh] flex flex-col">
            <div className="relative">
              <Search className="w-4 h-4 text-[#5E6E66] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari surah (nama/nomor)..."
                className="w-full rounded-lg border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0D1210] pl-9 pr-3 py-2 text-sm"
              />
            </div>

            <div className="overflow-y-auto flex-1 divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
              {filteredSurahs.map((s) => (
                <button
                  key={s.number}
                  onClick={() => setActiveSurah(s.number)}
                  className={`w-full py-2.5 px-2 flex items-center justify-between text-left transition-colors rounded-lg ${
                    s.number === activeSurah ? 'bg-[#E8F1EC] dark:bg-[#173024]' : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs tabular-nums text-[#5E6E66] dark:text-[#8FA097] w-6 shrink-0">{s.number}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] truncate">{s.name}</p>
                      <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] truncate">{s.meaningId} · {s.ayahCount}</p>
                    </div>
                  </div>
                  <span className="font-arabic text-lg text-[#0F5132] dark:text-[#7BC49A] shrink-0">{s.arabicName}</span>
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Main Reading Stage */}
        <div className={mode === 'focus' ? 'lg:col-span-12 max-w-4xl mx-auto w-full space-y-5' : 'lg:col-span-8 xl:col-span-9 space-y-5'}>
          {/* Surah Banner */}
          <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                Surah {surahMeta.number} · {surahMeta.revelationType} · Juz {surahMeta.startJuz} · {dataSource === 'online' ? 'Tersinkron' : dataSource === 'cache' ? 'Tersimpan Offline' : 'Paket Offline'}
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {surahMeta.name} — {surahMeta.meaningId}
              </h2>
            </div>
            <span className="font-arabic text-4xl text-[#0F5132] dark:text-[#7BC49A]">{surahMeta.arabicName}</span>
          </div>

          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#5E6E66]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memuat surah…</span>
            </div>
          ) : mode === 'mushaf' ? (
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FFFEFA] dark:bg-[#131A17] p-8 sm:p-10">
              <p className={`font-arabic ${arabicSizeClass} text-right leading-[2.6] text-[#17211C] dark:text-[#EEF2EE]`}>
                {ayahs.map((a) => (
                  <span key={a.number} onClick={() => { setSelectedAyah(a); setAiInsight(null); setAiError(null); }} className="cursor-pointer hover:bg-[#0F5132]/10 rounded px-1">
                    {showTajwid
                      ? highlightTajwidWords(a.arabic).map((s, idx) => (
                          <span key={idx} className={s.rule === 'normal' ? '' : `tajwid-${s.rule}`}>{s.text} </span>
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
                const isBookmarked = bookmarks.some((b) => b.id === `bm_${surahMeta.number}_${a.number}`);
                return (
                  <article key={a.number} className="py-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs tabular-nums text-[#5E6E66] dark:text-[#8FA097]">
                        {surahMeta.number}:{a.number} <span className="font-arabic text-sm text-[#A67C35] dark:text-[#DFC27D] ms-1">{formatAyahMarker(a.number)}</span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => playAyah(a)}
                          aria-label="Putar audio"
                          className="p-2 rounded-lg text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleBookmark(surahMeta.number, surahMeta.name, a.number)}
                          aria-label="Tandai ayat"
                          className="p-2 rounded-lg text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          {isBookmarked ? <BookmarkCheck className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A]" /> : <Bookmark className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => addTahfidzItem(surahMeta.number, surahMeta.name, a.number)}
                          title="Tambah ke antrean Tahfidz"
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
                          className="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#0F5132]/8 whitespace-nowrap shrink-0"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Tafsir &amp; Kata</span>
                        </button>
                      </div>
                    </div>

                    <p className={`font-arabic ${arabicSizeClass} text-right leading-[2.3] text-[#17211C] dark:text-[#EEF2EE]`}>
                      {showTajwid
                        ? highlightTajwidWords(a.arabic).map((s, idx) => (
                            <span key={idx} className={s.rule === 'normal' ? '' : `tajwid-${s.rule}`}>{s.text} </span>
                          ))
                        : `${a.arabic} `}
                      <span className="text-[#A67C35] dark:text-[#DFC27D] text-2xl mx-1 select-none">
                        {formatAyahMarker(a.number)}
                      </span>
                    </p>

                    <div className="space-y-1">
                      <p className="text-sm italic text-[#0F5132] dark:text-[#8AD1A8]">{a.latin}</p>
                      <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF] leading-relaxed">{a.translation}</p>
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
                Tafhim QS. {surahMeta.name} : {selectedAyah.number}
              </h3>
              <button
                onClick={() => setSelectedAyah(null)}
                aria-label="Tutup"
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="font-arabic text-3xl text-right leading-[2.2] text-[#17211C] dark:text-[#EEF2EE]">
              {selectedAyah.arabic}
            </p>
            <p className="text-sm text-[#4F5E56] dark:text-[#B0BFB7]">{selectedAyah.translation}</p>

            {(tafsirMap[selectedAyah.number] || selectedAyah.tafsir) && (
              <div className="rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">Tafsir Ringkas</p>
                <p className="text-sm text-[#314038] dark:text-[#C4D3CB] leading-relaxed whitespace-pre-line">
                  {(tafsirMap[selectedAyah.number] || selectedAyah.tafsir || '').slice(0, 900)}
                </p>
              </div>
            )}

            {selectedAyah.vocab && selectedAyah.vocab.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">Kosakata Kunci</p>
                <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A]">
                  {selectedAyah.vocab.map((v, i) => (
                    <div key={i} className="py-2 flex items-center justify-between gap-4 text-sm">
                      <span className="font-arabic text-2xl text-[#0F5132] dark:text-[#7BC49A]">{v.word}</span>
                      <span className="text-xs font-mono text-[#5E6E66]">{v.root}</span>
                      <span className="text-right text-[#314038] dark:text-[#C4D3CB] flex-1">{v.meaning}</span>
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
                <span>Bedah Makna &amp; Akar Kata (AI)</span>
              </button>

              {aiError && <p className="text-xs text-rose-700 dark:text-rose-400">{aiError}</p>}

              {aiInsight && (
                <div className="rounded-xl border border-[#DCE3DD] dark:border-[#24302A] p-4 space-y-3">
                  <p className="text-sm text-[#17211C] dark:text-[#EEF2EE] leading-relaxed">{aiInsight.coreMessage}</p>
                  {aiInsight.vocabulary.length > 0 && (
                    <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
                      {aiInsight.vocabulary.map((v, i) => (
                        <div key={i} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <span className="font-arabic text-xl text-[#0F5132] dark:text-[#7BC49A]">{v.arabicWord}</span>
                          <span className="text-[#5E6E66]">{v.transliteration} ({v.root})</span>
                          <span className="text-right text-[#17211C] dark:text-[#EEF2EE] flex-1">{v.meaning}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong>Pertanyaan Renungan:</strong> {aiInsight.reflectionPrompt}
                  </p>
                  <p className="text-xs text-[#0F5132] dark:text-[#7BC49A]">
                    <strong>Langkah Amal:</strong> {aiInsight.dailyAction}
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
