import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import type { AppLanguage } from '../lib/i18n';

export type TahsinFocusAspect =
  | 'makhraj'
  | 'harakat'
  | 'mad'
  | 'ghunnah'
  | 'kelancaran'
  | 'kata_terlewat';

export interface GeminiTahsinFocusPoint {
  word: string;
  aspect: TahsinFocusAspect;
  tip: string;
}

export interface GeminiTahsinFeedback {
  heardTranscript: string;
  summary: string;
  accuracyHint: 'kuat' | 'baik' | 'perlu_latihan';
  focusPoints: GeminiTahsinFocusPoint[];
  practiceTip: string;
  provider: 'gemini-helium';
}

interface GeminiTahsinCoachProps {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  arabicText: string;
  language: AppLanguage;
  onPlayWord: (word: string) => void;
  onPlayQari: (slow: boolean) => void;
  playingQari: boolean;
  slowQari: boolean;
  onFeedback: (
    feedback: GeminiTahsinFeedback,
    durationSec: number,
    mode?: 'live_chunk' | 'final_take'
  ) => void;
  onRecordingChange?: (recording: boolean, durationSec: number) => void;
  onLiveFollow?: (heardText: string, source: 'speech' | 'gemini') => void;
  onSessionResume?: (payload: {
    feedback: GeminiTahsinFeedback;
    durationSec: number;
    recordedUrl: string | null;
  }) => void;
  variant?: 'inline' | 'floating';
  liveModeOverride?: boolean;
  onLiveModeChange?: (val: boolean) => void;
  engineLabel?: string;
  elevated?: boolean;
  onMicActivate?: () => void;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const ASPECT_LABELS: Record<TahsinFocusAspect, { id: string; en: string; ar: string }> = {
  makhraj: { id: 'Makhraj', en: 'Articulation', ar: 'المخرج' },
  harakat: { id: 'Harakat', en: 'Vowel', ar: 'الحركة' },
  mad: { id: 'Mad', en: 'Elongation', ar: 'المد' },
  ghunnah: { id: 'Ghunnah', en: 'Nasalization', ar: 'الغنة' },
  kelancaran: { id: 'Kelancaran', en: 'Fluency', ar: 'السلاسة' },
  kata_terlewat: { id: 'Terlewat', en: 'Missed word', ar: 'كلمة ناقصة' },
};

const HINT_STYLE: Record<
  GeminiTahsinFeedback['accuracyHint'],
  { cls: string; id: string; en: string; ar: string; score: number }
> = {
  kuat: {
    cls: 'text-emerald-700 dark:text-emerald-300',
    id: 'Bacaan Kuat',
    en: 'Strong Flow',
    ar: 'تلاوة متقنة',
    score: 92,
  },
  baik: {
    cls: 'text-sky-700 dark:text-sky-300',
    id: 'Baik & Jelas',
    en: 'Clear & Good',
    ar: 'جيدة وواضحة',
    score: 78,
  },
  perlu_latihan: {
    cls: 'text-amber-700 dark:text-amber-300',
    id: 'Perlu Latihan',
    en: 'Keep Practicing',
    ar: 'تحتاج مراجعة',
    score: 60,
  },
};

export function accuracyHintToScore(hint: GeminiTahsinFeedback['accuracyHint']): number {
  return HINT_STYLE[hint].score;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return '';
}

const WAVE_BARS = 20;

export const GeminiTahsinCoach: React.FC<GeminiTahsinCoachProps> = ({
  surahNumber,
  surahName,
  ayahNumber,
  arabicText,
  language,
  onPlayWord,
  onPlayQari,
  playingQari,
  slowQari,
  onFeedback,
  onRecordingChange,
  onLiveFollow,
  onSessionResume,
  variant = 'inline',
  liveModeOverride,
  onLiveModeChange,
  engineLabel,
  elevated = false,
  onMicActivate,
}) => {
  const [recording, setRecording] = useState(false);
  const [internalLiveMode, setInternalLiveMode] = useState(true);
  const liveMode = liveModeOverride !== undefined ? liveModeOverride : internalLiveMode;
  const setLiveMode = (val: boolean) => {
    setInternalLiveMode(val);
    onLiveModeChange?.(val);
  };
  const [sheetOpen, setSheetOpen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveCaption, setLiveCaption] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [liveUpdating, setLiveUpdating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<GeminiTahsinFeedback | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [levels, setLevels] = useState<number[]>(() => Array(WAVE_BARS).fill(0.12));

  const streamRef = useRef<MediaStream | null>(null);
  const fullRecorderRef = useRef<MediaRecorder | null>(null);
  const fullChunksRef = useRef<BlobPart[]>([]);
  const chunkTimerRef = useRef<number | null>(null);
  const liveLoopActiveRef = useRef(false);
  const elapsedTimerRef = useRef<number | null>(null);
  const elapsedSecRef = useRef(0);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const liveAbortRef = useRef<AbortController | null>(null);
  const liveChunkInFlightRef = useRef(false);
  const mimeRef = useRef<string>('audio/webm');
  const recordedUrlRef = useRef<string | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const isRecordingActiveRef = useRef(false);

  const c =
    language === 'en'
      ? {
          coachTitle: 'AI Tahsin Coach',
          coachSub: 'Tap mic to recite — Gemini listens and gives calm practice tips.',
          ready: 'Ready to recite',
          listening: 'Listening to your recitation…',
          analyzing: 'Analyzing your recitation…',
          liveUpdating: 'Live check…',
          liveLabel: 'Live check every 3.2s',
          startRec: 'Start Reciting',
          stopRec: 'Stop & Review',
          compareQari: 'Qari 1×',
          compareSlow: 'Qari 0.75×',
          stopQari: 'Stop Qari',
          myTake: 'My Recording',
          heardLabel: 'Heard recitation',
          focusLabel: 'Practice focus points',
          tapWord: 'tap word to hear',
          drillLabel: 'Next practice tip',
          retryBtn: 'Try Again',
          honestNote:
            'Practice feedback powered by Gemini audio analysis — gentle guidance only, not a religious ruling or TajweedFormer calibration.',
          micDenied: 'Microphone permission is needed to start recitation.',
          tooShort: 'Recording was too short. Please recite for at least 2 seconds.',
        }
      : language === 'ar'
        ? {
            coachTitle: 'مدرب التحسين الذكي',
            coachSub: 'اضغط على الميكروفون للتلاوة — يستمع Gemini ويقدم نصائح تدريب هادئة.',
            ready: 'جاهز للتلاوة',
            listening: 'جارٍ الاستماع لتلاوتك…',
            analyzing: 'جارٍ تحليل التلاوة…',
            liveUpdating: 'فحص مباشر…',
            liveLabel: 'فحص تلقائي كل ٣.٢ ثوانٍ',
            startRec: 'ابدأ التلاوة',
            stopRec: 'إيقاف ومراجعة',
            compareQari: 'القارئ ١×',
            compareSlow: 'القارئ ٠.٧٥×',
            stopQari: 'إيقاف القارئ',
            myTake: 'تسجيلي',
            heardLabel: 'ما سمعه المدرب',
            focusLabel: 'نقاط التدريب والتركيز',
            tapWord: 'اضغط على الكلمة للاستماع',
            drillLabel: 'نصيحة التدريب التالية',
            retryBtn: 'إعادة المحاولة',
            honestNote:
              'ملاحظات تدريبية مدعومة بتحليل الصوت من Gemini — إرشاد هادئ للتدريب فقط وليست فتوى شرعية ولا بديلاً عن معيار TajweedFormer.',
            micDenied: 'يلزم السماح بالميكروفون لبدء التلاوة.',
            tooShort: 'التسجيل قصير جداً. اقرأ لمدة ثانيتين على الأقل.',
          }
        : {
            coachTitle: 'AI Tahsin Coach',
            coachSub: 'Ketuk mikrofon untuk mulai membaca — Gemini mendengar dan memberi saran latihan.',
            ready: 'Siap mengaji',
            listening: 'Mendengarkan bacaanmu…',
            analyzing: 'Menganalisis bacaan…',
            liveUpdating: 'Cek langsung…',
            liveLabel: 'Cek otomatis tiap 3,2 dtk',
            startRec: 'Mulai Baca',
            stopRec: 'Stop & Nilai',
            compareQari: 'Qari 1×',
            compareSlow: 'Qari 0.75×',
            stopQari: 'Hentikan Qari',
            myTake: 'Rekaman Saya',
            heardLabel: 'Bacaan yang terdengar',
            focusLabel: 'Fokus latihan kata',
            tapWord: 'ketuk kata untuk audio',
            drillLabel: 'Saran latihan berikutnya',
            retryBtn: 'Coba Lagi',
            honestNote:
              'Umpan balik latihan didukung analisis audio Gemini — sekadar pendamping belajar, bukan hukum agama ataupun skor kalibrasi TajweedFormer.',
            micDenied: 'Izin mikrofon diperlukan untuk mulai merekam bacaan.',
            tooShort: 'Rekaman terlalu singkat. Baca minimal 2 detik lalu hentikan.',
          };

  const stopVisuals = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setLevels(Array(WAVE_BARS).fill(0.12));
  }, []);

