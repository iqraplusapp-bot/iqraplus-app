import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchSurahAyahs } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import { formatAyahMarker, highlightTajwidWords, TAJWID_LEGEND, toArabicDigits } from '../lib/tajwid';
import {
  alignSpokenChunk,
  normalizeArabic,
  type AlignedWord,
  type WordMatchStatus,
} from '../lib/recitationMatcher';

interface TahsinEvaluation {
  overallScore: number;
  makhrajScore: number;
  tajwidScore: number;
  fluencyScore: number;
  summary: string;
  corrections: { segment: string; rule: string; status: string; tip: string }[];
  nextDrill: string;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [idx: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const WORD_STATUS_CLASS: Record<WordMatchStatus, string> = {
  pending: 'text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]',
  active:
    'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] ring-2 ring-[#0F5132] dark:ring-[#7BC49A] shadow-xs',
  correct: 'bg-emerald-100 dark:bg-emerald-900/55 text-emerald-900 dark:text-emerald-200',
  close:
    'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 underline decoration-amber-500 decoration-2 underline-offset-4',
  error:
    'bg-rose-100 dark:bg-rose-900/50 text-rose-900 dark:text-rose-200 underline decoration-wavy decoration-rose-500 underline-offset-4',
};

export const TadarusView: React.FC = () => {
  const {
    language,
    khatamPlan,
    saveKhatamPlan,
    tadarusLogs,
    addTadarusLog,
    tahsinLogs,
    addTahsinLog,
    addXp,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'tahsin' | 'khatam'>('tahsin');
  const [studioMode, setStudioMode] = useState<'live' | 'focus'>('live');
  const [selectedSurah, setSelectedSurah] = useState(1);
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [selectedAyahNum, setSelectedAyahNum] = useState(1);
  const [showTajwid, setShowTajwid] = useState(true);
  const [blindMode, setBlindMode] = useState(false); // Mode Hafalan: samarkan kata yg belum dibaca
  const [autoAdvance, setAutoAdvance] = useState(true);

  // Live auto-follow word alignment state
  const [alignedWords, setAlignedWords] = useState<AlignedWord[]>([]);
  const [cursorIndex, setCursorIndex] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [sttSupported] = useState(() => getSpeechRecognitionCtor() !== null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [waveLevels, setWaveLevels] = useState<number[]>(Array(18).fill(14));

  // Audio recording & playback state
  const [recording, setRecording] = useState(false);
  const [recitedText, setRecitedText] = useState('');
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMime, setAudioMime] = useState('audio/webm');
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [playingQari, setPlayingQari] = useState(false);
  const [slowQari, setSlowQari] = useState(false);

  // Deep AI evaluation state
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<TahsinEvaluation | null>(null);
  const [transcription, setTranscription] = useState<string | null>(null);

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recordingRef = useRef(false);
  const cursorRef = useRef(0);
  const wordsRef = useRef<AlignedWord[]>([]);
  const processedFinalLenRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const qariAudioRef = useRef<HTMLAudioElement | null>(null);
  const wordElsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  // Khatam logging form state
  const [logSurah, setLogSurah] = useState(1);
  const [fromAyah, setFromAyah] = useState(1);
  const [toAyah, setToAyah] = useState(7);
  const [pagesRead, setPagesRead] = useState(2);
  const [logNote, setLogNote] = useState('');
  const [targetDaysInput, setTargetDaysInput] = useState(30);

  // Build aligned words list from loaded ayahs starting at selectedAyahNum (up to 7 ayahs window for smooth auto-follow)
  const visibleAyahs = useMemo(() => {
    if (ayahs.length === 0) return [];
    const startIdx = Math.max(0, ayahs.findIndex((a) => a.number === selectedAyahNum));
    return studioMode === 'live'
      ? ayahs.slice(startIdx, startIdx + 7)
      : ayahs.slice(startIdx, startIdx + 1);
  }, [ayahs, selectedAyahNum, studioMode]);

  const rebuildWords = useCallback((targetAyahs: AyahData[]) => {
    const built: AlignedWord[] = [];
    for (const a of targetAyahs) {
      const toks = a.arabic.split(/\s+/).filter(Boolean);
      toks.forEach((tok, idx) => {
        built.push({
          key: `${a.number}-${idx}`,
          ayahNumber: a.number,
          wordIndex: idx,
          arabic: tok,
          normalized: normalizeArabic(tok),
          status: built.length === 0 ? 'active' : 'pending',
        });
      });
    }
    wordsRef.current = built;
    cursorRef.current = 0;
    setAlignedWords(built);
    setCursorIndex(0);
    setLiveTranscript('');
    setFinalTranscript('');
    processedFinalLenRef.current = 0;
  }, []);

  useEffect(() => {
    let active = true;
    fetchSurahAyahs(selectedSurah).then((res) => {
      if (active) {
        setAyahs(res.ayahs);
        setSelectedAyahNum(res.ayahs[0]?.number ?? 1);
        setEvaluation(null);
        setTranscription(null);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedSurah]);

  useEffect(() => {
    rebuildWords(visibleAyahs);
  }, [visibleAyahs, rebuildWords]);

  useEffect(() => {
    return () => {
      recordingRef.current = false;
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
      if (qariAudioRef.current) qariAudioRef.current.pause();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const surahMeta = SURAHS.find((s) => s.number === selectedSurah) ?? SURAHS[0];
  const currentAyah = ayahs.find((a) => a.number === selectedAyahNum) ?? ayahs[0];

  const scrollToWord = (key: string) => {
    const el = wordElsRef.current[key];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  };

  const stopVisualizers = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setWaveLevels(Array(18).fill(14));
  };

  const stopRecording = useCallback(() => {
    recordingRef.current = false;
    setRecording(false);
    stopVisualizers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startLiveRecording = async () => {
    setAnalysisError(null);
    setEvaluation(null);
    setTranscription(null);
    setAudioBase64(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    // If all words already processed, reset cursor cleanly
    if (cursorRef.current >= wordsRef.current.length) {
      rebuildWords(visibleAyahs);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Setup live waveform analyser
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!recordingRef.current) return;
          analyser.getByteFrequencyData(data);
          const bars: number[] = [];
          for (let i = 0; i < 18; i++) {
            const val = data[i % data.length] ?? 0;
            bars.push(Math.max(12, Math.min(100, Math.round((val / 255) * 100))));
          }
          setWaveLevels(bars);
          rafRef.current = requestAnimationFrame(tick);
        };
        recordingRef.current = true;
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        recordingRef.current = true;
      }

      // Setup audio recorder for deep AI Tahsin analysis
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setAudioMime(mr.mimeType || 'audio/webm');
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = String(reader.result || '');
          const base64 = result.includes(',') ? result.split(',')[1] : '';
          setAudioBase64(base64 || null);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };
      mr.start();
      mediaRecorderRef.current = mr;

      // Setup elapsed timer
      setElapsedSeconds(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);

      // Setup real-time Arabic Speech Recognition for instant auto-follow color marking
      const RecognitionCtor = getSpeechRecognitionCtor();
      if (RecognitionCtor) {
        const rec = new RecognitionCtor();
        rec.lang = 'ar-SA';
        rec.continuous = true;
        rec.interimResults = true;
        processedFinalLenRef.current = 0;

        rec.onresult = (ev) => {
          let allFinal = '';
          let interim = '';
          for (let i = 0; i < ev.results.length; i++) {
            const res = ev.results[i];
            const chunk = res[0]?.transcript ?? '';
            if (res.isFinal) allFinal += ` ${chunk}`;
            else interim += ` ${chunk}`;
          }

          const cleanFinal = allFinal.trim();
          const cleanInterim = interim.trim();
          setFinalTranscript(cleanFinal);
          setLiveTranscript(cleanInterim || cleanFinal);

          // Align newly finalized tokens permanently
          const finalTokens = cleanFinal.split(/\s+/).filter(Boolean);
          if (finalTokens.length > processedFinalLenRef.current) {
            const newTokens = finalTokens.slice(processedFinalLenRef.current);
            processedFinalLenRef.current = finalTokens.length;
            const { nextWords, nextCursor, lastMatchedKey } = alignSpokenChunk(
              wordsRef.current,
              cursorRef.current,
              newTokens,
              true
            );
            wordsRef.current = nextWords;
            cursorRef.current = nextCursor;
            setAlignedWords(nextWords);
            setCursorIndex(nextCursor);
            if (lastMatchedKey) scrollToWord(lastMatchedKey);
            else if (nextCursor < nextWords.length) scrollToWord(nextWords[nextCursor].key);

            // Auto-advance notice when passage finished
            if (autoAdvance && nextCursor >= nextWords.length && nextWords.length > 0) {
              const lastAyahNum = visibleAyahs[visibleAyahs.length - 1]?.number ?? selectedAyahNum;
              const nextStart = lastAyahNum + 1;
              showToast('Bacaan selesai! Anda dapat lanjut evaluasi AI atau ayat berikutnya.');
              if (nextStart <= surahMeta.ayahCount && studioMode === 'focus') {
                window.setTimeout(() => {
                  setSelectedAyahNum(nextStart);
                }, 900);
              }
            }
          } else if (cleanInterim) {
            // Preview interim tokens without permanently advancing cursor
            const previewTokens = cleanInterim.split(/\s+/).filter(Boolean);
            const { nextWords, lastMatchedKey } = alignSpokenChunk(
              wordsRef.current,
              cursorRef.current,
              previewTokens,
              false
            );
            setAlignedWords(nextWords);
            if (lastMatchedKey) scrollToWord(lastMatchedKey);
          }
        };

        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            showToast('Akses pengenalan suara ditolak; audio tetap direkam untuk evaluasi AI.');
          }
        };

        rec.onend = () => {
          // Keep recognition alive while user is still actively recording
          if (recordingRef.current) {
            try {
              rec.start();
            } catch {
              // ignore restart race
            }
          }
        };

        recognitionRef.current = rec;
        try {
          rec.start();
        } catch {
          // fallback silently to MediaRecorder only
        }
      }

      setRecording(true);
    } catch {
      showToast('Izin mikrofon diperlukan untuk mode Live Auto-Follow.');
    }
  };

  const jumpCursorTo = (idx: number) => {
    const next = wordsRef.current.map((w, i) => ({
      ...w,
      status: (i < idx ? (w.status === 'pending' ? 'pending' : w.status) : i === idx ? 'active' : 'pending') as WordMatchStatus,
    }));
    wordsRef.current = next;
    cursorRef.current = idx;
    setAlignedWords(next);
    setCursorIndex(idx);
    if (next[idx]) scrollToWord(next[idx].key);
  };

  const speakWord = async (arabicWord: string) => {
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: arabicWord,
          style: 'Slow, crisp single Arabic word pronunciation teacher',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        await new Audio(`data:${data.mimeType};base64,${data.audioBase64}`).play();
        return;
      }
    } catch {
      // fallback below
    }
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(arabicWord);
      u.lang = 'ar-SA';
      u.rate = 0.7;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }
  };

  const playReferenceAudio = (slow = false) => {
    if (playingQari && qariAudioRef.current) {
      qariAudioRef.current.pause();
      setPlayingQari(false);
      return;
    }
    if (currentAyah?.audioUrl) {
      const a = new Audio(currentAyah.audioUrl);
      a.playbackRate = slow ? 0.75 : 1;
      a.onended = () => setPlayingQari(false);
      a.onerror = () => {
        setPlayingQari(false);
        showToast('Gagal memutar audio qari.');
      };
      qariAudioRef.current = a;
      setSlowQari(slow);
      setPlayingQari(true);
      a.play().catch(() => {
        setPlayingQari(false);
        showToast('Gagal memutar audio qari.');
      });
    } else if (currentAyah && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(currentAyah.arabic);
      u.lang = 'ar-SA';
      u.rate = slow ? 0.58 : 0.8;
      u.onend = () => setPlayingQari(false);
      setPlayingQari(true);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } else {
      showToast('Audio rujukan membutuhkan koneksi internet.');
    }
  };

  const runAiTahsin = async () => {
    if (!currentAyah) return;
    const textHint = (recitedText.trim() || finalTranscript.trim() || liveTranscript.trim()) || undefined;
    if (!audioBase64 && !textHint) {
      setAnalysisError('Rekam suara bacaan atau ketik teks bacaan Anda terlebih dahulu.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    const passageArabic =
      studioMode === 'live'
        ? visibleAyahs.map((a) => a.arabic).join(' ')
        : currentAyah.arabic;
    const passageLatin =
      studioMode === 'live'
        ? visibleAyahs.map((a) => a.latin).join(' ')
        : currentAyah.latin;
    try {
      const res = await fetch('/api/ai/tahsin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: audioMime,
          recitedText: textHint,
          expectedArabic: passageArabic,
          expectedTransliteration: passageLatin,
          surahName: surahMeta.name,
          ayahNumber: currentAyah.number,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAnalysisError(data.error || 'Analisis AI Tahsin gagal.');
        return;
      }
      setTranscription(data.transcription);
      setEvaluation(data.evaluation);
      await addTahsinLog({
        surahNumber: surahMeta.number,
        ayahNumber: currentAyah.number,
        surahName: surahMeta.name,
        overallScore: Number(data.evaluation?.overallScore ?? 0),
        summary: String(data.evaluation?.summary ?? ''),
      });
      await addXp(15);
      showToast('Evaluasi AI Tahsin selesai! +15 XP.');
    } catch {
      setAnalysisError('Tidak dapat terhubung ke server AI Tahsin. Pastikan Anda sedang online.');
    } finally {
      setAnalyzing(false);
    }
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

  // Live scoring stats from auto-follow words
  const liveStats = useMemo(() => {
    let correct = 0;
    let close = 0;
    let error = 0;
    for (const w of alignedWords) {
      if (w.status === 'correct') correct++;
      else if (w.status === 'close') close++;
      else if (w.status === 'error') error++;
    }
    const evaluated = correct + close + error;
    const accuracy = evaluated > 0 ? Math.round(((correct + close * 0.6) / evaluated) * 100) : 0;
    const progress = alignedWords.length > 0 ? Math.round((cursorIndex / alignedWords.length) * 100) : 0;
    return { correct, close, error, evaluated, accuracy, progress, total: alignedWords.length };
  }, [alignedWords, cursorIndex]);

  const dailyTarget = khatamPlan ? (khatamPlan.totalPages / khatamPlan.targetDays).toFixed(1) : '20.1';
  const khatamPct = khatamPlan ? Math.min(100, (khatamPlan.completedPages / khatamPlan.totalPages) * 100) : 0;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">02. Tadarus &amp; Live Tahsin AI</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            Auto-Follow Bacaan &amp; Koreksi Realtime
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-2xl">
            Setiap kata yang Anda baca akan diikuti dan diberi penanda warna otomatis secara realtime (hijau tepat, kuning perhatikan, merah koreksi), lengkap dengan mode hafalan dan evaluasi AI makhraj &amp; tajwid.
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
            Studio Auto-Follow AI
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
                  setEvaluation(null);
                  setTranscription(null);
                  setAudioBase64(null);
                }}
                className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#131A17] px-3 py-2 text-xs sm:text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]"
              >
                {ayahs.map((a) => (
                  <option key={a.number} value={a.number}>
                    Mulai Ayat {toArabicDigits(a.number)} ({a.number})
                  </option>
                ))}
              </select>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] ms-auto">
                <button
                  onClick={() => setStudioMode('live')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    studioMode === 'live'
                      ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                      : 'text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  Auto-Follow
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

            {/* Live Stats & Color Key Strip */}
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800 dark:text-emerald-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Benar <strong className="font-mono tabular-nums">{liveStats.correct}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Hampir <strong className="font-mono tabular-nums">{liveStats.close}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-rose-800 dark:text-rose-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  Koreksi <strong className="font-mono tabular-nums">{liveStats.error}</strong>
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                  Akurasi Live:{' '}
                  <strong className="font-mono text-[#0F5132] dark:text-[#7BC49A]">
                    {liveStats.evaluated > 0 ? `${liveStats.accuracy}%` : '—'}
                  </strong>
                </span>

                <button
                  onClick={() => setBlindMode((b) => !b)}
                  title="Mode Hafalan: samarkan kata yang belum dibaca"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    blindMode
                      ? 'border-[#0F5132] bg-[#E8F1EC] text-[#0F5132] dark:border-[#7BC49A] dark:bg-[#173024] dark:text-[#8AD1A8]'
                      : 'border-[#DCE3DD] dark:border-[#24302A] text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  {blindMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>Hafalan</span>
                </button>
              </div>
            </div>

            {/* Interactive Auto-Follow Mushaf Canvas */}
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
                    Ketuk kata Arab untuk mendengar pelafalan atau melompat posisi baca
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
                  <button
                    onClick={() => rebuildWords(visibleAyahs)}
                    title="Reset tanda warna"
                    className="p-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Word-by-word Live Auto-Follow Surface */}
              <div
                dir="rtl"
                className="font-arabic text-3xl sm:text-4xl leading-[2.45] flex flex-wrap gap-x-2 gap-y-3 py-2 max-h-[340px] overflow-y-auto"
              >
                {alignedWords.map((w, idx) => {
                  const isHidden = blindMode && (w.status === 'pending' || w.status === 'active');
                  const tajwidRule =
                    showTajwid && w.status === 'pending'
                      ? highlightTajwidWords(w.arabic)[0]?.rule
                      : 'normal';
                  const isEndOfAyah =
                    idx === alignedWords.length - 1 ||
                    alignedWords[idx + 1]?.ayahNumber !== w.ayahNumber;

                  return (
                    <React.Fragment key={w.key}>
                      <button
                        ref={(el) => {
                          wordElsRef.current[w.key] = el;
                        }}
                        type="button"
                        onClick={() => {
                          speakWord(w.arabic);
                          if (!recording) jumpCursorTo(idx);
                        }}
                        className={`px-2 py-0.5 rounded-xl transition-all duration-200 cursor-pointer ${
                          WORD_STATUS_CLASS[w.status]
                        } ${tajwidRule && tajwidRule !== 'normal' ? `tajwid-${tajwidRule}` : ''}`}
                      >
                        <span className={isHidden ? 'blur-md select-none opacity-45' : ''}>
                          {w.arabic}
                        </span>
                      </button>
                      {isEndOfAyah && (
                        <span
                          aria-label={`Ayat ${w.ayahNumber}`}
                          className="font-arabic text-[#A67C35] dark:text-[#DFC27D] text-2xl sm:text-3xl self-center mx-1 select-none"
                        >
                          {formatAyahMarker(w.ayahNumber)}
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Progress Bar across visible passage */}
              <div className="space-y-1.5">
                <div className="h-2 rounded-full bg-[#E9EEEA] dark:bg-[#1E2823] overflow-hidden">
                  <div
                    className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all duration-300"
                    style={{ width: `${liveStats.progress}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                  <span className="tabular-nums">
                    Progres baca: {cursorIndex}/{liveStats.total} kata ({liveStats.progress}%)
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showTajwid}
                        onChange={(e) => setShowTajwid(e.target.checked)}
                        className="accent-[#0F5132]"
                      />
                      <span>Warna Tajwid</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoAdvance}
                        onChange={(e) => setAutoAdvance(e.target.checked)}
                        className="accent-[#0F5132]"
                      />
                      <span>Auto-Lanjut</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Focus ayah translation/latin */}
              {currentAyah && !blindMode && (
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

            {/* Live Mic + Waveform + Deep AI Analysis Bar */}
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-4">
              {/* Live Waveform Visualizer */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {!recording ? (
                    <button
                      onClick={startLiveRecording}
                      className="inline-flex items-center gap-2 rounded-2xl bg-[#0F5132] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0B3E26] transition-colors shadow-sm"
                    >
                      <Mic className="w-4 h-4" />
                      <span>Mulai Baca Live</span>
                    </button>
                  ) : (
                    <button
                      onClick={stopRecording}
                      className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white hover:bg-rose-700 transition-colors shadow-sm"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Hentikan ({`00:${String(elapsedSeconds).padStart(2, '0')}`})</span>
                    </button>
                  )}

                  <button
                    onClick={runAiTahsin}
                    disabled={analyzing || (!audioBase64 && !recitedText.trim() && !finalTranscript.trim())}
                    className="inline-flex items-center gap-2 rounded-2xl border border-[#0F5132] dark:border-[#4E9F72] px-4 py-3 text-xs sm:text-sm font-semibold text-[#0F5132] dark:text-[#8AD1A8] hover:bg-[#0F5132]/8 disabled:opacity-45 transition-colors"
                  >
                    {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>Evaluasi AI Tahsin</span>
                  </button>
                </div>

                {/* Real-time Audio Waveform */}
                <div className="flex items-center gap-1 h-9 px-3 rounded-xl bg-[#F3F6F4] dark:bg-[#19221E] shrink-0">
                  {waveLevels.map((lvl, i) => (
                    <span
                      key={i}
                      style={{ height: `${Math.max(18, recording ? lvl : 18)}%` }}
                      className={`w-1 rounded-full transition-all duration-100 ${
                        recording ? 'bg-[#0F5132] dark:bg-[#7BC49A]' : 'bg-[#BAC6BE] dark:bg-[#314139]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Live STT Transcript Banner */}
              {(recording || liveTranscript) && (
                <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] px-4 py-3 space-y-1">
                  <p className="text-[11px] font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                    {recording ? 'Mendengarkan & menandai warna otomatis...' : 'Transkripsi Bacaan Terakhir'}
                  </p>
                  <p dir="rtl" className="font-arabic text-xl text-start text-[#17211C] dark:text-[#EEF2EE] min-h-[28px]">
                    {liveTranscript || (sttSupported ? 'Silakan mulai membaca...' : 'Audio sedang direkam untuk evaluasi AI Tahsin...')}
                  </p>
                </div>
              )}

              {/* Own Recording Playback */}
              {recordedUrl && !recording && (
                <div className="rounded-2xl border border-[#E6ECE7] dark:border-[#1E2823] p-3.5 space-y-2">
                  <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">
                    Putar Ulang Rekaman Anda
                  </p>
                  <audio controls src={recordedUrl} className="w-full h-9" />
                </div>
              )}

              {/* Optional manual transcription input */}
              <div>
                <label className="block text-[11px] text-[#5E6E66] dark:text-[#8FA097] mb-1">
                  Catatan / teks bacaan manual (opsional jika tanpa mikrofon)
                </label>
                <textarea
                  rows={2}
                  value={recitedText}
                  onChange={(e) => setRecitedText(e.target.value)}
                  placeholder="Contoh: Bismillahirrahmanirrahim..."
                  className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-xs sm:text-sm text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30"
                />
              </div>

              {analysisError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{analysisError}</span>
                </div>
              )}

              {evaluation && (
                <div className="pt-4 border-t border-[#DCE3DD] dark:border-[#24302A] space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Skor Total', val: evaluation.overallScore, highlight: true },
                      { label: 'Makhraj', val: evaluation.makhrajScore, highlight: false },
                      { label: 'Tajwid', val: evaluation.tajwidScore, highlight: false },
                      { label: 'Kelancaran', val: evaluation.fluencyScore, highlight: false },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3 text-center"
                      >
                        <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{s.label}</p>
                        <p
                          className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
                            s.highlight ? 'text-[#0F5132] dark:text-[#7BC49A]' : 'text-[#17211C] dark:text-[#EEF2EE]'
                          }`}
                        >
                          {s.val}
                        </p>
                      </div>
                    ))}
                  </div>

                  {transcription && (
                    <div className="text-xs sm:text-sm text-[#4F5E56] dark:text-[#B0BFB7]">
                      <span className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">Terdeteksi AI: </span>
                      <span dir="rtl" className="font-arabic text-xl inline-block">{transcription}</span>
                    </div>
                  )}

                  <p className="text-xs sm:text-sm text-[#314038] dark:text-[#C4D3CB] leading-relaxed">
                    {evaluation.summary}
                  </p>

                  <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A]">
                    {evaluation.corrections.map((c, idx) => (
                      <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                        <div>
                          <span dir="rtl" className="font-arabic text-xl text-[#17211C] dark:text-[#EEF2EE] me-3">
                            {c.segment}
                          </span>
                          <span className="font-semibold text-xs sm:text-sm text-[#17211C] dark:text-[#EEF2EE]">
                            {c.rule}
                          </span>
                          <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] mt-0.5">{c.tip}</p>
                        </div>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                            c.status === 'baik'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : c.status === 'koreksi'
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {c.status === 'baik' ? 'Sudah baik' : c.status === 'koreksi' ? 'Perlu koreksi' : 'Perhatikan'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Latihan berikutnya:</strong> {evaluation.nextDrill}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Live Legend & Recent Tahsin Logs */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Panduan Warna Auto-Follow
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Hijau:</strong> Kata sesuai dan tepat terdeteksi.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-amber-500 mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Kuning:</strong> Mendekati bacaan; periksa harakat/panjang.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-rose-500 mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Merah:</strong> Kata terlewat atau perlu diulang kembali.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full ring-2 ring-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Bingkai Hijau:</strong> Posisi kursor kata yang sedang dibaca.
                  </p>
                </div>
              </div>
              {!sttSupported && (
                <p className="text-[11px] rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 p-2.5">
                  Browser ini belum mendukung deteksi kata live; rekaman suara Anda tetap dapat dianalisis lengkap lewat tombol Evaluasi AI Tahsin.
                </p>
              )}
            </div>

            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Riwayat Evaluasi Tahsin
              </h3>
              {tahsinLogs.length === 0 ? (
                <p className="text-xs sm:text-sm text-[#5E6E66] dark:text-[#8FA097]">
                  Belum ada riwayat tahsin. Rekam satu ayat untuk mendapatkan umpan balik AI pertama Anda.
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
