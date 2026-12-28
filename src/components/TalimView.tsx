import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Headphones,
  Heart,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  HIJAIYAH_LETTERS,
  TALIM_LESSONS,
  TALIM_METHODS,
  type TalimLesson,
  type TalimMethodId,
} from '../data/talimLessons';
import { useApp } from '../contexts/AppContext';
import { UnifiedTahsinPanel } from './UnifiedTahsinPanel';

const METHOD_STORAGE_KEY = 'iqraplus_talim_method_v1';

interface PlacementQuestion {
  id: string;
  level: number;
  prompt: string;
  arabic?: string;
  options: string[];
  correctIndex: number;
}

interface TahsinCorrection {
  segment: string;
  rule: string;
  status: string;
  tip: string;
}

interface TahsinEvaluation {
  overallScore: number;
  makhrajScore: number;
  tajwidScore: number;
  fluencyScore: number;
  summary: string;
  corrections: TahsinCorrection[];
  nextDrill: string;
}

const PLACEMENT_QUESTIONS: PlacementQuestion[] = [
  {
    id: 'pq1',
    level: 1,
    prompt: 'Huruf manakah yang dibaca "Tsa" (3 titik di atas)?',
    options: ['بَ', 'تَ', 'ثَ', 'نَ'],
    correctIndex: 2,
  },
  {
    id: 'pq2',
    level: 2,
    prompt: 'Bagaimana bacaan kata berharokat berikut?',
    arabic: 'كُتِبَ',
    options: ['Kataba', 'Kutiba', 'Kitabu', 'Kutabu'],
    correctIndex: 1,
  },
  {
    id: 'pq3',
    level: 3,
    prompt: 'Pada kata bertasydid berikut, cara baca yang tepat adalah:',
    arabic: 'رَبِّ',
    options: ['Rabi', 'Rabbi', 'Rabun', 'Ruba'],
    correctIndex: 1,
  },
  {
    id: 'pq4',
    level: 4,
    prompt: 'Berapa harakat panjang bacaan Mad Lazim Mutsaqqal Kilmi (~)?',
    arabic: 'الضَّاۤلِّيْنَ',
    options: ['2 harakat', '3 harakat', '4 harakat', '6 harakat'],
    correctIndex: 3,
  },
  {
    id: 'pq5',
    level: 5,
    prompt: 'Apa hukum bacaan nun sukun bertemu Ba (ب) berikut?',
    arabic: 'مِنْ بَعْدِ',
    options: ['Idzhar Halqi', 'Iqlab', 'Idgham Bilaghunnah', 'Qalqalah'],
    correctIndex: 1,
  },
  {
    id: 'pq6',
    level: 6,
    prompt: 'Tanda waqaf mim kecil (مـ) di atas ayat berarti:',
    options: ['Harus berhenti (Waqaf Lazim)', 'Dilarang berhenti', 'Boleh terus', 'Baca panjang 6 harakat'],
    correctIndex: 0,
  },
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const TalimView: React.FC = () => {
  const {
    language,
    talimProgress,
    saveTalimProgress,
    addXp,
    hearts,
    loseHeart,
    refillHearts,
    placementLevel,
    applyPlacementLevel,
    showToast,
  } = useApp();

  // Multi-method selector (default Iqro', switchable across 7 Indonesian methods)
  const [selectedMethodId, setSelectedMethodId] = useState<TalimMethodId>(() => {
    try {
      const saved = localStorage.getItem(METHOD_STORAGE_KEY) as TalimMethodId | null;
      if (saved && TALIM_METHODS.some((m) => m.id === saved)) return saved;
    } catch {
      // ignore
    }
    return 'iqro';
  });

  const activeMethod = TALIM_METHODS.find((m) => m.id === selectedMethodId) ?? TALIM_METHODS[0];

  const [tab, setTab] = useState<'path' | 'hijaiyah'>('path');
  const [activeLesson, setActiveLesson] = useState<TalimLesson | null>(null);
  const [lessonStage, setLessonStage] = useState<'listen' | 'voice' | 'quiz'>('listen');
  const [drillIdx, setDrillIdx] = useState(0);

  // Quiz state
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  // Audio playback state
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Voice recording & real-time feedback state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ transcription: string; evaluation: TahsinEvaluation } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Adaptive Pre-Test Penempatan state
  const [placementOpen, setPlacementOpen] = useState(false);
  const [pqIndex, setPqIndex] = useState(0);
  const [pqSelected, setPqSelected] = useState<number | null>(null);
  const [pqScore, setPqScore] = useState(0);
  const [pqResultLevel, setPqResultLevel] = useState<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(METHOD_STORAGE_KEY, selectedMethodId);
    } catch {
      // ignore
    }
  }, [selectedMethodId]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioRef.current) audioRef.current.pause();
    };
  }, [recordedUrl]);

  const stopRecordingCleanup = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const resetVoiceState = () => {
    stopRecordingCleanup();
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedBlob(null);
    setRecordedUrl(null);
    setRecordSeconds(0);
    setMicError(null);
    setFeedback(null);
  };

  const playArabicAudio = async (text: string, slow = false) => {
    setSpeakingText(text);
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      // Prefer real server-side Arabic teacher TTS, fallback cleanly to Web Speech API
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          style: slow
            ? 'Very slow, articulated, clear Arabic teacher pronunciation with distinct vowel length'
            : 'Clear, calm, articulate Arabic pronunciation teacher',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
        audio.playbackRate = slow ? 0.8 : 1;
        audio.onended = () => setSpeakingText(null);
        audio.onerror = () => setSpeakingText(null);
        audioRef.current = audio;
        await audio.play();
        return;
      }
      throw new Error('TTS unavailable');
    } catch {
      try {
        if ('speechSynthesis' in window) {
          const utt = new SpeechSynthesisUtterance(text);
          utt.lang = 'ar-SA';
          utt.rate = slow ? 0.55 : 0.82;
          utt.onend = () => setSpeakingText(null);
          utt.onerror = () => setSpeakingText(null);
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utt);
          return;
        }
      } catch {
        // ignore
      }
      setSpeakingText(null);
      showToast('Audio pelafalan belum tersedia di perangkat ini.');
    }
  };

  const startVoiceRecording = async () => {
    setMicError(null);
    setFeedback(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Browser ini belum mendukung perekaman suara mikrofon.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = preferredTypes.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((tr) => tr.stop());
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setMicError('Izin mikrofon ditolak. Aktifkan izin mikrofon di browser untuk mengirim suara.');
    }
  };

  const stopVoiceRecording = () => {
    stopRecordingCleanup();
  };

  const evaluateVoice = async () => {
    if (!activeLesson || !recordedBlob) return;
    const drill = activeLesson.drillPhrases[drillIdx] ?? activeLesson.drillPhrases[0];
    setEvaluating(true);
    setMicError(null);
    try {
      const audioBase64 = await blobToBase64(recordedBlob);
      const res = await fetch('/api/ai/tahsin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: recordedBlob.type || 'audio/webm',
          expectedArabic: drill.arabic,
          expectedTransliteration: drill.latin,
          surahName: `${activeMethod.name} Jilid ${activeLesson.volume}`,
          ayahNumber: drillIdx + 1,
          language,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Gagal mengevaluasi bacaan.');
      }
      setFeedback(json);
      if ((json?.evaluation?.overallScore ?? 0) >= 75) {
        await addXp(10);
        showToast('Bacaan bagus! +10 XP latihan suara.');
      }
    } catch (err) {
      setMicError(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke layanan evaluasi suara. Coba rekam ulang.'
      );
    } finally {
      setEvaluating(false);
    }
  };

  const startPlacement = () => {
    setPlacementOpen(true);
    setPqIndex(0);
    setPqSelected(null);
    setPqScore(0);
    setPqResultLevel(null);
  };

  const submitPlacementAnswer = async () => {
    if (pqSelected === null) return;
    const q = PLACEMENT_QUESTIONS[pqIndex];
    const nextScore = pqSelected === q.correctIndex ? pqScore + 1 : pqScore;

    if (pqIndex + 1 < PLACEMENT_QUESTIONS.length) {
      setPqScore(nextScore);
      setPqIndex((i) => i + 1);
      setPqSelected(null);
    } else {
      const recommendedLevel = Math.min(6, Math.max(1, nextScore === 0 ? 1 : nextScore));
      setPqScore(nextScore);
      setPqResultLevel(recommendedLevel);
      await applyPlacementLevel(recommendedLevel);
    }
  };

  const startLesson = (lesson: TalimLesson, initialStage: 'listen' | 'voice' | 'quiz' = 'listen') => {
    if (hearts === 0) {
      refillHearts();
      showToast('Nyawa belajar diisi ulang penuh.');
    }
    resetVoiceState();
    setActiveLesson(lesson);
    setLessonStage(initialStage);
    setDrillIdx(0);
    setStepIndex(0);
    setSelectedOption(null);
    setAnswered(false);
    setCorrectCount(0);
    setFinished(false);
  };

  const handleCheck = () => {
    if (!activeLesson || selectedOption === null) return;
    const ex = activeLesson.exercises[stepIndex];
    setAnswered(true);
    if (selectedOption === ex.correctIndex) {
      setCorrectCount((c) => c + 1);
    } else {
      loseHeart();
    }
  };

  const handleNext = async () => {
    if (!activeLesson) return;
    if (stepIndex + 1 < activeLesson.exercises.length) {
      setStepIndex((i) => i + 1);
      setSelectedOption(null);
      setAnswered(false);
    } else {
      const score = Math.round((correctCount / activeLesson.exercises.length) * 100);
      setFinished(true);
      await saveTalimProgress({
        lessonId: activeLesson.id,
        volume: activeLesson.volume,
        score,
        completed: score >= 50,
        attempts: 1,
      });
      if (score >= 50) {
        await addXp(activeLesson.xpReward);
        showToast(`Pelajaran selesai! +${activeLesson.xpReward} XP.`);
      }
    }
  };

  const completedCount = TALIM_LESSONS.filter((l) => talimProgress[l.id]?.completed).length;
  const overallPct = Math.round((completedCount / TALIM_LESSONS.length) * 100);

  // Adaptive Placement Pre-Test Mode
  if (placementOpen) {
    const q = PLACEMENT_QUESTIONS[pqIndex];
    const progressPct = pqResultLevel ? 100 : (pqIndex / PLACEMENT_QUESTIONS.length) * 100;

    return (
      <div className="max-w-2xl mx-auto py-4 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={() => setPlacementOpen(false)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#17211C] dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div className="flex-1 h-2.5 rounded-full bg-[#DCE3DD] dark:bg-[#24302A] overflow-hidden">
            <div
              className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-xs font-mono text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
            {pqResultLevel ? 'Selesai' : `${pqIndex + 1}/${PLACEMENT_QUESTIONS.length}`}
          </span>
        </div>

        {pqResultLevel === null ? (
          <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                Tes Penempatan Adaptif · {activeMethod.name} Level {q.level}
              </p>
              <h2 className="mt-2 text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {q.prompt}
              </h2>
            </div>

            {q.arabic && (
              <div className="rounded-2xl bg-[#F3F6F4] dark:bg-[#1A2420] py-7 px-4 text-center space-y-3">
                <span className="font-arabic text-5xl text-[#17211C] dark:text-[#EEF2EE] block">
                  {q.arabic}
                </span>
                <button
                  onClick={() => playArabicAudio(q.arabic!, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#131A17] border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]"
                >
                  <Volume2 className={`w-3.5 h-3.5 ${speakingText === q.arabic ? 'animate-pulse' : ''}`} />
                  <span>Dengarkan Contoh</span>
                </button>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              {q.options.map((opt, idx) => (
                <button
                  key={opt}
                  onClick={() => setPqSelected(idx)}
                  className={`rounded-2xl border p-4 text-start font-medium transition-colors min-h-[56px] ${
                    pqSelected === idx
                      ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                      : 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132] text-[#17211C] dark:text-[#EEF2EE]'
                  }`}
                >
                  <span className={/[\u0600-\u06FF]/.test(opt) ? 'font-arabic text-2xl' : 'text-sm'}>
                    {opt}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                disabled={pqSelected === null}
                onClick={submitPlacementAnswer}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] disabled:opacity-40 transition-colors"
              >
                <span>{pqIndex + 1 < PLACEMENT_QUESTIONS.length ? 'Lanjut' : 'Lihat Hasil Penempatan'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-4">
            <Sparkles className="w-12 h-12 mx-auto text-[#0F5132] dark:text-[#7BC49A]" />
            <h2 className="text-2xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Rekomendasi Mulai: {activeMethod.name} Jilid {pqResultLevel}
            </h2>
            <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-md mx-auto">
              Skor penempatan Anda <strong>{pqScore}/{PLACEMENT_QUESTIONS.length}</strong>. Level di bawah rekomendasi telah ditandai lulus agar Anda dapat langsung belajar sesuai kemampuan.
            </p>
            <div className="pt-3 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => setPlacementOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium"
              >
                Lihat Peta Belajar
              </button>
              <button
                onClick={() => {
                  const target =
                    TALIM_LESSONS.find((l) => l.volume === pqResultLevel) ?? TALIM_LESSONS[0];
                  setPlacementOpen(false);
                  startLesson(target, 'listen');
                }}
                className="px-6 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26]"
              >
                Mulai Jilid {pqResultLevel} →
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Interactive Lesson Studio Mode (3 Stages: Dengar -> Kirim Suara Realtime -> Kuis)
  if (activeLesson) {
    const drill = activeLesson.drillPhrases[drillIdx] ?? activeLesson.drillPhrases[0];
    const ex = activeLesson.exercises[stepIndex];
    const stagePct =
      lessonStage === 'listen'
        ? 25
        : lessonStage === 'voice'
          ? 55
          : finished
            ? 100
            : 60 + Math.round(((stepIndex + (answered ? 1 : 0)) / activeLesson.exercises.length) * 40);

    return (
      <div className="max-w-2xl mx-auto py-4 space-y-5">
        {/* Top Progress Header */}
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={() => {
              resetVoiceState();
              setActiveLesson(null);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#17211C] dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>

          <div className="flex-1 h-2.5 rounded-full bg-[#DCE3DD] dark:bg-[#24302A] overflow-hidden">
            <div
              className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all duration-300"
              style={{ width: `${stagePct}%` }}
            />
          </div>

          <span className="inline-flex items-center gap-1.5 text-sm font-mono font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
            <Heart className="w-4 h-4 fill-current" />
            {hearts}
          </span>
        </div>

        {/* Interactive 3-Stage Stepper */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#E9EEEA] dark:bg-[#19221E]">
          {[
            { id: 'listen' as const, label: '1. Dengar', icon: Headphones },
            { id: 'voice' as const, label: '2. Kirim Suara', icon: Mic },
            { id: 'quiz' as const, label: '3. Kuis', icon: Sparkles },
          ].map((st) => {
            const Icon = st.icon;
            const active = lessonStage === st.id;
            return (
              <button
                key={st.id}
                onClick={() => {
                  if (st.id !== 'voice') stopRecordingCleanup();
                  setLessonStage(st.id);
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : 'text-[#5E6E66] dark:text-[#8FA097]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{st.label}</span>
              </button>
            );
          })}
        </div>

        {/* Stage 1: Dengar & Ucap */}
        {lessonStage === 'listen' && (
          <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                  {activeMethod.name} · Jilid {activeLesson.volume} · {activeLesson.title}
                </p>
                <h2 className="mt-1 text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Simak &amp; Tirukan Contoh Bacaan
                </h2>
              </div>
              {activeLesson.drillPhrases.length > 1 && (
                <div className="inline-flex gap-1">
                  {activeLesson.drillPhrases.map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setDrillIdx(idx);
                        resetVoiceState();
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                        drillIdx === idx
                          ? 'bg-[#0F5132] text-white'
                          : 'bg-[#E9EEEA] dark:bg-[#19221E] text-[#4F5E56] dark:text-[#9FB0A7]'
                      }`}
                    >
                      Latihan {idx + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-6 sm:p-8 text-center space-y-4">
              <p dir="rtl" className="font-arabic text-5xl sm:text-6xl leading-[1.9] text-[#17211C] dark:text-[#EEF2EE]">
                {drill.arabic}
              </p>
              <p className="text-sm font-semibold text-[#0F5132] dark:text-[#8AD1A8]">{drill.latin}</p>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{drill.focus}</p>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  onClick={() => playArabicAudio(drill.arabic, false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-xs sm:text-sm font-semibold hover:bg-[#0B3E26] transition-colors"
                >
                  <Volume2 className={`w-4 h-4 ${speakingText === drill.arabic ? 'animate-pulse' : ''}`} />
                  <span>Dengar Normal</span>
                </button>
                <button
                  onClick={() => playArabicAudio(drill.arabic, true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] text-xs sm:text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Mode Lambat</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#E8F1EC]/70 dark:bg-[#173024]/60 border border-[#C9DDD1] dark:border-[#244434] p-4 flex items-start gap-3">
              <BookOpen className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] mt-0.5 shrink-0" />
              <div className="text-xs text-[#284034] dark:text-[#C4D9CC] leading-relaxed">
                <p className="font-semibold">Panduan Metode {activeMethod.name}</p>
                <p className="mt-0.5">{activeMethod.volumeTips[activeLesson.volume] ?? activeMethod.rhythmGuide}</p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setLessonStage('voice')}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] transition-colors"
              >
                <Mic className="w-4 h-4" />
                <span>Lanjut Kirim Suara</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Stage 2: Kirim Suara & Feedback Realtime */}
        {lessonStage === 'voice' && (
          <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                  Setoran Suara &amp; Evaluasi Realtime · {activeMethod.name}
                </p>
                <h2 className="mt-1 text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Rekam Bacaan Anda
                </h2>
              </div>
              <button
                onClick={() => playArabicAudio(drill.arabic, true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Contoh</span>
              </button>
            </div>

            <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] py-6 px-4 text-center space-y-2">
              <p dir="rtl" className="font-arabic text-4xl sm:text-5xl leading-[1.9] text-[#17211C] dark:text-[#EEF2EE]">
                {drill.arabic}
              </p>
              <p className="text-xs font-medium text-[#0F5132] dark:text-[#8AD1A8]">{drill.latin}</p>
            </div>

            {/* Primary Tahsin AI Engine (Free: Quran Lab + Firebase AI Logic Tutor | Pro: Nabr Live) */}
            <UnifiedTahsinPanel surahNumber={1} ayahNumber={1} contextLabel="Ta'lim" />

            {/* Microphone Controls */}
            <div className="flex flex-col items-center gap-3 py-2">
              <button
                onClick={recording ? stopVoiceRecording : startVoiceRecording}
                disabled={evaluating}
                className={`w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-md ${
                  recording
                    ? 'bg-rose-600 hover:bg-rose-700 text-white ring-8 ring-rose-500/20 animate-pulse'
                    : 'bg-[#0F5132] hover:bg-[#0B3E26] text-white'
                }`}
                aria-label={recording ? 'Hentikan rekaman' : 'Mulai rekam suara'}
              >
                {recording ? <Square className="w-7 h-7 fill-current" /> : <Mic className="w-8 h-8" />}
              </button>
              <p className="text-xs font-medium text-[#4F5E56] dark:text-[#9FB0A7] font-mono tabular-nums">
                {recording
                  ? `Merekam... 00:${String(recordSeconds).padStart(2, '0')} (ketuk untuk selesai)`
                  : recordedBlob
                    ? 'Rekaman siap diputar atau dikirim untuk evaluasi.'
                    : 'Ketuk mikrofon lalu bacakan lafadz di atas dengan jelas.'}
              </p>
            </div>

            {micError && (
              <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-800 dark:text-rose-200">
                {micError}
              </div>
            )}

            {/* Playback & Send for Realtime Feedback */}
            {recordedUrl && (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1613] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Rekaman Anda
                </p>
                <audio controls src={recordedUrl} className="w-full h-10" />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={evaluateVoice}
                    disabled={evaluating}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F5132] text-white text-xs sm:text-sm font-semibold hover:bg-[#0B3E26] disabled:opacity-60 transition-colors"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Menganalisis Makhraj &amp; Tajwid...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Kirim &amp; Evaluasi Realtime</span>
                      </>
                    )}
                  </button>
                  <button
                    onClick={resetVoiceState}
                    disabled={evaluating}
                    className="px-4 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold"
                  >
                    Rekam Ulang
                  </button>
                </div>
              </div>
            )}

            {/* Realtime Evaluation Result */}
            {feedback && (
              <div className="rounded-2xl border border-[#B9D7C5] dark:border-[#27513D] bg-[#F1F8F3] dark:bg-[#13261D] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F5132] dark:text-[#7BC49A]">
                      Hasil Evaluasi Realtime
                    </p>
                    <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE] mt-0.5">
                      {feedback.evaluation.overallScore >= 85
                        ? 'Mumtaz — Bacaan Sangat Baik!'
                        : feedback.evaluation.overallScore >= 65
                          ? 'Jayyid — Terus Latih Sedikit Lagi'
                          : 'Perlu Latihan Ulang Pelan-pelan'}
                    </p>
                  </div>
                  <div className="w-14 h-14 rounded-2xl bg-[#0F5132] text-white flex flex-col items-center justify-center shrink-0">
                    <span className="font-mono text-xl font-bold tabular-nums leading-none">
                      {feedback.evaluation.overallScore}
                    </span>
                    <span className="text-[9px] opacity-80">SKOR</span>
                  </div>
                </div>

                {/* Breakdown Bars */}
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { label: 'Makhraj', val: feedback.evaluation.makhrajScore },
                    { label: 'Tajwid', val: feedback.evaluation.tajwidScore },
                    { label: 'Kelancaran', val: feedback.evaluation.fluencyScore },
                  ].map((b) => (
                    <div key={b.label} className="space-y-1">
                      <div className="flex justify-between text-[11px] font-medium">
                        <span className="text-[#4F5E56] dark:text-[#9FB0A7]">{b.label}</span>
                        <span className="font-mono tabular-nums text-[#17211C] dark:text-[#EEF2EE]">{b.val}</span>
                      </div>
                      <div className="h-2 rounded-full bg-white dark:bg-[#0D1210] overflow-hidden">
                        <div
                          className="h-full bg-[#0F5132] dark:bg-[#4E9F72] transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, b.val))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {feedback.transcription && (
                  <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7]">
                    Terdeteksi:{' '}
                    <span dir="rtl" className="font-arabic text-base text-[#17211C] dark:text-[#EEF2EE]">
                      {feedback.transcription}
                    </span>
                  </p>
                )}

                <p className="text-xs sm:text-sm text-[#284034] dark:text-[#CBE0D3] leading-relaxed">
                  {feedback.evaluation.summary}
                </p>

                {feedback.evaluation.corrections?.length > 0 && (
                  <div className="space-y-2">
                    {feedback.evaluation.corrections.slice(0, 3).map((corr, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-white/80 dark:bg-[#0D1210]/70 p-3 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                            <span dir="rtl" className="font-arabic text-base me-1.5">{corr.segment}</span>
                            · {corr.rule}
                          </p>
                          <p className="text-[#4F5E56] dark:text-[#9FB0A7]">{corr.tip}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {feedback.evaluation.nextDrill && (
                  <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">
                    Saran latihan berikutnya: {feedback.evaluation.nextDrill}
                  </p>
                )}
              </div>
            )}

            <div className="flex justify-between gap-3">
              <button
                onClick={() => setLessonStage('listen')}
                className="px-4 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs sm:text-sm font-medium"
              >
                ← Dengar Lagi
              </button>
              <button
                onClick={() => {
                  stopRecordingCleanup();
                  setLessonStage('quiz');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-xs sm:text-sm font-semibold hover:bg-[#0B3E26] transition-colors"
              >
                <span>Lanjut Kuis</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Stage 3: Kuis Interaktif */}
        {lessonStage === 'quiz' && (!finished ? (
          <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 space-y-6">
            <div>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                {activeMethod.name} Jilid {activeLesson.volume} · Soal {stepIndex + 1} dari {activeLesson.exercises.length}
              </p>
              <h2 className="mt-2 text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {ex.prompt}
              </h2>
            </div>

            {ex.arabic && (
              <div className="flex items-center justify-center gap-4 rounded-2xl bg-[#F3F6F4] dark:bg-[#1A2420] py-7 px-4">
                <span dir="rtl" className="font-arabic text-5xl sm:text-6xl text-[#17211C] dark:text-[#EEF2EE]">
                  {ex.arabic}
                </span>
                <button
                  onClick={() => playArabicAudio(ex.arabic!, ex.audioHint)}
                  aria-label="Putar pelafalan"
                  className="p-3 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#0F5132]/10 transition-colors"
                >
                  <Volume2 className={`w-5 h-5 ${speakingText === ex.arabic ? 'animate-pulse' : ''}`} />
                </button>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              {ex.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                const isCorrect = idx === ex.correctIndex;
                let style = 'border-[#DCE3DD] dark:border-[#24302A] hover:border-[#0F5132] text-[#17211C] dark:text-[#EEF2EE]';
                if (answered) {
                  if (isCorrect) style = 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]';
                  else if (isSelected) style = 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300';
                  else style = 'border-[#DCE3DD] dark:border-[#24302A] opacity-55';
                } else if (isSelected) {
                  style = 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]';
                }

                return (
                  <button
                    key={opt}
                    disabled={answered}
                    onClick={() => setSelectedOption(idx)}
                    className={`rounded-2xl border p-4 text-start font-medium transition-all min-h-[58px] active:scale-[0.98] ${style}`}
                  >
                    <span className={/[\u0600-\u06FF]/.test(opt) ? 'font-arabic text-2xl' : 'text-sm'}>
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>

            {answered && (
              <div
                className={`rounded-2xl p-4 text-sm leading-relaxed flex items-start gap-3 ${
                  selectedOption === ex.correctIndex
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#1B422F] dark:text-[#CBE7D5]'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200'
                }`}
              >
                {selectedOption === ex.correctIndex ? (
                  <CheckCircle2 className="w-5 h-5 text-[#0F5132] dark:text-[#7BC49A] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">
                    {selectedOption === ex.correctIndex ? 'Tepat sekali! Pertahankan.' : 'Belum tepat — simak penjelasan'}
                  </p>
                  <p className="mt-1 text-xs sm:text-sm opacity-90">{ex.explanation}</p>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              {!answered ? (
                <button
                  onClick={handleCheck}
                  disabled={selectedOption === null}
                  className="px-6 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] disabled:opacity-40 transition-colors"
                >
                  Periksa Jawaban
                </button>
              ) : (
                <button
                  onClick={handleNext}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] transition-colors"
                >
                  <span>{stepIndex + 1 < activeLesson.exercises.length ? 'Lanjut' : 'Selesai'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 mx-auto text-[#0F5132] dark:text-[#7BC49A]" />
            <h2 className="text-2xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Sesi {activeMethod.name} Selesai!
            </h2>
            <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7] tabular-nums">
              Akurasi Kuis: {Math.round((correctCount / activeLesson.exercises.length) * 100)}% · Reward +{activeLesson.xpReward} XP
            </p>
            <div className="pt-4 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => startLesson(activeLesson, 'listen')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Ulangi Modul</span>
              </button>
              <button
                onClick={() => {
                  resetVoiceState();
                  setActiveLesson(null);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26]"
              >
                Kembali ke Peta
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">01. Ta&apos;lim Multi-Metode</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            Belajar Baca Al-Qur&apos;an Interaktif
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-2xl">
            Pilih metode pembelajaran populer di Indonesia, dengarkan pelafalan, kirim rekaman suara untuk evaluasi makhraj &amp; tajwid realtime, serta selesaikan tantangan bertahap.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] self-start">
          <button
            onClick={() => setTab('path')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'path' ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Peta Modul ({completedCount}/{TALIM_LESSONS.length})
          </button>
          <button
            onClick={() => setTab('hijaiyah')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'hijaiyah' ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            Huruf Hijaiyah (28)
          </button>
        </div>
      </div>

      {/* Multi-Metode Pembelajaran Indonesia Selector */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
            Pilih Metode Pembelajaran ({TALIM_METHODS.length} Metode Populer)
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#5E6E66] dark:text-[#8FA097]">
            Progres {overallPct}%
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
          {TALIM_METHODS.map((m) => {
            const active = selectedMethodId === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedMethodId(m.id)}
                className={`rounded-2xl border p-3.5 text-start transition-all flex flex-col justify-between gap-2 active:scale-[0.98] ${
                  active
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:border-[#7BC49A] dark:bg-[#173024]'
                    : 'border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] hover:border-[#0F5132]/60'
                }`}
              >
                <span className={`font-arabic text-xl text-end block leading-none ${active ? 'text-[#0F5132] dark:text-[#8AD1A8]' : 'text-[#5E6E66] dark:text-[#8FA097]'}`}>
                  {m.arabicName}
                </span>
                <div>
                  <p className={`text-sm font-semibold leading-tight ${active ? 'text-[#0F5132] dark:text-[#8AD1A8]' : 'text-[#17211C] dark:text-[#EEF2EE]'}`}>
                    {m.name}
                  </p>
                  <p className="text-[10px] text-[#5E6E66] dark:text-[#8FA097] mt-0.5 line-clamp-1">
                    {m.origin}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Method Detail Banner */}
        <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-4 sm:p-5 grid md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-lg ${activeMethod.tint}`}>
                {activeMethod.name} · {activeMethod.origin}
              </span>
              <span className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                {activeMethod.tagline}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#3F4D46] dark:text-[#B8C7BF] leading-relaxed">
              {activeMethod.description}
            </p>
          </div>
          <div className="md:col-span-4 space-y-1 text-xs border-t md:border-t-0 md:border-s border-[#E6ECE7] dark:border-[#1E2823] pt-3 md:pt-0 md:ps-4">
            <p><strong className="text-[#17211C] dark:text-[#EEF2EE]">Irama:</strong> <span className="text-[#5E6E66] dark:text-[#8FA097]">{activeMethod.rhythmGuide}</span></p>
            <p><strong className="text-[#17211C] dark:text-[#EEF2EE]">Cocok untuk:</strong> <span className="text-[#5E6E66] dark:text-[#8FA097]">{activeMethod.targetAudience}</span></p>
          </div>
        </div>
      </section>

      {/* Adaptive Pre-Test Penempatan Banner */}
      <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-gradient-to-r from-[#EBF4EE] to-[#F8FAF5] dark:from-[#152820] dark:to-[#131A17] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <span className="w-11 h-11 rounded-2xl bg-[#0F5132] text-white flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
              {placementLevel ? `Level Rekomendasi: Jilid ${placementLevel}` : 'Sudah Bisa Membaca Sebagian?'}
            </p>
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE] mt-0.5">
              {placementLevel
                ? 'Ulangi Pre-Test Penempatan Kapan Saja'
                : 'Ikuti Pre-Test Penempatan Adaptif'}
            </h2>
            <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] mt-1 max-w-xl">
              6 soal cepat untuk langsung membuka jilid yang sesuai dengan kemampuan Anda — tanpa harus mengulang dari Jilid 1.
            </p>
          </div>
        </div>
        <button
          onClick={startPlacement}
          className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] transition-colors whitespace-nowrap shrink-0"
        >
          {placementLevel ? 'Ulangi Pre-Test' : 'Mulai Pre-Test'}
        </button>
      </section>

      {tab === 'path' ? (
        <div className="space-y-4">
          {TALIM_LESSONS.map((lesson, idx) => {
            const prog = talimProgress[lesson.id];
            const isRecommended = placementLevel === lesson.volume;
            const tip = activeMethod.volumeTips[lesson.volume];

            return (
              <div
                key={lesson.id}
                className={`rounded-3xl border p-5 sm:p-6 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
                  isRecommended
                    ? 'border-[#0F5132] bg-[#F1F8F3] dark:border-[#7BC49A] dark:bg-[#162820]'
                    : 'border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17]'
                }`}
              >
                <div className="flex items-start gap-4 min-w-0">
                  {/* Stepped Module Node */}
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center font-mono text-base font-bold shrink-0 ${
                      prog?.completed
                        ? 'bg-[#0F5132] text-white'
                        : isRecommended
                          ? 'bg-[#0F5132]/15 text-[#0F5132] dark:text-[#8AD1A8] ring-2 ring-[#0F5132] dark:ring-[#7BC49A]'
                          : 'bg-[#E9EEEA] dark:bg-[#1B2420] text-[#4F5E56] dark:text-[#9FB0A7]'
                    }`}
                  >
                    {prog?.completed ? <CheckCircle2 className="w-6 h-6" /> : idx + 1}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E6E66] dark:text-[#8FA097]">
                      <span className="font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                        {activeMethod.name} Jilid {lesson.volume}
                      </span>
                      <span>· +{lesson.xpReward} XP</span>
                      {isRecommended && (
                        <span className="font-semibold text-[#0F5132] dark:text-[#8AD1A8]">· Rekomendasi Anda</span>
                      )}
                      {prog?.completed && (
                        <span className="font-semibold text-[#0F5132] dark:text-[#7BC49A]">· Lulus {prog.score}%</span>
                      )}
                    </div>
                    <h3 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                      {lesson.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
                      {tip || lesson.subtitle}
                    </p>
                  </div>
                </div>

                {/* Right side: Arabic Focus + Interactive Stage Actions */}
                <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-between gap-3 shrink-0">
                  <p dir="rtl" className="font-arabic text-2xl sm:text-3xl text-[#17211C] dark:text-[#EEF2EE]">
                    {lesson.arabicFocus}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => startLesson(lesson, 'listen')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span>Dengar</span>
                    </button>
                    <button
                      onClick={() => startLesson(lesson, 'voice')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:bg-[#E8F1EC] dark:hover:bg-[#173024] transition-colors"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>Suara</span>
                    </button>
                    <button
                      onClick={() => startLesson(lesson, 'quiz')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26] transition-colors"
                    >
                      <span>{prog?.completed ? 'Ulangi' : 'Mulai'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
          {HIJAIYAH_LETTERS.map((l) => (
            <button
              key={l.ar}
              onClick={() => playArabicAudio(l.ar, true)}
              className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-4 hover:border-[#0F5132] dark:hover:border-[#4E9F72] transition-all flex flex-col items-center text-center active:scale-95"
            >
              <span className="font-arabic text-4xl text-[#17211C] dark:text-[#EEF2EE]">{l.ar}</span>
              <span className="mt-1 text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{l.name}</span>
              <span className="mt-1 text-[10px] text-[#5E6E66] dark:text-[#8FA097] leading-snug">{l.makhraj}</span>
              <Volume2 className={`w-3.5 h-3.5 mt-2 text-[#0F5132] dark:text-[#7BC49A] ${speakingText === l.ar ? 'animate-pulse' : 'opacity-60'}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
