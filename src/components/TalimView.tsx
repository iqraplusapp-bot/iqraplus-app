import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Headphones,
  Heart,
  Loader2,
  Mic,
  Play,
  RotateCcw,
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
import { playArabicWithFallback } from '../lib/qariAudio';
import { TalimCertificateModal } from './TalimCertificateModal';

const METHOD_STORAGE_KEY = 'iqraplus_talim_method_v1';

interface PlacementQuestion {
  id: string;
  level: number;
  prompt: string;
  arabic?: string;
  options: string[];
  correctIndex: number;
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

export const TalimView: React.FC = () => {
  const {
    user,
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
  const [hijaiyahMode, setHijaiyahMode] = useState<'grid' | 'quiz'>('grid');
  const [certOpen, setCertOpen] = useState(false);

  // Hijaiyah flashcard quiz state (10 random letters per session)
  const [hqDeck, setHqDeck] = useState<typeof HIJAIYAH_LETTERS>([]);
  const [hqIdx, setHqIdx] = useState(0);
  const [hqOptions, setHqOptions] = useState<(typeof HIJAIYAH_LETTERS)[number][]>([]);
  const [hqPicked, setHqPicked] = useState<string | null>(null);
  const [hqScore, setHqScore] = useState(0);
  const [hqStreak, setHqStreak] = useState(0);
  const [hqDone, setHqDone] = useState(false);

  const buildHqOptions = (target: (typeof HIJAIYAH_LETTERS)[number]) => {
    const distractors = HIJAIYAH_LETTERS.filter((x) => x.ar !== target.ar)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    return [target, ...distractors].sort(() => Math.random() - 0.5);
  };

  const startHijaiyahQuiz = () => {
    const deck = [...HIJAIYAH_LETTERS].sort(() => Math.random() - 0.5).slice(0, 10);
    setHqDeck(deck);
    setHqIdx(0);
    setHqOptions(buildHqOptions(deck[0]));
    setHqPicked(null);
    setHqScore(0);
    setHqStreak(0);
    setHqDone(false);
    setHijaiyahMode('quiz');
  };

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

  // Local voice recording & playback state for isolated letter/phrase drills
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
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
  };

  const playArabicAudio = async (text: string, slow = false) => {
    setSpeakingText(text);
    playArabicWithFallback({
      text,
      slow,
      audioRef,
      onEnd: () => setSpeakingText(null),
      onError: () => {
        setSpeakingText(null);
        showToast('Audio pelafalan belum tersedia di perangkat ini.');
      },
    });
  };

  const startVoiceRecording = async () => {
    setMicError(null);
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

            {/* Show UnifiedTahsinPanel ONLY when drill maps to a real Quran ayah */}
            {drill.surahNumber && drill.ayahNumber ? (
              <UnifiedTahsinPanel
                surahNumber={drill.surahNumber}
                ayahNumber={drill.ayahNumber}
                contextLabel={`Ta'lim · ${activeMethod.name} Jilid ${activeLesson.volume}`}
              />
            ) : (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#F8FAF8] dark:bg-[#16201C] px-4 py-3 text-xs text-[#4F5E56] dark:text-[#9FB0A7] leading-relaxed">
                Latihan huruf / potongan kata terpisah ini menggunakan mode <strong className="text-[#17211C] dark:text-[#EEF2EE]">Dengar Contoh &amp; Bandingkan Rekaman Sendiri</strong>. Evaluasi otomatis AI Tahsin (TajweedFormer / Nabr) aktif khusus pada latihan ayat Al-Qur&apos;an penuh (contoh: Jilid 3 &amp; Jilid 6, serta menu Tadarus &amp; Tahfidz).
              </div>
            )}

            {/* Self-check Microphone Recording Controls */}
            <div className="flex flex-col items-center gap-3 py-2">
              <button
                onClick={recording ? stopVoiceRecording : startVoiceRecording}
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
                    ? 'Rekaman siap diputar untuk dibandingkan dengan contoh suara.'
                    : 'Ketuk mikrofon lalu bacakan lafadz di atas untuk latihan mandiri.'}
              </p>
            </div>

            {micError && (
              <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-800 dark:text-rose-200">
                {micError}
              </div>
            )}

            {/* Playback & Compare with Example */}
            {recordedUrl && (
              <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1613] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Rekaman Latihan Anda
                </p>
                <audio controls src={recordedUrl} className="w-full h-10" />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => playArabicAudio(drill.arabic, true)}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs sm:text-sm font-semibold hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F] transition-colors"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Putar Contoh Lambat</span>
                  </button>
                  <button
                    onClick={resetVoiceState}
                    className="px-4 py-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold"
                  >
                    Rekam Ulang
                  </button>
                </div>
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

