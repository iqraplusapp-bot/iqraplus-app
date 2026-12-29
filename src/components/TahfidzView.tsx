import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  Pause,
  Plus,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchMushafPage, fetchSurahAyahs } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import type { EngineResult } from '../lib/tajweedEngine';
import { formatAyahMarker, toArabicDigits } from '../lib/tajwid';
import { countEngineFlags, getWordHighlightStatus, type MushafWordHighlight } from '../lib/wordHighlight';
import type { NabrWordHighlightState } from './NabrTahsinPanel';
import { UnifiedTahsinPanel } from './UnifiedTahsinPanel';
import { playArabicWithFallback } from '../lib/qariAudio';

type TahfidzScope = 'ayat' | 'surat' | 'halaman';
type HideMode = 'full' | 'half' | 'show';

interface StageAyah {
  surahNumber: number;
  surahName: string;
  surahArabicName?: string;
  number: number;
  arabic: string;
  latin?: string;
  translation?: string;
  audioUrl?: string;
}

const HIGHLIGHT_CLASS: Record<MushafWordHighlight, string> = {
  none: 'text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]',
  pending: 'bg-[#E8F1EC] dark:bg-[#173024] ring-2 ring-[#0F5132] dark:ring-[#7BC49A]',
  confirmed: 'bg-emerald-100 dark:bg-emerald-900/55 text-emerald-900 dark:text-emerald-200',
  review:
    'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 underline decoration-wavy decoration-rose-500 underline-offset-4',
};

