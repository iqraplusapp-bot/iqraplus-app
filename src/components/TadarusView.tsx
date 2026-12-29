import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ListRestart,
  Mic,
  Moon,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Send,
  Share2,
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
import { clearMediaSession, playArabicWithFallback, updateMediaSession } from '../lib/qariAudio';
import { fetchSurahWbw, playWbwWordAudio, type SurahWbwMap } from '../lib/quranWbw';
import { AyahCardModal, type AyahCardPayload } from './AyahCardModal';
import { TajwidGuideModal } from './TajwidGuideModal';
import { ReadingStatsCard } from './ReadingStatsCard';
import {
  formatSleepRemaining,
  SLEEP_TIMER_PRESETS,
  useSleepTimer,
  type SleepTimerMinutes,
} from '../hooks/useSleepTimer';
import {
  ARABIC_SIZE_MAP,
  QARI_OPTIONS,
  useReaderPrefs,
  type ArabicFontSize,
  type QariId,
} from '../lib/readerPrefs';
import type { AppLanguage } from '../lib/i18n';

const HIGHLIGHT_CLASS: Record<MushafWordHighlight, string> = {
  none: 'text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]',
  pending:
    'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] ring-2 ring-[#0F5132] dark:ring-[#7BC49A] shadow-xs',
  confirmed: 'bg-emerald-100 dark:bg-emerald-900/55 text-emerald-900 dark:text-emerald-200',
  review:
    'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 underline decoration-wavy decoration-rose-500 underline-offset-4',
};

const COPY: Record<
  AppLanguage,
  {
    eyebrow: string;
    title: string;
    desc: string;
    tabTahsin: string;
    tabKhatam: string;
    ayahWord: string;
    startAyah: (ar: string, n: number) => string;
    srcOnline: string;
    srcCache: string;
    srcOffline: string;
    mode7: string;
    mode1: string;
    exact: string;
    focus: string;
    tajwidFlag: string;
    resetHighlight: string;
    ayahRange: (a: number, b: number) => string;
    ayahSingle: (a: number) => string;
    tapWordHint: string;
    qariBtn: string;
    stopBtn: string;
    autoNext: string;
    fontLabel: string;
    tajwidColor: string;
    showLatin: string;
    showTrans: string;
    engineActiveHint: string;
    engineIdleHint: string;
    selfRecTitle: string;
    record: string;
    selfRecDesc: string;
    micDenied: string;
    audioOffline: string;
    audioFailed: string;
    joinFirst: string;
    sendQueueTitle: string;
    sendQueueEmpty: string;
    notePlaceholder: string;
    sending: string;
    sendQueueBtn: string;
    guideTitle: string;
    guideGreenLabel: string;
    guideGreenDesc: string;
    guideRingLabel: string;
    guideRingDesc: string;
    guideAmberLabel: string;
    guideAmberDesc: string;
    guideNote: string;
    historyTitle: string;
    historyEmpty: string;
    khatamTitle: string;
    khatamActive: (days: number, daily: string) => string;
    khatamEmpty: string;
    daysUnit: string;
    saveTarget: string;
    logTitle: string;
    labelSurah: string;
    labelPages: string;
    labelFrom: string;
    labelTo: string;
    logNotePlaceholder: string;
    saveLog: string;
    logHistoryTitle: string;
    logHistoryEmpty: string;
    pageUnit: string;
  }
