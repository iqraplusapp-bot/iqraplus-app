import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchSurahAyahs } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import type { EngineResult } from '../lib/tajweedEngine';
import { formatAyahMarker, highlightTajwidWords, TAJWID_LEGEND, toArabicDigits } from '../lib/tajwid';
import { countEngineFlags, getWordHighlightStatus, type MushafWordHighlight } from '../lib/wordHighlight';
import type { NabrWordHighlightState } from './NabrTahsinPanel';
import { UnifiedTahsinPanel } from './UnifiedTahsinPanel';
import { playArabicWithFallback } from '../lib/qariAudio';

const HIGHLIGHT_CLASS: Record<MushafWordHighlight, string> = {
  none: 'text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]',
  pending:
    'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] ring-2 ring-[#0F5132] dark:ring-[#7BC49A] shadow-xs',
  confirmed: 'bg-emerald-100 dark:bg-emerald-900/55 text-emerald-900 dark:text-emerald-200',
  review:
    'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 underline decoration-wavy decoration-rose-500 underline-offset-4',
};

export const TadarusView: React.FC = () => {
  const {
    isPro,
    khatamPlan,
    saveKhatamPlan,
    tadarusLogs,
    addTadarusLog,
    tahsinLogs,
    myClasses,
    joinedClasses,
    submitRecitationForReview,
    addXp,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'tahsin' | 'khatam'>('tahsin');
  const [studioMode, setStudioMode] = useState<'live' | 'focus'>('live');
  const [selectedSurah, setSelectedSurah] = useState(1);
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [surahSource, setSurahSource] = useState<'online' | 'cache' | 'offline'>('offline');
  const [selectedAyahNum, setSelectedAyahNum] = useState(1);
  const [showTajwid, setShowTajwid] = useState(true);

  // Authoritative engine highlight states (strictly from TajweedFormer post-take flags or Nabr Live TILAWA_RESULT)
  const [engineResult, setEngineResult] = useState<EngineResult | null>(null);
  const [engineRef, setEngineRef] = useState<{ surahNumber: number; ayahNumber: number } | null>(null);
  const [nabrState, setNabrState] = useState<NabrWordHighlightState | null>(null);

  // Self-recording playback state (local only, never uploaded to server)
  const [recording, setRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastDurationSec, setLastDurationSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [playingQari, setPlayingQari] = useState(false);
  const [slowQari, setSlowQari] = useState(false);

  // Submit to teacher review queue state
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

  // Khatam logging form state
  const [logSurah, setLogSurah] = useState(1);
  const [fromAyah, setFromAyah] = useState(1);
  const [toAyah, setToAyah] = useState(7);
  const [pagesRead, setPagesRead] = useState(2);
  const [logNote, setLogNote] = useState('');
  const [targetDaysInput, setTargetDaysInput] = useState(30);

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const qariAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!targetClassId && submitClassOptions.length > 0) {
      setTargetClassId(submitClassOptions[0].classId);
    }
  }, [submitClassOptions, targetClassId]);

  useEffect(() => {
    let active = true;
    fetchSurahAyahs(selectedSurah).then((res) => {
      if (active) {
        setAyahs(res.ayahs);
        setSurahSource(res.source);
        setSelectedAyahNum(res.ayahs[0]?.number ?? 1);
        setEngineResult(null);
        setEngineRef(null);
        setNabrState(null);
        setSubmitMsg(null);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedSurah]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (qariAudioRef.current) qariAudioRef.current.pause();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const visibleAyahs = useMemo(() => {
    if (ayahs.length === 0) return [];
    const startIdx = Math.max(0, ayahs.findIndex((a) => a.number === selectedAyahNum));
    return studioMode === 'live'
      ? ayahs.slice(startIdx, startIdx + 7)
      : ayahs.slice(startIdx, startIdx + 1);
  }, [ayahs, selectedAyahNum, studioMode]);

  const surahMeta = SURAHS.find((s) => s.number === selectedSurah) ?? SURAHS[0];
  const currentAyah = ayahs.find((a) => a.number === selectedAyahNum) ?? ayahs[0];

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

  const clearHighlights = () => {
    setEngineResult(null);
    setEngineRef(null);
    setNabrState(null);
  };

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
      showToast('Izin mikrofon diperlukan untuk merekam suara mandiri.');
    }
  };

  const speakWord = async (arabicWord: string) => {
    playArabicWithFallback({
      text: arabicWord,
      slow: true,
    });
  };

  const playReferenceAudio = (slow = false) => {
    if (playingQari && qariAudioRef.current) {
      qariAudioRef.current.pause();
      setPlayingQari(false);
      return;
    }
    if (!currentAyah) {
      showToast('Audio rujukan membutuhkan koneksi internet.');
      return;
    }
    setSlowQari(slow);
    playArabicWithFallback({
      text: currentAyah.arabic,
      preferredUrl: currentAyah.audioUrl,
      surahNumber: selectedSurah,
      ayahNumber: currentAyah.number,
      slow,
      audioRef: qariAudioRef,
      onStart: () => setPlayingQari(true),
      onEnd: () => setPlayingQari(false),
      onError: () => {
        setPlayingQari(false);
        showToast('Gagal memutar audio qari.');
      },
    });
  };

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
      surahNumber: selectedSurah,
      ayahNumber: selectedAyahNum,
      surahName: surahMeta.name,
      source: activeSource,
      flagCount,
      durationSec: lastDurationSec,
      studentNote: studentNote.trim() || undefined,
    });
    setSubmitMsg({ ok: res.ok, text: res.message });
    if (res.ok) setStudentNote('');
    setSubmitting(false);
  };

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const m = SURAHS.find((s) => s.number === logSurah) ?? SURAHS[0];
    const safeTo = Math.max(fromAyah, Math.min(m.ayahCount, toAyah));
    await addTadarusLog({
      surahNumber: m.number,
      surahName: m.name,
      fromAyah,
      toAyah: safeTo,
      pagesRead: Math.max(0.5, pagesRead),
      juz: m.startJuz,
      note: logNote.trim() || undefined,
      dateKey: new Date().toISOString().slice(0, 10),
    });
    await addXp(10);
    setLogNote('');
  };

  const highlightStats = useMemo(() => {
    const nabrActive = nabrState && nabrState.surahNumber === selectedSurah;
    const confirmed = nabrActive ? nabrState.confirmedKeys.length : 0;
    const pending = nabrActive ? nabrState.pendingKeys.length : 0;
    const review = nabrActive
      ? nabrState.substitutedKeys.length
      : countEngineFlags(engineResult);
    return { confirmed, pending, review, engineActive: Boolean(nabrActive || engineResult) };
  }, [nabrState, selectedSurah, engineResult]);

  const dailyTarget = khatamPlan ? (khatamPlan.totalPages / khatamPlan.targetDays).toFixed(1) : '20.1';
  const khatamPct = khatamPlan ? Math.min(100, (khatamPlan.completedPages / khatamPlan.totalPages) * 100) : 0;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">02. Tadarus &amp; Tahsin AI</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            Studio Mushaf &amp; Penanda Kata Tajwid
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-2xl">
            Penanda kata langsung di dalam mushaf bersumber dari mesin resmi Quran Lab TajweedFormer (pasca-bacaan) dan Nabr Live (Pro).
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] self-start">
          <button
            onClick={() => setTab('tahsin')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'tahsin'
                ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Studio Tahsin AI
          </button>
          <button
            onClick={() => setTab('khatam')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'khatam'
                ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Setor Khatam
          </button>
        </div>
      </div>

      {tab === 'tahsin' ? (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Main Studio Column */}
          <div className="lg:col-span-8 space-y-4">
            {/* Control Toolbar */}
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={selectedSurah}
                onChange={(e) => setSelectedSurah(Number(e.target.value))}
                className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#131A17] px-3 py-2 text-xs sm:text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]"
              >
                {SURAHS.map((s) => (
                  <option key={s.number} value={s.number}>
                    {s.number}. {s.name} ({s.ayahCount} ayat)
                  </option>
                ))}
              </select>

              <select
                value={selectedAyahNum}
                onChange={(e) => {
                  setSelectedAyahNum(Number(e.target.value));
                  clearHighlights();
                  setSubmitMsg(null);
                }}
                className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#131A17] px-3 py-2 text-xs sm:text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]"
              >
                {ayahs.map((a) => (
                  <option key={a.number} value={a.number}>
                    Mulai Ayat {toArabicDigits(a.number)} ({a.number})
                  </option>
                ))}
              </select>

              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
                  surahSource === 'online'
                    ? 'bg-[#E8F1EC] text-[#0F5132] dark:bg-[#173024] dark:text-[#8AD1A8]'
                    : surahSource === 'cache'
                      ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {surahSource === 'online' ? 'Online' : surahSource === 'cache' ? 'Cache Offline' : 'Bawaan Offline'}
              </span>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] ms-auto">
                <button
                  onClick={() => setStudioMode('live')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    studioMode === 'live'
                      ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                      : 'text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  7 Ayat
                </button>
                <button
                  onClick={() => setStudioMode('focus')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    studioMode === 'focus'
                      ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                      : 'text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  Fokus 1 Ayat
                </button>
              </div>
            </div>

            {/* Primary Tahsin AI Engine (Free: Quran Lab + OpenRouter Free Tutor | Pro: Nabr Live) */}
            <UnifiedTahsinPanel
              surahNumber={selectedSurah}
              ayahNumber={selectedAyahNum}
              contextLabel="Tadarus"
              onEngineResult={handleEngineResult}
              onNabrWordStatuses={handleNabrStatuses}
            />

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

              {highlightStats.engineActive && (
                <button
                  onClick={clearHighlights}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097] hover:text-[#17211C] dark:hover:text-[#EEF2EE]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Penanda</span>
                </button>
              )}
            </div>

            {/* Interactive Mushaf Canvas with Authoritative Word Highlighting */}
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FFFEFA] dark:bg-[#131A17] p-5 sm:p-7 space-y-5">
              {/* Passage Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEFEC] dark:border-[#1E2823]">
                <div>
                  <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                    QS. {surahMeta.name} ({surahMeta.arabicName}) ·{' '}
                    {studioMode === 'live' && visibleAyahs.length > 1
                      ? `Ayat ${visibleAyahs[0]?.number}–${visibleAyahs[visibleAyahs.length - 1]?.number}`
                      : `Ayat ${selectedAyahNum}`}
                  </p>
                  <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    Ketuk kata Arab untuk mendengar pelafalan rujukan
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => playReferenceAudio(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F] transition-colors"
                  >
                    {playingQari && !slowQari ? <Pause className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>Qari</span>
                  </button>
                  <button
                    onClick={() => playReferenceAudio(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold text-[#314038] dark:text-[#C4D3CB]"
                  >
                    <Play className="w-3 h-3" />
                    <span>0.75x</span>
                  </button>
                </div>
              </div>

              {/* Word-by-word Mushaf Surface */}
              <div
                dir="rtl"
                className="font-arabic text-3xl sm:text-4xl leading-[2.45] flex flex-wrap gap-x-2 gap-y-3 py-2 max-h-[360px] overflow-y-auto"
              >
                {visibleAyahs.map((ayah) => {
                  const words = ayah.arabic.split(/\s+/).filter(Boolean);
                  return (
                    <React.Fragment key={ayah.number}>
                      {words.map((word, wIdx) => {
                        const hl = getWordHighlightStatus({
                          surahNumber: selectedSurah,
                          ayahNumber: ayah.number,
                          wordIndex: wIdx,
                          engineResult,
                          engineRef,
                          nabrState,
                        });
                        const tajwidRule =
                          showTajwid && hl.status === 'none'
                            ? highlightTajwidWords(word)[0]?.rule
                            : 'normal';

                        return (
                          <button
                            key={`${ayah.number}-${wIdx}`}
                            type="button"
                            title={hl.reason}
                            onClick={() => speakWord(word)}
                            className={`px-2 py-0.5 rounded-xl transition-all duration-200 cursor-pointer ${
                              HIGHLIGHT_CLASS[hl.status]
                            } ${tajwidRule && tajwidRule !== 'normal' ? `tajwid-${tajwidRule}` : ''}`}
                          >
                            {word}
                          </button>
                        );
                      })}
                      <span
                        aria-label={`Ayat ${ayah.number}`}
                        className="font-arabic text-[#A67C35] dark:text-[#DFC27D] text-2xl sm:text-3xl self-center mx-1 select-none"
                      >
                        {formatAyahMarker(ayah.number)}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Toggle Tajwid Coloring */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showTajwid}
                    onChange={(e) => setShowTajwid(e.target.checked)}
                    className="accent-[#0F5132]"
                  />
                  <span>Warna Tajwid</span>
                </label>
                <span>
                  {highlightStats.engineActive
                    ? 'Menampilkan penanda resmi mesin Tahsin AI'
                    : 'Jalankan sesi Tahsin AI di atas untuk menyorot kata langsung di mushaf'}
                </span>
              </div>

              {/* Focus ayah translation/latin */}
              {currentAyah && (
                <div className="pt-3 border-t border-[#ECEFEC] dark:border-[#1E2823] space-y-1">
                  <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">{currentAyah.latin}</p>
                  <p className="text-xs sm:text-sm text-[#4F5E56] dark:text-[#B0BFB7]">{currentAyah.translation}</p>
                </div>
              )}

              {showTajwid && (
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                  {TAJWID_LEGEND.map((item) => (
                    <span key={item.key} className="inline-flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${item.colorClass}`} />
                      <span>{item.label}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Self-Recording Playback & Send to Teacher Review Queue */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    Rekam Suara Mandiri
                  </h3>
                  {!recording ? (
                    <button
                      onClick={startSelfRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F5132] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3E26] transition-colors"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>Rekam</span>
                    </button>
                  ) : (
                    <button
                      onClick={stopRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop (00:{String(elapsedSeconds).padStart(2, '0')})</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                  Audio rekaman disimpan lokal di perangkat ini untuk evaluasi mandiri (tidak diunggah ke cloud).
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
                    Kirim ke Antrean Guru
                  </h3>
                  <span className="text-[11px] font-mono text-[#5E6E66] dark:text-[#8FA097]">
                    QS. {surahMeta.name}:{selectedAyahNum}
                  </span>
                </div>
                {submitClassOptions.length === 0 ? (
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                    Gabung atau buat kelas di menu <strong>Kelas</strong> untuk mengirim metadata setoran ke guru.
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
                      placeholder="Catatan untuk guru (opsional)"
                      className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F5132] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitting ? 'Mengirim...' : 'Kirim Setoran ke Guru'}</span>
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

          {/* Right Sidebar: Highlight Guide & Recent Tahsin Logs */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Panduan Penanda Kata
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Hijau (Tepat):</strong> Dikonfirmasi oleh Nabr Live saat dibaca.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full ring-2 ring-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Bingkai Hijau:</strong> Kata yang sedang dibaca pada sesi live.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-amber-500 mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Kuning / Garis Merah:</strong> Catatan tajwid dari TajweedFormer (pasca-bacaan) atau penggantian kata Nabr.
                  </p>
                </div>
              </div>
              <p className="text-[11px] rounded-xl bg-[#F4F7F4] dark:bg-[#19221E] text-[#4F5E56] dark:text-[#9FB0A7] p-2.5">
                Sorotan kata murni berasal dari sinyal akustik resmi tanpa pencocokan teks LLM.
              </p>
            </div>

            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Riwayat Evaluasi Tahsin
              </h3>
              {tahsinLogs.length === 0 ? (
                <p className="text-xs sm:text-sm text-[#5E6E66] dark:text-[#8FA097]">
                  Belum ada riwayat tahsin tersimpan. Selesaikan satu sesi pada panel Tahsin AI di atas.
                </p>
              ) : (
                <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
                  {tahsinLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="py-3">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                          QS. {log.surahName} : {log.ayahNumber}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                          {log.overallScore}/100
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#5E6E66] dark:text-[#8FA097] line-clamp-2">{log.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Khatam Planner & Progress */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    Rencana Khatam 30 Juz
                  </h2>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] mt-0.5">
                    {khatamPlan
                      ? `Target ${khatamPlan.targetDays} hari · ±${dailyTarget} halaman/hari`
                      : 'Atur target hari khatam untuk melacak progres Anda.'}
                  </p>
                </div>
                <span className="font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                  {khatamPct.toFixed(0)}%
                </span>
              </div>

              <div className="h-2.5 rounded-full bg-[#DCE3DD] dark:bg-[#24302A] overflow-hidden">
                <div className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all" style={{ width: `${khatamPct}%` }} />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="number"
                  min={7}
                  max={365}
                  value={targetDaysInput}
                  onChange={(e) => setTargetDaysInput(Number(e.target.value))}
                  className="w-24 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                />
                <span className="text-xs text-[#5E6E66] dark:text-[#8FA097]">hari</span>
                <button
                  onClick={() => saveKhatamPlan(targetDaysInput)}
                  className="px-4 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  Simpan Target
                </button>
              </div>
            </div>

            <form
              onSubmit={handleLogSubmit}
              className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4"
            >
              <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Setor Bacaan Harian
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">Surah</label>
                  <select
                    value={logSurah}
                    onChange={(e) => setLogSurah(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
                  >
                    {SURAHS.map((s) => (
                      <option key={s.number} value={s.number}>{s.number}. {s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">Jumlah Halaman</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="60"
                    value={pagesRead}
                    onChange={(e) => setPagesRead(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">Dari Ayat</label>
                  <input
                    type="number"
                    min={1}
                    value={fromAyah}
                    onChange={(e) => setFromAyah(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">Sampai Ayat</label>
                  <input
                    type="number"
                    min={fromAyah}
                    value={toAyah}
                    onChange={(e) => setToAyah(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <input
                type="text"
                maxLength={300}
                value={logNote}
                onChange={(e) => setLogNote(e.target.value)}
                placeholder="Catatan singkat (opsional)"
                className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] transition-colors"
              >
                Simpan Setoran
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Riwayat Setoran Tadarus
            </h3>
            {tadarusLogs.length === 0 ? (
              <p className="text-sm text-[#5E6E66] dark:text-[#8FA097]">
                Belum ada setoran tadarus tercatat.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
                {tadarusLogs.map((l) => (
                  <div key={l.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                        QS. {l.surahName} : {l.fromAyah}–{l.toAyah}
                      </p>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                        {l.dateKey} · Juz {l.juz}{l.note ? ` · ${l.note}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#0F5132] dark:text-[#7BC49A] tabular-nums shrink-0">
                      +{l.pagesRead} hlm
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