  const tc =
    language === 'en'
      ? {
          eyebrow: "01. Multi-Method Ta'lim",
          title: "Interactive Qur'an Reading",
          desc: 'Choose a popular Indonesian learning method, listen to reference audio, record your voice for real-time makhraj & tajwid review, and complete guided lessons.',
          tabPath: `Lesson Map (${completedCount}/${TALIM_LESSONS.length})`,
          tabHijaiyah: 'Hijaiyah Letters (28)',
          chooseMethod: `Choose Learning Method (${TALIM_METHODS.length} Methods)`,
          progressLabel: `Progress ${overallPct}%`,
          rhythmLabel: 'Pace:',
          audienceLabel: 'Best for:',
          recLevel: (lvl: number) => `Recommended Level: Vol. ${lvl}`,
          canRead: 'Already know some reading?',
          retakeTitle: 'Retake the Placement Pre-Test Anytime',
          takeTitle: 'Take the Adaptive Placement Pre-Test',
          pretestDesc:
            '6 quick questions to unlock the volume matching your current level without restarting from Volume 1.',
          retakeBtn: 'Retake Pre-Test',
          startBtn: 'Start Pre-Test',
        }
      : language === 'ar'
        ? {
            eyebrow: '٠١. التعليم متعدد المناهج',
            title: 'تعلم قراءة القرآن التفاعلي',
            desc: 'اختر منهج التعلم المناسب، استمع إلى النطق المرجعي، وسجل صوتك لتقييم المخارج والتجويد وإتمام الدروس المتدرجة.',
            tabPath: `خريطة الدروس (${completedCount}/${TALIM_LESSONS.length})`,
            tabHijaiyah: 'الحروف الهجائية (٢٨)',
            chooseMethod: `اختر منهج التعلم (${TALIM_METHODS.length} مناهج)`,
            progressLabel: `التقدم ${overallPct}%`,
            rhythmLabel: 'الوتيرة:',
            audienceLabel: 'مناسب لـ:',
            recLevel: (lvl: number) => `المستوى المقترح: الجزء ${lvl}`,
            canRead: 'هل تتقن بعض القراءة مسبقاً؟',
            retakeTitle: 'أعد اختبار تحديد المستوى في أي وقت',
            takeTitle: 'ابدأ اختبار تحديد المستوى التكيفي',
            pretestDesc: '٦ أسئلة سريعة لفتح المستوى المناسب لك مباشرة دون الحاجة للبدء من الجزء الأول.',
            retakeBtn: 'إعادة الاختبار',
            startBtn: 'ابدأ الاختبار',
          }
        : {
            eyebrow: "01. Ta'lim Multi-Metode",
            title: "Belajar Baca Al-Qur'an Interaktif",
            desc: 'Pilih metode pembelajaran populer di Indonesia, dengarkan pelafalan, kirim rekaman suara untuk evaluasi makhraj & tajwid realtime, serta selesaikan tantangan bertahap.',
            tabPath: `Peta Modul (${completedCount}/${TALIM_LESSONS.length})`,
            tabHijaiyah: 'Huruf Hijaiyah (28)',
            chooseMethod: `Pilih Metode Pembelajaran (${TALIM_METHODS.length} Metode Populer)`,
            progressLabel: `Progres ${overallPct}%`,
            rhythmLabel: 'Irama:',
            audienceLabel: 'Cocok untuk:',
            recLevel: (lvl: number) => `Level Rekomendasi: Jilid ${lvl}`,
            canRead: 'Sudah Bisa Membaca Sebagian?',
            retakeTitle: 'Ulangi Pre-Test Penempatan Kapan Saja',
            takeTitle: 'Ikuti Pre-Test Penempatan Adaptif',
            pretestDesc:
              '6 soal cepat untuk langsung membuka jilid yang sesuai dengan kemampuan Anda — tanpa harus mengulang dari Jilid 1.',
            retakeBtn: 'Ulangi Pre-Test',
            startBtn: 'Mulai Pre-Test',
          };

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">{tc.eyebrow}</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            {tc.title}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-2xl">{tc.desc}</p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] self-start">
          <button
            onClick={() => setTab('path')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'path' ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            {tc.tabPath}
          </button>
          <button
            onClick={() => setTab('hijaiyah')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'hijaiyah' ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs' : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            {tc.tabHijaiyah}
          </button>
        </div>
      </div>

      {/* Multi-Metode Pembelajaran Indonesia Selector */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{tc.chooseMethod}</h2>
          <span className="text-xs font-mono tabular-nums text-[#5E6E66] dark:text-[#8FA097]">
            {tc.progressLabel}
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
            <p><strong className="text-[#17211C] dark:text-[#EEF2EE]">{tc.rhythmLabel}</strong> <span className="text-[#5E6E66] dark:text-[#8FA097]">{activeMethod.rhythmGuide}</span></p>
            <p><strong className="text-[#17211C] dark:text-[#EEF2EE]">{tc.audienceLabel}</strong> <span className="text-[#5E6E66] dark:text-[#8FA097]">{activeMethod.targetAudience}</span></p>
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
              {placementLevel ? tc.recLevel(placementLevel) : tc.canRead}
            </p>
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE] mt-0.5">
              {placementLevel ? tc.retakeTitle : tc.takeTitle}
            </h2>
            <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] mt-1 max-w-xl">{tc.pretestDesc}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {TALIM_LESSONS.some((l) => talimProgress[l.id]?.completed) && (
            <button
              type="button"
              onClick={() => setCertOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#DFC27D] bg-[#FFFEFA] dark:bg-[#19221E] text-[#8A6D2F] dark:text-[#DFC27D] text-sm font-semibold hover:bg-[#FBF6E8] dark:hover:bg-[#212D27] transition-colors whitespace-nowrap"
            >
              <Award className="w-4 h-4" />
              <span>{language === 'en' ? 'Certificate' : language === 'ar' ? 'الشهادة' : 'Sertifikat'}</span>
            </button>
          )}
          <button
            onClick={startPlacement}
            className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] transition-colors whitespace-nowrap shrink-0"
          >
            {placementLevel ? tc.retakeBtn : tc.startBtn}
          </button>
        </div>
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
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E] text-xs font-semibold">
              <button
                type="button"
                onClick={() => setHijaiyahMode('grid')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  hijaiyahMode === 'grid'
                    ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : 'text-[#5E6E66] dark:text-[#8FA097]'
                }`}
              >
                {language === 'en' ? 'Reference Grid' : language === 'ar' ? 'جدول الحروف' : 'Grid Referensi'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (hqDeck.length === 0 || hqDone) startHijaiyahQuiz();
                  else setHijaiyahMode('quiz');
                }}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  hijaiyahMode === 'quiz'
                    ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                    : 'text-[#5E6E66] dark:text-[#8FA097]'
                }`}
              >
                {language === 'en' ? 'Flashcard Quiz' : language === 'ar' ? 'اختبار الحروف' : 'Kuis Flashcard'}
              </button>
            </div>
            {hijaiyahMode === 'quiz' && !hqDone && hqDeck.length > 0 && (
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#4F5E56] dark:text-[#9FB0A7]">
                <span>{hqIdx + 1} / {hqDeck.length}</span>
                <span className="text-[#0F5132] dark:text-[#7BC49A] font-semibold">
                  {language === 'en' ? 'Score' : language === 'ar' ? 'النتيجة' : 'Skor'}: {hqScore}
                </span>
                {hqStreak >= 2 && (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">🔥 {hqStreak}</span>
                )}
              </div>
            )}
          </div>

          {hijaiyahMode === 'grid' ? (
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
          ) : hqDone ? (
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] flex items-center justify-center">
                <Award className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {hqScore} / {hqDeck.length}
              </h3>
              <p className="text-sm text-[#4F5E56] dark:text-[#9FB0A7]">
                {language === 'en'
                  ? 'Great practice! You earned +15 XP.'
                  : language === 'ar'
                    ? 'تدريب رائع! لقد كسبت ١٥ نقطة خبرة.'
                    : 'Latihan yang bagus! Anda mendapatkan +15 XP.'}
              </p>
              <button
                type="button"
                onClick={startHijaiyahQuiz}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{language === 'en' ? 'Play Again' : language === 'ar' ? 'إعادة الاختبار' : 'Main Lagi'}</span>
              </button>
            </div>
          ) : hqDeck[hqIdx] ? (
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 sm:p-8 max-w-xl mx-auto space-y-6 text-center">
              <p className="text-xs font-medium text-[#5E6E66] dark:text-[#8FA097]">
                {language === 'en'
                  ? 'Which Hijaiyah letter is this?'
                  : language === 'ar'
                    ? 'ما اسم هذا الحرف الهجائي؟'
                    : 'Huruf Hijaiyah apakah ini?'}
              </p>
              <div className="space-y-3">
                <p className="font-arabic text-7xl text-[#0F5132] dark:text-[#8AD1A8] leading-none py-2">
                  {hqDeck[hqIdx].ar}
                </p>
                <button
                  type="button"
                  onClick={() => playArabicAudio(hqDeck[hqIdx].ar, true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Listen' : language === 'ar' ? 'استماع' : 'Dengar'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {hqOptions.map((opt) => {
                  const isTarget = opt.ar === hqDeck[hqIdx].ar;
                  const isPicked = hqPicked === opt.ar;
                  let cls =
                    'border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] hover:border-[#0F5132]';
                  if (hqPicked) {
                    if (isTarget) {
                      cls = 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200';
                    } else if (isPicked) {
                      cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200';
                    } else {
                      cls = 'border-[#E6ECE7] dark:border-[#1E2823] opacity-55';
                    }
                  }
                  return (
                    <button
                      key={opt.ar}
                      type="button"
                      disabled={Boolean(hqPicked)}
                      onClick={() => {
                        setHqPicked(opt.ar);
                        if (isTarget) {
                          setHqScore((s) => s + 1);
                          setHqStreak((st) => st + 1);
                        } else {
                          setHqStreak(0);
                        }
                        playArabicAudio(hqDeck[hqIdx].ar, true);
                      }}
                      className={`rounded-2xl border p-3.5 text-center transition-colors ${cls}`}
                    >
                      <span className="block text-sm font-semibold">{opt.name}</span>
                      <span className="block text-[10px] text-[#5E6E66] dark:text-[#8FA097] mt-0.5 line-clamp-1">
                        {opt.makhraj}
                      </span>
                    </button>
                  );
                })}
              </div>
              {hqPicked && (
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = hqIdx + 1;
                    if (nextIdx >= hqDeck.length) {
                      setHqDone(true);
                      addXp(15);
                    } else {
                      setHqIdx(nextIdx);
                      setHqOptions(buildHqOptions(hqDeck[nextIdx]));
                      setHqPicked(null);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26]"
                >
                  <span>
                    {hqIdx + 1 >= hqDeck.length
                      ? language === 'en'
                        ? 'Finish'
                        : language === 'ar'
                          ? 'إنهاء'
                          : 'Selesai'
                      : language === 'en'
                        ? 'Next Letter'
                        : language === 'ar'
                          ? 'الحرف التالي'
                          : 'Huruf Berikutnya'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}

      <TalimCertificateModal
        open={certOpen}
        learnerName={user?.displayName || (language === 'en' ? 'iqra+ Learner' : language === 'ar' ? 'متعلم iqra+' : 'Santri iqra+')}
        methodName={activeMethod.name}
        completedVolumes={TALIM_LESSONS.filter((l) => talimProgress[l.id]?.completed).map((l) => l.volume)}
        totalVolumes={TALIM_LESSONS.length}
        language={language}
        onClose={() => setCertOpen(false)}
      />
    </div>
  );
};
