import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { fetchMushafPage, fetchSurahAyahs } from '../lib/quranApi';
import type { AyahData } from '../data/quranOffline';
import { formatAyahMarker, toArabicDigits } from '../lib/tajwid';
import {
  alignSpokenChunk,
  normalizeArabic,
  type AlignedWord,
  type WordMatchStatus,
} from '../lib/recitationMatcher';
import { UnifiedTahsinPanel } from './UnifiedTahsinPanel';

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
    tahfidzItems,
    addTahfidzItem,
    reviewTahfidzItem,
    addTahsinLog,
    addXp,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'setor' | 'susun'>('setor');
  const [scope, setScope] = useState<TahfidzScope>('ayat');
  const [hideMode, setHideMode] = useState<HideMode>('full');

  // Scope selectors
  const [selectedSurah, setSelectedSurah] = useState(112);
  const [selectedAyahNum, setSelectedAyahNum] = useState(1);
  const [selectedPage, setSelectedPage] = useState(604); // Page 604 = Al-Ikhlas, Al-Falaq, An-Nas
  const [pageInput, setPageInput] = useState('604');
  const [surahAyahsCache, setSurahAyahsCache] = useState<AyahData[]>([]);
  const [stageAyahs, setStageAyahs] = useState<StageAyah[]>([]);
  const [loadingPassage, setLoadingPassage] = useState(false);

  // Queue state
  const [addSurah, setAddSurah] = useState(112);
  const [addAyah, setAddAyah] = useState(1);
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);

  // Live hafalan auto-follow & peek state
  const [alignedWords, setAlignedWords] = useState<AlignedWord[]>([]);
  const [revealedKeys, setRevealedKeys] = useState<Set<string>>(new Set());
  const [cursorIndex, setCursorIndex] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [sttSupported] = useState(() => getSpeechRecognitionCtor() !== null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [waveLevels, setWaveLevels] = useState<number[]>(Array(16).fill(16));

  // Audio recording & Qari playback
  const [recording, setRecording] = useState(false);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMime, setAudioMime] = useState('audio/webm');
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [playingQari, setPlayingQari] = useState(false);

  // Deep AI Tahsin feedback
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
  const activeQueueItem = tahfidzItems.find((i) => i.id === activeReviewId) ?? null;
  const surahMeta = SURAHS.find((s) => s.number === selectedSurah) ?? SURAHS[0];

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
    setWaveLevels(Array(16).fill(16));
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

  const rebuildWords = useCallback((ayahList: StageAyah[]) => {
    const built: AlignedWord[] = [];
    for (const a of ayahList) {
      const toks = a.arabic.split(/\s+/).filter(Boolean);
      toks.forEach((tok, idx) => {
        built.push({
          key: `${a.surahNumber}-${a.number}-${idx}`,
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
    setRevealedKeys(new Set());
    setCursorIndex(0);
    setLiveTranscript('');
    setFinalTranscript('');
    processedFinalLenRef.current = 0;
    setEvaluation(null);
    setTranscription(null);
    setAnalysisError(null);
  }, []);

  // Load passage for selected scope (Per Ayat / Per Surat / Per Halaman)
  useEffect(() => {
    let mounted = true;
    stopRecording();
    setLoadingPassage(true);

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
          rebuildWords(mapped);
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
          rebuildWords(mapped);
        })
        .finally(() => {
          if (mounted) setLoadingPassage(false);
        });
    }

    return () => {
      mounted = false;
    };
  }, [scope, selectedSurah, selectedAyahNum, selectedPage, rebuildWords, stopRecording]);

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
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {});
      if (qariAudioRef.current) qariAudioRef.current.pause();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const scrollToWord = (key: string) => {
    const el = wordElsRef.current[key];
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  };

  const peekNextWord = () => {
    const target = wordsRef.current[cursorRef.current];
    if (!target) return;
    setRevealedKeys((prev) => {
      const next = new Set(prev);
      next.add(target.key);
      return next;
    });
    speakWord(target.arabic);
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
      u.rate = 0.72;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }
  };

  const playQariAudio = (slow = false) => {
    if (playingQari && qariAudioRef.current) {
      qariAudioRef.current.pause();
      setPlayingQari(false);
      return;
    }
    const first = stageAyahs[0];
    if (first?.audioUrl && scope === 'ayat') {
      const a = new Audio(first.audioUrl);
      a.playbackRate = slow ? 0.75 : 1;
      a.onended = () => setPlayingQari(false);
      a.onerror = () => setPlayingQari(false);
      qariAudioRef.current = a;
      setPlayingQari(true);
      a.play().catch(() => setPlayingQari(false));
    } else if (stageAyahs.length > 0 && 'speechSynthesis' in window) {
      const text = stageAyahs.slice(0, 3).map((a) => a.arabic).join(' ');
      const u = new SpeechSynthesisUtterance(text);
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

  const startLiveSetor = async () => {
    setAnalysisError(null);
    setEvaluation(null);
    setTranscription(null);
    setAudioBase64(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    if (cursorRef.current >= wordsRef.current.length) {
      rebuildWords(stageAyahs);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!recordingRef.current) return;
          analyser.getByteFrequencyData(data);
          setWaveLevels(
            Array.from({ length: 16 }, (_, i) =>
              Math.max(14, Math.min(100, Math.round(((data[i % data.length] ?? 0) / 255) * 100)))
            )
          );
          rafRef.current = requestAnimationFrame(tick);
        };
        recordingRef.current = true;
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        recordingRef.current = true;
      }

      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setAudioMime(mr.mimeType || 'audio/webm');
        setRecordedUrl(URL.createObjectURL(blob));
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

      setElapsedSeconds(0);
      timerRef.current = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);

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

            if (nextCursor >= nextWords.length && nextWords.length > 0) {
              showToast('MasyaAllah! Setoran selesai — silakan cek evaluasi AI Tahsin.');
            }
          } else if (cleanInterim) {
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

        rec.onend = () => {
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
          // fallback cleanly
        }
      }

      setRecording(true);
    } catch {
      showToast('Izin mikrofon diperlukan untuk setor hafalan live.');
    }
  };

  const runAiTahsin = async () => {
    const first = stageAyahs[0];
    if (!first) return;
    const textHint = (finalTranscript.trim() || liveTranscript.trim()) || undefined;
    if (!audioBase64 && !textHint) {
      setAnalysisError('Rekam suara setoran hafalan terlebih dahulu sebelum evaluasi.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    const expectedArabic = stageAyahs.map((a) => a.arabic).join(' ');
    const labelName =
      scope === 'halaman'
        ? `Halaman ${selectedPage}`
        : scope === 'surat'
          ? `${surahMeta.name} (Utuh)`
          : surahMeta.name;
    try {
      const res = await fetch('/api/ai/tahsin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: audioMime,
          recitedText: textHint,
          expectedArabic,
          surahName: labelName,
          ayahNumber: first.number,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAnalysisError(data.error || 'Evaluasi AI Tahsin gagal.');
        return;
      }
      setTranscription(data.transcription);
      setEvaluation(data.evaluation);
      await addTahsinLog({
        surahNumber: first.surahNumber,
        ayahNumber: first.number,
        surahName: labelName,
        overallScore: Number(data.evaluation?.overallScore ?? 0),
        summary: String(data.evaluation?.summary ?? ''),
      });
      await addXp(20);
      showToast('Evaluasi hafalan & tahsin selesai! +20 XP.');
    } catch {
      setAnalysisError('Gagal terhubung ke server AI Tahsin. Pastikan koneksi internet aktif.');
    } finally {
      setAnalyzing(false);
    }
  };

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

  // Group words by surah + ayah for clean Mushaf rendering (especially for Per Halaman across multiple surahs!)
  const groupedAyahs = useMemo(() => {
    const groups: {
      groupKey: string;
      surahNumber: number;
      surahName: string;
      surahArabicName?: string;
      ayahNumber: number;
      words: { item: AlignedWord; globalIdx: number }[];
    }[] = [];

    alignedWords.forEach((item, globalIdx) => {
      const aMeta = stageAyahs.find((a) => item.key.startsWith(`${a.surahNumber}-${a.number}-`));
      const gKey = `${aMeta?.surahNumber ?? 0}-${item.ayahNumber}`;
      let last = groups[groups.length - 1];
      if (!last || last.groupKey !== gKey) {
        last = {
          groupKey: gKey,
          surahNumber: aMeta?.surahNumber ?? selectedSurah,
          surahName: aMeta?.surahName ?? surahMeta.name,
          surahArabicName: aMeta?.surahArabicName,
          ayahNumber: item.ayahNumber,
          words: [],
        };
        groups.push(last);
      }
      last.words.push({ item, globalIdx });
    });
    return groups;
  }, [alignedWords, stageAyahs, selectedSurah, surahMeta.name]);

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
            Mode hafalan interaktif dengan kata tersamar yang terbuka otomatis saat Anda melafalkan dengan benar, penanda warna realtime, dan evaluasi AI makhraj &amp; tajwid.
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
          {/* Left: Memorization Stage (Per Ayat / Per Surat / Per Halaman + AI Live) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Scope Switcher: Per Ayat | Per Surat | Per Halaman */}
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

                {/* Mode Hafalan Visibility Controls (moved from Tadarus) */}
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

              {/* Dynamic Selector for active scope */}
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

            {/* Live Stats Strip */}
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800 dark:text-emerald-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Tepat <strong className="font-mono tabular-nums">{liveStats.correct}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Hampir <strong className="font-mono tabular-nums">{liveStats.close}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-rose-800 dark:text-rose-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  Salah/Lewat <strong className="font-mono tabular-nums">{liveStats.error}</strong>
                </span>
              </div>
              <span className="tabular-nums text-[#5E6E66] dark:text-[#8FA097]">
                Akurasi:{' '}
                <strong className="font-mono text-[#0F5132] dark:text-[#7BC49A]">
                  {liveStats.evaluated > 0 ? `${liveStats.accuracy}%` : '—'}
                </strong>{' '}
                · {cursorIndex}/{liveStats.total} kata
              </span>
            </div>

            {/* Primary Tahsin AI Engine (Free: Quran Lab + Firebase AI Logic Tutor | Pro: Nabr Live) */}
            <UnifiedTahsinPanel surahNumber={selectedSurah} ayahNumber={selectedAyahNum} contextLabel="Tahfidz" />

            {/* Sticky Top Mic + Waveform + AI Tahsin Action Bar */}
            <div className="sticky top-16 z-10 rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-md shadow-xs px-4 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {!recording ? (
                    <button
                      onClick={startLiveSetor}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0F5132] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#0B3E26] transition-colors shadow-sm"
                    >
                      <Mic className="w-4 h-4" />
                      <span>Mulai Setor Live</span>
                    </button>
                  ) : (
                    <button
                      onClick={stopRecording}
                      className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700 transition-colors shadow-sm"
                    >
                      <Square className="w-4 h-4 fill-current" />
                      <span>Hentikan ({`00:${String(elapsedSeconds).padStart(2, '0')}`})</span>
                    </button>
                  )}

                  <button
                    onClick={runAiTahsin}
                    disabled={analyzing || (!audioBase64 && !finalTranscript.trim())}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F5132] dark:border-[#4E9F72] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[#0F5132] dark:text-[#8AD1A8] hover:bg-[#0F5132]/8 disabled:opacity-45 transition-colors"
                  >
                    {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>Evaluasi AI Tahsin</span>
                  </button>
                </div>

                {/* Live Waveform */}
                <div className="flex items-center gap-1 h-8 px-2.5 rounded-xl bg-[#F3F6F4] dark:bg-[#19221E] shrink-0">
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

              {recording && (
                <div className="rounded-xl bg-[#F4F7F4] dark:bg-[#19221E] px-3 py-2 flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold text-[#0F5132] dark:text-[#7BC49A] shrink-0">
                    Mendengarkan...
                  </p>
                  <p dir="rtl" className="font-arabic text-base sm:text-lg text-start text-[#17211C] dark:text-[#EEF2EE] truncate">
                    {liveTranscript || (sttSupported ? 'Silakan mulai melafalkan dari ingatan...' : 'Audio direkam untuk evaluasi AI Tahsin...')}
                  </p>
                </div>
              )}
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
                        : 'Lafalkan dari ingatan — kata terbuka otomatis saat tepat, atau ketuk kata untuk mengintip.'}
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
                    onClick={() => rebuildWords(stageAyahs)}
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
                  {groupedAyahs.map((grp, gIdx) => {
                    const showSurahBanner =
                      scope === 'halaman' &&
                      (gIdx === 0 || groupedAyahs[gIdx - 1].surahNumber !== grp.surahNumber);
                    return (
                      <React.Fragment key={grp.groupKey}>
                        {showSurahBanner && (
                          <div className="my-2 py-2 px-4 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-center font-arabic text-xl text-[#0F5132] dark:text-[#8AD1A8]">
                            {grp.surahArabicName || grp.surahName}
                          </div>
                        )}
                        <span className="inline">
                          {grp.words.map(({ item, globalIdx }) => {
                            const shouldHideByMode =
                              hideMode === 'full' || (hideMode === 'half' && globalIdx % 2 === 1);
                            const revealed =
                              !shouldHideByMode ||
                              revealedKeys.has(item.key) ||
                              item.status === 'correct' ||
                              item.status === 'close' ||
                              item.status === 'error';

                            let cls =
                              'text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]';
                            if (item.status === 'correct') {
                              cls = 'bg-emerald-100 dark:bg-emerald-900/55 text-emerald-900 dark:text-emerald-200';
                            } else if (item.status === 'close') {
                              cls =
                                'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 underline decoration-amber-500';
                            } else if (item.status === 'error') {
                              cls =
                                'bg-rose-100 dark:bg-rose-900/50 text-rose-900 dark:text-rose-200 underline decoration-wavy decoration-rose-500';
                            } else if (item.status === 'active') {
                              cls =
                                'bg-[#E8F1EC] dark:bg-[#173024] ring-2 ring-[#0F5132] dark:ring-[#7BC49A]';
                            }

                            return (
                              <button
                                key={item.key}
                                ref={(el) => {
                                  wordElsRef.current[item.key] = el;
                                }}
                                type="button"
                                onClick={() => {
                                  setRevealedKeys((prev) => {
                                    const next = new Set(prev);
                                    next.add(item.key);
                                    return next;
                                  });
                                  speakWord(item.arabic);
                                }}
                                className={`px-2 py-0.5 mx-0.5 my-1 rounded-xl transition-all cursor-pointer inline-block ${cls}`}
                              >
                                <span
                                  className={
                                    revealed
                                      ? ''
                                      : 'blur-md select-none opacity-45'
                                  }
                                >
                                  {item.arabic}
                                </span>
                              </button>
                            );
                          })}
                          <span className="font-arabic text-[#A67C35] dark:text-[#DFC27D] text-2xl mx-1 select-none">
                            {formatAyahMarker(grp.ayahNumber)}
                          </span>
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}

              {/* Progress Bar */}
              <div className="h-2 rounded-full bg-[#E9EEEA] dark:bg-[#1E2823] overflow-hidden">
                <div
                  className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all duration-300"
                  style={{ width: `${liveStats.progress}%` }}
                />
              </div>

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

            {/* Setoran Playback, Transcript & AI Tahsin Feedback Card */}
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-4">
              {!recording && liveTranscript && (
                <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] px-4 py-3 space-y-1">
                  <p className="text-[11px] font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                    Transkripsi Terakhir
                  </p>
                  <p dir="rtl" className="font-arabic text-xl text-start text-[#17211C] dark:text-[#EEF2EE] min-h-[26px]">
                    {liveTranscript}
                  </p>
                </div>
              )}

              {recordedUrl && !recording && (
                <div className="rounded-2xl border border-[#E6ECE7] dark:border-[#1E2823] p-3 space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097]">Putar Ulang Setoran Anda</p>
                  <audio controls src={recordedUrl} className="w-full h-9" />
                </div>
              )}

              {analysisError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{analysisError}</span>
                </div>
              )}

              {evaluation && (
                <div className="pt-4 border-t border-[#DCE3DD] dark:border-[#24302A] space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Skor Total', val: evaluation.overallScore, highlight: true },
                      { label: 'Makhraj', val: evaluation.makhrajScore, highlight: false },
                      { label: 'Tajwid', val: evaluation.tajwidScore, highlight: false },
                      { label: 'Kelancaran', val: evaluation.fluencyScore, highlight: false },
                    ].map((s) => (
                      <div key={s.label} className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3 text-center">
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
                    <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                      Terdeteksi AI:{' '}
                      <span dir="rtl" className="font-arabic text-lg text-[#17211C] dark:text-[#EEF2EE]">
                        {transcription}
                      </span>
                    </p>
                  )}

                  <p className="text-xs sm:text-sm text-[#314038] dark:text-[#C4D3CB] leading-relaxed">
                    {evaluation.summary}
                  </p>

                  {evaluation.corrections?.length > 0 && (
                    <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] border-t border-b border-[#DCE3DD] dark:border-[#24302A]">
                      {evaluation.corrections.map((c, idx) => (
                        <div key={idx} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                          <div>
                            <span dir="rtl" className="font-arabic text-lg me-2">{c.segment}</span>
                            <strong className="text-[#17211C] dark:text-[#EEF2EE]">{c.rule}</strong>
                            <p className="text-[#4F5E56] dark:text-[#9FB0A7] mt-0.5">{c.tip}</p>
                          </div>
                          <span
                            className={`font-semibold whitespace-nowrap shrink-0 ${
                              c.status === 'baik'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : c.status === 'koreksi'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {c.status === 'baik' ? 'Sudah baik' : c.status === 'koreksi' ? 'Koreksi' : 'Perhatikan'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">Latihan berikutnya:</strong>{' '}
                    {evaluation.nextDrill}
                  </p>
                </div>
              )}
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

            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Antrean Murojaah ({tahfidzItems.length})
                </h2>
                <span className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                  {dueItems.length} jatuh tempo
                </span>
              </div>

              {tahfidzItems.length === 0 ? (
                <p className="text-xs sm:text-sm text-[#5E6E66] dark:text-[#8FA097] py-3">
                  Tambahkan ayat dari atas atau dari menu Tafhim untuk jadwal murojaah otomatis.
                </p>
              ) : (
                <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A] max-h-[380px] overflow-y-auto">
                  {tahfidzItems.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveReviewId(item.id);
                        setScope('ayat');
                        setSelectedSurah(item.surahNumber);
                        setSelectedAyahNum(item.ayahNumber);
                        setHideMode('full');
                      }}
                      className={`w-full py-3 px-2.5 flex items-center justify-between text-start transition-colors rounded-xl ${
                        activeReviewId === item.id
                          ? 'bg-[#E8F1EC] dark:bg-[#173024]'
                          : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                          QS. {item.surahName}{' '}
                          <span className="font-arabic text-base text-[#A67C35] dark:text-[#DFC27D]">
                            {formatAyahMarker(item.ayahNumber)}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] capitalize">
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