> = {
  id: {
    eyebrow: '02. Tadarus & Tahsin AI',
    title: 'Studio Mushaf & Penanda Kata Tajwid',
    desc: 'Penanda kata langsung di dalam mushaf bersumber dari mesin resmi Quran Lab TajweedFormer (pasca-bacaan) dan Nabr Live (Pro).',
    tabTahsin: 'Studio Tahsin AI',
    tabKhatam: 'Setor Khatam',
    ayahWord: 'ayat',
    startAyah: (ar, n) => `Mulai Ayat ${ar} (${n})`,
    srcOnline: 'Online',
    srcCache: 'Cache Offline',
    srcOffline: 'Bawaan Offline',
    mode7: '7 Ayat',
    mode1: 'Fokus 1 Ayat',
    exact: 'Tepat',
    focus: 'Fokus',
    tajwidFlag: 'Catatan Tajwid',
    resetHighlight: 'Reset Penanda',
    ayahRange: (a, b) => `Ayat ${a}–${b}`,
    ayahSingle: (a) => `Ayat ${a}`,
    tapWordHint: 'Ketuk kata Arab untuk mendengar pelafalan rujukan',
    qariBtn: 'Putar',
    stopBtn: 'Hentikan',
    autoNext: 'Lanjut otomatis',
    fontLabel: 'Ukuran Arab',
    tajwidColor: 'Warna Tajwid',
    showLatin: 'Latin',
    showTrans: 'Terjemahan',
    engineActiveHint: 'Menampilkan penanda resmi mesin Tahsin AI',
    engineIdleHint: 'Jalankan sesi Tahsin AI di atas untuk menyorot kata langsung di mushaf',
    selfRecTitle: 'Rekam Suara Mandiri',
    record: 'Rekam',
    selfRecDesc: 'Audio rekaman disimpan lokal di perangkat ini untuk evaluasi mandiri (tidak diunggah ke cloud).',
    micDenied: 'Izin mikrofon diperlukan untuk merekam suara mandiri.',
    audioOffline: 'Audio rujukan membutuhkan koneksi internet.',
    audioFailed: 'Gagal memutar audio qari.',
    joinFirst: 'Gabung kelas terlebih dahulu di menu Kelas.',
    sendQueueTitle: 'Kirim ke Antrean Guru',
    sendQueueEmpty: 'Gabung atau buat kelas di menu Kelas untuk mengirim metadata setoran ke guru.',
    notePlaceholder: 'Catatan untuk guru (opsional)',
    sending: 'Mengirim...',
    sendQueueBtn: 'Kirim Setoran ke Guru',
    guideTitle: 'Panduan Penanda Kata',
    guideGreenLabel: 'Hijau (Tepat):',
    guideGreenDesc: 'Dikonfirmasi oleh Nabr Live saat dibaca.',
    guideRingLabel: 'Bingkai Hijau:',
    guideRingDesc: 'Kata yang sedang dibaca pada sesi live.',
    guideAmberLabel: 'Kuning / Garis Merah:',
    guideAmberDesc: 'Catatan tajwid dari TajweedFormer (pasca-bacaan) atau penggantian kata Nabr.',
    guideNote: 'Sorotan kata murni berasal dari sinyal akustik resmi tanpa pencocokan teks LLM.',
    historyTitle: 'Riwayat Evaluasi Tahsin',
    historyEmpty: 'Belum ada riwayat tahsin tersimpan. Selesaikan satu sesi pada panel Tahsin AI di atas.',
    khatamTitle: 'Rencana Khatam 30 Juz',
    khatamActive: (days, daily) => `Target ${days} hari · ±${daily} halaman/hari`,
    khatamEmpty: 'Atur target hari khatam untuk melacak progres Anda.',
    daysUnit: 'hari',
    saveTarget: 'Simpan Target',
    logTitle: 'Setor Bacaan Harian',
    labelSurah: 'Surah',
    labelPages: 'Jumlah Halaman',
    labelFrom: 'Dari Ayat',
    labelTo: 'Sampai Ayat',
    logNotePlaceholder: 'Catatan singkat (opsional)',
    saveLog: 'Simpan Setoran',
    logHistoryTitle: 'Riwayat Setoran Tadarus',
    logHistoryEmpty: 'Belum ada setoran tadarus tercatat.',
    pageUnit: 'hlm',
  },
  en: {
    eyebrow: '02. Tadarus & AI Tahsin',
    title: 'Mushaf Studio & Tajwid Word Highlighter',
    desc: 'Live word highlights inside the mushaf come directly from the official Quran Lab TajweedFormer engine (post-take) and Nabr Live (Pro).',
    tabTahsin: 'AI Tahsin Studio',
    tabKhatam: 'Khatam Log',
    ayahWord: 'ayahs',
    startAyah: (ar, n) => `Start Ayah ${ar} (${n})`,
    srcOnline: 'Online',
    srcCache: 'Offline Cache',
    srcOffline: 'Bundled Offline',
    mode7: '7 Ayahs',
    mode1: 'Focus 1 Ayah',
    exact: 'Confirmed',
    focus: 'Focus',
    tajwidFlag: 'Tajwid Notes',
    resetHighlight: 'Reset Highlights',
    ayahRange: (a, b) => `Ayah ${a}–${b}`,
    ayahSingle: (a) => `Ayah ${a}`,
    tapWordHint: 'Tap any Arabic word to hear reference pronunciation',
    qariBtn: 'Play',
    stopBtn: 'Stop',
    autoNext: 'Auto-play next',
    fontLabel: 'Arabic Size',
    tajwidColor: 'Tajwid Colors',
    showLatin: 'Transliteration',
    showTrans: 'Translation',
    engineActiveHint: 'Showing official Tahsin AI engine highlights',
    engineIdleHint: 'Run a Tahsin AI session above to highlight words inside the mushaf',
    selfRecTitle: 'Self-Recording Playback',
    record: 'Record',
    selfRecDesc: 'Recordings stay strictly local on your device for self-review (never uploaded to the cloud).',
    micDenied: 'Microphone permission is required for self-recording.',
    audioOffline: 'Reference audio requires an internet connection.',
    audioFailed: 'Could not play Qari audio.',
    joinFirst: 'Please join a class first in the Class menu.',
    sendQueueTitle: 'Send to Teacher Queue',
    sendQueueEmpty: 'Join or create a class in the Class menu to send recitation metadata to a teacher.',
    notePlaceholder: 'Optional note for teacher',
    sending: 'Sending...',
    sendQueueBtn: 'Submit to Teacher',
    guideTitle: 'Word Highlight Guide',
    guideGreenLabel: 'Green (Confirmed):',
    guideGreenDesc: 'Confirmed by Nabr Live while reciting.',
    guideRingLabel: 'Green Outline:',
    guideRingDesc: 'Current word being recited live.',
    guideAmberLabel: 'Amber / Wavy Red:',
    guideAmberDesc: 'Tajwid note from TajweedFormer (post-take) or Nabr word substitution.',
    guideNote: 'Word highlights come strictly from acoustic engine signals without LLM text matching.',
    historyTitle: 'Tahsin Review History',
    historyEmpty: 'No tahsin sessions saved yet. Complete a session in the AI Tahsin panel above.',
    khatamTitle: '30-Juz Khatam Plan',
    khatamActive: (days, daily) => `Target ${days} days · ±${daily} pages/day`,
    khatamEmpty: 'Set a khatam target in days to track your reading pace.',
    daysUnit: 'days',
    saveTarget: 'Save Target',
    logTitle: 'Log Daily Reading',
    labelSurah: 'Surah',
    labelPages: 'Pages Read',
    labelFrom: 'From Ayah',
    labelTo: 'To Ayah',
    logNotePlaceholder: 'Short note (optional)',
    saveLog: 'Save Log',
    logHistoryTitle: 'Tadarus Log History',
    logHistoryEmpty: 'No tadarus logs recorded yet.',
    pageUnit: 'pg',
  },
  ar: {
    eyebrow: '٠٢. التدارس والتحسين الذكي',
    title: 'استوديو المصحف وتمييز كلمات التجويد',
    desc: 'تمييز الكلمات داخل المصحف يأتي مباشرة من محرك Quran Lab TajweedFormer الرسمي (بعد التلاوة) و Nabr Live (Pro).',
    tabTahsin: 'استوديو التحسين',
    tabKhatam: 'سجل الختمة',
    ayahWord: 'آية',
    startAyah: (ar, n) => `ابدأ من الآية ${ar} (${n})`,
    srcOnline: 'متصل',
    srcCache: 'ذاكرة محلية',
    srcOffline: 'مدمج دون إنترنت',
    mode7: '٧ آيات',
    mode1: 'تركيز آية',
    exact: 'صحيح',
    focus: 'تركيز',
    tajwidFlag: 'ملاحظات التجويد',
    resetHighlight: 'إعادة الضبط',
    ayahRange: (a, b) => `الآيات ${a}–${b}`,
    ayahSingle: (a) => `الآية ${a}`,
    tapWordHint: 'انقر على أي كلمة عربية لسماع النطق المرجعي',
    qariBtn: 'تشغيل',
    stopBtn: 'إيقاف',
    autoNext: 'تشغيل متواصل',
    fontLabel: 'حجم الخط',
    tajwidColor: 'ألوان التجويد',
    showLatin: 'النطق اللاتيني',
    showTrans: 'الترجمة',
    engineActiveHint: 'يعرض تمييز محرك التحسين الرسمي',
    engineIdleHint: 'ابدأ جلسة تحسين بالأعلى لتمييز الكلمات داخل المصحف',
    selfRecTitle: 'تسجيل صوتي ذاتي',
    record: 'تسجيل',
    selfRecDesc: 'تُحفظ التسجيلات محلياً على جهازك للمراجعة الذاتية ولا تُرفع إلى السحابة.',
    micDenied: 'يلزم السماح بالميكروفون للتسجيل الذاتي.',
    audioOffline: 'يتطلب الصوت المرجعي اتصالاً بالإنترنت.',
    audioFailed: 'تعذر تشغيل تلاوة القارئ.',
    joinFirst: 'انضم إلى فصل أولاً من قائمة الفصول.',
    sendQueueTitle: 'إرسال إلى قائمة المعلم',
    sendQueueEmpty: 'انضم أو أنشئ فصلاً من قائمة الفصول لإرسال بيانات التلاوة إلى المعلم.',
    notePlaceholder: 'ملاحظة للمعلم (اختياري)',
    sending: 'جارٍ الإرسال...',
    sendQueueBtn: 'إرسال للمعلم',
    guideTitle: 'دليل تمييز الكلمات',
    guideGreenLabel: 'أخضر (صحيح):',
    guideGreenDesc: 'تم تأكيدها بواسطة Nabr Live أثناء التلاوة.',
    guideRingLabel: 'إطار أخضر:',
    guideRingDesc: 'الكلمة الحالية أثناء الجلسة المباشرة.',
    guideAmberLabel: 'أصفر / خط أحمر:',
    guideAmberDesc: 'ملاحظة تجويد من TajweedFormer أو استبدال كلمة من Nabr.',
    guideNote: 'التمييز يعتمد كلياً على الإشارات الصوتية الرسمية دون مطابقة نصية بالذكاء الاصطناعي.',
    historyTitle: 'سجل تقييم التحسين',
    historyEmpty: 'لا توجد جلسات محفوظة بعد. أكمل جلسة في لوحة التحسين بالأعلى.',
    khatamTitle: 'خطة ختمة ٣٠ جزءاً',
    khatamActive: (days, daily) => `الهدف ${days} يوماً · ±${daily} صفحة يومياً`,
    khatamEmpty: 'حدد عدد الأيام لتنظيم متابعة الختمة.',
    daysUnit: 'يوم',
    saveTarget: 'حفظ الهدف',
    logTitle: 'تسجيل القراءة اليومية',
    labelSurah: 'السورة',
    labelPages: 'عدد الصفحات',
    labelFrom: 'من الآية',
    labelTo: 'إلى الآية',
    logNotePlaceholder: 'ملاحظة مختصرة (اختياري)',
    saveLog: 'حفظ السجل',
    logHistoryTitle: 'سجل التدارس',
    logHistoryEmpty: 'لا توجد سجلات تدارس بعد.',
    pageUnit: 'ص',
  },
};

