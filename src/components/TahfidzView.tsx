import React, { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Plus, RotateCcw, CheckCircle2 } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchSurahAyahs } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';

function shuffleWords(words: string[]): { id: number; word: string }[] {
  const arr = words.map((w, i) => ({ id: i, word: w }));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const TahfidzView: React.FC = () => {
  const { tahfidzItems, addTahfidzItem, reviewTahfidzItem, addXp, showToast } = useApp();
  const [tab, setTab] = useState<'tasmee' | 'susun'>('tasmee');

  // Tasmee state
  const [addSurah, setAddSurah] = useState(112);
  const [addAyah, setAddAyah] = useState(1);
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [reviewAyahData, setReviewAyahData] = useState<AyahData | null>(null);
  const [hideRatio, setHideRatio] = useState<0 | 0.5 | 1>(0.5);

  // Susun Ayat Game state
  const [gameSurah, setGameSurah] = useState(103);
  const [gameAyahs, setGameAyahs] = useState<AyahData[]>([]);
  const [gameAyahIdx, setGameAyahIdx] = useState(0);
  const [bank, setBank] = useState<{ id: number; word: string }[]>([]);
  const [chosen, setChosen] = useState<{ id: number; word: string }[]>([]);
  const [gameResult, setGameResult] = useState<'correct' | 'wrong' | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const dueItems = useMemo(
    () => tahfidzItems.filter((i) => i.nextReviewDate <= today),
    [tahfidzItems, today]
  );

  const activeItem = tahfidzItems.find((i) => i.id === activeReviewId) ?? null;

  useEffect(() => {
    if (!activeItem) {
      setReviewAyahData(null);
      return;
    }
    let mounted = true;
    fetchSurahAyahs(activeItem.surahNumber).then((res) => {
      if (!mounted) return;
      const found = res.ayahs.find((a) => a.number === activeItem.ayahNumber) ?? res.ayahs[0];
      setReviewAyahData(found ?? null);
    });
    return () => {
      mounted = false;
    };
  }, [activeItem]);

  useEffect(() => {
    let mounted = true;
    fetchSurahAyahs(gameSurah).then((res) => {
      if (!mounted) return;
      setGameAyahs(res.ayahs);
      setGameAyahIdx(0);
      const words = (res.ayahs[0]?.arabic ?? '').split(/\s+/).filter(Boolean);
      setBank(shuffleWords(words));
      setChosen([]);
      setGameResult(null);
    });
    return () => {
      mounted = false;
    };
  }, [gameSurah]);

  const currentGameAyah = gameAyahs[gameAyahIdx];
  const expectedWords = useMemo(
    () => (currentGameAyah?.arabic ?? '').split(/\s+/).filter(Boolean),
    [currentGameAyah]
  );

  const resetGameRound = (idx: number) => {
    const a = gameAyahs[idx];
    if (!a) return;
    setGameAyahIdx(idx);
    setBank(shuffleWords(a.arabic.split(/\s+/).filter(Boolean)));
    setChosen([]);
    setGameResult(null);
  };

  const checkOrder = async () => {
    const ok = chosen.length === expectedWords.length && chosen.every((c, idx) => c.word === expectedWords[idx]);
    setGameResult(ok ? 'correct' : 'wrong');
    if (ok) {
      await addXp(20);
      showToast('Susunan ayat tepat! +20 XP.');
    }
  };

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">03. Tahfidz</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            Hafalan &amp; Murojaah Bertahap
          </h1>
          <p className="mt-1.5 text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
            Jadwal pengulangan spasi ala Tasmee serta latihan interaktif menyusun urutan kata ayat.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E] self-start">
          <button
            onClick={() => setTab('tasmee')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'tasmee' ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Mode Tasmee ({dueItems.length})
          </button>
          <button
            onClick={() => setTab('susun')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'susun' ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Susun Ayat
          </button>
        </div>
      </div>

      {tab === 'tasmee' ? (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Add & Queue */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Tambah Ayat ke Antrean Hafalan
              </h2>
              <div className="flex gap-2">
                <select
                  value={addSurah}
                  onChange={(e) => setAddSurah(Number(e.target.value))}
                  className="flex-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
                >
                  {SURAHS.map((s) => (
                    <option key={s.number} value={s.number}>{s.number}. {s.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={286}
                  value={addAyah}
                  onChange={(e) => setAddAyah(Number(e.target.value))}
                  className="w-20 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                />
                <button
                  onClick={() => {
                    const m = SURAHS.find((s) => s.number === addSurah) ?? SURAHS[0];
                    addTahfidzItem(m.number, m.name, Math.max(1, Math.min(m.ayahCount, addAyah)));
                  }}
                  aria-label="Tambah hafalan"
                  className="p-2.5 rounded-lg bg-[#0F5132] text-white hover:bg-[#0B3E26]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Daftar Hafalan ({tahfidzItems.length})
                </h2>
                <span className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                  {dueItems.length} jatuh tempo
                </span>
              </div>

              {tahfidzItems.length === 0 ? (
                <p className="text-sm text-[#5E6E66] dark:text-[#8FA097] py-4">
                  Tambahkan ayat dari atas atau dari menu Tafhim untuk mulai murojaah terjadwal.
                </p>
              ) : (
                <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
                  {tahfidzItems.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveReviewId(item.id);
                        setHideRatio(0.5);
                      }}
                      className={`w-full py-3 px-2 flex items-center justify-between text-left transition-colors rounded-lg ${
                        activeReviewId === item.id ? 'bg-[#E8F1EC] dark:bg-[#173024]' : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]">
                          QS. {item.surahName} : {item.ayahNumber}
                        </p>
                        <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] capitalize">
                          Tahap {item.stage} · Ulang {item.nextReviewDate}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                        {item.reviewCount}x
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Tasmee Review Stage */}
          <div className="lg:col-span-7">
            {activeItem && reviewAyahData ? (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                      Setor Hafalan · QS. {activeItem.surahName} : {activeItem.ayahNumber}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EEEA] dark:bg-[#19221E]">
                    {([0, 0.5, 1] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => setHideRatio(r)}
                        className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                          hideRatio === r ? 'bg-white dark:bg-[#0D1210] text-[#17211C] dark:text-[#EEF2EE] shadow-sm' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
                        }`}
                      >
                        {r === 0 ? 'Buka Semua' : r === 0.5 ? 'Sembunyi 50%' : 'Uji Penuh'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[#F3F6F4] dark:bg-[#1A2420] p-6 text-right font-arabic text-3xl sm:text-4xl leading-[2.4] flex flex-wrap justify-start gap-x-3 gap-y-2" dir="rtl">
                  {reviewAyahData.arabic.split(/\s+/).filter(Boolean).map((w, i) => {
                    const hidden = hideRatio === 1 || (hideRatio === 0.5 && i % 2 === 1);
                    return (
                      <span
                        key={i}
                        className={`transition-all rounded px-1 ${
                          hidden ? 'bg-[#17211C]/15 dark:bg-white/15 text-transparent select-none' : 'text-[#17211C] dark:text-[#EEF2EE]'
                        }`}
                      >
                        {w}
                      </span>
                    );
                  })}
                </div>

                <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] flex items-center gap-2">
                  {hideRatio === 0 ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  <span>
                    {hideRatio === 0
                      ? reviewAyahData.translation
                      : 'Lafalkan ayat dari ingatan, lalu klik "Buka Semua" untuk mencocokkan.'}
                  </span>
                </p>

                <div className="pt-4 border-t border-[#DCE3DD] dark:border-[#24302A] flex flex-wrap gap-3">
                  <button
                    onClick={() => reviewTahfidzItem(activeItem.id, 'ulang')}
                    className="flex-1 min-w-[100px] py-2.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    Ulang Besok
                  </button>
                  <button
                    onClick={() => reviewTahfidzItem(activeItem.id, 'lumayan')}
                    className="flex-1 min-w-[100px] py-2.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-sm font-medium hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  >
                    Lumayan
                  </button>
                  <button
                    onClick={async () => {
                      await reviewTahfidzItem(activeItem.id, 'lancar');
                      await addXp(15);
                    }}
                    className="flex-1 min-w-[100px] py-2.5 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26]"
                  >
                    Lancar (+15 XP)
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-10 text-center text-sm text-[#5E6E66] dark:text-[#8FA097]">
                Pilih salah satu ayat di sebelah kiri untuk memulai sesi murojaah Tasmee.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={gameSurah}
              onChange={(e) => setGameSurah(Number(e.target.value))}
              className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#131A17] px-3 py-2 text-sm"
            >
              {[1, 94, 103, 108, 112, 113, 114].map((n) => {
                const s = SURAHS.find((x) => x.number === n)!;
                return <option key={n} value={n}>{s.number}. {s.name}</option>;
              })}
            </select>
            <span className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
              Ayat {gameAyahIdx + 1} dari {gameAyahs.length}
            </span>
          </div>

          {currentGameAyah && (
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-6">
              <div>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Susun kata Arab berikut sesuai arti:</p>
                <p className="mt-1.5 text-base font-medium text-[#17211C] dark:text-[#EEF2EE]">
                  &ldquo;{currentGameAyah.translation}&rdquo;
                </p>
              </div>

              {/* Drop zone */}
              <div className="min-h-[84px] rounded-xl border border-dashed border-[#B7C4BA] dark:border-[#36473F] bg-[#F7F9F7] dark:bg-[#0F1512] p-4 flex flex-wrap gap-2 justify-start" dir="rtl">
                {chosen.length === 0 ? (
                  <span className="text-xs text-[#708077] font-sans self-center mx-auto">
                    Ketuk kata-kata di bawah dari kanan ke kiri…
                  </span>
                ) : (
                  chosen.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setChosen((c) => c.filter((x) => x.id !== item.id));
                        setBank((b) => [...b, item]);
                        setGameResult(null);
                      }}
                      className="font-arabic text-2xl px-3 py-1 rounded-lg bg-[#0F5132] text-white"
                    >
                      {item.word}
                    </button>
                  ))
                )}
              </div>

              {/* Word bank */}
              <div className="flex flex-wrap gap-2 justify-start" dir="rtl">
                {bank.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setBank((b) => b.filter((x) => x.id !== item.id));
                      setChosen((c) => [...c, item]);
                      setGameResult(null);
                    }}
                    className="font-arabic text-2xl px-3 py-1 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[#17211C] dark:text-[#EEF2EE] hover:border-[#0F5132]"
                  >
                    {item.word}
                  </button>
                ))}
              </div>

              {gameResult && (
                <div className={`rounded-lg p-3 text-sm font-medium flex items-center gap-2 ${
                  gameResult === 'correct'
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}>
                  {gameResult === 'correct' && <CheckCircle2 className="w-4 h-4" />}
                  <span>
                    {gameResult === 'correct'
                      ? 'MasyaAllah, urutan ayat benar!'
                      : 'Belum sesuai. Coba susun kembali atau periksa arti ayatnya.'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3 pt-2">
                <button
                  onClick={() => resetGameRound(gameAyahIdx)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Acak Ulang</span>
                </button>
                <div className="flex gap-2">
                  {gameResult === 'correct' && gameAyahIdx + 1 < gameAyahs.length ? (
                    <button
                      onClick={() => resetGameRound(gameAyahIdx + 1)}
                      className="px-5 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26]"
                    >
                      Ayat Berikutnya
                    </button>
                  ) : (
                    <button
                      onClick={checkOrder}
                      disabled={chosen.length !== expectedWords.length}
                      className="px-5 py-2 rounded-lg bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] disabled:opacity-40"
                    >
                      Periksa Susunan
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