function shuffleWords(words: string[]): { id: number; word: string }[] {
  const arr = words.map((w, i) => ({ id: i, word: w }));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const TahfidzView: React.FC = () => {
  const {
    language,
    isPro,
    tahfidzItems,
    addTahfidzItem,
    reviewTahfidzItem,
    deleteTahfidzItem,
    myClasses,
    joinedClasses,
    submitRecitationForReview,
    addXp,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'setor' | 'susun'>('setor');
  const [scope, setScope] = useState<TahfidzScope>('ayat');
  const [hideMode, setHideMode] = useState<HideMode>('full');

  // Scope selectors
  const [selectedSurah, setSelectedSurah] = useState(112);
  const [selectedAyahNum, setSelectedAyahNum] = useState(1);
  const [selectedPage, setSelectedPage] = useState(604);
  const [pageInput, setPageInput] = useState('604');
  const [surahAyahsCache, setSurahAyahsCache] = useState<AyahData[]>([]);
  const [stageAyahs, setStageAyahs] = useState<StageAyah[]>([]);
  const [loadingPassage, setLoadingPassage] = useState(false);

  // Queue state
  const [addSurah, setAddSurah] = useState(112);
  const [addAyah, setAddAyah] = useState(1);
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<'all' | 'due' | 'mutqin'>('all');

  // Reveal & authoritative engine highlight state
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());
  const [engineResult, setEngineResult] = useState<EngineResult | null>(null);
  const [engineRef, setEngineRef] = useState<{ surahNumber: number; ayahNumber: number } | null>(null);
  const [nabrState, setNabrState] = useState<NabrWordHighlightState | null>(null);

  // Self-recording playback (local only) & Qari playback
  const [recording, setRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastDurationSec, setLastDurationSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [playingQari, setPlayingQari] = useState(false);

  // Teacher review submission state
  const submitClassOptions = useMemo(() => {
    const santriClasses = joinedClasses
      .filter((m) => m.memberRole === 'santri')
      .map((m) => ({ classId: m.classId, className: m.className }));
    const ownClasses = myClasses
      .filter((c) => !santriClasses.some((s) => s.classId === c.classId))
      .map((c) => ({ classId: c.classId, className: c.name }));
    return [...santriClasses, ...ownClasses];
  }, [joinedClasses, myClasses]);
  const [targetClassId, setTargetClassId] = useState('');
  const [studentNote, setStudentNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const qariAudioRef = useRef<HTMLAudioElement | null>(null);

  // Susun Ayat Game state
  const [gameSurah, setGameSurah] = useState(103);
  const [gameAyahs, setGameAyahs] = useState<AyahData[]>([]);
  const [gameAyahIdx, setGameAyahIdx] = useState(0);
  const [bank, setBank] = useState<{ id: number; word: string }[]>([]);
  const [chosen, setChosen] = useState<{ id: number; word: string }[]>([]);
  const [gameResult, setGameResult] = useState<'correct' | 'wrong' | null>(null);

  useEffect(() => {
    if (!targetClassId && submitClassOptions.length > 0) {
      setTargetClassId(submitClassOptions[0].classId);
    }
  }, [submitClassOptions, targetClassId]);

  const today = new Date().toISOString().slice(0, 10);
  const dueItems = useMemo(
    () => tahfidzItems.filter((i) => i.nextReviewDate <= today),
    [tahfidzItems, today]
  );
  const stageCounts = useMemo(() => {
    const counts = { baru: 0, proses: 0, kuat: 0, mutqin: 0 };
    for (const item of tahfidzItems) {
      counts[item.stage] += 1;
    }
    return counts;
  }, [tahfidzItems]);
  const sortedQueue = useMemo(() => {
    const stageRank: Record<'baru' | 'proses' | 'kuat' | 'mutqin', number> = {
      baru: 0,
      proses: 1,
      kuat: 2,
      mutqin: 3,
    };
    const filtered = tahfidzItems.filter((item) => {
      if (queueFilter === 'due') return item.nextReviewDate <= today;
      if (queueFilter === 'mutqin') return item.stage === 'mutqin';
      return true;
    });
    return [...filtered].sort((a, b) => {
      const aBucket = a.nextReviewDate < today ? 0 : a.nextReviewDate === today ? 1 : 2;
      const bBucket = b.nextReviewDate < today ? 0 : b.nextReviewDate === today ? 1 : 2;
      if (aBucket !== bBucket) return aBucket - bBucket;
      if (a.nextReviewDate !== b.nextReviewDate) {
        return a.nextReviewDate.localeCompare(b.nextReviewDate);
      }
      if (stageRank[a.stage] !== stageRank[b.stage]) {
        return stageRank[a.stage] - stageRank[b.stage];
      }
      return a.surahNumber - b.surahNumber || a.ayahNumber - b.ayahNumber;
    });
  }, [tahfidzItems, queueFilter, today]);
  const activeQueueItem = tahfidzItems.find((i) => i.id === activeReviewId) ?? null;
  const surahMeta = SURAHS.find((s) => s.number === selectedSurah) ?? SURAHS[0];

  const stopRecording = useCallback(() => {
    setRecording(false);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const resetStageHighlights = useCallback(() => {
    setRevealedKeys(new Set());
    setEngineResult(null);
    setEngineRef(null);
    setNabrState(null);
    setSubmitMsg(null);
  }, []);

  useEffect(() => {
    let mounted = true;
    stopRecording();
    setLoadingPassage(true);
    resetStageHighlights();

    if (scope === 'halaman') {
      fetchMushafPage(selectedPage)
        .then((res) => {
          if (!mounted) return;
          const mapped: StageAyah[] = res.ayahs.map((a) => ({
            surahNumber: a.surahNumber,
            surahName: a.surahName,
            surahArabicName: a.surahArabicName,
            number: a.number,
            arabic: a.arabic,
          }));
          setStageAyahs(mapped);
        })
        .finally(() => {
          if (mounted) setLoadingPassage(false);
        });
    } else {
      fetchSurahAyahs(selectedSurah)
        .then((res) => {
          if (!mounted) return;
          setSurahAyahsCache(res.ayahs);
          const meta = SURAHS.find((s) => s.number === selectedSurah) ?? SURAHS[0];
          const chosenAyahs =
            scope === 'ayat'
              ? [res.ayahs.find((a) => a.number === selectedAyahNum) ?? res.ayahs[0]].filter(Boolean)
              : res.ayahs;
          const mapped: StageAyah[] = chosenAyahs.map((a) => ({
            surahNumber: meta.number,
            surahName: meta.name,
            surahArabicName: meta.arabicName,
            number: a.number,
            arabic: a.arabic,
            latin: a.latin,
            translation: a.translation,
            audioUrl: a.audioUrl,
          }));
          setStageAyahs(mapped);
        })
        .finally(() => {
          if (mounted) setLoadingPassage(false);
        });
    }

    return () => {
      mounted = false;
    };
  }, [scope, selectedSurah, selectedAyahNum, selectedPage, resetStageHighlights, stopRecording]);

  // Load Susun Ayat game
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

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (qariAudioRef.current) qariAudioRef.current.pause();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const handleEngineResult = useCallback(
    (result: EngineResult | null, ref: { surahNumber: number; ayahNumber: number }) => {
      setEngineResult(result);
      setEngineRef(result ? ref : null);
    },
    []
  );

  const handleNabrStatuses = useCallback((state: NabrWordHighlightState | null) => {
    setNabrState(state);
  }, []);

  const speakWord = async (arabicWord: string) => {
    playArabicWithFallback({
      text: arabicWord,
      slow: true,
    });
  };

  const peekNextWord = () => {
    for (const a of stageAyahs) {
      const words = a.arabic.split(/\s+/).filter(Boolean);
      for (let i = 0; i < words.length; i++) {
        const key = `${a.surahNumber}-${a.number}-${i}`;
        if (!revealedKeys.has(key)) {
          setRevealedKeys((prev) => {
            const next = new Set(prev);
            next.add(key);
            return next;
          });
          speakWord(words[i]);
          return;
        }
      }
    }
  };

  const playQariAudio = (slow = false) => {
    if (playingQari && qariAudioRef.current) {
      qariAudioRef.current.pause();
      setPlayingQari(false);
      return;
    }
    const first = stageAyahs[0];
    if (!first) {
      showToast('Audio rujukan membutuhkan koneksi internet.');
      return;
    }
    playArabicWithFallback({
      text: scope === 'ayat' ? first.arabic : stageAyahs.slice(0, 3).map((a) => a.arabic).join(' '),
      preferredUrl: scope === 'ayat' ? first.audioUrl : undefined,
      surahNumber: scope === 'ayat' ? first.surahNumber : undefined,
      ayahNumber: scope === 'ayat' ? first.number : undefined,
      slow,
      audioRef: qariAudioRef,
      onStart: () => setPlayingQari(true),
      onEnd: () => setPlayingQari(false),
      onError: () => {
        setPlayingQari(false);
        showToast('Audio rujukan membutuhkan koneksi internet.');
      },
    });
  };

  const startSelfRecording = async () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setElapsedSeconds(0);
      setLastDurationSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((s) => {
          const next = s + 1;
          setLastDurationSec(next);
          return next;
        });
      }, 1000);
      setRecording(true);
    } catch {
      showToast('Izin mikrofon diperlukan untuk merekam setoran mandiri.');
    }
  };

  const primaryAyah = stageAyahs[0];
  const engineSurahNum = primaryAyah?.surahNumber ?? selectedSurah;
  const engineAyahNum = primaryAyah?.number ?? selectedAyahNum;
  const engineSurahName = primaryAyah?.surahName ?? surahMeta.name;

  const handleSubmitToTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetClassId) {
      setSubmitMsg({ ok: false, text: 'Gabung kelas terlebih dahulu di menu Kelas.' });
      return;
    }
    setSubmitting(true);
    setSubmitMsg(null);
    const activeSource: 'quranlab' | 'nabr' | 'manual' =
      isPro && nabrState ? 'nabr' : engineResult ? 'quranlab' : 'manual';
    const flagCount =
      activeSource === 'nabr' && nabrState
        ? nabrState.substitutedKeys.length
        : countEngineFlags(engineResult);
    const res = await submitRecitationForReview({
      classId: targetClassId,
      surahNumber: engineSurahNum,
      ayahNumber: engineAyahNum,
      surahName: engineSurahName,
      source: activeSource,
      flagCount,
      durationSec: lastDurationSec,
      studentNote: studentNote.trim() || undefined,
    });
    setSubmitMsg({ ok: res.ok, text: res.message });
    if (res.ok) setStudentNote('');
    setSubmitting(false);
  };

  const highlightStats = useMemo(() => {
    const nabrActive = nabrState && nabrState.surahNumber === engineSurahNum;
    const confirmed = nabrActive ? nabrState.confirmedKeys.length : 0;
    const pending = nabrActive ? nabrState.pendingKeys.length : 0;
    const review = nabrActive
      ? nabrState.substitutedKeys.length
      : countEngineFlags(engineResult);
    return { confirmed, pending, review, engineActive: Boolean(nabrActive || engineResult) };
  }, [nabrState, engineSurahNum, engineResult]);

  const applyPageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.min(604, Math.max(1, Number(pageInput) || 1));
    setSelectedPage(num);
    setPageInput(String(num));
  };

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
    const ok =
      chosen.length === expectedWords.length &&
      chosen.every((c, idx) => c.word === expectedWords[idx]);
    setGameResult(ok ? 'correct' : 'wrong');
    if (ok) {
      await addXp(20);
      showToast('Susunan ayat tepat! +20 XP.');
    }
  };

  let runningGlobalIdx = 0;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">03. Tahfidz &amp; Setor Hafalan AI</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            Hafalan Per Ayat, Surat &amp; Halaman
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-2xl">
            Mode hafalan interaktif dengan penanda kata resmi dari Quran Lab TajweedFormer &amp; Nabr Live, Intip Kata, serta antrean murojaah SM-2.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] self-start">
          <button
            onClick={() => setTab('setor')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'setor'
                ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Setor Hafalan ({dueItems.length})
          </button>
          <button
            onClick={() => setTab('susun')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'susun'
                ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Susun Ayat
          </button>
        </div>
      </div>

      {tab === 'setor' ? (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Memorization Stage */}
          <div className="lg:col-span-8 space-y-4">
            {/* Scope Switcher */}
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E]">
                  {([
                    { id: 'ayat', label: 'Per Ayat' },
                    { id: 'surat', label: 'Per Surat' },
                    { id: 'halaman', label: 'Per Halaman' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setScope(opt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        scope === opt.id
                          ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                          : 'text-[#5E6E66] dark:text-[#8FA097]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E]">
                  {([
                    { id: 'full', label: 'Uji Penuh' },
                    { id: 'half', label: 'Sembunyi 50%' },
                    { id: 'show', label: 'Buka Semua' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setHideMode(m.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                        hideMode === m.id
                          ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                          : 'text-[#5E6E66] dark:text-[#8FA097]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {scope === 'halaman' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        const p = Math.max(1, selectedPage - 1);
                        setSelectedPage(p);
                        setPageInput(String(p));
                      }}
                      className="p-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] hover:bg-black/5 dark:hover:bg-white/5"
                      aria-label="Halaman sebelumnya"
                    >
                      <ChevronLeft className={`w-4 h-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
                    </button>
                    <form onSubmit={applyPageJump} className="inline-flex items-center gap-1.5">
                      <span className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Hal.</span>
                      <input
                        type="number"
                        min={1}
                        max={604}
                        value={pageInput}
                        onChange={(e) => setPageInput(e.target.value)}
                        className="w-16 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2 py-1.5 text-center text-xs font-mono tabular-nums"
                      />
                      <span className="text-xs text-[#5E6E66] dark:text-[#8FA097]">/ 604</span>
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold"
                      >
                        Buka
                      </button>
                    </form>
                    <button
                      onClick={() => {
                        const p = Math.min(604, selectedPage + 1);
                        setSelectedPage(p);
                        setPageInput(String(p));
                      }}
                      className="p-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] hover:bg-black/5 dark:hover:bg-white/5"
                      aria-label="Halaman berikutnya"
                    >
                      <ChevronRight className={`w-4 h-4 ${language === 'ar' ? 'rotate-180' : ''}`} />
                    </button>
                  </div>
                  <span className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    Halaman Mushaf Madinah ({toArabicDigits(selectedPage)})
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <select
                    value={selectedSurah}
                    onChange={(e) => {
                      setSelectedSurah(Number(e.target.value));
                      setSelectedAyahNum(1);
                      setActiveReviewId(null);
                    }}
                    className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs sm:text-sm font-medium"
                  >
                    {SURAHS.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {s.name} ({s.ayahCount} ayat)
                      </option>
                    ))}
                  </select>

                  {scope === 'ayat' && (
                    <select
                      value={selectedAyahNum}
                      onChange={(e) => setSelectedAyahNum(Number(e.target.value))}
                      className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs sm:text-sm font-medium"
                    >
                      {surahAyahsCache.map((a) => (
                        <option key={a.number} value={a.number}>
                          Ayat {toArabicDigits(a.number)} ({a.number})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {/* Primary Tahsin AI Engine */}
            {stageAyahs.length > 0 && (
              <UnifiedTahsinPanel
                surahNumber={engineSurahNum}
                ayahNumber={engineAyahNum}
                contextLabel="Tahfidz"
                onEngineResult={handleEngineResult}
                onNabrWordStatuses={handleNabrStatuses}
              />
            )}

            {/* Highlight Summary Strip */}
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800 dark:text-emerald-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Tepat <strong className="font-mono tabular-nums">{highlightStats.confirmed}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0F5132] dark:text-[#8AD1A8]">
                  <span className="w-2.5 h-2.5 rounded-full ring-2 ring-[#0F5132] dark:ring-[#7BC49A] bg-[#E8F1EC] dark:bg-[#173024]" />
                  Fokus <strong className="font-mono tabular-nums">{highlightStats.pending}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Catatan Tajwid <strong className="font-mono tabular-nums">{highlightStats.review}</strong>
                </span>
              </div>
              <span className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                {scope === 'halaman'
                  ? `Fokus AI: QS. ${engineSurahName}:${engineAyahNum}`
                  : `${stageAyahs.length} ayat aktif`}
              </span>
            </div>

            {/* Memorization Mushaf Surface */}
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FFFEFA] dark:bg-[#131A17] p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEFEC] dark:border-[#1E2823]">
                <div>
                  <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                    {scope === 'halaman'
                      ? `Mushaf Halaman ${toArabicDigits(selectedPage)} (${selectedPage})`
                      : scope === 'surat'
                        ? `Surah ${surahMeta.name} (${surahMeta.arabicName}) · Utuh`
                        : `QS. ${surahMeta.name} · Ayat ${toArabicDigits(selectedAyahNum)}`}
                  </p>
                  <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] flex items-center gap-1 mt-0.5">
                    {hideMode === 'show' ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>
                      {hideMode === 'show'
                        ? 'Semua kata terlihat. Ketuk kata untuk mendengar pelafalan.'
                        : 'Kata terbuka otomatis saat dikonfirmasi mesin atau diketuk untuk mengintip.'}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={peekNextWord}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Intip Kata</span>
                  </button>
                  <button
                    onClick={() => playQariAudio(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold"
                  >
                    {playingQari ? <Pause className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>Qari</span>
                  </button>
                  <button
                    onClick={resetStageHighlights}
                    title="Ulangi dari awal"
                    className="p-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {loadingPassage ? (
                <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#5E6E66]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memuat ayat...</span>
                </div>
              ) : (
                <div
                  dir="rtl"
                  className="font-arabic text-3xl sm:text-4xl leading-[2.45] max-h-[380px] overflow-y-auto space-y-3 py-1"
                >
                  {stageAyahs.map((grp, gIdx) => {
                    const showSurahBanner =
                      scope === 'halaman' &&
                      (gIdx === 0 || stageAyahs[gIdx - 1].surahNumber !== grp.surahNumber);
                    const words = grp.arabic.split(/\s+/).filter(Boolean);
                    return (
                      <React.Fragment key={`${grp.surahNumber}-${grp.number}`}>
                        {showSurahBanner && (
                          <div className="my-2 py-2 px-4 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-center font-arabic text-xl text-[#0F5132] dark:text-[#8AD1A8]">
                            {grp.surahArabicName || grp.surahName}
                          </div>
                        )}
                        <span className="inline">
                          {words.map((word, wIdx) => {
                            const gIdxNow = runningGlobalIdx++;
                            const wKey = `${grp.surahNumber}-${grp.number}-${wIdx}`;
                            const hl = getWordHighlightStatus({
                              surahNumber: grp.surahNumber,
                              ayahNumber: grp.number,
                              wordIndex: wIdx,
                              engineResult,
                              engineRef,
                              nabrState,
                            });
                            const shouldHideByMode =
                              hideMode === 'full' || (hideMode === 'half' && gIdxNow % 2 === 1);
                            const revealed =
                              !shouldHideByMode ||
                              revealedKeys.has(wKey) ||
                              hl.status === 'confirmed' ||
                              hl.status === 'review';

                            return (
                              <button
                                key={wKey}
                                type="button"
                                title={hl.reason}
                                onClick={() => {
                                  setRevealedKeys((prev) => {
                                    const next = new Set(prev);
                                    next.add(wKey);
                                    return next;
                                  });
                                  speakWord(word);
                                }}
                                className={`px-2 py-0.5 mx-0.5 my-1 rounded-xl transition-all cursor-pointer inline-block ${HIGHLIGHT_CLASS[hl.status]}`}
                              >
                                <span className={revealed ? '' : 'blur-md select-none opacity-45'}>
                                  {word}
                                </span>
                              </button>
                            );
                          })}
                          <span className="font-arabic text-[#A67C35] dark:text-[#DFC27D] text-2xl mx-1 select-none">
                            {formatAyahMarker(grp.number)}
                          </span>
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}

              {hideMode === 'show' && scope === 'ayat' && stageAyahs[0]?.translation && (
                <p className="text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] pt-2 border-t border-[#ECEFEC] dark:border-[#1E2823]">
                  &ldquo;{stageAyahs[0].translation}&rdquo;
                </p>
              )}

              {/* SM-2 Rating buttons when reviewing an item from the queue */}
              {activeQueueItem && (
                <div className="pt-4 border-t border-[#ECEFEC] dark:border-[#1E2823] flex flex-wrap gap-2.5">
                  <button
                    onClick={() => reviewTahfidzItem(activeQueueItem.id, 'ulang')}
                    className="flex-1 min-w-[100px] py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    Ulang Besok
                  </button>
                  <button
                    onClick={() => reviewTahfidzItem(activeQueueItem.id, 'lumayan')}
                    className="flex-1 min-w-[100px] py-2 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  >
                    Lumayan
                  </button>
                  <button
                    onClick={async () => {
                      await reviewTahfidzItem(activeQueueItem.id, 'lancar');
                      await addXp(15);
                    }}
                    className="flex-1 min-w-[100px] py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                  >
                    Lancar (+15 XP)
                  </button>
                </div>
              )}
            </div>

            {/* Local Self-Recording & Send to Teacher Review Queue */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    Rekam Setoran Mandiri
                  </h3>
                  {!recording ? (
                    <button
                      onClick={startSelfRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F5132] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3E26]"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>Rekam</span>
                    </button>
                  ) : (
                    <button
                      onClick={stopRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop (00:{String(elapsedSeconds).padStart(2, '0')})</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                  Audio tersimpan lokal di perangkat untuk cek hafalan pribadi.
                </p>
                {recordedUrl && !recording && (
                  <audio controls src={recordedUrl} className="w-full h-9" />
                )}
              </div>

              <form
                onSubmit={handleSubmitToTeacher}
                className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    Kirim Setoran ke Guru
                  </h3>
                  <span className="text-[11px] font-mono text-[#5E6E66] dark:text-[#8FA097]">
                    QS. {engineSurahName}:{engineAyahNum}
                  </span>
                </div>
                {submitClassOptions.length === 0 ? (
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                    Gabung atau buat kelas di menu <strong>Kelas</strong> untuk mengirim setoran ke guru.
                  </p>
                ) : (
                  <>
                    <select
                      value={targetClassId}
                      onChange={(e) => setTargetClassId(e.target.value)}
                      className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                    >
                      {submitClassOptions.map((c) => (
                        <option key={c.classId} value={c.classId}>
                          {c.className}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      maxLength={240}
                      value={studentNote}
                      onChange={(e) => setStudentNote(e.target.value)}
                      placeholder="Catatan hafalan (opsional)"
                      className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F5132] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitting ? 'Mengirim...' : 'Kirim ke Antrean Guru'}</span>
                    </button>
                  </>
                )}
                {submitMsg && (
                  <p
                    className={`text-[11px] flex items-center gap-1.5 ${
                      submitMsg.ok ? 'text-[#0F5132] dark:text-[#7BC49A]' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {submitMsg.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    <span>{submitMsg.text}</span>
                  </p>
                )}
              </form>
            </div>
          </div>

          {/* Right Sidebar: Add & Murojaah SM-2 Queue */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Tambah Ayat ke Antrean Murojaah
              </h2>
              <div className="flex gap-2">
                <select
                  value={addSurah}
                  onChange={(e) => setAddSurah(Number(e.target.value))}
                  className="flex-1 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2.5 py-2 text-xs sm:text-sm min-w-0"
                >
                  {SURAHS.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.number}. {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={286}
                  value={addAyah}
                  onChange={(e) => setAddAyah(Number(e.target.value))}
                  className="w-16 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-2 py-2 text-xs sm:text-sm font-mono tabular-nums"
                />
                <button
                  onClick={() => {
                    const m = SURAHS.find((s) => s.number === addSurah) ?? SURAHS[0];
                    addTahfidzItem(m.number, m.name, Math.max(1, Math.min(m.ayahCount, addAyah)));
                  }}
                  aria-label="Tambah hafalan"
                  className="p-2.5 rounded-xl bg-[#0F5132] text-white hover:bg-[#0B3E26] shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {(() => {
              const qc =
                language === 'en'
                  ? {
                      title: 'Review Queue',
                      dueCount: `${dueItems.length} due`,
                      all: 'All',
                      due: 'Due Today',
                      mutqin: 'Mutqin',
                      emptyAll: 'Add verses above or from Tafhim to build your automatic review schedule.',
                      emptyFilter: 'No verses match this filter yet.',
                      stageLabel: { baru: 'New', proses: 'Learning', kuat: 'Strong', mutqin: 'Mutqin' },
                      overdue: 'Overdue',
                      dueToday: 'Due today',
                      nextPrefix: 'Next',
                      deleteAria: 'Remove from queue',
                      deletedToast: 'Removed from review queue.',
                    }
                  : language === 'ar'
                    ? {
                        title: 'قائمة المراجعة',
                        dueCount: `${dueItems.length} مستحق`,
                        all: 'الكل',
                        due: 'مستحق اليوم',
                        mutqin: 'متقن',
                        emptyAll: 'أضف آيات من الأعلى أو من صفحة التفهيم لجدولة المراجعة التلقائية.',
                        emptyFilter: 'لا توجد آيات مطابقة لهذا التصنيف حالياً.',
                        stageLabel: { baru: 'جديد', proses: 'قيد الحفظ', kuat: 'قوي', mutqin: 'متقن' },
                        overdue: 'متأخر',
                        dueToday: 'مستحق اليوم',
                        nextPrefix: 'المراجعة',
                        deleteAria: 'حذف من القائمة',
                        deletedToast: 'تم حذف الآية من قائمة المراجعة.',
                      }
                    : {
                        title: 'Antrean Murojaah',
                        dueCount: `${dueItems.length} jatuh tempo`,
                        all: 'Semua',
                        due: 'Jatuh Tempo',
                        mutqin: 'Mutqin',
                        emptyAll: 'Tambahkan ayat dari atas atau dari menu Tafhim untuk jadwal murojaah otomatis.',
                        emptyFilter: 'Belum ada ayat pada filter ini.',
                        stageLabel: { baru: 'Baru', proses: 'Proses', kuat: 'Kuat', mutqin: 'Mutqin' },
                        overdue: 'Terlewat',
                        dueToday: 'Hari ini',
                        nextPrefix: 'Ulang',
                        deleteAria: 'Hapus dari antrean',
                        deletedToast: 'Ayat dihapus dari antrean murojaah.',
                      };
              const stageKeys: Array<'baru' | 'proses' | 'kuat' | 'mutqin'> = ['baru', 'proses', 'kuat', 'mutqin'];
              const filterTabs: Array<{ id: 'all' | 'due' | 'mutqin'; label: string; count: number }> = [
                { id: 'all', label: qc.all, count: tahfidzItems.length },
                { id: 'due', label: qc.due, count: dueItems.length },
                { id: 'mutqin', label: qc.mutqin, count: stageCounts.mutqin },
              ];

              return (
                <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                      {qc.title} ({tahfidzItems.length})
                    </h2>
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        dueItems.length > 0
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-[#5E6E66] dark:text-[#8FA097]'
                      }`}
                    >
                      {qc.dueCount}
                    </span>
                  </div>

                  {/* Stage summary counters */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {stageKeys.map((key) => (
                      <div
                        key={key}
                        className="rounded-xl bg-[#F4F7F4] dark:bg-[#18211D] px-2 py-1.5 text-center"
                      >
                        <p className="text-xs font-semibold tabular-nums text-[#17211C] dark:text-[#EEF2EE]">
                          {stageCounts[key]}
                        </p>
                        <p className="text-[10px] text-[#5E6E66] dark:text-[#8FA097] truncate">
                          {qc.stageLabel[key]}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Filter tabs */}
                  <div className="flex items-center gap-1 rounded-xl bg-[#F1F5F2] dark:bg-[#0E1411] p-1">
                    {filterTabs.map((ft) => (
                      <button
                        key={ft.id}
                        type="button"
                        onClick={() => setQueueFilter(ft.id)}
                        className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap tabular-nums ${
                          queueFilter === ft.id
                            ? 'bg-white dark:bg-[#1B2621] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                            : 'text-[#5E6E66] dark:text-[#8FA097] hover:text-[#17211C] dark:hover:text-[#EEF2EE]'
                        }`}
                      >
                        {ft.label} ({ft.count})
                      </button>
                    ))}
                  </div>

                  {tahfidzItems.length === 0 ? (
                    <p className="text-xs sm:text-sm text-[#5E6E66] dark:text-[#8FA097] py-3">
                      {qc.emptyAll}
                    </p>
                  ) : sortedQueue.length === 0 ? (
                    <p className="text-xs sm:text-sm text-[#5E6E66] dark:text-[#8FA097] py-3">
                      {qc.emptyFilter}
                    </p>
                  ) : (
                    <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] max-h-[380px] overflow-y-auto">
                      {sortedQueue.map((item) => {
                        const isOverdue = item.nextReviewDate < today;
                        const isDueToday = item.nextReviewDate === today;
                        return (
                          <div
                            key={item.id}
                            className={`flex items-center gap-1 rounded-xl transition-colors ${
                              activeReviewId === item.id
                                ? 'bg-[#E8F1EC] dark:bg-[#173024]'
                                : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveReviewId(item.id);
                                setScope('ayat');
                                setSelectedSurah(item.surahNumber);
                                setSelectedAyahNum(item.ayahNumber);
                                setHideMode('full');
                              }}
                              className="flex-1 min-w-0 py-3 ps-2.5 pe-1 flex items-center justify-between gap-2 text-start"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                                  QS. {item.surahName}{' '}
                                  <span className="font-arabic text-base text-[#A67C35] dark:text-[#DFC27D]">
                                    {formatAyahMarker(item.ayahNumber)}
                                  </span>
                                </p>
                                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] flex flex-wrap items-center gap-1.5">
                                  <span>{qc.stageLabel[item.stage]}</span>
                                  <span>·</span>
                                  {isOverdue ? (
                                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                                      {qc.overdue} ({item.nextReviewDate})
                                    </span>
                                  ) : isDueToday ? (
                                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                                      {qc.dueToday}
                                    </span>
                                  ) : (
                                    <span>
                                      {qc.nextPrefix} {item.nextReviewDate}
                                    </span>
                                  )}
                                </p>
                              </div>
                              <span className="text-xs font-mono tabular-nums text-[#0F5132] dark:text-[#7BC49A] shrink-0">
                                {item.reviewCount}x
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (activeReviewId === item.id) {
                                  setActiveReviewId(null);
                                }
                                void deleteTahfidzItem(item.id).then(() => {
                                  showToast(qc.deletedToast);
                                });
                              }}
                              aria-label={qc.deleteAria}
                              title={qc.deleteAria}
                              className="p-2 me-1 rounded-lg text-[#708077] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      ) : (
        <div className="max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={gameSurah}
              onChange={(e) => setGameSurah(Number(e.target.value))}
              className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#131A17] px-3 py-2 text-sm"
            >
              {[1, 94, 103, 108, 112, 113, 114].map((n) => {
                const s = SURAHS.find((x) => x.number === n)!;
                return (
                  <option key={n} value={n}>
                    {s.number}. {s.name}
                  </option>
                );
              })}
            </select>
            <span className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
              Ayat {toArabicDigits(gameAyahIdx + 1)} dari {toArabicDigits(gameAyahs.length)}
            </span>
          </div>

          {currentGameAyah && (
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-6">
              <div>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Susun kata Arab berikut sesuai arti:</p>
                <p className="mt-1.5 text-base font-medium text-[#17211C] dark:text-[#EEF2EE]">
                  &ldquo;{currentGameAyah.translation}&rdquo;
                </p>
              </div>

              <div
                className="min-h-[84px] rounded-2xl border border-dashed border-[#B7C4BA] dark:border-[#36473F] bg-[#F7F9F7] dark:bg-[#0F1512] p-4 flex flex-wrap gap-2 justify-start"
                dir="rtl"
              >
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
                      className="font-arabic text-2xl px-3 py-1 rounded-xl bg-[#0F5132] text-white"
                    >
                      {item.word}
                    </button>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-2 justify-start" dir="rtl">
                {bank.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setBank((b) => b.filter((x) => x.id !== item.id));
                      setChosen((c) => [...c, item]);
                      setGameResult(null);
                    }}
                    className="font-arabic text-2xl px-3 py-1 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-[#17211C] dark:text-[#EEF2EE] hover:border-[#0F5132]"
                  >
                    {item.word}
                  </button>
                ))}
              </div>

              {gameResult && (
                <div
                  className={`rounded-xl p-3 text-sm font-medium flex items-center gap-2 ${
                    gameResult === 'correct'
                      ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  }`}
                >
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Acak Ulang</span>
                </button>
                <div className="flex gap-2">
                  {gameResult === 'correct' && gameAyahIdx + 1 < gameAyahs.length ? (
                    <button
                      onClick={() => resetGameRound(gameAyahIdx + 1)}
                      className="px-5 py-2 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26]"
                    >
                      Ayat Berikutnya
                    </button>
                  ) : (
                    <button
                      onClick={checkOrder}
                      disabled={chosen.length !== expectedWords.length}
                      className="px-5 py-2 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] disabled:opacity-40"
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