  const stopStream = useCallback(() => {
    isRecordingActiveRef.current = false;
    liveLoopActiveRef.current = false;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (chunkTimerRef.current !== null) {
      window.clearTimeout(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    stopVisuals();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, [stopVisuals]);

  // Reset feedback when changing Surah/Ayah
  useEffect(() => {
    setFeedback(null);
    setErrorMsg(null);
    setSheetOpen(false);
    setLiveCaption('');
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
      setRecordedUrl(null);
    }
  }, [surahNumber, ayahNumber]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      liveAbortRef.current?.abort();
      stopStream();
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
    };
  }, [stopStream]);

  const sendAudioForCoaching = useCallback(
    async (blob: Blob, mode: 'live_chunk' | 'final_take', durationSec: number) => {
      if (blob.size < 1200) {
        if (mode === 'final_take') setErrorMsg(c.tooShort);
        return;
      }

      if (mode === 'final_take') {
        liveAbortRef.current?.abort();
        liveAbortRef.current = null;
        liveChunkInFlightRef.current = false;
        abortRef.current?.abort();
        setAnalyzing(true);
        setErrorMsg(null);
      } else {
        if (liveChunkInFlightRef.current) return;
        liveChunkInFlightRef.current = true;
        setLiveUpdating(true);
      }

      const controller = new AbortController();
      if (mode === 'final_take') abortRef.current = controller;
      else liveAbortRef.current = controller;

      try {
        const audioBase64 = await blobToBase64(blob);
        const rawMime = blob.type || mimeRef.current || 'audio/webm';
        const res = await fetch('/api/ai/tahsin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            audioBase64,
            mimeType: rawMime,
            arabicText,
            surahName,
            ayahNumber,
            language,
            mode,
          }),
        });
        const data = await res.json().catch(() => null);
        if (controller.signal.aborted) return;
        if (!res.ok || !data || typeof data !== 'object') {
          if (mode === 'final_take') {
            setErrorMsg(
              (data && typeof data.error === 'string' && data.error) ||
                'Gagal memproses umpan balik AI Tahsin Coach.'
            );
          }
          return;
        }
        const parsed = data as GeminiTahsinFeedback;
        setFeedback(parsed);
        if (parsed.heardTranscript) {
          setLiveCaption(parsed.heardTranscript);
          if (mode === 'live_chunk') {
            onLiveFollow?.(parsed.heardTranscript, 'gemini');
          }
        }
        if (mode === 'final_take') {
          onFeedback(parsed, durationSec, 'final_take');
          if (onSessionResume) {
            onSessionResume({
              feedback: parsed,
              durationSec,
              recordedUrl: recordedUrlRef.current,
            });
          } else if (variant === 'floating') {
            setSheetOpen(true);
          }
        } else if (mode === 'live_chunk') {
          onFeedback(parsed, durationSec, 'live_chunk');
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (mode === 'final_take') {
          setErrorMsg('Koneksi ke server AI Tahsin Coach terputus.');
          if (variant === 'floating') setSheetOpen(true);
        }
      } finally {
        if (mode === 'final_take') {
          if (abortRef.current === controller) abortRef.current = null;
          setAnalyzing(false);
        } else {
          if (liveAbortRef.current === controller) liveAbortRef.current = null;
          liveChunkInFlightRef.current = false;
          setLiveUpdating(false);
        }
      }
    },
    [arabicText, ayahNumber, c.tooShort, language, onFeedback, onLiveFollow, onSessionResume, surahName, variant]
  );

  // Clean standalone segment recorder for Live Check so every clip has a valid container header
  const runLiveChunkCycle = useCallback(
    (stream: MediaStream, mimeType: string) => {
      if (!liveLoopActiveRef.current || !stream.active) return;
      const chunkParts: BlobPart[] = [];
      let segmentRecorder: MediaRecorder;
      try {
        segmentRecorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
      } catch {
        return;
      }

      segmentRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunkParts.push(ev.data);
      };
      segmentRecorder.onstop = () => {
        if (!liveLoopActiveRef.current) return;
        const chunkBlob = new Blob(chunkParts, {
          type: segmentRecorder.mimeType || mimeType || 'audio/webm',
        });
        if (!liveChunkInFlightRef.current) {
          void sendAudioForCoaching(chunkBlob, 'live_chunk', elapsedSecRef.current);
        }
        if (liveLoopActiveRef.current && stream.active) {
          runLiveChunkCycle(stream, mimeType);
        }
      };

      try {
        segmentRecorder.start();
      } catch {
        return;
      }

      chunkTimerRef.current = window.setTimeout(() => {
        chunkTimerRef.current = null;
        if (segmentRecorder.state !== 'inactive') {
          try {
            segmentRecorder.stop();
          } catch {
            // ignore
          }
        }
      }, 3200);
    },
    [sendAudioForCoaching]
  );

  // Instant browser Arabic SpeechRecognition strictly for visual reading auto-follow
  const startSpeechAutoFollow = useCallback(() => {
    try {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!Ctor) return;
      const rec = new Ctor();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        if (!isRecordingActiveRef.current) return;
        let combined = '';
        for (let i = 0; i < ev.results.length; i++) {
          const t = ev.results[i]?.[0]?.transcript ?? '';
          if (t) combined += `${t} `;
        }
        const trimmed = combined.trim();
        if (trimmed) {
          setLiveCaption(trimmed.slice(-80));
          const recentWords = trimmed.split(/\s+/).slice(-28).join(' ');
          onLiveFollow?.(recentWords, 'speech');
        }
      };
      rec.onerror = () => {
        // Keep MediaRecorder + Gemini audio coaching running silently
      };
      rec.onend = () => {
        if (isRecordingActiveRef.current && speechRecRef.current === rec) {
          try {
            rec.start();
          } catch {
            // ignore restart throttle
          }
        }
      };
      speechRecRef.current = rec;
      rec.start();
    } catch {
      // SpeechRecognition unsupported or blocked; Gemini live_chunk handles follow
    }
  }, [onLiveFollow]);

  const startVisualMeter = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      src.connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        const next: number[] = [];
        for (let i = 0; i < WAVE_BARS; i++) {
          const idx = Math.min(dataArray.length - 1, Math.floor((i / WAVE_BARS) * dataArray.length));
          const val = (dataArray[idx] ?? 0) / 255;
          next.push(Math.max(0.12, Math.min(1, val * 1.15)));
        }
        setLevels(next);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Fallback gentle idle animation if AudioContext unavailable
    }
  };

  const startReciting = async () => {
    setErrorMsg(null);
    onMicActivate?.();
    if (playingQari) onPlayQari(slowQari);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickRecorderMimeType();
      mimeRef.current = mimeType || 'audio/webm';

      fullChunksRef.current = [];
      const mr = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) fullChunksRef.current.push(ev.data);
      };

      mr.onstop = () => {
        const finalDuration = elapsedSecRef.current;
        const finalBlob = new Blob(fullChunksRef.current, {
          type: mr.mimeType || mimeType || 'audio/webm',
        });
        if (recordedUrlRef.current) {
          URL.revokeObjectURL(recordedUrlRef.current);
        }
        const url = URL.createObjectURL(finalBlob);
        recordedUrlRef.current = url;
        setRecordedUrl(url);
        stopStream();
        onRecordingChange?.(false, finalDuration);
        void sendAudioForCoaching(finalBlob, 'final_take', finalDuration);
      };

      fullRecorderRef.current = mr;
      elapsedSecRef.current = 0;
      setElapsedSec(0);
      setLiveCaption('');
      isRecordingActiveRef.current = true;
      setRecording(true);
      onRecordingChange?.(true, 0);

      mr.start();
      startVisualMeter(stream);
      startSpeechAutoFollow();

      elapsedTimerRef.current = window.setInterval(() => {
        elapsedSecRef.current += 1;
        setElapsedSec(elapsedSecRef.current);
      }, 1000);

      if (liveMode) {
        liveLoopActiveRef.current = true;
        runLiveChunkCycle(stream, mimeType);
      }
    } catch {
      setErrorMsg(c.micDenied);
      stopStream();
      setRecording(false);
    }
  };

  const stopReciting = () => {
    liveLoopActiveRef.current = false;
    if (chunkTimerRef.current !== null) {
      window.clearTimeout(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }
    setRecording(false);
    if (fullRecorderRef.current && fullRecorderRef.current.state !== 'inactive') {
      try {
        fullRecorderRef.current.stop();
      } catch {
        stopStream();
        onRecordingChange?.(false, elapsedSecRef.current);
      }
    } else {
      stopStream();
      onRecordingChange?.(false, elapsedSecRef.current);
    }
  };

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');

  if (variant === 'floating') {
    const viewFeedbackLabel =
      language === 'en' ? 'Feedback' : language === 'ar' ? 'النتيجة' : 'Hasil';
    const hideLabel = language === 'en' ? 'Hide' : language === 'ar' ? 'إخفاء' : 'Tutup';

    return (
      <>
        {/* Expandable Coaching Sheet above the Floating Mic Dock */}
        {sheetOpen && (feedback || errorMsg) && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 w-[min(94vw,36rem)] max-h-[58vh] overflow-y-auto rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white/97 dark:bg-[#131A17]/97 backdrop-blur-md shadow-2xl ${
              elevated ? 'bottom-24 z-[58]' : 'bottom-40 lg:bottom-24 z-40'
            }`}
          >
            <div className="px-5 py-3 border-b border-[#E6ECE7] dark:border-[#212C27] flex items-center justify-between gap-2 sticky top-0 bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-sm">
              <div className="flex items-center gap-2 text-xs min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                <span className="font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                  {feedback
                    ? HINT_STYLE[feedback.accuracyHint][language]
                    : c.coachTitle}
                </span>
                <span className="font-mono text-[11px] text-[#5E6E66] dark:text-[#8FA097] tabular-nums shrink-0">
                  {surahName}:{ayahNumber}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="text-[11px] font-semibold text-[#5E6E66] hover:text-[#17211C] dark:text-[#8FA097] dark:hover:text-[#EEF2EE] px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
              >
                {hideLabel}
              </button>
            </div>

            {errorMsg && (
              <div className="p-4 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                <button
                  type="button"
                  onClick={startReciting}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 text-white px-2.5 py-1 font-semibold shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{c.retryBtn}</span>
                </button>
              </div>
            )}

            {feedback && (
              <div className="p-5 space-y-4">
                {feedback.summary && (
                  <p className="text-sm leading-relaxed text-[#27342E] dark:text-[#D1DDD6]">
                    {feedback.summary}
                  </p>
                )}

                {feedback.heardTranscript && (
                  <div className="pt-2.5 border-t border-[#E6ECE7] dark:border-[#212C27] space-y-1">
                    <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                      {c.heardLabel}
                    </p>
                    <p dir="rtl" className="font-arabic text-xl leading-[1.9] text-start">
                      {feedback.heardTranscript}
                    </p>
                  </div>
                )}

                {feedback.focusPoints.length > 0 && (
                  <div className="pt-2.5 border-t border-[#E6ECE7] dark:border-[#212C27] divide-y divide-[#E6ECE7] dark:divide-[#212C27]">
                    {feedback.focusPoints.map((fp, idx) => (
                      <div key={`${fp.word}-${idx}`} className="py-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                            {ASPECT_LABELS[fp.aspect]?.[language] ?? fp.aspect}
                          </p>
                          <p className="text-xs text-[#4F5E56] dark:text-[#B0BFB7]">{fp.tip}</p>
                        </div>
                        {fp.word && (
                          <button
                            type="button"
                            onClick={() => onPlayWord(fp.word)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FAFBF9] dark:bg-[#0F1512] shrink-0"
                          >
                            <Volume2 className="w-3 h-3 text-[#0F5132] dark:text-[#7BC49A]" />
                            <span dir="rtl" className="font-arabic text-lg">
                              {fp.word}
                            </span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {feedback.practiceTip && (
                  <p className="pt-2.5 border-t border-[#E6ECE7] dark:border-[#212C27] text-xs text-[#0F5132] dark:text-[#8AD1A8]">
                    <strong>{c.drillLabel}:</strong> {feedback.practiceTip}
                  </p>
                )}

                {recordedUrl && !recording && (
                  <div className="pt-2.5 border-t border-[#E6ECE7] dark:border-[#212C27] space-y-1">
                    <span className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.myTake}</span>
                    <audio controls src={recordedUrl} className="w-full h-9" />
                  </div>
                )}

                <p className="text-[10px] text-[#5E6E66] dark:text-[#8FA097] leading-relaxed">
                  {c.honestNote}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Floating Bottom Microphone Dock */}
        <div
          className={`fixed left-1/2 -translate-x-1/2 flex items-center gap-2 sm:gap-3 rounded-full border border-[#DCE3DD] dark:border-[#24302A] bg-white/95 dark:bg-[#131A17]/95 backdrop-blur-md shadow-xl ps-3 pe-2.5 py-2 max-w-[95vw] ${
            elevated ? 'bottom-5 z-[56]' : 'bottom-20 lg:bottom-6 z-30'
          }`}
        >
          {/* Qari 1x */}
          <button
            type="button"
            onClick={() => onPlayQari(false)}
            aria-label={playingQari && !slowQari ? c.stopQari : c.compareQari}
            title={playingQari && !slowQari ? c.stopQari : c.compareQari}
            className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              playingQari && !slowQari
                ? 'border-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7] hover:border-[#0F5132]/40'
            }`}
          >
            {playingQari && !slowQari ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Qari 0.75x */}
          <button
            type="button"
            onClick={() => onPlayQari(true)}
            aria-label={c.compareSlow}
            title={c.compareSlow}
            className={`hidden sm:inline-flex px-2 h-9 rounded-full border items-center justify-center text-[11px] font-mono font-semibold shrink-0 transition-colors ${
              playingQari && slowQari
                ? 'border-[#0F5132] bg-[#0F5132] text-white'
                : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7] hover:border-[#0F5132]/40'
            }`}
          >
            0.75×
          </button>

          {/* Live Status / Mini Waveform */}
          <div className="min-w-0 flex items-center gap-2 px-1">
            {recording ? (
              <div aria-hidden="true" className="flex items-center gap-0.5 h-6">
                {levels.slice(0, 8).map((lv, idx) => (
                  <span
                    key={idx}
                    className="w-1 rounded-full bg-[#0F5132] dark:bg-[#6BC492] transition-all duration-75"
                    style={{ height: `${Math.max(20, Math.round(lv * 100))}%` }}
                  />
                ))}
              </div>
            ) : null}
            <div className="leading-tight min-w-0">
              <p className="text-[11px] font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate max-w-[130px] sm:max-w-[190px]">
                {analyzing
                  ? c.analyzing
                  : recording
                    ? `${mm}:${ss} · ${liveUpdating ? c.liveUpdating : c.listening}`
                    : engineLabel || c.coachTitle}
              </p>
              {recording && liveCaption ? (
                <p
                  dir="rtl"
                  className="font-arabic text-sm text-[#0F5132] dark:text-[#8AD1A8] truncate max-w-[130px] sm:max-w-[190px] leading-snug"
                >
                  {liveCaption}
                </p>
              ) : (
                <p className="text-[10px] text-[#5E6E66] dark:text-[#8FA097] truncate max-w-[130px] sm:max-w-[190px]">
                  {`${surahName}:${ayahNumber}`}
                </p>
              )}
            </div>
          </div>

          {/* Toggle Feedback / Resume Chip */}
          {(feedback || errorMsg) && (
            <button
              type="button"
              onClick={() => {
                if (feedback && onSessionResume) {
                  onSessionResume({
                    feedback,
                    durationSec: elapsedSecRef.current,
                    recordedUrl: recordedUrlRef.current,
                  });
                } else {
                  setSheetOpen((v) => !v);
                }
              }}
              className="px-2.5 h-9 rounded-full bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-[11px] font-semibold shrink-0 hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F]"
            >
              {language === 'en' ? 'Resume' : language === 'ar' ? 'الملخص' : 'Resume'}
            </button>
          )}

          {/* Primary Circular Floating Microphone Button */}
          <button
            type="button"
            onClick={recording ? stopReciting : startReciting}
            disabled={analyzing}
            aria-label={recording ? c.stopRec : c.startRec}
            className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-95 shadow-md cursor-pointer disabled:opacity-60 ${
              recording
                ? 'bg-rose-600 text-white ring-4 ring-rose-500/25'
                : 'bg-[#0F5132] hover:bg-[#0B3E26] text-white ring-4 ring-[#0F5132]/15 dark:ring-[#7BC49A]/20'
            }`}
          >
            {analyzing ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : recording ? (
              <Square className="w-4 h-4 fill-current" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] overflow-hidden">
      {/* Studio Recitation Dock (Al-Sirat inspired serene layout) */}
      <div className="px-5 py-6 sm:px-7 sm:py-7 flex flex-col items-center text-center gap-4">
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#5E6E66] dark:text-[#8FA097]">
          <Sparkles className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
          <span className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.coachTitle}</span>
          <span>·</span>
          <span>Gemini</span>
          {liveUpdating && (
            <span className="inline-flex items-center gap-1 text-[#0F5132] dark:text-[#8AD1A8]">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{c.liveUpdating}</span>
            </span>
          )}
        </div>

        {/* Live Waveform Strip */}
        <div
          aria-hidden="true"
          className="h-10 flex items-center justify-center gap-1 w-full max-w-xs"
        >
          {levels.map((lv, idx) => (
            <span
              key={idx}
              className={`w-1 rounded-full transition-all duration-75 ${
                recording
                  ? 'bg-[#0F5132] dark:bg-[#6BC492]'
                  : 'bg-[#DCE3DD] dark:bg-[#24302A]'
              }`}
              style={{
                height: `${Math.round(recording ? Math.max(16, lv * 100) : 18)}%`,
              }}
            />
          ))}
        </div>

        {/* Central Circular Mic Action */}
        <div className="flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={() => onPlayQari(false)}
            className="inline-flex flex-col items-center gap-1 text-[11px] font-medium text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#0F5132] dark:hover:text-[#8AD1A8] transition-colors"
          >
            <span className="w-11 h-11 rounded-full border border-[#CFD8D1] dark:border-[#2C3A33] flex items-center justify-center hover:border-[#0F5132]/50">
              {playingQari && !slowQari ? (
                <Pause className="w-4 h-4 text-[#0F5132] dark:text-[#8AD1A8]" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </span>
            <span>{playingQari && !slowQari ? c.stopQari : c.compareQari}</span>
          </button>

          <button
            type="button"
            onClick={recording ? stopReciting : startReciting}
            disabled={analyzing}
            aria-label={recording ? c.stopRec : c.startRec}
            className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all active:scale-95 shadow-lg cursor-pointer disabled:opacity-60 ${
              recording
                ? 'bg-rose-600 text-white ring-8 ring-rose-500/20'
                : 'bg-[#0F5132] hover:bg-[#0B3E26] text-white ring-8 ring-[#0F5132]/12 dark:ring-[#7BC49A]/15'
            }`}
          >
            {analyzing ? (
              <Loader2 className="w-8 h-8 animate-spin" />
            ) : recording ? (
              <Square className="w-7 h-7 fill-current" />
            ) : (
              <Mic className="w-8 h-8" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onPlayQari(true)}
            className="inline-flex flex-col items-center gap-1 text-[11px] font-medium text-[#4F5E56] dark:text-[#9FB0A7] hover:text-[#0F5132] dark:hover:text-[#8AD1A8] transition-colors"
          >
            <span className="w-11 h-11 rounded-full border border-[#CFD8D1] dark:border-[#2C3A33] flex items-center justify-center hover:border-[#0F5132]/50">
              {playingQari && slowQari ? (
                <Pause className="w-4 h-4 text-[#0F5132] dark:text-[#8AD1A8]" />
              ) : (
                <Play className="w-4 h-4" />
              )}
            </span>
            <span>{playingQari && slowQari ? c.stopQari : c.compareSlow}</span>
          </button>
        </div>

        {/* Status Text & Timer */}
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
            {analyzing
              ? c.analyzing
              : recording
                ? `${c.listening} (${mm}:${ss})`
                : c.ready}
          </p>
          {!recording && !analyzing && (
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] max-w-md">{c.coachSub}</p>
          )}
        </div>

        {/* Live Mode Toggle */}
        <label className="inline-flex items-center gap-2 text-xs text-[#4F5E56] dark:text-[#9FB0A7] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={liveMode}
            disabled={recording}
            onChange={(e) => setLiveMode(e.target.checked)}
            className="accent-[#0F5132]"
          />
          <Radio className={`w-3.5 h-3.5 ${liveMode ? 'text-[#0F5132] dark:text-[#7BC49A]' : ''}`} />
          <span>{c.liveLabel}</span>
        </label>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="mx-5 mb-5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/35 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={startReciting}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 text-white px-2.5 py-1.5 font-semibold shrink-0 hover:bg-rose-700"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{c.retryBtn}</span>
          </button>
        </div>
      )}

      {/* Structured Coaching Feedback */}
      {feedback && (
        <div className="border-t border-[#E6ECE7] dark:border-[#212C27] bg-[#FAFBF9] dark:bg-[#0F1512] px-5 py-5 sm:px-7 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className={`text-base font-semibold ${HINT_STYLE[feedback.accuracyHint].cls}`}>
              {HINT_STYLE[feedback.accuracyHint][language]}
            </p>
            <span className="font-mono text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
              QS. {surahName} : {ayahNumber}
            </span>
          </div>

          {feedback.summary && (
            <p className="text-sm leading-relaxed text-[#27342E] dark:text-[#D1DDD6]">
              {feedback.summary}
            </p>
          )}

          {feedback.heardTranscript && (
            <div className="space-y-1 pt-3 border-t border-[#E6ECE7] dark:border-[#212C27]">
              <p className="text-[11px] font-medium text-[#5E6E66] dark:text-[#8FA097]">
                {c.heardLabel}
              </p>
              <p
                dir="rtl"
                className="font-arabic text-2xl leading-[2] text-[#17211C] dark:text-[#EEF2EE] text-start"
              >
                {feedback.heardTranscript}
              </p>
            </div>
          )}

          {feedback.focusPoints.length > 0 && (
            <div className="space-y-2.5 pt-3 border-t border-[#E6ECE7] dark:border-[#212C27]">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  {c.focusLabel}
                </p>
                <span className="text-[10px] text-[#5E6E66] dark:text-[#8FA097]">{c.tapWord}</span>
              </div>
              <div className="divide-y divide-[#E6ECE7] dark:divide-[#212C27]">
                {feedback.focusPoints.map((fp, idx) => (
                  <div
                    key={`${fp.word}-${idx}`}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                        {ASPECT_LABELS[fp.aspect]?.[language] ?? fp.aspect}
                      </p>
                      <p className="text-xs text-[#4F5E56] dark:text-[#B0BFB7] leading-relaxed">
                        {fp.tip}
                      </p>
                    </div>
                    {fp.word && (
                      <button
                        type="button"
                        onClick={() => onPlayWord(fp.word)}
                        className="inline-flex items-center gap-2 self-start sm:self-center px-3 py-1.5 rounded-xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] hover:border-[#0F5132]/50 shrink-0 transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                        <span
                          dir="rtl"
                          className="font-arabic text-xl text-[#17211C] dark:text-[#EEF2EE] leading-snug"
                        >
                          {fp.word}
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {feedback.practiceTip && (
            <div className="pt-3 border-t border-[#E6ECE7] dark:border-[#212C27]">
              <p className="text-xs text-[#0F5132] dark:text-[#8AD1A8] leading-relaxed">
                <strong>{c.drillLabel}:</strong> {feedback.practiceTip}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Local Playback Comparison & Honest Framing */}
      <div className="border-t border-[#E6ECE7] dark:border-[#212C27] px-5 py-3.5 sm:px-7 space-y-2.5">
        {recordedUrl && !recording && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <span className="text-[11px] font-medium text-[#5E6E66] dark:text-[#8FA097] shrink-0">
              {c.myTake}
            </span>
            <audio controls src={recordedUrl} className="w-full h-9" />
          </div>
        )}
        <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] leading-relaxed">
          {c.honestNote}
        </p>
      </div>
    </div>
  );
};