const SIZE_ORDER: ArabicFontSize[] = ['sm', 'md', 'lg', 'xl'];

export const TadarusView: React.FC = () => {
  const {
    language,
    isPro,
    khatamPlan,
    saveKhatamPlan,
    tadarusLogs,
    addTadarusLog,
    tahsinLogs,
    myClasses,
    joinedClasses,
    submitRecitationForReview,
    bookmarks,
    toggleBookmark,
    addXp,
    showToast,
  } = useApp();

  const c = COPY[language];
  const { prefs, updatePref } = useReaderPrefs();

  const [tab, setTab] = useState<'tahsin' | 'khatam'>('tahsin');
  const [studioMode, setStudioMode] = useState<'live' | 'focus'>('live');
  const [selectedSurah, setSelectedSurah] = useState(1);
  const [ayahs, setAyahs] = useState<AyahData[]>([]);
  const [surahSource, setSurahSource] = useState<'online' | 'cache' | 'offline'>('offline');
  const [selectedAyahNum, setSelectedAyahNum] = useState(1);
  const [showTajwid, setShowTajwid] = useState(true);
  const [showWbw, setShowWbw] = useState(false);
  const [wbwMap, setWbwMap] = useState<SurahWbwMap>({});
  const [wbwLoading, setWbwLoading] = useState(false);
  const [shareCardAyah, setShareCardAyah] = useState<AyahCardPayload | null>(null);
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);

  // Authoritative engine highlight states
  const [engineResult, setEngineResult] = useState<EngineResult | null>(null);
  const [engineRef, setEngineRef] = useState<{ surahNumber: number; ayahNumber: number } | null>(null);
  const [nabrState, setNabrState] = useState<NabrWordHighlightState | null>(null);

  // Self-recording playback state
  const [recording, setRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastDurationSec, setLastDurationSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [playingQari, setPlayingQari] = useState(false);
  const [slowQari, setSlowQari] = useState(false);
  const [repeatCount, setRepeatCount] = useState<1 | 3 | 5 | 10 | 'inf'>(1);
  const [loopStart, setLoopStart] = useState(1);
  const [loopEnd, setLoopEnd] = useState(1);
  const [loopIter, setLoopIter] = useState(0);
  const [tajwidGuideOpen, setTajwidGuideOpen] = useState(false);
  const [tajwidGuideRule, setTajwidGuideRule] = useState<(typeof TAJWID_LEGEND)[number]['key']>('ghunnah');

  // Submit to teacher review queue state
  const submitClassOptions = useMemo(() => {
    const santriClasses = joinedClasses
      .filter((m) => m.memberRole === 'santri')
      .map((m) => ({ classId: m.classId, className: m.className }));
    const ownClasses = myClasses
      .filter((cl) => !santriClasses.some((s) => s.classId === cl.classId))
      .map((cl) => ({ classId: cl.classId, className: cl.name }));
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

  // Refs for clean continuous auto-play
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const qariAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoPlayActiveRef = useRef(false);
  const ayahsRef = useRef<AyahData[]>([]);
  const prefsRef = useRef(prefs);
  const surahRef = useRef(selectedSurah);
  const repeatCountRef = useRef<1 | 3 | 5 | 10 | 'inf'>(1);
  const loopStartRef = useRef(1);
  const loopEndRef = useRef(1);
  const loopIterRef = useRef(0);

  useEffect(() => {
    ayahsRef.current = ayahs;
  }, [ayahs]);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    surahRef.current = selectedSurah;
  }, [selectedSurah]);

  useEffect(() => {
    repeatCountRef.current = repeatCount;
  }, [repeatCount]);

  useEffect(() => {
    loopStartRef.current = loopStart;
  }, [loopStart]);

  useEffect(() => {
    loopEndRef.current = loopEnd;
  }, [loopEnd]);

  useEffect(() => {
    if (!targetClassId && submitClassOptions.length > 0) {
      setTargetClassId(submitClassOptions[0].classId);
    }
  }, [submitClassOptions, targetClassId]);

  const stopQariPlayback = useCallback(() => {
    autoPlayActiveRef.current = false;
    if (qariAudioRef.current) {
      try {
        qariAudioRef.current.pause();
      } catch {
        // ignore
      }
      qariAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setPlayingQari(false);
    loopIterRef.current = 0;
    setLoopIter(0);
    clearMediaSession();
  }, []);

  const swipeStartXRef = useRef<number | null>(null);
  const {
    selectedMinutes: sleepMinutes,
    remainingSec: sleepRemainingSec,
    isActive: sleepActive,
    setSleepMinutes,
    clearSleepTimer,
  } = useSleepTimer(() => {
    stopQariPlayback();
    showToast(
      language === 'en'
        ? 'Sleep timer ended. Recitation paused.'
        : language === 'ar'
          ? 'انتهى مؤقت النوم وتوقفت التلاوة.'
          : 'Timer tidur selesai. Audio dihentikan.'
    );
  });

  useEffect(() => {
    let active = true;
    stopQariPlayback();
    fetchSurahAyahs(selectedSurah).then((res) => {
      if (active) {
        setAyahs(res.ayahs);
        setSurahSource(res.source);
        const firstNum = res.ayahs[0]?.number ?? 1;
        setSelectedAyahNum(firstNum);
        setLoopStart(firstNum);
        setLoopEnd(firstNum);
        setLoopIter(0);
        loopIterRef.current = 0;
        setEngineResult(null);
        setEngineRef(null);
        setNabrState(null);
        setSubmitMsg(null);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedSurah, stopQariPlayback]);

  // Fetch word-by-word translation lazily when WBW toggle is enabled
  useEffect(() => {
    if (!showWbw) return;
    let active = true;
    setWbwLoading(true);
    fetchSurahWbw(selectedSurah, language)
      .then((map) => {
        if (active) setWbwMap(map);
      })
      .finally(() => {
        if (active) setWbwLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showWbw, selectedSurah, language]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      stopQariPlayback();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl, stopQariPlayback]);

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
    try {
      stopQariPlayback();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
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
      showToast(c.micDenied);
    }
  };

  const speakWord = (arabicWord: string, audioUrl?: string) => {
    if (audioUrl) {
      playWbwWordAudio({ word: arabicWord, audioUrl, audioRef: wordAudioRef });
      return;
    }
    playArabicWithFallback({
      text: arabicWord,
      slow: true,
      qariId: prefs.qari,
    });
  };

  const playAyahSequence = useCallback(
    (ayahNum: number, slow: boolean, overrideQari?: QariId) => {
      const list = ayahsRef.current;
      const target = list.find((a) => a.number === ayahNum);
      if (!target) {
        stopQariPlayback();
        return;
      }
      setSelectedAyahNum(ayahNum);
      setSlowQari(slow);
      autoPlayActiveRef.current = true;

      playArabicWithFallback({
        text: target.arabic,
        preferredUrl: target.audioUrl,
        surahNumber: surahRef.current,
        ayahNumber: target.number,
        qariId: overrideQari ?? prefsRef.current.qari,
        slow,
        audioRef: qariAudioRef,
        onStart: () => {
          setPlayingQari(true);
          const sMeta = SURAHS.find((s) => s.number === surahRef.current);
          const qObj = QARI_OPTIONS.find((q) => q.id === (overrideQari ?? prefsRef.current.qari));
          updateMediaSession({
            title: `QS. ${sMeta?.name ?? `Surah ${surahRef.current}`} : ${target.number}`,
            artist: qObj?.name ?? 'Alafasy',
            onPlay: () => playAyahSequence(ayahNum, slow, overrideQari),
            onPause: () => stopQariPlayback(),
            onStop: () => stopQariPlayback(),
            onPrev: () => {
              const prev = ayahsRef.current.find((a) => a.number === ayahNum - 1);
              if (prev) playAyahSequence(prev.number, slow, overrideQari);
            },
            onNext: () => {
              const next = ayahsRef.current.find((a) => a.number === ayahNum + 1);
              if (next) playAyahSequence(next.number, slow, overrideQari);
            },
          });
        },
        onEnd: () => {
          if (!autoPlayActiveRef.current) {
            setPlayingQari(false);
            return;
          }
          if (repeatCountRef.current !== 1) {
            const rStart = Math.min(loopStartRef.current, loopEndRef.current);
            const rEnd = Math.max(loopStartRef.current, loopEndRef.current);
            const inRange = ayahNum >= rStart && ayahNum <= rEnd;
            if (inRange) {
              if (ayahNum < rEnd) {
                const nextInRange = ayahsRef.current.find((a) => a.number === ayahNum + 1);
                if (nextInRange) {
                  playAyahSequence(nextInRange.number, slow, overrideQari);
                  return;
                }
              }
              const nextIter = loopIterRef.current + 1;
              const limit = repeatCountRef.current;
              if (limit === 'inf' || nextIter < limit) {
                loopIterRef.current = nextIter;
                setLoopIter(nextIter);
                playAyahSequence(rStart, slow, overrideQari);
                return;
              }
            }
          }
          if (prefsRef.current.autoPlayNext) {
            const idx = ayahsRef.current.findIndex((a) => a.number === ayahNum);
            const nextAyah = idx >= 0 ? ayahsRef.current[idx + 1] : undefined;
            if (nextAyah) {
              playAyahSequence(nextAyah.number, slow, overrideQari);
              return;
            }
          }
          autoPlayActiveRef.current = false;
          loopIterRef.current = 0;
          setLoopIter(0);
          setPlayingQari(false);
        },
        onError: () => {
          autoPlayActiveRef.current = false;
          loopIterRef.current = 0;
          setLoopIter(0);
          setPlayingQari(false);
          showToast(c.audioFailed);
        },
      });
    },
    [c.audioFailed, showToast, stopQariPlayback]
  );

  const playReferenceAudio = (slow = false) => {
    if (playingQari && slowQari === slow) {
      stopQariPlayback();
      return;
    }
    if (!currentAyah) {
      showToast(c.audioOffline);
      return;
    }
    loopIterRef.current = 0;
    setLoopIter(0);
    const startNum =
      repeatCountRef.current !== 1
        ? Math.min(loopStartRef.current, loopEndRef.current)
        : currentAyah.number;
    playAyahSequence(startNum, slow);
  };

  // Keyboard shortcuts inside Tadarus studio (Space: play/pause, Left/Right: next/prev ayah RTL)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (tab !== 'tahsin') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        playReferenceAudio(slowQari);
      } else if (e.key === 'ArrowLeft') {
        const next = ayahsRef.current.find((a) => a.number === selectedAyahNum + 1);
        if (next) {
          e.preventDefault();
          setSelectedAyahNum(next.number);
          if (playingQari) playAyahSequence(next.number, slowQari);
        }
      } else if (e.key === 'ArrowRight') {
        const prev = ayahsRef.current.find((a) => a.number === selectedAyahNum - 1);
        if (prev) {
          e.preventDefault();
          setSelectedAyahNum(prev.number);
          if (playingQari) playAyahSequence(prev.number, slowQari);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSubmitToTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetClassId) {
      setSubmitMsg({ ok: false, text: c.joinFirst });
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
    const review = nabrActive ? nabrState.substitutedKeys.length : countEngineFlags(engineResult);
    return { confirmed, pending, review, engineActive: Boolean(nabrActive || engineResult) };
  }, [nabrState, selectedSurah, engineResult]);

  const dailyTarget = khatamPlan ? (khatamPlan.totalPages / khatamPlan.targetDays).toFixed(1) : '20.1';
  const khatamPct = khatamPlan ? Math.min(100, (khatamPlan.completedPages / khatamPlan.totalPages) * 100) : 0;
  const arabicFontCls = ARABIC_SIZE_MAP[prefs.arabicSize].readerCls;

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">{c.eyebrow}</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            {c.title}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-2xl">{c.desc}</p>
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
            {c.tabTahsin}
          </button>
          <button
            onClick={() => setTab('khatam')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              tab === 'khatam'
                ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                : 'text-[#4F5E56] dark:text-[#9FB0A7]'
            }`}
          >
            {c.tabKhatam}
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
                    {s.number}. {s.name} ({s.ayahCount} {c.ayahWord})
                  </option>
                ))}
              </select>

              <select
                value={selectedAyahNum}
                onChange={(e) => {
                  stopQariPlayback();
                  setSelectedAyahNum(Number(e.target.value));
                  clearHighlights();
                  setSubmitMsg(null);
                }}
                className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#131A17] px-3 py-2 text-xs sm:text-sm font-medium text-[#17211C] dark:text-[#EEF2EE]"
              >
                {ayahs.map((a) => (
                  <option key={a.number} value={a.number}>
                    {c.startAyah(toArabicDigits(a.number), a.number)}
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
                {surahSource === 'online' ? c.srcOnline : surahSource === 'cache' ? c.srcCache : c.srcOffline}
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
                  {c.mode7}
                </button>
                <button
                  onClick={() => setStudioMode('focus')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    studioMode === 'focus'
                      ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                      : 'text-[#5E6E66] dark:text-[#8FA097]'
                  }`}
                >
                  {c.mode1}
                </button>
              </div>
            </div>

            {/* Primary Tahsin AI Engine */}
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
                  {c.exact} <strong className="font-mono tabular-nums">{highlightStats.confirmed}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0F5132] dark:text-[#8AD1A8]">
                  <span className="w-2.5 h-2.5 rounded-full ring-2 ring-[#0F5132] dark:ring-[#7BC49A] bg-[#E8F1EC] dark:bg-[#173024]" />
                  {c.focus} <strong className="font-mono tabular-nums">{highlightStats.pending}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  {c.tajwidFlag} <strong className="font-mono tabular-nums">{highlightStats.review}</strong>
                </span>
              </div>

              {highlightStats.engineActive && (
                <button
                  onClick={clearHighlights}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5E6E66] dark:text-[#8FA097] hover:text-[#17211C] dark:hover:text-[#EEF2EE]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{c.resetHighlight}</span>
                </button>
              )}
            </div>

            {/* Interactive Mushaf Canvas with Quick Reader Controls */}
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-[#FFFEFA] dark:bg-[#131A17] p-5 sm:p-7 space-y-5">
              {/* Passage Header + Playback */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECEFEC] dark:border-[#1E2823]">
                <div>
                  <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                    QS. {surahMeta.name} ({surahMeta.arabicName}) ·{' '}
                    {studioMode === 'live' && visibleAyahs.length > 1
                      ? c.ayahRange(visibleAyahs[0]?.number ?? 1, visibleAyahs[visibleAyahs.length - 1]?.number ?? 1)
                      : c.ayahSingle(selectedAyahNum)}
                  </p>
                  <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.tapWordHint}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Qari"
                    value={prefs.qari}
                    onChange={(e) => {
                      const nextQari = e.target.value as QariId;
                      updatePref('qari', nextQari);
                      if (playingQari && currentAyah) {
                        playAyahSequence(currentAyah.number, slowQari, nextQari);
                      }
                    }}
                    className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-2.5 py-1.5 text-[11px] font-medium text-[#17211C] dark:text-[#EEF2EE]"
                  >
                    {QARI_OPTIONS.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.shortName}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => playReferenceAudio(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F] transition-colors"
                  >
                    {playingQari && !slowQari ? <Pause className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{playingQari && !slowQari ? c.stopBtn : c.qariBtn}</span>
                  </button>
                  <button
                    onClick={() => playReferenceAudio(true)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                      playingQari && slowQari
                        ? 'border-[#0F5132] bg-[#0F5132] text-white'
                        : 'border-[#CFD8D1] dark:border-[#2C3A33] text-[#314038] dark:text-[#C4D3CB]'
                    }`}
                  >
                    {playingQari && slowQari ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>0.75x</span>
                  </button>

                  {currentAyah && (() => {
                    const isBm = bookmarks.some((b) => b.id === `bm_${surahMeta.number}_${currentAyah.number}`);
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(surahMeta.number, surahMeta.name, currentAyah.number)}
                          title={language === 'en' ? 'Bookmark ayah' : language === 'ar' ? 'حفظ علامة' : 'Tandai ayat'}
                          aria-label={language === 'en' ? 'Bookmark ayah' : language === 'ar' ? 'حفظ علامة' : 'Tandai ayat'}
                          className={`p-1.5 rounded-xl border transition-colors ${
                            isBm
                              ? 'border-[#0F5132]/40 bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                              : 'border-[#CFD8D1] dark:border-[#2C3A33] text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5'
                          }`}
                        >
                          {isBm ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setShareCardAyah({
                              surahNumber: surahMeta.number,
                              surahName: surahMeta.name,
                              surahArabicName: surahMeta.arabicName,
                              ayahNumber: currentAyah.number,
                              arabic: currentAyah.arabic,
                              latin: currentAyah.latin,
                              translation: currentAyah.translation,
                            })
                          }
                          title={language === 'en' ? 'Share ayah card' : language === 'ar' ? 'مشاركة بطاقة الآية' : 'Bagikan kartu ayat'}
                          aria-label={language === 'en' ? 'Share ayah card' : language === 'ar' ? 'مشاركة بطاقة الآية' : 'Bagikan kartu ayat'}
                          className="p-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Compact Reader Quick Toggles */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 text-[11px] text-[#4F5E56] dark:text-[#9FB0A7]">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.autoPlayNext}
                      onChange={(e) => updatePref('autoPlayNext', e.target.checked)}
                      className="accent-[#0F5132]"
                    />
                    <ListRestart className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                    <span>{c.autoNext}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showTajwid}
                      onChange={(e) => setShowTajwid(e.target.checked)}
                      className="accent-[#0F5132]"
                    />
                    <span>{c.tajwidColor}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.showLatin}
                      onChange={(e) => updatePref('showLatin', e.target.checked)}
                      className="accent-[#0F5132]"
                    />
                    <span>{c.showLatin}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showWbw}
                      onChange={(e) => setShowWbw(e.target.checked)}
                      className="accent-[#0F5132]"
                    />
                    <span>
                      {language === 'en' ? 'Word-by-word' : language === 'ar' ? 'كلمة بكلمة' : 'Per Kata'}
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.showTranslation}
                      onChange={(e) => updatePref('showTranslation', e.target.checked)}
                      className="accent-[#0F5132]"
                    />
                    <span>{c.showTrans}</span>
                  </label>
                </div>

                <div className="inline-flex items-center gap-1 rounded-lg bg-[#F1F5F2] dark:bg-[#19221E] p-0.5">
                  <span className="sr-only">{c.fontLabel}</span>
                  {SIZE_ORDER.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => updatePref('arabicSize', sz)}
                      title={`${c.fontLabel}: ${ARABIC_SIZE_MAP[sz][language]}`}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                        prefs.arabicSize === sz
                          ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                          : 'text-[#5E6E66] dark:text-[#8FA097]'
                      }`}
                    >
                      {sz.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Repeat & A-B Range Loop Controls */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#F5F8F6] dark:bg-[#16201B] border border-[#E3EAE5] dark:border-[#223029] px-3 py-2 text-[11px] text-[#3F4E46] dark:text-[#AFC0B7]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F5132] dark:text-[#7BC49A]">
                  <Repeat className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Repeat' : language === 'ar' ? 'التكرار' : 'Ulang'}</span>
                </span>
                <select
                  aria-label={language === 'en' ? 'Repeat count' : language === 'ar' ? 'عدد التكرار' : 'Jumlah ulang'}
                  value={String(repeatCount)}
                  onChange={(e) => {
                    const v = e.target.value;
                    const next: 1 | 3 | 5 | 10 | 'inf' =
                      v === 'inf' ? 'inf' : (Number(v) as 1 | 3 | 5 | 10);
                    setRepeatCount(next);
                    repeatCountRef.current = next;
                    setLoopIter(0);
                    loopIterRef.current = 0;
                    if (next !== 1 && ayahs.length > 0 && loopStart === 1 && loopEnd === 1) {
                      setLoopStart(selectedAyahNum);
                      setLoopEnd(selectedAyahNum);
                      loopStartRef.current = selectedAyahNum;
                      loopEndRef.current = selectedAyahNum;
                    }
                  }}
                  className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-2 py-1 text-[11px] font-mono font-semibold text-[#17211C] dark:text-[#EEF2EE]"
                >
                  <option value="1">1x</option>
                  <option value="3">3x</option>
                  <option value="5">5x</option>
                  <option value="10">10x</option>
                  <option value="inf">∞</option>
                </select>

                {repeatCount !== 1 && ayahs.length > 0 && (
                  <>
                    <span className="text-[#5E6E66] dark:text-[#8FA097]">A:</span>
                    <select
                      aria-label="A"
                      value={loopStart}
                      onChange={(e) => {
                        const a = Number(e.target.value);
                        setLoopStart(a);
                        loopStartRef.current = a;
                        if (loopEnd < a) {
                          setLoopEnd(a);
                          loopEndRef.current = a;
                        }
                        setLoopIter(0);
                        loopIterRef.current = 0;
                      }}
                      className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-2 py-1 text-[11px] font-mono tabular-nums"
                    >
                      {ayahs.map((ay) => (
                        <option key={ay.number} value={ay.number}>
                          {ay.number}
                        </option>
                      ))}
                    </select>
                    <span className="text-[#5E6E66] dark:text-[#8FA097]">B:</span>
                    <select
                      aria-label="B"
                      value={loopEnd}
                      onChange={(e) => {
                        const b = Number(e.target.value);
                        setLoopEnd(b);
                        loopEndRef.current = b;
                        if (loopStart > b) {
                          setLoopStart(b);
                          loopStartRef.current = b;
                        }
                        setLoopIter(0);
                        loopIterRef.current = 0;
                      }}
                      className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-2 py-1 text-[11px] font-mono tabular-nums"
                    >
                      {ayahs.map((ay) => (
                        <option key={ay.number} value={ay.number}>
                          {ay.number}
                        </option>
                      ))}
                    </select>
                    <span className="ms-auto font-mono text-[10px] font-semibold text-[#0F5132] dark:text-[#8AD1A8] tabular-nums">
                      {playingQari
                        ? repeatCount === 'inf'
                          ? `#${loopIter + 1} / ∞`
                          : `${loopIter + 1} / ${repeatCount}`
                        : `${Math.min(loopStart, loopEnd)}–${Math.max(loopStart, loopEnd)}`}
                    </span>
                  </>
                )}

                {/* Sleep Timer (5, 10, 15, 30, 60 min) */}
                <div className="inline-flex items-center gap-1.5 ms-auto">
                  <Moon className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A]" />
                  <select
                    aria-label={language === 'en' ? 'Sleep timer' : language === 'ar' ? 'مؤقت النوم' : 'Timer tidur'}
                    value={sleepMinutes}
                    onChange={(e) => {
                      const mins = Number(e.target.value) as SleepTimerMinutes;
                      if (mins === 0) {
                        clearSleepTimer();
                      } else {
                        setSleepMinutes(mins);
                      }
                    }}
                    className="rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-2 py-1 text-[11px] font-mono"
                  >
                    {SLEEP_TIMER_PRESETS.map((m) => (
                      <option key={m} value={m}>
                        {m === 0
                          ? language === 'en'
                            ? 'Timer off'
                            : language === 'ar'
                              ? 'بلا مؤقت'
                              : 'Timer off'
                          : `${m}m`}
                      </option>
                    ))}
                  </select>
                  {sleepActive && (
                    <span className="font-mono text-[10px] font-semibold text-[#0F5132] dark:text-[#8AD1A8] tabular-nums">
                      {formatSleepRemaining(sleepRemainingSec)}
                    </span>
                  )}
                </div>
              </div>

              {/* Word-by-word Mushaf Surface */}
              {showWbw && wbwLoading && (
                <p className="text-[11px] text-[#0F5132] dark:text-[#7BC49A]">
                  {language === 'en'
                    ? 'Loading word-by-word meanings…'
                    : language === 'ar'
                      ? 'جارٍ تحميل معاني الكلمات…'
                      : 'Memuat terjemahan per kata…'}
                </p>
              )}
              <div
                dir="rtl"
                onTouchStart={(e) => {
                  swipeStartXRef.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  const startX = swipeStartXRef.current;
                  swipeStartXRef.current = null;
                  if (startX === null) return;
                  const dx = (e.changedTouches[0]?.clientX ?? startX) - startX;
                  if (Math.abs(dx) < 60) return;
                  if (dx > 0) {
                    const next = ayahsRef.current.find((a) => a.number === selectedAyahNum + 1);
                    if (next) {
                      setSelectedAyahNum(next.number);
                      if (playingQari) playAyahSequence(next.number, slowQari);
                    }
                  } else {
                    const prev = ayahsRef.current.find((a) => a.number === selectedAyahNum - 1);
                    if (prev) {
                      setSelectedAyahNum(prev.number);
                      if (playingQari) playAyahSequence(prev.number, slowQari);
                    }
                  }
                }}
                className={`font-arabic ${arabicFontCls} ${showWbw ? 'leading-[1.9]' : 'leading-[2.45]'} flex flex-wrap gap-x-2 gap-y-3 py-2 max-h-[420px] overflow-y-auto`}
              >
                {visibleAyahs.map((ayah) => {
                  const wbwWords = showWbw ? wbwMap[ayah.number] : undefined;
                  const words = ayah.arabic.split(/\s+/).filter(Boolean);
                  const isActivePlaying = playingQari && ayah.number === selectedAyahNum;
                  return (
                    <React.Fragment key={ayah.number}>
                      {words.map((word, wIdx) => {
                        const wbwItem = wbwWords?.[wIdx];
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
                            title={wbwItem?.translation || hl.reason}
                            onClick={() => speakWord(word, wbwItem?.audioUrl)}
                            className={`${
                              showWbw && wbwItem
                                ? 'flex flex-col items-center px-2.5 py-1.5 border border-[#E7ECE8] dark:border-[#212C27] bg-white/70 dark:bg-[#0F1512]/70'
                                : 'px-2 py-0.5'
                            } rounded-xl transition-all duration-200 cursor-pointer ${
                              isActivePlaying && hl.status === 'none'
                                ? 'bg-[#E8F1EC]/70 dark:bg-[#173024]/70 text-[#0F5132] dark:text-[#B9E2CB]'
                                : HIGHLIGHT_CLASS[hl.status]
                            } ${tajwidRule && tajwidRule !== 'normal' ? `tajwid-${tajwidRule}` : ''}`}
                          >
                            <span>{word}</span>
                            {showWbw && wbwItem && (
                              <span
                                dir="ltr"
                                className="font-sans text-[10px] leading-tight text-center mt-1 max-w-[110px]"
                              >
                                {wbwItem.transliteration && (
                                  <span className="block italic text-[#0F5132] dark:text-[#8AD1A8] truncate">
                                    {wbwItem.transliteration}
                                  </span>
                                )}
                                {wbwItem.translation && (
                                  <span className="block text-[#5E6E66] dark:text-[#9FB0A7] font-normal line-clamp-2">
                                    {wbwItem.translation}
                                  </span>
                                )}
                              </span>
                            )}
                          </button>
                        );
                      })}
                      <span
                        aria-label={c.ayahSingle(ayah.number)}
                        className="font-arabic text-[#A67C35] dark:text-[#DFC27D] text-2xl sm:text-3xl self-center mx-1 select-none"
                      >
                        {formatAyahMarker(ayah.number)}
                      </span>
                    </React.Fragment>
                  );
                })}
              </div>

              <div className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                {highlightStats.engineActive ? c.engineActiveHint : c.engineIdleHint}
              </div>

              {/* Focus ayah translation/latin */}
              {currentAyah && (prefs.showLatin || prefs.showTranslation) && (
                <div className="pt-3 border-t border-[#ECEFEC] dark:border-[#1E2823] space-y-1">
                  {prefs.showLatin && (
                    <p className="text-xs italic text-[#0F5132] dark:text-[#8AD1A8]">{currentAyah.latin}</p>
                  )}
                  {prefs.showTranslation && (
                    <p className="text-xs sm:text-sm text-[#4F5E56] dark:text-[#B0BFB7]">{currentAyah.translation}</p>
                  )}
                </div>
              )}

              {showTajwid && (
                <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                  {TAJWID_LEGEND.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setTajwidGuideRule(item.key);
                        setTajwidGuideOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-transparent hover:border-[#CFD8D1] dark:hover:border-[#2C3A33] hover:bg-[#F3F6F4] dark:hover:bg-[#19221E] transition-colors"
                    >
                      <span className={`w-2 h-2 rounded-full ${item.colorClass}`} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Self-Recording Playback & Send to Teacher Review Queue */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.selfRecTitle}</h3>
                  {!recording ? (
                    <button
                      onClick={startSelfRecording}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F5132] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3E26] transition-colors"
                    >
                      <Mic className="w-3.5 h-3.5" />
                      <span>{c.record}</span>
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
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.selfRecDesc}</p>
                {recordedUrl && !recording && <audio controls src={recordedUrl} className="w-full h-9" />}
              </div>

              <form
                onSubmit={handleSubmitToTeacher}
                className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.sendQueueTitle}</h3>
                  <span className="text-[11px] font-mono text-[#5E6E66] dark:text-[#8FA097]">
                    QS. {surahMeta.name}:{selectedAyahNum}
                  </span>
                </div>
                {submitClassOptions.length === 0 ? (
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.sendQueueEmpty}</p>
                ) : (
                  <>
                    <select
                      value={targetClassId}
                      onChange={(e) => setTargetClassId(e.target.value)}
                      className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                    >
                      {submitClassOptions.map((cl) => (
                        <option key={cl.classId} value={cl.classId}>
                          {cl.className}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      maxLength={240}
                      value={studentNote}
                      onChange={(e) => setStudentNote(e.target.value)}
                      placeholder={c.notePlaceholder}
                      className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F5132] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitting ? c.sending : c.sendQueueBtn}</span>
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

          {/* Right Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.guideTitle}</h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-emerald-500 mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">{c.guideGreenLabel}</strong>{' '}
                    {c.guideGreenDesc}
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full ring-2 ring-[#0F5132] bg-[#E8F1EC] dark:bg-[#173024] mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">{c.guideRingLabel}</strong>{' '}
                    {c.guideRingDesc}
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-3 h-3 rounded-full bg-amber-500 mt-0.5 shrink-0" />
                  <p className="text-[#4F5E56] dark:text-[#9FB0A7]">
                    <strong className="text-[#17211C] dark:text-[#EEF2EE]">{c.guideAmberLabel}</strong>{' '}
                    {c.guideAmberDesc}
                  </p>
                </div>
              </div>
              <p className="text-[11px] rounded-xl bg-[#F4F7F4] dark:bg-[#19221E] text-[#4F5E56] dark:text-[#9FB0A7] p-2.5">
                {c.guideNote}
              </p>
            </div>

            <div className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.historyTitle}</h3>
              {tahsinLogs.length === 0 ? (
                <p className="text-xs sm:text-sm text-[#5E6E66] dark:text-[#8FA097]">{c.historyEmpty}</p>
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
                  <h2 className="text-lg font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.khatamTitle}</h2>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] mt-0.5">
                    {khatamPlan ? c.khatamActive(khatamPlan.targetDays, dailyTarget) : c.khatamEmpty}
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
                <span className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.daysUnit}</span>
                <button
                  onClick={() => saveKhatamPlan(targetDaysInput)}
                  className="px-4 py-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/5 dark:hover:bg-white/5"
                >
                  {c.saveTarget}
                </button>
              </div>
            </div>

            <form
              onSubmit={handleLogSubmit}
              className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4"
            >
              <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.logTitle}</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">{c.labelSurah}</label>
                  <select
                    value={logSurah}
                    onChange={(e) => setLogSurah(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm"
                  >
                    {SURAHS.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">{c.labelPages}</label>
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
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">{c.labelFrom}</label>
                  <input
                    type="number"
                    min={1}
                    value={fromAyah}
                    onChange={(e) => setFromAyah(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#5E6E66] dark:text-[#8FA097] mb-1">{c.labelTo}</label>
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
                placeholder={c.logNotePlaceholder}
                className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3E26] transition-colors"
              >
                {c.saveLog}
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.logHistoryTitle}</h3>
            {tadarusLogs.length === 0 ? (
              <p className="text-sm text-[#5E6E66] dark:text-[#8FA097]">{c.logHistoryEmpty}</p>
            ) : (
              <div className="divide-y divide-[#DCE3DD] dark:divide-[#24302A]">
                {tadarusLogs.map((l) => (
                  <div key={l.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                        QS. {l.surahName} : {l.fromAyah}–{l.toAyah}
                      </p>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                        {l.dateKey} · Juz {l.juz}
                        {l.note ? ` · ${l.note}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#0F5132] dark:text-[#7BC49A] tabular-nums shrink-0">
                      +{l.pagesRead} {c.pageUnit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-12">
            <ReadingStatsCard />
          </div>
        </div>
      )}
      <AyahCardModal ayah={shareCardAyah} onClose={() => setShareCardAyah(null)} />
      <TajwidGuideModal
        open={tajwidGuideOpen}
        initialRule={tajwidGuideRule}
        onClose={() => setTajwidGuideOpen(false)}
      />
    </div>
  );
};
